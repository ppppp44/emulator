/*
 * RETROWEB universal artwork lookup.
 * Uses official Libretro thumbnail playlists first, then each matching
 * per-system thumbnail repository and a canonical-name lookup through the
 * matching Libretro database DAT when a ROM filename is non-canonical.
 */

import { getArtCache, putArtCache } from "./db.js?v=0.5.41";

const SYSTEMS = {
  NES: { playlist: "Nintendo - Nintendo Entertainment System", repo: "Nintendo_-_Nintendo_Entertainment_System", dat: "metadat/no-intro/Nintendo - Nintendo Entertainment System.dat" },
  N64: { playlist: "Nintendo - Nintendo 64", repo: "Nintendo_-_Nintendo_64", dat: "metadat/no-intro/Nintendo - Nintendo 64.dat" },
  GB: { playlist: "Nintendo - Game Boy", repo: "Nintendo_-_Game_Boy", dat: "metadat/no-intro/Nintendo - Game Boy.dat" },
  GBC: { playlist: "Nintendo - Game Boy Color", repo: "Nintendo_-_Game_Boy_Color", dat: "metadat/no-intro/Nintendo - Game Boy Color.dat" },
  GBA: { playlist: "Nintendo - Game Boy Advance", repo: "Nintendo_-_Game_Boy_Advance", dat: "metadat/no-intro/Nintendo - Game Boy Advance.dat" },
  SNES: { playlist: "Nintendo - Super Nintendo Entertainment System", repo: "Nintendo_-_Super_Nintendo_Entertainment_System", dat: "metadat/no-intro/Nintendo - Super Nintendo Entertainment System.dat" },
  MD: { playlist: "Sega - Mega Drive - Genesis", repo: "Sega_-_Mega_Drive_-_Genesis", dat: "metadat/no-intro/Sega - Mega Drive - Genesis.dat" },
  A2600: { playlist: "Atari - 2600", repo: "Atari_-_2600", dat: "metadat/no-intro/Atari - 2600.dat" },
  PCE: { playlist: "NEC - PC Engine - TurboGrafx 16", repo: "NEC_-_PC_Engine_-_TurboGrafx_16", dat: "metadat/no-intro/NEC - PC Engine - TurboGrafx 16.dat" },
  NGP: { playlist: "SNK - Neo Geo Pocket", repo: "SNK_-_Neo_Geo_Pocket", dat: "metadat/no-intro/SNK - Neo Geo Pocket.dat" },
  NGC: { playlist: "SNK - Neo Geo Pocket Color", repo: "SNK_-_Neo_Geo_Pocket_Color", dat: "metadat/no-intro/SNK - Neo Geo Pocket Color.dat" },
  SMS: { playlist: "Sega - Master System - Mark III", repo: "Sega_-_Master_System_-_Mark_III", dat: "metadat/no-intro/Sega - Master System - Mark III.dat" },
  GG: { playlist: "Sega - Game Gear", repo: "Sega_-_Game_Gear", dat: "metadat/no-intro/Sega - Game Gear.dat" },
  PS1: { playlist: "Sony - PlayStation", repo: "Sony_-_PlayStation", dat: "metadat/redump/Sony - PlayStation.dat" },
  ARCADE: {
    playlists: [
      { playlist: "MAME", repo: "MAME" },
      { playlist: "FBNeo - Arcade Games", repo: "FBNeo_-_Arcade_Games" }
    ]
  },
  LYNX: { playlist: "Atari - Lynx", repo: "Atari_-_Lynx", dat: "metadat/no-intro/Atari - Lynx.dat" },
  VB: { playlist: "Nintendo - Virtual Boy", repo: "Nintendo_-_Virtual_Boy", dat: "metadat/no-intro/Nintendo - Virtual Boy.dat" },
  WSWAN: {
    playlists: [
      { playlist: "Bandai - WonderSwan", repo: "Bandai_-_WonderSwan" },
      { playlist: "Bandai - WonderSwan Color", repo: "Bandai_-_WonderSwan_Color" }
    ],
    dat: [
      "metadat/no-intro/Bandai - WonderSwan.dat",
      "metadat/no-intro/Bandai - WonderSwan Color.dat"
    ]
  },
  COLECO: { playlist: "Coleco - ColecoVision", repo: "Coleco_-_ColecoVision", dat: "metadat/no-intro/Coleco - ColecoVision.dat" },
  SG1000: { playlist: "Sega - SG-1000", repo: "Sega_-_SG-1000", dat: "metadat/no-intro/Sega - SG-1000.dat" },
  ODYSSEY2: { playlist: "Magnavox - Odyssey2", repo: "Magnavox_-_Odyssey2", dat: "metadat/no-intro/Magnavox - Odyssey2.dat" },
  C64: { playlist: "Commodore - 64", repo: "Commodore_-_64", dat: "metadat/no-intro/Commodore - 64.dat" },
  "32X": { playlist: "Sega - 32X", repo: "Sega_-_32X", dat: "metadat/no-intro/Sega - 32X.dat" },
  DREAMCAST: { playlist: "Sega - Dreamcast", repo: "Sega_-_Dreamcast", dat: "metadat/redump/Sega - Dreamcast.dat" },
  DS: { playlist: "Nintendo - Nintendo DS", repo: "Nintendo_-_Nintendo_DS", dat: "metadat/no-intro/Nintendo - Nintendo DS.dat" },
  "3DS": { playlist: "Nintendo - Nintendo 3DS", repo: "Nintendo_-_Nintendo_3DS", dat: "metadat/no-intro/Nintendo - Nintendo 3DS.dat" }
};

export const BOX_ART_SYSTEMS = Object.freeze(Object.keys(SYSTEMS));

const DAT_ROOT = "https://raw.githubusercontent.com/libretro/libretro-database/master";
const THUMBNAIL_ROOT = "https://thumbnails.libretro.com";
const RAW_THUMBNAIL_ROOT = "https://raw.githubusercontent.com/libretro-thumbnails";
const CDN_THUMBNAIL_ROOT = "https://cdn.jsdelivr.net/gh/libretro-thumbnails";
const datPromises = new Map();
const datIndexPromises = new Map();
const lookupPromises = new Map();
const romCrcCache = new Map();
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function encodePathName(name) {
  return encodeURIComponent(name).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function safeThumbnailName(name) {
  return String(name || "").replace(/[&*\/:<>?\\|"`\u0000-\u001f]/g, "_").trim();
}

function normalizeLookupKey(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const REGION_SUFFIXES = ["USA", "World", "Europe", "Japan", "USA, Europe"];
const COMMON_TITLE_ALIASES = {
  NES: {
    "rad racer": ["Rad Racer (USA)", "Rad Racer (Europe)", "Rad Racer (Japan)"],
    cybernoid: ["Cybernoid - The Fighting Machine (USA)", "Cybernoid - The Fighting Machine (Europe)", "Cybernoid - The Fighting Machine (World)"],
    "cybernoid the fighting machine": ["Cybernoid - The Fighting Machine (USA)", "Cybernoid - The Fighting Machine (Europe)", "Cybernoid - The Fighting Machine (World)"],
    "super mario bros": ["Super Mario Bros. (World)", "Super Mario Bros. (USA)", "Super Mario Bros. (Europe)", "Super Mario Bros. (Japan)"]
  },
  N64: {
    "super mario 64": ["Super Mario 64 (USA)", "Super Mario 64 (Europe) (En,Fr,De)", "Super Mario 64 (Japan)"]
  }
};

function playlistEntries(config, game) {
  const entries = config.playlists || [{ playlist: config.playlist, repo: config.repo }];
  if (game?.system === "WSWAN") {
    const extension = String(game.filename || "").split(".").pop().toLowerCase();
    return extension === "wsc" ? [...entries].reverse() : entries;
  }
  return entries;
}

export function getNameCandidates(game) {
  const rawFilename = String(game?.filename || "").replace(/\.[^.]+$/, "").trim();
  const rawTitle = String(game?.title || "").trim();
  const baseCandidates = [rawFilename, rawTitle]
    .flatMap(value => {
      const cleanSquare = value.replace(/\s*\[[^\]]*\]\s*/g, " ").trim();
      const cleanParens = cleanSquare.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
      const withoutTrailingTags = value.replace(/\s*\([^)]*\)\s*$/g, "").trim();
      return [value, cleanSquare, cleanParens, withoutTrailingTags];
    })
    .map(safeThumbnailName)
    .filter(Boolean);

  const candidates = [...baseCandidates];
  for (const base of baseCandidates) {
    if (!/[([{]/.test(base)) {
      for (const region of REGION_SUFFIXES) candidates.push(`${base} (${region})`);
    }
    const aliasKey = normalizeLookupKey(base);
    const aliases = COMMON_TITLE_ALIASES[game?.system]?.[aliasKey];
    if (aliases) candidates.push(...aliases);
  }

  return [...new Set(candidates.map(safeThumbnailName).filter(Boolean))].slice(0, 28);
}

function imageLoads(url, timeoutMs = 3200) {
  return new Promise(resolve => {
    const image = new Image();
    let done = false;
    const finish = success => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(success && image.naturalWidth > 0 ? url : null);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.referrerPolicy = "no-referrer";
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.src = url;
  });
}

function thumbnailUrls(system, name, game) {
  const encodedName = `${encodePathName(name)}.png`;
  return playlistEntries(SYSTEMS[system], game).flatMap(entry => {
    const playlist = encodePathName(entry.playlist);
    const repo = entry.repo;
    return [
      `${THUMBNAIL_ROOT}/${playlist}/Named_Boxarts/${encodedName}`,
      `${RAW_THUMBNAIL_ROOT}/${repo}/master/Named_Boxarts/${encodedName}`,
      `${CDN_THUMBNAIL_ROOT}/${repo}@master/Named_Boxarts/${encodedName}`
    ];
  });
}

async function firstSuccessfulImage(urls) {
  if (!urls.length) return null;
  return new Promise(resolve => {
    let remaining = urls.length;
    let settled = false;
    for (const url of urls) {
      imageLoads(url).then(found => {
        if (settled) return;
        if (found) {
          settled = true;
          resolve(found);
          return;
        }
        remaining -= 1;
        if (remaining === 0) resolve(null);
      });
    }
  });
}

async function findImage(system, candidateNames, game, excludedUrls = new Set()) {
  for (let offset = 0; offset < candidateNames.length; offset += 4) {
    const batch = candidateNames.slice(offset, offset + 4);
    const urls = batch.flatMap(name => thumbnailUrls(system, name, game)).filter(url => !excludedUrls.has(url));
    const found = await firstSuccessfulImage(urls);
    if (found) return found;
  }
  return null;
}

async function getDatText(system) {
  const config = SYSTEMS[system];
  if (!config?.dat) return null;
  if (datPromises.has(system)) return datPromises.get(system);

  const task = (async () => {
    const cacheKey = `libretro-dat:v5:${system}`;
    try {
      const cached = await getArtCache(cacheKey);
      if (cached?.text && Date.now() - (cached.savedAt || 0) < 180 * 24 * 60 * 60 * 1000) return cached.text;
    } catch (error) {
      console.debug("RETROWEB: DAT cache read skipped:", error);
    }

    const paths = Array.isArray(config.dat) ? config.dat : [config.dat];
    const documents = await Promise.all(paths.map(async path => {
      const url = `${DAT_ROOT}/${path.split("/").map(encodeURIComponent).join("/")}`;
      const response = await fetch(url, {
        mode: "cors", credentials: "omit", cache: "force-cache"
      });
      if (!response.ok) throw new Error(`Libretro metadata returned HTTP ${response.status} for ${path}`);
      const text = await response.text();
      if (text.length < 100 || (!/game\s*\(/i.test(text) && !/<(?:game|machine)\b/i.test(text))) {
        throw new Error(`Libretro metadata file was empty or invalid: ${path}`);
      }
      return text;
    }));
    const text = documents.join("\n");
    try { await putArtCache({ key: cacheKey, text, savedAt: Date.now() }); }
    catch (error) { console.debug("RETROWEB: DAT cache write skipped:", error); }
    return text;
  })();

  datPromises.set(system, task);
  try { return await task; }
  catch (error) { datPromises.delete(system); throw error; }
}

function parseXmlAttributes(text) {
  const attributes = {};
  for (const match of String(text || "").matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g)) {
    attributes[match[1].toLowerCase()] = match[3];
  }
  return attributes;
}

export function parseDatCrcIndex(text) {
  const index = new Map();
  const source = String(text || "");

  // Redump and some community DATs are XML: <game name="..."> <rom crc="..."/>.
  if (/<(?:game|machine)\b/i.test(source)) {
    const gamePattern = /<(game|machine)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
    for (const match of source.matchAll(gamePattern)) {
      const gameAttributes = parseXmlAttributes(match[2]);
      const body = match[3];
      const description = /<description>\s*([^<]+)\s*<\/description>/i.exec(body)?.[1]?.trim();
      const title = gameAttributes.name || description;
      if (!title) continue;
      for (const romMatch of body.matchAll(/<rom\b([^>]*)\/?\s*>/gi)) {
        const crc = parseXmlAttributes(romMatch[1]).crc?.toLowerCase();
        if (crc && /^[0-9a-f]{8}$/.test(crc) && !index.has(crc)) index.set(crc, title);
      }
    }
  }

  // clrmamepro DATs contain nested game/rom parentheses. Count parentheses
  // while respecting quoted strings so each whole game block is parsed.
  const lines = source.split(/\r?\n/);
  let inGame = false;
  let depth = 0;
  let block = [];
  let quoted = false;
  for (const line of lines) {
    if (!inGame && /^\s*game\s*\(/i.test(line)) {
      inGame = true;
      depth = 0;
      block = [];
      quoted = false;
    }
    if (!inGame) continue;
    block.push(line);
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' && line[i - 1] !== "\\") quoted = !quoted;
      if (quoted) continue;
      if (char === "(") depth++;
      else if (char === ")") depth--;
    }
    if (depth <= 0) {
      const gameBlock = block.join("\n");
      const title = /^\s*name\s+"([^"]+)"/im.exec(gameBlock)?.[1]?.trim();
      if (title) {
        for (const match of gameBlock.matchAll(/\bcrc\s+([0-9a-f]{8})\b/gi)) {
          const crc = match[1].toLowerCase();
          if (!index.has(crc)) index.set(crc, title);
        }
      }
      inGame = false;
      block = [];
      depth = 0;
      quoted = false;
    }
  }
  return index;
}

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

async function crc32Blob(blob) {
  return crc32Bytes(new Uint8Array(await blob.arrayBuffer()));
}

export function getN64NormalizedCrc(bytes) {
  if (bytes.length < 4) return null;
  const magic = [bytes[0], bytes[1], bytes[2], bytes[3]];
  const normalized = bytes.slice();
  if (magic[0] === 0x37 && magic[1] === 0x80 && magic[2] === 0x40 && magic[3] === 0x12) {
    for (let i = 0; i + 1 < normalized.length; i += 2) {
      const temp = normalized[i]; normalized[i] = normalized[i + 1]; normalized[i + 1] = temp;
    }
    return crc32Bytes(normalized);
  }
  if (magic[0] === 0x40 && magic[1] === 0x12 && magic[2] === 0x37 && magic[3] === 0x80) {
    for (let i = 0; i + 3 < normalized.length; i += 4) {
      const a = normalized[i]; const b = normalized[i + 1];
      normalized[i] = normalized[i + 3]; normalized[i + 1] = normalized[i + 2];
      normalized[i + 2] = b; normalized[i + 3] = a;
    }
    return crc32Bytes(normalized);
  }
  return null;
}

async function getDatCrcIndex(system) {
  if (datIndexPromises.has(system)) return datIndexPromises.get(system);
  const task = getDatText(system).then(text => text ? parseDatCrcIndex(text) : new Map());
  datIndexPromises.set(system, task);
  try { return await task; }
  catch (error) { datIndexPromises.delete(system); throw error; }
}

async function findCanonicalTitle(game) {
  const system = game?.system;
  if (!SYSTEMS[system]?.dat || !(game?.blob instanceof Blob)) return null;
  // Avoid allocating very large disc images merely to try a CRC fallback.
  if (game.blob.size < 1024 || game.blob.size > 64 * 1024 * 1024) return null;

  const cacheKey = game.id || game.filename;
  let crcs = romCrcCache.get(cacheKey);
  if (!crcs) {
    crcs = [await crc32Blob(game.blob)];
    if (system === "NES" && game.blob.size > 16) {
      const header = new Uint8Array(await game.blob.slice(0, 16).arrayBuffer());
      if (header[0] === 0x4e && header[1] === 0x45 && header[2] === 0x53 && header[3] === 0x1a) {
        crcs.push(await crc32Blob(game.blob.slice(16)));
        if ((header[6] & 0x04) !== 0 && game.blob.size > 528) crcs.push(await crc32Blob(game.blob.slice(528)));
      }
    } else if (system === "N64") {
      const bytes = new Uint8Array(await game.blob.slice(0, 4).arrayBuffer());
      if (bytes[0] === 0x37 || bytes[0] === 0x40) {
        const fullBytes = new Uint8Array(await game.blob.arrayBuffer());
        const normalizedCrc = getN64NormalizedCrc(fullBytes);
        if (normalizedCrc) crcs.push(normalizedCrc);
      }
    }
    romCrcCache.set(cacheKey, crcs);
  }
  const index = await getDatCrcIndex(system);
  for (const crc of crcs) {
    const title = index.get(crc);
    if (title) return title;
  }
  return null;
}

export async function findLibretroBoxArt(game, excludedUrls = new Set()) {
  const config = SYSTEMS[game?.system];
  if (!config || !game?.filename) return null;
  const lookupKey = `${game.id || game.filename}:${game.size || game.blob?.size || 0}`;
  if (lookupPromises.has(lookupKey)) return lookupPromises.get(lookupKey);

  const lookup = (async () => {
    let found = await findImage(game.system, getNameCandidates(game), game, excludedUrls);
    if (found) return found;

    try {
      const canonicalTitle = await findCanonicalTitle(game);
      if (canonicalTitle) {
        const canonicalCandidates = [
          canonicalTitle,
          canonicalTitle.replace(/\s*\([^)]*\)\s*$/g, "").trim(),
          canonicalTitle.replace(/\s*\([^)]*\)/g, " ").replace(/\s+/g, " ").trim()
        ].map(safeThumbnailName).filter(Boolean);
        found = await findImage(game.system, [...new Set(canonicalCandidates)], game, excludedUrls);
        if (found) return found;
      }
    } catch (error) {
      console.debug("RETROWEB: ROM metadata artwork match unavailable:", error);
    }
    return null;
  })();

  lookupPromises.set(lookupKey, lookup);
  try { return await lookup; }
  finally { lookupPromises.delete(lookupKey); }
}
