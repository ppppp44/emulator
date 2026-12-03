/*
 * RETROWEB online Libretro core catalog.
 * The original direct file pairs stay pinned to v1.22.0 and include Git blob
 * SHA-1 / size checks. Additional ZIP bundles use v1.22.2 and are extracted
 * and validated in-browser. jsDelivr is primary; raw GitHub is the fallback.
 */

export const CORE_BUNDLE_VERSION = "v1.22.0";
export const CORE_ARCHIVE_VERSION = "v1.22.2";
const CORE_SOURCE_ROOTS = [
  `https://cdn.jsdelivr.net/gh/arianrhodsandlot/retroarch-emscripten-build@${CORE_BUNDLE_VERSION}/retroarch`,
  `https://raw.githubusercontent.com/arianrhodsandlot/retroarch-emscripten-build/${CORE_BUNDLE_VERSION}/retroarch`
];
const CORE_ARCHIVE_SOURCE_ROOTS = [
  `https://cdn.jsdelivr.net/gh/arianrhodsandlot/retroarch-emscripten-build@${CORE_ARCHIVE_VERSION}/retroarch`,
  `https://raw.githubusercontent.com/arianrhodsandlot/retroarch-emscripten-build/${CORE_ARCHIVE_VERSION}/retroarch`
];


// EmulatorJS is integrated as an isolated iframe runtime, not mixed into the
// RETROWEB single-page-app DOM. Stable 4.2.3 is used for released systems;
// 3DS uses the documented 4.3.0-pre Azahar build and is clearly experimental.
export const EMULATORJS_SYSTEMS = {
  NES:      { core: "nes", version: "stable", controlScheme: "nes" },
  SNES:     { core: "snes", version: "stable", controlScheme: "snes" },
  N64:      { core: "n64", version: "stable", controlScheme: "n64" },
  GB:       { core: "gb", version: "stable", controlScheme: "gb" },
  GBC:      { core: "gb", version: "stable", controlScheme: "gb" },
  GBA:      { core: "gba", version: "stable", controlScheme: "gba" },
  DS:       { core: "nds", version: "stable", controlScheme: "nds" },
  "3DS":    { core: "3ds", version: "4.3.0-pre", threads: true, experimental: true },
  VB:       { core: "vb", version: "stable", controlScheme: "vb" },
  SMS:      { core: "segaMS", version: "stable", controlScheme: "segaMS" },
  GG:       { core: "segaGG", version: "stable", controlScheme: "segaGG" },
  MD:       { core: "segaMD", version: "stable", controlScheme: "segaMD" },
  SEGACD:   { core: "segaCD", version: "stable", controlScheme: "segaCD" },
  "32X":    { core: "sega32x", version: "stable", controlScheme: "sega32x" },
  SATURN:   { core: "segaSaturn", version: "stable", controlScheme: "segaSaturn" },
  PS1:      { core: "psx", version: "stable" },
  PSP:      { core: "ppsspp", version: "stable", threads: true, experimental: true },
  A2600:    { core: "atari2600", version: "stable", controlScheme: "atari2600" },
  A5200:    { core: "a5200", version: "stable" },
  A7800:    { core: "atari7800", version: "stable", controlScheme: "atari7800" },
  LYNX:     { core: "lynx", version: "stable", controlScheme: "lynx" },
  JAGUAR:   { core: "jaguar", version: "stable", controlScheme: "jaguar" },
  "3DO":    { core: "3do", version: "stable", controlScheme: "3do" },
  PCE:      { core: "pce", version: "stable" },
  PCFX:     { core: "pcfx", version: "stable" },
  NGP:      { core: "ngp", version: "stable" },
  NGC:      { core: "ngp", version: "stable" },
  WSWAN:    { core: "ws", version: "stable" },
  COLECO:   { core: "coleco", version: "stable" },
  ARCADE:   { core: "arcade", version: "stable", controlScheme: "arcade" },
  C64:      { core: "vice_x64sc", version: "stable" },
  C128:     { core: "vice_x128", version: "stable" },
  AMIGA:    { core: "puae", version: "stable" },
  PET:      { core: "vice_xpet", version: "stable" },
  PLUS4:    { core: "vice_xplus4", version: "stable" },
  VIC20:    { core: "vice_xvic", version: "stable" },
  DOS:      { core: "dosbox_pure", version: "stable", threads: true, experimental: true }
};

const EMULATORJS_SYSTEM_KEYS = Object.keys(EMULATORJS_SYSTEMS);

export const ONLINE_CORE_CATALOG = [
  {
    key: "fceumm", coreId: "fceumm", name: "FCEUmm", system: "NES", systems: ["NES"],
    platform: "NINTENDO NES", extensions: ".nes · .fds",
    description: "Broad NES mapper support, including many homebrew and ROM-hack boards.",
    recommendation: "Best first install",
    files: {
      js: { size: 259690, sha1: "884f356d8e854a96efcdad0e05e04e8f97c1fee6" },
      wasm: { size: 3066742, sha1: "dab9c85acb9a8bd1a809cbb68a04f39e333e02f6" }
    }
  },
  {
    key: "nestopia", coreId: "nestopia", name: "Nestopia UE", system: "NES", systems: ["NES"],
    platform: "NINTENDO NES", extensions: ".nes · .fds",
    description: "Accuracy-focused NES and Famicom emulation.", recommendation: "Accuracy option",
    files: {
      js: { size: 261191, sha1: "1a61b9c8634ef1d6113b94573d6fcfeb48ca4d72" },
      wasm: { size: 4226133, sha1: "6ecd8f769c867e192d0406cdbfebcc18ab92b7aa" }
    }
  },
  {
    key: "gambatte", coreId: "gambatte", name: "Gambatte", system: "GB", systems: ["GB", "GBC"],
    platform: "GAME BOY / COLOR", extensions: ".gb · .gbc",
    description: "A well-established Game Boy and Game Boy Color emulator.",
    files: {
      js: { size: 259698, sha1: "2c49b136f7bd7c37220ef7b63b4b1d824560d1f4" },
      wasm: { size: 2837164, sha1: "538f190635f3f0028172bb85c8683309b7c66cce" }
    }
  },
  {
    key: "mgba", coreId: "mgba", name: "mGBA", system: "GBA", systems: ["GBA"],
    platform: "GAME BOY ADVANCE", extensions: ".gba",
    description: "Accurate, efficient Game Boy Advance emulation.",
    files: {
      js: { size: 262061, sha1: "dc945f7f25858fc82c918cf3923f2c554bc66c28" },
      wasm: { size: 3165036, sha1: "a8467b1d78d33c37b50ae9e12a029970f8377e27" }
    }
  },
  {
    key: "snes9x", coreId: "snes9x", name: "Snes9x", system: "SNES", systems: ["SNES"],
    platform: "SUPER NINTENDO", extensions: ".sfc · .smc",
    description: "A compatible and widely used Super Nintendo emulator.",
    files: {
      js: { size: 259770, sha1: "ada74240cb53da2188be58087584c1f856fa52b3" },
      wasm: { size: 4647452, sha1: "3eb37fe48802d06b430db40fc277d1f9ec2a0630" }
    }
  },
  {
    key: "genesis_plus_gx", coreId: "genesis_plus_gx", name: "Genesis Plus GX", system: "MD", systems: ["MD", "SMS", "GG"],
    platform: "SEGA 8-BIT / 16-BIT", extensions: ".md · .gen · .sms · .gg",
    description: "Supports Mega Drive / Genesis, Master System and Game Gear.",
    files: {
      js: { size: 259726, sha1: "177e132af228488ebd77717537d57f8d821633d3" },
      wasm: { size: 5121812, sha1: "94e365f71f4c87d83669dc3aac6a94e1ce79fbb1" }
    }
  },
  {
    key: "ardens", coreId: "ardens", name: "Ardens", system: "A2600", systems: ["A2600"],
    platform: "ATARI 2600", extensions: ".a26",
    description: "Atari 2600 emulation. Choose Ardens for a browser-ready alternative to the legacy Stella 2014 core.",
    bundleFile: "ardens_libretro.zip"
  },
  {
    key: "geargrafx", coreId: "geargrafx", name: "Geargrafx", system: "PCE", systems: ["PCE"],
    platform: "NEC PC ENGINE / TURBOGRAFX-16", extensions: ".pce · .sgx",
    description: "PC Engine and TurboGrafx-16 emulation.",
    bundleFile: "geargrafx_libretro.zip"
  },
  {
    key: "mame2003_plus", coreId: "mame2003_plus", name: "MAME 2003-Plus", system: "ARCADE", systems: ["ARCADE"],
    platform: "ARCADE · ALTERNATE CORE", extensions: ".zip ROM sets",
    description: "An alternate arcade core with broad support for older MAME 0.78-era sets. Set versions must match.",
    bundleFile: "mame2003_plus_libretro.zip"
  },
  {
    key: "pcsx_rearmed", coreId: "pcsx_rearmed", name: "PCSX-ReARMed", system: "PS1", systems: ["PS1"],
    platform: "SONY PLAYSTATION", extensions: ".cue · .chd · .pbp · .iso",
    description: "Browser-ready PlayStation 1 emulation. Some games require a compatible BIOS file.",
    bundleFile: "pcsx_rearmed_libretro.zip", recommendation: "New · PlayStation"
  },
  {
    key: "mupen64plus_next", coreId: "mupen64plus_next", name: "Mupen64Plus-Next", system: "N64", systems: ["N64"],
    platform: "NINTENDO 64 · UPDATED RENDERER", extensions: ".z64 · .n64 · .v64 · .ndd",
    description: "Upstream WebRetro v6.5 build. Replaces RETROWEB's old community fork with the release that reports the Mupen64Plus-Next renderer fix. Uses the upstream browser-safe N64 defaults.",
    remoteFiles: {
      js: [
        "https://cdn.jsdelivr.net/gh/BinBashBanana/webretro@v6.5/cores/mupen64plus_next_libretro.js",
        "https://raw.githubusercontent.com/BinBashBanana/webretro/v6.5/cores/mupen64plus_next_libretro.js"
      ],
      wasm: [
        "https://cdn.jsdelivr.net/gh/BinBashBanana/webretro@v6.5/cores/mupen64plus_next_libretro.wasm",
        "https://raw.githubusercontent.com/BinBashBanana/webretro/v6.5/cores/mupen64plus_next_libretro.wasm"
      ]
    },
    version: "webretro-v6.5-ef0068a", sourceLabel: "WEBRETRO v6.5 · UPSTREAM FIX",
    recommendation: "Updated build"
  },
  {
    key: "fbneo", coreId: "fbneo", name: "FinalBurn Neo", system: "ARCADE", systems: ["ARCADE"],
    platform: "ARCADE", extensions: ".zip",
    description: "Arcade emulator for supported FinalBurn Neo ROM sets. ROM-set versions matter for compatibility.",
    bundleFile: "fbneo_libretro.zip"
  },
  {
    key: "mednafen_lynx", coreId: "mednafen_lynx", name: "Beetle Lynx", system: "LYNX", systems: ["LYNX"],
    platform: "ATARI LYNX", extensions: ".lnx · .lyx",
    description: "Atari Lynx handheld emulation.",
    bundleFile: "mednafen_lynx_libretro.zip"
  },
  {
    key: "mednafen_vb", coreId: "mednafen_vb", name: "Beetle VB", system: "VB", systems: ["VB"],
    platform: "VIRTUAL BOY", extensions: ".vb",
    description: "Nintendo Virtual Boy emulation.",
    bundleFile: "mednafen_vb_libretro.zip"
  },
  {
    key: "mednafen_wswan", coreId: "mednafen_wswan", name: "Beetle WonderSwan", system: "WSWAN", systems: ["WSWAN"],
    platform: "WONDERSWAN / COLOR", extensions: ".ws · .wsc",
    description: "WonderSwan and WonderSwan Color handheld emulation.",
    bundleFile: "mednafen_wswan_libretro.zip"
  },
  {
    key: "mednafen_ngp", coreId: "mednafen_ngp", name: "Beetle Neo Geo Pocket", system: "NGP", systems: ["NGP", "NGC"],
    platform: "NEO GEO POCKET", extensions: ".ngp · .ngc",
    description: "Neo Geo Pocket and Neo Geo Pocket Color emulation.",
    bundleFile: "mednafen_ngp_libretro.zip"
  },
  {
    key: "gearcoleco", coreId: "gearcoleco", name: "Gearcoleco", system: "COLECO", systems: ["COLECO"],
    platform: "COLECOVISION", extensions: ".col",
    description: "ColecoVision console emulation.",
    bundleFile: "gearcoleco_libretro.zip"
  },
  {
    key: "gearsystem", coreId: "gearsystem", name: "Gearsystem", system: "SG1000", systems: ["SG1000"],
    platform: "SEGA SG-1000", extensions: ".sg · .sc",
    description: "Sega SG-1000 emulation. The core also supports Master System and Game Gear formats.",
    bundleFile: "gearsystem_libretro.zip"
  },
  {
    key: "o2em", coreId: "o2em", name: "O2EM", system: "ODYSSEY2", systems: ["ODYSSEY2"],
    platform: "MAGNAVOX ODYSSEY²", extensions: ".o2",
    description: "Magnavox Odyssey² / Philips Videopac emulation.",
    bundleFile: "o2em_libretro.zip"
  },
  {
    key: "vice_x64sc", coreId: "vice_x64sc", name: "VICE x64sc", system: "C64", systems: ["C64"],
    platform: "COMMODORE 64", extensions: ".d64 · .g64 · .t64 · .tap · .prg · .crt",
    description: "Commodore 64 emulation with the cycle-exact x64sc variant.",
    bundleFile: "vice_x64sc_libretro.zip"
  },
  {
    key: "picodrive", coreId: "picodrive", name: "PicoDrive", system: "32X", systems: ["32X"],
    platform: "SEGA 32X", extensions: ".32x",
    description: "Sega 32X emulation. Mega Drive and Sega CD formats are also supported by this core.",
    bundleFile: "picodrive_libretro.zip"
  },
  {
    key: "melonds_webretro", coreId: "melonds", name: "melonDS · WebRetro v6.5", system: "DS", systems: ["DS"],
    platform: "NINTENDO DS · LEGACY BROWSER BUILD", extensions: ".nds · .dsi · .ids",
    description: "Installable Nintendo DS Libretro core bundled by WebRetro v6.5. This is the older melonDS core, not the newer melonDS DS fork; performance and compatibility vary by browser/device. DS firmware files are optional for many standard NDS games, while DSi features may require additional system files.",
    remoteFiles: {
      js: [
        "https://cdn.jsdelivr.net/gh/BinBashBanana/webretro@v6.5/cores/melonds_libretro.js",
        "https://raw.githubusercontent.com/BinBashBanana/webretro/v6.5/cores/melonds_libretro.js"
      ],
      wasm: [
        "https://cdn.jsdelivr.net/gh/BinBashBanana/webretro@v6.5/cores/melonds_libretro.wasm",
        "https://raw.githubusercontent.com/BinBashBanana/webretro/v6.5/cores/melonds_libretro.wasm"
      ]
    },
    version: "webretro-v6.5-melonds", sourceLabel: "WEBRETRO v6.5 · LEGACY DS CORE",
    recommendation: "Nintendo DS"
  },
  {
    key: "flycast_wasm", coreId: "flycast", name: "Flycast WASM", system: "DREAMCAST", systems: ["DREAMCAST"],
    platform: "SEGA DREAMCAST · EXPERIMENTAL BROWSER PREVIEW", extensions: ".cdi · .gdi · .chd · .cue · .iso",
    description: "Community Flycast WebAssembly preview. Requires WebGL 2, COOP/COEP cross-origin isolation, and your own dc_boot.bin + dc_flash.bin BIOS. The public v1.0 release has open reports of video initialization and frame-loop failures, so compatibility is not guaranteed yet.",
    remoteFiles: {
      js: ["/api/core-assets/flycast_libretro.js"],
      wasm: ["/api/core-assets/flycast_libretro.wasm"]
    },
    version: "flycast-wasm-v1.0",
    sourceLabel: "FLYCAST WASM V1.0 · EXPERIMENTAL",
    recommendation: "Preview · BIOS required"
  },
  {
    key: "emulatorjs_multi", coreId: "emulatorjs", name: "EmulatorJS · Multi-System Runtime",
    system: "MULTI", systems: EMULATORJS_SYSTEM_KEYS, backend: "emulatorjs",
    version: "emulatorjs-profile-4.2.3-2026.11",
    platform: "MULTI-SYSTEM · OFFICIAL EMULATORJS RUNTIME",
    extensions: "NES · SNES · N64 · DS · 3DS · PS1 · PSP · SATURN · 3DO · ATARI · COMMODORE · MORE",
    description: "Adds a second browser emulator backend for the systems in the RETROWEB compatibility list. It loads the official EmulatorJS runtime from its CDN inside an isolated iframe, so its UI cannot interfere with RETROWEB. Most systems use stable 4.2.3; 3DS uses the explicitly experimental 4.3.0-pre Azahar build. Requires an internet connection when launching.",
    sourceLabel: "OFFICIAL EMULATORJS CDN · STABLE + 3DS PREVIEW",
    recommendation: "New · 30+ systems"
  }
];

export const UNSUPPORTED_SYSTEM_CARDS = [
  {
    platform: "SEGA DREAMCAST",
    name: "Dreamcast · Flycast WASM",
    description: "Not supported by the current official EmulatorJS system list. RETROWEB keeps its separate experimental Flycast WASM preview; its download is routed through the local server to avoid GitHub release-asset CORS failures. Video/runtime compatibility is still experimental."
  },
  {
    platform: "NINTENDO GAMECUBE / WII",
    name: "Dolphin · GameCube / Wii",
    description: "Not included in EmulatorJS's current supported systems and not a drop-in Libretro browser core. RETROWEB does not advertise a fake install option."
  },
  {
    platform: "PHILIPS CD-I / INTELLIVISION",
    name: "CD-i / Intellivision",
    description: "The supplied compatibility list names community/Libretro cores for these systems, but the current RETROWEB browser runtime does not yet have a verified, selectable CD-i or Intellivision launch profile."
  },
];

export function getOnlineCore(key) {
  return ONLINE_CORE_CATALOG.find(core => core.key === key) || null;
}

function safeUrlHost(url) {
  try { return new URL(url, globalThis.location?.href || "http://localhost/").host; }
  catch { return "core source"; }
}

async function gitBlobSha1(blob) {
  if (!globalThis.crypto?.subtle) return null;
  const header = new TextEncoder().encode(`blob ${blob.size}\0`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const payload = new Uint8Array(header.length + bytes.length);
  payload.set(header, 0);
  payload.set(bytes, header.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", payload));
  return [...digest].map(value => value.toString(16).padStart(2, "0")).join("");
}

async function fetchVerifiedBundleFile(filename, expected, onProgress) {
  const errors = [];
  for (const [sourceIndex, root] of CORE_SOURCE_ROOTS.entries()) {
    const url = `${root}/${filename}`;
    onProgress?.(`Downloading ${filename} · source ${sourceIndex + 1}/${CORE_SOURCE_ROOTS.length}...`);
    try {
      const response = await fetch(url, {
        mode: "cors", cache: "force-cache", credentials: "omit",
        headers: { Accept: "application/wasm, text/javascript, */*" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      const blob = await response.blob();
      if (blob.size !== expected.size) throw new Error(`Size check failed (${blob.size} bytes; expected ${expected.size}).`);
      const sha1 = await gitBlobSha1(blob);
      if (sha1 && sha1 !== expected.sha1) throw new Error("Git blob integrity check failed; downloaded file did not match the pinned source.");
      return { blob, url, sha1Verified: Boolean(sha1) };
    } catch (error) {
      const localProxyHint = String(url).startsWith("/api/core-assets/")
        ? " Start RETROWEB with its included serve.bat / python serve.py; other static servers do not provide the Flycast release proxy."
        : "";
      errors.push(`${safeUrlHost(url)}: ${error.message}${localProxyHint}`);
      console.warn(`RETROWEB: ${filename} source failed`, url, error);
    }
  }
  throw new Error(`Could not download a verified ${filename}. ${errors.join(" | ")}`);
}

async function fetchCoreSource(urls, filename, onProgress, sizeLimit = 768 * 1024 * 1024, expectedSha256 = null) {
  const errors = [];
  for (const [index, url] of urls.entries()) {
    try {
      onProgress?.(`Downloading ${filename} · source ${index + 1}/${urls.length}...`);
      const response = await fetch(url, { mode: "cors", cache: "force-cache", credentials: "omit" });
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      const blob = await response.blob();
      if (!blob.size || blob.size > sizeLimit) throw new Error(`Unexpected file size (${blob.size} bytes).`);
      if (expectedSha256) {
        if (!globalThis.crypto?.subtle) throw new Error("This browser cannot verify the pinned SHA-256 checksum.");
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
        const actual = [...digest].map(value => value.toString(16).padStart(2, "0")).join("");
        if (actual !== expectedSha256.toLowerCase()) throw new Error("SHA-256 integrity check failed; downloaded file does not match the published release asset.");
      }
      return { blob, url };
    } catch (error) {
      const localProxyHint = String(url).startsWith("/api/core-assets/")
        ? " Start RETROWEB with its included serve.bat / python serve.py; other static servers do not provide the Flycast release proxy."
        : "";
      errors.push(`${safeUrlHost(url)}: ${error.message}${localProxyHint}`);
      console.warn(`RETROWEB: ${filename} source failed`, url, error);
    }
  }
  throw new Error(`Could not download ${filename}. ${errors.join(" | ")}`);
}

async function extractZipCorePair(zipBlob, coreId) {
  const buffer = await zipBlob.arrayBuffer();
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder();
  const minEocd = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let offset = bytes.length - 22; offset >= minEocd; offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error("Core archive is not a valid ZIP file (end record missing).");
  const entryCount = view.getUint16(eocd + 10, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  let cursor = centralOffset;
  const wanted = new Map();

  for (let index = 0; index < entryCount; index++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Core archive has a damaged directory entry.");
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const filename = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;

    const lower = filename.toLowerCase();
    const kind = lower.endsWith(`${coreId}_libretro.js`) ? "js" : lower.endsWith(`${coreId}_libretro.wasm`) ? "wasm" : null;
    if (!kind) continue;
    if (uncompressedSize > (kind === "wasm" ? 700 * 1024 * 1024 : 40 * 1024 * 1024)) {
      throw new Error(`${filename} is larger than the supported browser download limit.`);
    }
    if (view.getUint32(localOffset, true) !== 0x04034b50) throw new Error(`${filename} has an invalid local ZIP header.`);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataOffset, dataOffset + compressedSize);
    let fileBytes;
    if (method === 0) fileBytes = compressed;
    else if (method === 8) {
      if (typeof DecompressionStream !== "function") throw new Error("This browser does not support ZIP deflate decompression. Update to a current Chrome, Edge, or Firefox build.");
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      fileBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    } else {
      throw new Error(`${filename} uses unsupported ZIP compression method ${method}.`);
    }
    if (fileBytes.byteLength !== uncompressedSize) throw new Error(`${filename} failed ZIP size validation.`);
    wanted.set(kind, { filename: filename.split("/").pop(), blob: new Blob([fileBytes]) });
  }

  if (!wanted.has("js") || !wanted.has("wasm")) {
    throw new Error(`The archive does not contain the matching ${coreId}_libretro.js and .wasm files.`);
  }
  return { js: wanted.get("js"), wasm: wanted.get("wasm") };
}

async function loadCoreFiles(entry, onProgress) {
  const jsFilename = `${entry.coreId}_libretro.js`;
  const wasmFilename = `${entry.coreId}_libretro.wasm`;

  if (entry.remoteFiles) {
    const jsUrls = Array.isArray(entry.remoteFiles.js) ? entry.remoteFiles.js : [entry.remoteFiles.js];
    const wasmUrls = Array.isArray(entry.remoteFiles.wasm) ? entry.remoteFiles.wasm : [entry.remoteFiles.wasm];
    const [jsResult, wasmResult] = await Promise.all([
      fetchCoreSource(jsUrls, jsFilename, onProgress, 40 * 1024 * 1024, entry.remoteFiles.sha256?.js),
      fetchCoreSource(wasmUrls, wasmFilename, onProgress, 700 * 1024 * 1024, entry.remoteFiles.sha256?.wasm)
    ]);
    return { jsBlob: jsResult.blob, wasmBlob: wasmResult.blob, jsFilename, wasmFilename, sourceJs: jsResult.url, sourceWasm: wasmResult.url, integrity: { verified: Boolean(entry.remoteFiles.sha256?.js && entry.remoteFiles.sha256?.wasm), upstreamVersion: entry.version || null, sha256: entry.remoteFiles.sha256 || null } };
  }

  if (entry.bundleFile) {
    const urls = CORE_ARCHIVE_SOURCE_ROOTS.map(root => `${root}/${entry.bundleFile}`);
    const archive = await fetchCoreSource(urls, entry.bundleFile, onProgress);
    onProgress?.(`Extracting ${entry.name} core files from ZIP...`);
    const pair = await extractZipCorePair(archive.blob, entry.coreId);
    return { jsBlob: pair.js.blob, wasmBlob: pair.wasm.blob, jsFilename: pair.js.filename, wasmFilename: pair.wasm.filename, sourceJs: archive.url, sourceWasm: archive.url, integrity: { verified: false, archive: entry.bundleFile } };
  }

  const jsResult = await fetchVerifiedBundleFile(jsFilename, entry.files.js, onProgress);
  const wasmResult = await fetchVerifiedBundleFile(wasmFilename, entry.files.wasm, onProgress);
  return { jsBlob: jsResult.blob, wasmBlob: wasmResult.blob, jsFilename, wasmFilename, sourceJs: jsResult.url, sourceWasm: wasmResult.url, integrity: { js: { expected: entry.files.js.sha1, verified: jsResult.sha1Verified }, wasm: { expected: entry.files.wasm.sha1, verified: wasmResult.sha1Verified } } };
}

export async function downloadOnlineCore(key, onProgress = () => {}) {
  const entry = getOnlineCore(key);
  if (!entry) throw new Error("That core is not in the RETROWEB online catalog.");

  if (entry.backend === "emulatorjs") {
    onProgress?.("Registering the official EmulatorJS multi-system runtime. System binaries are fetched from the official CDN only when a game is launched...");
    return {
      id: `online-${entry.key}`, name: entry.name, filename: "EmulatorJS CDN runtime",
      jsFilename: null, system: entry.system, systems: [...entry.systems], size: 0,
      addedAt: Date.now(), backend: "emulatorjs", coreId: entry.coreId,
      version: entry.version, source: "official-emulatorjs-cdn", ejsRuntime: true
    };
  }

  const files = await loadCoreFiles(entry, onProgress);
  const jsStart = await files.jsBlob.slice(0, Math.min(files.jsBlob.size, 65536)).text();
  if (!/Module|wasm|WebAssembly/.test(jsStart)) throw new Error(`${files.jsFilename} does not look like an Emscripten loader.`);

  const signature = new Uint8Array(await files.wasmBlob.slice(0, 4).arrayBuffer());
  if (signature[0] !== 0x00 || signature[1] !== 0x61 || signature[2] !== 0x73 || signature[3] !== 0x6d) {
    throw new Error(`${files.wasmFilename} does not have the WebAssembly binary signature.`);
  }

  onProgress?.("Compiling WebAssembly to verify that the core can be loaded...");
  try {
    await WebAssembly.compile(await files.wasmBlob.arrayBuffer());
  } catch (error) {
    throw new Error(`${files.wasmFilename} failed WebAssembly validation: ${error.message}`);
  }

  const jsFile = new File([files.jsBlob], files.jsFilename, { type: "text/javascript" });
  const wasmFile = new File([files.wasmBlob], files.wasmFilename, { type: "application/wasm" });
  return {
    id: `online-${entry.key}`, name: entry.name, filename: files.wasmFilename, jsFilename: files.jsFilename,
    system: entry.system, systems: entry.systems, size: jsFile.size + wasmFile.size,
    addedAt: Date.now(), backend: "nostalgist", coreId: entry.coreId,
    version: entry.version || (entry.bundleFile ? CORE_ARCHIVE_VERSION : CORE_BUNDLE_VERSION),
    source: entry.sourceLabel ? entry.sourceLabel.toLowerCase().replaceAll(" ", "-") : entry.remoteFiles ? "community-emscripten-build" : entry.bundleFile ? "pinned-libretro-emscripten-archive" : "pinned-libretro-emscripten-build",
    sourceJs: files.sourceJs, sourceWasm: files.sourceWasm,
    integrity: files.integrity,
    jsBlob: jsFile, blob: wasmFile
  };
}
