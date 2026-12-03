/*
 * SteamGridDB fallback artwork integration for all RETROWEB systems.
 * The API key stays in this browser profile (session by default, optional
 * local persistence) and is sent only to RETROWEB's loopback Python server.
 * The local server performs authenticated SteamGridDB requests and returns
 * the selected image bytes, which are then stored in IndexedDB with the game.
 */

const API_KEY_SESSION = "retroweb-steamgriddb-key-session";
const API_KEY_LOCAL = "retroweb-steamgriddb-key";
const API_ROOT = "/api/steamgriddb";

export function getSteamGridDbApiKey() {
  try {
    return sessionStorage.getItem(API_KEY_SESSION) || localStorage.getItem(API_KEY_LOCAL) || "";
  } catch {
    return "";
  }
}

export function saveSteamGridDbApiKey(key, remember = false) {
  const clean = String(key || "").trim();
  if (!clean) throw new Error("Paste your SteamGridDB API key first.");
  if (clean.length > 256 || /[\r\n\0]/.test(clean)) throw new Error("That API key does not look valid.");

  try {
    sessionStorage.removeItem(API_KEY_SESSION);
    localStorage.removeItem(API_KEY_LOCAL);
    if (remember) localStorage.setItem(API_KEY_LOCAL, clean);
    else sessionStorage.setItem(API_KEY_SESSION, clean);
  } catch {
    throw new Error("This browser could not save the API key. Check its site-storage settings.");
  }
}

export function clearSteamGridDbApiKey() {
  try {
    sessionStorage.removeItem(API_KEY_SESSION);
    localStorage.removeItem(API_KEY_LOCAL);
  } catch (error) {
    console.warn("RETROWEB: SteamGridDB key could not be cleared from browser storage:", error);
  }
}

export function isSteamGridDbKeyRemembered() {
  try { return Boolean(localStorage.getItem(API_KEY_LOCAL)); }
  catch { return false; }
}

async function postJson(path, payload) {
  let response;
  try {
    response = await fetch(`${API_ROOT}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      credentials: "same-origin"
    });
  } catch (error) {
    throw new Error("Could not reach RETROWEB's local SteamGridDB helper. Start RETROWEB with serve.bat, then reload.");
  }

  if (!response.ok) {
    let detail = "SteamGridDB request failed.";
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      detail = "The local SteamGridDB helper is unavailable. Start RETROWEB with serve.bat (Windows) or python serve.py (Linux/macOS), then reload this page.";
    } else {
      try {
        const body = await response.json();
        if (body?.error) detail = body.error;
      } catch { /* keep the friendly fallback */ }
    }
    throw new Error(detail);
  }
  return response;
}

export async function testSteamGridDbApiKey(apiKey) {
  const response = await postJson("test", { apiKey: String(apiKey || "").trim() });
  const result = await response.json();
  if (!result?.ok) throw new Error(result?.error || "SteamGridDB did not accept the API key.");
  return result;
}

export function getSearchTitles(game) {
  const stripTags = value => String(value || "")
    .replace(/\.[^.]+$/, "")
    // Strip common No-Intro / Redump region, language, revision and disc tags.
    .replace(/\s*[\[(](?:USA|U|Europe|Japan|World|Australia|Korea|Asia|Brazil|Germany|France|Spain|Italy|Sweden|Russia|China|Canada|Netherlands|PAL|NTSC)(?:,[A-Za-z]+)*[\])]/gi, " ")
    .replace(/\s*[\[(](?:En(?:,[A-Za-z]+)*|Rev(?:ision)?\s*[A-Z0-9.-]+|Disc\s*\d+|Disk\s*\d+|CD\s*\d+|Track\s*\d+|Side\s*[AB])[\])]/gi, " ")
    .replace(/\s+(?:Disc|Disk|CD|Track|Side)\s*\d+\s*$/i, " ")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s._-]+|[\s._-]+$/g, "")
    .trim();

  const rawTitle = String(game?.title || "").trim();
  const rawFilename = String(game?.filename || "").replace(/\.[^.]+$/, "").trim();
  const values = [rawTitle, stripTags(rawTitle), rawFilename, stripTags(rawFilename)];
  const unique = new Map();
  for (const value of values) {
    const title = String(value || "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
    const key = title.normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    // Ignore unhelpful disc/track-only filenames rather than searching for them.
    if (title.length >= 3 && key && !/^(?:track|disc|disk|cd|side)\s*\d+$/.test(key) && !unique.has(key)) {
      unique.set(key, title);
    }
  }
  return [...unique.values()].slice(0, 6);
}

export async function fetchSteamGridDbCover(game, apiKey = getSteamGridDbApiKey()) {
  if (!game?.system || !apiKey) return null;

  for (const title of getSearchTitles(game)) {
    const response = await postJson("cover", { apiKey, title, system: game.system });
    if (response.status === 204) continue;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      throw new Error("SteamGridDB returned a response that was not an image.");
    }
    const blob = await response.blob();
    if (!blob.size || blob.size > 8 * 1024 * 1024) {
      throw new Error("SteamGridDB returned an empty or oversized cover image.");
    }
    return {
      blob,
      matchedTitle: response.headers.get("X-RETROWEB-SGDB-MATCH") || title
    };
  }
  return null;
}
