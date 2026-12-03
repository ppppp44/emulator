#!/usr/bin/env python3
"""Local RETROWEB server with COOP/COEP and a loopback-only SteamGridDB proxy."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlparse
from urllib.request import Request, urlopen
from difflib import SequenceMatcher
import json
import os
import re

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT = 8000
SGDB_API_ROOT = "https://www.steamgriddb.com/api/v2"
MAX_JSON_BODY = 16 * 1024
MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_IMAGE_HOSTS = {"cdn2.steamgriddb.com", "cdn.steamgriddb.com"}
CORE_ASSET_ALLOWLIST = {
    "flycast_libretro.js": "https://github.com/nasomers/flycast-wasm/releases/download/v1.0/flycast_libretro.js",
    "flycast_libretro.wasm": "https://github.com/nasomers/flycast-wasm/releases/download/v1.0/flycast_libretro.wasm",
}
MAX_CORE_ASSET_BYTES = 700 * 1024 * 1024


def normalize_title(value):
    value = str(value or "").casefold()
    value = re.sub(r"\[[^\]]*\]", " ", value)
    value = re.sub(r"\((?:usa|u|europe|japan|world|pal|ntsc|disc\s*\d+|disk\s*\d+|cd\s*\d+|track\s*\d+|rev(?:ision)?\s*[a-z0-9.-]+)\)", " ", value, flags=re.I)
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def sgdb_json(path, api_key):
    request = Request(
        f"{SGDB_API_ROOT}/{path.lstrip('/')}",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Accept": "application/json",
            "User-Agent": "RETROWEB-Web-Edition/0.5.24",
        },
        method="GET",
    )
    with urlopen(request, timeout=15) as response:
        payload = response.read(3 * 1024 * 1024 + 1)
        if len(payload) > 3 * 1024 * 1024:
            raise ValueError("SteamGridDB returned an unexpectedly large API response.")
        return json.loads(payload.decode("utf-8"))


def validate_api_key(value):
    key = str(value or "").strip()
    if not key or len(key) > 256 or "\r" in key or "\n" in key or "\0" in key:
        raise ValueError("Paste a valid SteamGridDB API key in Settings first.")
    return key


def find_matching_game(search_data, title):
    wanted = normalize_title(title)
    if not wanted:
        return None
    best = None
    best_ratio = 0.0
    wanted_last = wanted.split()[-1]
    for item in search_data if isinstance(search_data, list) else []:
        if not isinstance(item, dict) or not item.get("id") or not item.get("name"):
            continue
        candidate = normalize_title(item.get("name"))
        if candidate == wanted:
            return item
        candidate_tokens = candidate.split()
        # Never fuzzy-match a different final word/number (e.g. FF IX vs FF X).
        # That guards sequels and numbered editions against false cover matches.
        if not candidate_tokens or candidate_tokens[-1] != wanted_last:
            continue
        ratio = SequenceMatcher(None, wanted, candidate).ratio()
        if ratio > best_ratio:
            best, best_ratio = item, ratio
    return best if best_ratio >= 0.96 else None


def fetch_sgdb_cover(api_key, title, system="UNKNOWN"):
    search_path = f"search/autocomplete/{quote(title, safe='')}"
    search_result = sgdb_json(search_path, api_key)
    if not search_result.get("success"):
        raise ValueError("SteamGridDB could not search for that title.")
    match = find_matching_game(search_result.get("data"), title)
    if not match:
        return None

    game_id = int(match["id"])
    params = "dimensions=600x900&types=static&nsfw=false&humor=false&epilepsy=false&limit=50"
    grids_result = sgdb_json(f"grids/game/{game_id}?{params}", api_key)
    grids = grids_result.get("data") if grids_result.get("success") else []

    # If no strict 600x900 grid exists, retry the title without a dimensions
    # filter. Some classic systems have landscape or square community artwork.
    if not grids:
        grids_result = sgdb_json(
            f"grids/game/{game_id}?types=static&nsfw=false&humor=false&epilepsy=false&limit=50",
            api_key,
        )
        grids = grids_result.get("data") if grids_result.get("success") else []

    if not isinstance(grids, list) or not grids:
        return None

    def grid_rank(item):
        try:
            score = float(item.get("score") or 0)
        except (TypeError, ValueError):
            score = 0
        try:
            width, height = int(item.get("width") or 0), int(item.get("height") or 0)
        except (TypeError, ValueError):
            width = height = 0
        ratio_bonus = 1.0 if width and height and height > width else 0.0
        return (ratio_bonus, score)

    candidates = []
    for item in grids:
        if not isinstance(item, dict) or not item.get("url"):
            continue
        try:
            width, height = int(item.get("width") or 0), int(item.get("height") or 0)
        except (TypeError, ValueError):
            width = height = 0
        candidates.append(item)
    # Prefer portrait box art, but permit landscape/square art for arcade,
    # handheld and computer systems when no portrait artwork exists.
    portrait = []
    for item in candidates:
        try:
            width, height = int(item.get("width") or 0), int(item.get("height") or 0)
        except (TypeError, ValueError):
            width = height = 0
        if width and height and height > width:
            portrait.append(item)
    if portrait:
        candidates = portrait
    candidates.sort(key=grid_rank, reverse=True)
    for grid in candidates:
        media_url = str(grid.get("url") or "")
        parsed = urlparse(media_url)
        if parsed.scheme != "https" or (parsed.hostname or "").lower() not in ALLOWED_IMAGE_HOSTS:
            continue
        request = Request(media_url, headers={"User-Agent": "RETROWEB-Web-Edition/0.5.24", "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8"})
        try:
            with urlopen(request, timeout=20) as image_response:
                content_type = (image_response.headers.get("Content-Type") or "").split(";", 1)[0].lower()
                if content_type not in {"image/png", "image/jpeg", "image/webp"}:
                    continue
                image_bytes = image_response.read(MAX_IMAGE_BYTES + 1)
                if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
                    continue
                if content_type == "image/png" and not image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
                    continue
                if content_type == "image/jpeg" and not image_bytes.startswith(b"\xff\xd8\xff"):
                    continue
                if content_type == "image/webp" and not (image_bytes.startswith(b"RIFF") and image_bytes[8:12] == b"WEBP"):
                    continue
                return image_bytes, content_type, str(match.get("name") or title)
        except (HTTPError, URLError, TimeoutError):
            continue
    return None


class RETROWEBHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        super().end_headers()

    def guess_type(self, path):
        if path.lower().endswith(".wasm"):
            return "application/wasm"
        return super().guess_type(path)

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("Invalid request length.")
        if length <= 0 or length > MAX_JSON_BODY:
            raise ValueError("Invalid request body size.")
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ValueError("Request body must be valid JSON.")

    def request_is_same_origin(self):
        origin = self.headers.get("Origin")
        if not origin:
            return True  # permits local command-line diagnostics
        try:
            origin_parts = urlparse(origin)
            host = self.headers.get("Host", "").lower()
            return origin_parts.scheme == "http" and origin_parts.netloc.lower() == host
        except Exception:
            return False

    def do_GET(self):
        path = urlparse(self.path).path
        prefix = "/api/core-assets/"
        if path.startswith(prefix):
            filename = path[len(prefix):]
            upstream = CORE_ASSET_ALLOWLIST.get(filename)
            if not upstream:
                self.send_json(404, {"error": "Unknown allowlisted core asset."})
                return
            try:
                request = Request(upstream, headers={
                    "User-Agent": "RETROWEB-Web-Edition/0.5.24",
                    "Accept": "application/wasm, text/javascript, */*",
                })
                with urlopen(request, timeout=90) as response:
                    content_type = response.headers.get("Content-Type", "application/octet-stream")
                    data = response.read(MAX_CORE_ASSET_BYTES + 1)
                if not data or len(data) > MAX_CORE_ASSET_BYTES:
                    raise ValueError("The upstream core asset exceeded the browser download limit.")
                expected = "application/wasm" if filename.endswith(".wasm") else "text/javascript"
                self.send_response(200)
                self.send_header("Content-Type", expected if expected else content_type)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "public, max-age=86400")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(data)
            except HTTPError as error:
                self.send_json(502, {"error": f"Flycast upstream returned HTTP {error.code}."})
            except (URLError, TimeoutError) as error:
                self.send_json(502, {"error": "Could not fetch the Flycast release asset through the local server."})
            except ValueError as error:
                self.send_json(502, {"error": str(error)})
            return
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if path not in {"/api/steamgriddb/test", "/api/steamgriddb/cover"}:
            self.send_json(404, {"error": "Unknown RETROWEB API endpoint."})
            return
        if not self.request_is_same_origin():
            self.send_json(403, {"error": "SteamGridDB requests are only accepted from this local RETROWEB page."})
            return
        if "application/json" not in (self.headers.get("Content-Type") or "").lower():
            self.send_json(415, {"error": "RETROWEB expected a JSON request."})
            return

        try:
            payload = self.read_json_body()
            api_key = validate_api_key(payload.get("apiKey"))
            if path.endswith("/test"):
                probe = sgdb_json("search/autocomplete/Super%20Mario%2064", api_key)
                if not probe.get("success"):
                    raise ValueError("SteamGridDB did not accept the API key.")
                self.send_json(200, {"ok": True, "message": "SteamGridDB API key verified."})
                return

            title = str(payload.get("title") or "").strip()
            system = str(payload.get("system") or "UNKNOWN").strip().upper()[:24]
            if not title or len(title) > 180:
                raise ValueError("The game title is empty or too long.")
            result = fetch_sgdb_cover(api_key, title, system)
            if result is None:
                self.send_response(204)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            image_bytes, content_type, matched_title = result
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(image_bytes)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-RETROWEB-SGDB-MATCH", re.sub(r"[\r\n\0]+", " ", matched_title.encode("ascii", "ignore").decode("ascii"))[:120])
            self.end_headers()
            self.wfile.write(image_bytes)
        except HTTPError as error:
            if error.code in (401, 403):
                self.send_json(401, {"error": "SteamGridDB rejected the API key. Check it in Settings and try again."})
            elif error.code == 429:
                self.send_json(429, {"error": "SteamGridDB rate limit reached. Wait a little, then retry."})
            else:
                self.send_json(502, {"error": f"SteamGridDB returned HTTP {error.code}."})
        except (URLError, TimeoutError):
            self.send_json(502, {"error": "Could not reach SteamGridDB. Check your internet connection and try again."})
        except (ValueError, TypeError) as error:
            self.send_json(400, {"error": str(error)})
        except Exception as error:
            self.log_error("SteamGridDB proxy error: %s", error)
            self.send_json(500, {"error": "The local SteamGridDB helper encountered an unexpected error."})


def main():
    os.chdir(ROOT)
    server = ThreadingHTTPServer((HOST, PORT), RETROWEBHandler)
    print(f"RETROWEB isolated server: http://localhost:{PORT}")
    print("COOP/COEP headers are enabled. SteamGridDB and allowlisted Flycast assets use local HTTPS proxies.")
    print("API keys are not written to disk or printed in the server log.")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nRETROWEB server stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
