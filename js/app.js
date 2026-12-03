import { getAllGameMetadata, getGameRecord, getGameCoverBlob, getAllCores, getAllSystemFiles, getGameSave, getGameSaves, putSave, putSystemFile, putGame, patchGame, putCore, deleteGame, deleteCore, clearAllData } from "./db.js?v=0.5.41";
import { computeLibraryWindow } from "./library-virtualizer.js?v=0.5.41";
import { NostalgistRunner } from "./nostalgist-runner.js?v=0.5.41";
import { EmulatorJSRunner } from "./emulatorjs-runner.js?v=0.5.41";
import { inferSystemFromFilename, coreSupportsSystem, coreDisplayName } from "./system-routing.js?v=0.5.41";
import { ONLINE_CORE_CATALOG, UNSUPPORTED_SYSTEM_CARDS, EMULATORJS_SYSTEMS, CORE_BUNDLE_VERSION, CORE_ARCHIVE_VERSION, downloadOnlineCore } from "./online-cores.js";
import { findLibretroBoxArt } from "./boxart.js?v=0.5.41";
import { expandArchiveFile, extractZipEntry, detectArchiveFormat, MAX_IMPORT_EXPANDED_BYTES } from "./zip-import.js?v=0.5.41";
import { cleanupSevenZipSessions } from "./sevenzip-import.js?v=0.5.41";
import { getSteamGridDbApiKey, saveSteamGridDbApiKey, clearSteamGridDbApiKey, isSteamGridDbKeyRemembered, testSteamGridDbApiKey, fetchSteamGridDbCover } from "./steamgriddb.js?v=0.5.41";
import {
  CONTROLLER_ACTIONS, ANALOG_STICK_ACTIONS, ANALOG_KEYBOARD_ACTIONS, ALL_KEYBOARD_ACTIONS, DEFAULT_CONTROLLER_SETTINGS, loadControllerSettings, saveControllerSettings,
  getConnectedGamepads, isControllerActionPressed, describeBinding, describeAxisBinding,
  DEFAULT_KEYBOARD_SETTINGS, loadKeyboardSettings, saveKeyboardSettings, describeKeyboardBinding, retroArchKeyFromCode
} from "./controller-map.js?v=0.5.41";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const SYSTEMS = {
  NES: { name: "Nintendo NES", short: "NES", color: "#b44d52", glyph: "N" },
  GB: { name: "Game Boy", short: "GB", color: "#608b73", glyph: "B" },
  GBC: { name: "Game Boy Color", short: "GBC", color: "#6655a1", glyph: "C" },
  GBA: { name: "Game Boy Advance", short: "GBA", color: "#7956a8", glyph: "A" },
  SNES: { name: "Super Nintendo", short: "SNES", color: "#7261a8", glyph: "S" },
  MD: { name: "Sega Mega Drive", short: "MEGA DRIVE", color: "#516f9b", glyph: "M" },
  A2600: { name: "Atari 2600", short: "ATARI 2600", color: "#a86d42", glyph: "A" },
  PCE: { name: "PC Engine", short: "PCE", color: "#9a4c79", glyph: "P" },
  NGP: { name: "Neo Geo Pocket", short: "NGP", color: "#397c91", glyph: "N" },
  NGC: { name: "Neo Geo Pocket Color", short: "NGPC", color: "#397c91", glyph: "N" },
  SMS: { name: "Sega Master System", short: "SMS", color: "#8c7b41", glyph: "S" },
  GG: { name: "Sega Game Gear", short: "GG", color: "#526a9c", glyph: "G" },
  PS1: { name: "Sony PlayStation", short: "PS1", color: "#4c6fa5", glyph: "P" },
  N64: { name: "Nintendo 64", short: "N64", color: "#4b936e", glyph: "64" },
  ARCADE: { name: "Arcade", short: "ARCADE", color: "#ad7549", glyph: "A" },
  LYNX: { name: "Atari Lynx", short: "LYNX", color: "#9a6a4e", glyph: "L" },
  VB: { name: "Nintendo Virtual Boy", short: "VIRTUAL BOY", color: "#b94d62", glyph: "V" },
  WSWAN: { name: "WonderSwan", short: "WONDERSWAN", color: "#637b9a", glyph: "W" },
  COLECO: { name: "ColecoVision", short: "COLECO", color: "#7c8a4d", glyph: "C" },
  SG1000: { name: "Sega SG-1000", short: "SG-1000", color: "#8c7b41", glyph: "S" },
  ODYSSEY2: { name: "Magnavox Odyssey²", short: "ODYSSEY²", color: "#8c7049", glyph: "O" },
  C64: { name: "Commodore 64", short: "C64", color: "#526b9a", glyph: "C" },
  "32X": { name: "Sega 32X", short: "32X", color: "#536b9a", glyph: "X" },
  DREAMCAST: { name: "Sega Dreamcast", short: "DREAMCAST", color: "#d7a64b", glyph: "DC" },
  DS: { name: "Nintendo DS", short: "DS", color: "#8b91a9", glyph: "DS" },
  "3DS": { name: "Nintendo 3DS", short: "3DS", color: "#c35d63", glyph: "3DS" },
  PSP: { name: "Sony PSP", short: "PSP", color: "#5a78a6", glyph: "PSP" },
  SATURN: { name: "Sega Saturn", short: "SATURN", color: "#777b9f", glyph: "SS" },
  SEGACD: { name: "Sega CD / Mega-CD", short: "SEGA CD", color: "#637b9e", glyph: "CD" },
  "3DO": { name: "Panasonic 3DO", short: "3DO", color: "#b47a46", glyph: "3DO" },
  A5200: { name: "Atari 5200", short: "ATARI 5200", color: "#a86d42", glyph: "52" },
  A7800: { name: "Atari 7800", short: "ATARI 7800", color: "#a86d42", glyph: "78" },
  JAGUAR: { name: "Atari Jaguar", short: "JAGUAR", color: "#98724c", glyph: "J" },
  AMIGA: { name: "Commodore Amiga", short: "AMIGA", color: "#596d9b", glyph: "A" },
  C128: { name: "Commodore 128", short: "C128", color: "#526b9a", glyph: "128" },
  PET: { name: "Commodore PET", short: "PET", color: "#526b9a", glyph: "PET" },
  PLUS4: { name: "Commodore Plus/4", short: "PLUS/4", color: "#526b9a", glyph: "+4" },
  VIC20: { name: "Commodore VIC-20", short: "VIC-20", color: "#526b9a", glyph: "V" },
  PCFX: { name: "NEC PC-FX", short: "PC-FX", color: "#9b6688", glyph: "FX" },
  DOS: { name: "MS-DOS", short: "DOS", color: "#8b8b65", glyph: "DOS" },
  CDI: { name: "Philips CD-i", short: "CD-i", color: "#8b7770", glyph: "CD" },
  INTV: { name: "Intellivision", short: "INTV", color: "#927c50", glyph: "I" },
  CUSTOM: { name: "Custom system", short: "CUSTOM", color: "#646e7b", glyph: "?" },
  UNKNOWN: { name: "Unassigned system", short: "UNKNOWN", color: "#646e7b", glyph: "?" }
};
const EXTENSIONS = {
  nes:"NES", fds:"NES", gb:"GB", gbc:"GBC", gba:"GBA", sfc:"SNES", smc:"SNES",
  a26:"A2600", pce:"PCE", ngp:"NGP", ngc:"NGC", sms:"SMS", gg:"GG", md:"MD", gen:"MD",
  cso:"PSP", psp:"PSP", sat:"SATURN", ccd:"SATURN", a52:"A5200", a78:"A7800",
  j64:"JAGUAR", jag:"JAGUAR", adf:"AMIGA", adz:"AMIGA", dms:"AMIGA", ipf:"AMIGA",
  d71:"C128", d81:"C128", p00:"C64", vic:"VIC20", "20":"VIC20",
  iso3do:"3DO", fx:"PCFX", pcfx:"PCFX", int:"INTV", exe:"DOS", com:"DOS", bat:"DOS", dsk:"DOS", img:"DOS",
  sgx:"PCE", z64:"N64", n64:"N64", v64:"N64", ndd:"N64", zip:"ARCADE", lnx:"LYNX", lyx:"LYNX", vb:"VB",
  cdi:"DREAMCAST", gdi:"DREAMCAST", elf:"DREAMCAST", lst:"DREAMCAST",
  nds:"DS", dsi:"DS", ids:"DS",
  "3ds":"3DS", cci:"3DS", cxi:"3DS", app:"3DS", "3dsx":"3DS",
  ws:"WSWAN", wsc:"WSWAN", col:"COLECO", sg:"SG1000", sc:"SG1000", o2:"ODYSSEY2",
  d64:"C64", g64:"C64", t64:"C64", tap:"C64", prg:"C64", crt:"C64", "32x":"32X"
};
const CORE_HINTS = {
  NES:"FCEUmm", GB:"Gambatte", GBC:"Gambatte", GBA:"mGBA", SNES:"Snes9x", MD:"Genesis Plus GX",
  A2600:"Ardens", A5200:"Atari 5200 · EmulatorJS", A7800:"ProSystem · EmulatorJS", JAGUAR:"Virtual Jaguar · EmulatorJS",
  PCE:"Geargrafx / Mednafen PCE · EmulatorJS", PCFX:"Mednafen PC-FX · EmulatorJS", NGP:"Beetle Neo Geo Pocket / EmulatorJS", NGC:"Beetle Neo Geo Pocket / EmulatorJS",
  SMS:"Genesis Plus GX", GG:"Genesis Plus GX", PS1:"PCSX-ReARMed / EmulatorJS", N64:"Mupen64Plus-Next / EmulatorJS",
  ARCADE:"FinalBurn Neo / EmulatorJS", LYNX:"Beetle Lynx / EmulatorJS", VB:"Beetle VB", WSWAN:"Beetle WonderSwan / EmulatorJS",
  PSP:"PPSSPP · EmulatorJS (threaded)", SATURN:"Yabause · EmulatorJS", SEGACD:"Genesis Plus GX · EmulatorJS", "3DO":"Opera · EmulatorJS",
  AMIGA:"PUAE · EmulatorJS", C128:"VICE · EmulatorJS", PET:"VICE · EmulatorJS", PLUS4:"VICE · EmulatorJS", VIC20:"VICE · EmulatorJS",
  C64:"VICE x64sc / EmulatorJS", "32X":"PicoDrive / EmulatorJS", DREAMCAST:"Flycast WASM (experimental)", DS:"melonDS · WebRetro / EmulatorJS", "3DS":"Azahar · EmulatorJS (experimental)",
  COLECO:"Gearcoleco / EmulatorJS", SG1000:"Gearsystem", ODYSSEY2:"O2EM", DOS:"DOSBox Pure · EmulatorJS (threaded)"
};
const state = {
  games: [], cores: [], systemFiles: [], activeFilter: "all", selectedGame: null, pendingCoreFile: null, importBatch: null,
  installingCore: null, view: "library", layout: "grid", runner: null, muted: false,
  controllerSettings: loadControllerSettings(), remappingAction: null, remappingAnalogAction: null,
  keyboardSettings: loadKeyboardSettings(), remappingKeyboardAction: null,
  displaySettings: loadDisplaySettings(),
  controllerFrame: 0, sentControllerActions: new Set(), lastControllerRunner: null,
  lastPauseCombo: false, controllerPollFrame: 0, playerReady: false,
  sentKeyboardActions: new Set(),
  currentGame: null, currentCore: null, saveAutosaveTimer: 0, sramSaveInFlight: false, sramSavePromise: null, stateSavePromise: null,
  currentSramType: "srm", lastSramSavedAt: 0, importingStateSlot: null,
  pendingImportedSramGameId: null, stateSaveInFlight: false, pauseTransitionInProgress: false, closingPlayer: false
};
const coverObjectUrls = new Map();
const MAX_CACHED_COVER_OBJECT_URLS = 120;
const artLookupInProgress = new Set();
const failedArtUrls = new Map();
let libraryFilteredGames = [];
const libraryGamesById = new Map();
let libraryWindowKey = "";
let libraryVirtualFrame = 0;
let libraryFilterFrame = 0;
let libraryArtworkObserver = null;
let libraryArtworkQueue = [];
const libraryArtworkQueuedIds = new Set();
const libraryArtworkActiveIds = new Set();
let libraryArtworkWorkers = 0;
const LIBRARY_ARTWORK_WORKERS = 3;
const LIBRARY_OVERSCAN_ROWS = 2;
const libraryRowMetrics = { grid: 0, list: 0 };
let displayCanvasObserver = null;
let playerFrameObserver = null;
let wasPlayerFullscreen = false;
let closePlayerTask = null;
const PLAYER_CLOSE_SAVE_TIMEOUT_MS = 2200;
const PLAYER_CLOSE_STOP_TIMEOUT_MS = 1800;

function id() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function formatSize(bytes) { if (!bytes) return "0 B"; const units = ["B", "KB", "MB", "GB"]; const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 3); return `${(bytes / (1024 ** index)).toFixed(index ? 1 : 0)} ${units[index]}`; }
function safeText(value) { return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char])); }
function systemInfo(key) { return SYSTEMS[key] || SYSTEMS.UNKNOWN; }
function titleFromFilename(name) { return name.replace(/\.[^.]+$/, "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim() || name; }
function toast(message, type = "success") {
  const el = document.createElement("div"); el.className = `toast ${type === "error" ? "error" : ""}`; el.textContent = message;
  $("#toastRegion").append(el); setTimeout(() => el.remove(), 3600);
}
function loadDisplaySettings() {
  const defaults = { scale: 1, smoothing: false, windowMode: "fit", width: 1180, height: 900 };
  try {
    const saved = JSON.parse(localStorage.getItem("retroweb-display-settings") || "null");
    if (!saved || typeof saved !== "object") return defaults;
    const scale = Number(saved.scale);
    const width = Number(saved.width);
    const height = Number(saved.height);
    return {
      scale: [1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4].includes(scale) ? scale : defaults.scale,
      smoothing: saved.smoothing === true,
      windowMode: saved.windowMode === "custom" ? "custom" : "fit",
      width: Number.isFinite(width) ? Math.min(2400, Math.max(480, Math.round(width))) : defaults.width,
      height: Number.isFinite(height) ? Math.min(1600, Math.max(360, Math.round(height))) : defaults.height
    };
  } catch (error) {
    console.warn("RETROWEB: display settings could not be read", error);
    return defaults;
  }
}
function saveDisplaySettings() {
  try { localStorage.setItem("retroweb-display-settings", JSON.stringify(state.displaySettings)); }
  catch (error) { console.warn("RETROWEB: display settings could not be saved", error); }
}
function applyPlayerWindowSize() {
  const playerWindow = $(".player-window");
  if (!playerWindow) return;
  if (document.fullscreenElement === playerWindow) {
    playerWindow.style.removeProperty("width");
    playerWindow.style.removeProperty("height");
    return;
  }
  if (state.displaySettings.windowMode !== "custom") {
    playerWindow.style.removeProperty("width");
    playerWindow.style.removeProperty("height");
    return;
  }
  const availableWidth = Math.max(280, window.innerWidth - 32);
  const availableHeight = Math.max(280, window.innerHeight - 32);
  const requestedWidth = Math.min(2400, Math.max(480, Number(state.displaySettings.width) || 1180));
  const requestedHeight = Math.min(1600, Math.max(360, Number(state.displaySettings.height) || 900));
  playerWindow.style.width = `${Math.min(requestedWidth, availableWidth)}px`;
  playerWindow.style.height = `${Math.min(requestedHeight, availableHeight)}px`;
}
function applyDisplayScaling() {
  const screenFrame = $(".screen-frame");
  const playerWindow = $(".player-window");
  if (!screenFrame || !playerWindow) return;
  const canvas = [...screenFrame.querySelectorAll("canvas")].find(item => !item.classList.contains("hidden"));
  if (!canvas) return;

  const sourceWidth = Math.max(1, canvas.width || 640);
  const sourceHeight = Math.max(1, canvas.height || 480);
  const availableWidth = Math.max(1, screenFrame.clientWidth - 2);
  const availableHeight = Math.max(1, screenFrame.clientHeight - 2);
  const isFullscreen = document.fullscreenElement === playerWindow || playerWindow.matches(":fullscreen");
  // Fullscreen always fits the complete image to the measured video frame.
  // The user's saved zoom is only applied again after leaving fullscreen.
  const multiplier = isFullscreen ? 1 : (state.displaySettings.scale || 1);
  const fitScale = Math.min(availableWidth / sourceWidth, availableHeight / sourceHeight);
  const outputWidth = Math.max(1, Math.round(sourceWidth * fitScale * multiplier));
  const outputHeight = Math.max(1, Math.round(sourceHeight * fitScale * multiplier));
  const info = $("#displayCanvasInfo");

  canvas.style.imageRendering = state.displaySettings.smoothing ? "auto" : "pixelated";
  canvas.style.display = "block";
  canvas.style.width = `${outputWidth}px`;
  canvas.style.height = `${outputHeight}px`;
  canvas.style.maxWidth = "none";
  canvas.style.maxHeight = "none";
  canvas.style.objectFit = "fill";
  screenFrame.style.display = "grid";
  screenFrame.style.placeItems = "center";
  screenFrame.style.overflow = isFullscreen || multiplier === 1 ? "hidden" : "auto";

  if (info) {
    if (isFullscreen) {
      info.textContent = `Video output: ${sourceWidth} × ${sourceHeight} · Fullscreen fit: ${outputWidth} × ${outputHeight}`;
    } else if (multiplier === 1) {
      info.textContent = `Video output: ${sourceWidth} × ${sourceHeight} · Fit to window: ${outputWidth} × ${outputHeight}`;
    } else {
      info.textContent = `Video output: ${sourceWidth} × ${sourceHeight} · Display: ${outputWidth} × ${outputHeight} · ${Math.round(multiplier * 100)}%`;
    }
  }
}

function watchDisplayCanvas(canvas) {
  displayCanvasObserver?.disconnect();
  if (!canvas) return;
  displayCanvasObserver = new MutationObserver(() => requestAnimationFrame(applyDisplayScaling));
  displayCanvasObserver.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
  requestAnimationFrame(applyDisplayScaling);
}
function syncDisplaySettingsControls() {
  $("#displayScaleSelect").value = String(state.displaySettings.scale);
  $("#displaySmoothing").checked = state.displaySettings.smoothing;
  $("#windowWidthInput").value = state.displaySettings.width;
  $("#windowHeightInput").value = state.displaySettings.height;
  $("#windowSizePreset").value = state.displaySettings.windowMode === "custom" ? "custom" : "fit";
  applyPlayerWindowSize();
  requestAnimationFrame(applyDisplayScaling);
}
function closeDisplaySettings() {
  $("#displaySettingsPanel")?.classList.add("hidden");
  $("#displaySettingsButton")?.setAttribute("aria-expanded", "false");
}
function openDisplaySettings() {
  if (document.fullscreenElement === $(".player-window")) {
    toast("Exit browser fullscreen to edit the display window.");
    return;
  }
  $("#displaySettingsPanel").classList.remove("hidden");
  $("#displaySettingsButton").setAttribute("aria-expanded", "true");
}
function applyManualWindowSize() {
  const width = Number($("#windowWidthInput").value);
  const height = Number($("#windowHeightInput").value);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 480 || height < 360) {
    $("#displaySettingsStatus").textContent = "Enter a width of at least 480 px and a height of at least 360 px.";
    return;
  }
  state.displaySettings.width = Math.min(2400, Math.round(width));
  state.displaySettings.height = Math.min(1600, Math.round(height));
  state.displaySettings.windowMode = "custom";
  $("#windowWidthInput").value = state.displaySettings.width;
  $("#windowHeightInput").value = state.displaySettings.height;
  saveDisplaySettings();
  applyPlayerWindowSize();
  requestAnimationFrame(applyDisplayScaling);
  const capped = state.displaySettings.width > window.innerWidth - 32 || state.displaySettings.height > window.innerHeight - 32;
  $("#displaySettingsStatus").textContent = capped
    ? "Saved. The player is temporarily limited to your available browser space."
    : `Player window set to ${state.displaySettings.width} × ${state.displaySettings.height} px.`;
}
function fitPlayerWindowToScreen() {
  state.displaySettings.windowMode = "fit";
  saveDisplaySettings();
  applyPlayerWindowSize();
  $("#windowSizePreset").value = "fit";
  $("#displaySettingsStatus").textContent = "Player window is fitted to the available browser space.";
  requestAnimationFrame(applyDisplayScaling);
}
function showModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  if (id === "playerModal") document.body.classList.add("player-open");
}
function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  if (id === "playerModal") document.body.classList.remove("player-open");
}
function openView(view) {
  state.view = view;
  if (view !== "library") {
    libraryArtworkObserver?.disconnect();
    libraryArtworkObserver = null;
    pruneLibraryArtworkQueue(new Set());
  }
  $$(".view").forEach(el => el.classList.toggle("active", el.id === `${view}View`));
  $$(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  $("#breadcrumbCurrent").textContent = view.toUpperCase();
  if (view === "library") renderLibrary();
  if (view === "cores") renderCores();
  if (view === "install") renderOnlineCores();
  if (view === "controllers") renderControllers();
  if (view !== "controllers" && state.remappingKeyboardAction) cancelKeyboardRemap();
}

async function refreshData() {
  const [games, cores, systemFiles] = await Promise.all([getAllGameMetadata(), getAllCores(), getAllSystemFiles()]);
  state.games = games.sort((a,b) => a.title.localeCompare(b.title));
  libraryGamesById.clear();
  for (const game of state.games) libraryGamesById.set(game.id, game);
  state.cores = cores.sort((a,b) => a.system.localeCompare(b.system));
  state.systemFiles = systemFiles;
  renderAll();
  syncSteamGridDbSettingsUI();
  syncEmulatorJSBiosStatus();
}

function renderAll() { renderLibrary(); renderCores(); renderOnlineCores(); renderStats(); }
function renderStats() {
  const systems = new Set(state.games.map(game => game.system).filter(system => system !== "UNKNOWN"));
  $("#statGames").textContent = state.games.length;
  $("#statCores").textContent = state.cores.length;
  $("#statSystems").textContent = systems.size;
  $("#allGameCount").textContent = state.games.length;
  $("#platformCount").textContent = String(systems.size).padStart(2,"0");
  $("#libraryCountLabel").textContent = `(${state.games.length})`;
  $("#coreCountLabel").textContent = `(${state.cores.length})`;
  const counts = {};
  state.games.forEach(game => counts[game.system] = (counts[game.system] || 0) + 1);
  $$(".platform-filter[data-system]").forEach(button => {
    const system = button.dataset.system;
    const count = counts[system] || 0;
    const existing = button.querySelector(".platform-total");
    if (existing) existing.textContent = count;
    else if (count) { const badge = document.createElement("span"); badge.className = "platform-total"; badge.textContent = count; button.append(badge); }
    else button.querySelector(".platform-total")?.remove();
  });
}

function gameCoverStyle(game) {
  const info = systemInfo(game.system);
  const color = info.color;
  return `background: radial-gradient(circle at 70% 25%, ${color}aa, transparent 35%), linear-gradient(145deg, ${color}, #101a22 88%);`;
}

function rememberCoverBlob(gameId, blob) {
  if (!(blob instanceof Blob)) return "";
  const cached = coverObjectUrls.get(gameId);
  if (cached?.blob === blob) {
    // Refresh LRU position without regenerating the object URL.
    coverObjectUrls.delete(gameId);
    coverObjectUrls.set(gameId, cached);
    return cached.url;
  }
  if (cached?.url) URL.revokeObjectURL(cached.url);
  const entry = { blob, url: URL.createObjectURL(blob) };
  coverObjectUrls.delete(gameId);
  coverObjectUrls.set(gameId, entry);
  while (coverObjectUrls.size > MAX_CACHED_COVER_OBJECT_URLS) {
    const oldestId = coverObjectUrls.keys().next().value;
    const oldest = coverObjectUrls.get(oldestId);
    if (oldest?.url) URL.revokeObjectURL(oldest.url);
    coverObjectUrls.delete(oldestId);
  }
  return entry.url;
}

function gameCoverSource(game) {
  const cached = coverObjectUrls.get(game.id);
  if (cached?.url) {
    coverObjectUrls.delete(game.id);
    coverObjectUrls.set(game.id, cached);
    return cached.url;
  }
  if (game.coverBlob instanceof Blob) return rememberCoverBlob(game.id, game.coverBlob);
  return game.coverUrl || "";
}

function coverImageMarkup(game, className) {
  const src = gameCoverSource(game);
  return src ? `<img class="${className}" data-game-id="${safeText(game.id)}" crossorigin="anonymous" src="${safeText(src)}" alt="${safeText(game.title)} box art" loading="lazy" decoding="async" fetchpriority="low" draggable="false">` : "";
}

function updateMountedGameArtwork(game) {
  const src = gameCoverSource(game);
  const cards = [...document.querySelectorAll("#gameGrid [data-game-id], #gameList [data-game-id]")]
    .filter(element => element.dataset.gameId === game.id);
  for (const card of cards) {
    const cover = card.querySelector(".game-cover, .list-cover");
    if (!cover) continue;
    let image = cover.querySelector("img.game-cover-image, img.list-cover-image");
    if (!src) {
      image?.remove();
      cover.classList.remove("has-cover");
      continue;
    }
    if (!image) {
      image = document.createElement("img");
      image.className = cover.classList.contains("game-cover") ? "game-cover-image" : "list-cover-image";
      image.crossOrigin = "anonymous";
      image.loading = "lazy";
      image.decoding = "async";
      image.fetchPriority = "low";
      image.draggable = false;
      image.alt = `${game.title} box art`;
      image.dataset.gameId = game.id;
      cover.prepend(image);
    }
    image.src = src;
    cover.classList.add("has-cover");
    bindCoverImageFallbacks(card);
  }
}

function gameCard(game) {
  const info = systemInfo(game.system);
  const cover = Boolean(game.hasCover || game.coverBlob || game.coverUrl || coverObjectUrls.has(game.id));
  return `<article class="game-card" data-game-id="${safeText(game.id)}" tabindex="0" role="button" aria-label="Open ${safeText(game.title)}">
    <div class="game-cover ${cover ? "has-cover" : ""}" style="${gameCoverStyle(game)}">${coverImageMarkup(game, "game-cover-image")}<span class="cover-tag">${safeText(info.short)}</span><div class="cover-glyph">${safeText(info.glyph)}</div><span class="cover-size">${safeText(formatSize(game.size))}</span></div>
    <div class="game-card-info"><div style="min-width:0"><div class="game-card-title">${safeText(game.title)}</div><div class="game-card-system">${safeText(info.name.toUpperCase())}</div></div><span class="game-card-arrow">↗</span></div>
  </article>`;
}

function renderLibrary(resetScroll = false) {
  if (resetScroll) {
    const heading = $(".library-heading");
    if (heading) window.scrollTo({ top: Math.max(0, heading.getBoundingClientRect().top + window.scrollY - 18), behavior: "auto" });
  }
  const query = $("#gameSearch").value.trim().toLowerCase();
  libraryFilteredGames = state.games.filter(game =>
    (state.activeFilter === "all" || game.system === state.activeFilter) &&
    (!query || game.title.toLowerCase().includes(query) || game.filename.toLowerCase().includes(query))
  );
  $("#emptyState").classList.toggle("hidden", state.games.length > 0);
  $("#gameGrid").classList.toggle("hidden", state.layout !== "grid" || !libraryFilteredGames.length);
  $("#gameList").classList.toggle("hidden", state.layout !== "list" || !libraryFilteredGames.length);
  libraryWindowKey = "";

  if (!libraryFilteredGames.length) {
    libraryArtworkObserver?.disconnect();
    libraryArtworkObserver = null;
    pruneLibraryArtworkQueue(new Set());
    $("#gameGrid").innerHTML = state.games.length
      ? `<div class="empty-filter"><strong>No games found.</strong><p>Try a different search or platform filter.</p></div>`
      : "";
    $("#gameList").innerHTML = "";
    if (state.games.length) $("#gameGrid").classList.remove("hidden");
  } else {
    renderLibraryWindow(true);
  }
  $$(".platform-filter").forEach(button => button.classList.toggle("active", button.dataset.system === state.activeFilter));
}

function visibleGridColumns(container) {
  const template = getComputedStyle(container).gridTemplateColumns.trim();
  return Math.max(1, template ? template.split(/\s+/).length : 1);
}

function virtualSpacer(height, isGrid) {
  if (!(height > 0)) return "";
  return `<div class="library-virtual-spacer${isGrid ? " grid-virtual-spacer" : " list-virtual-spacer"}" style="height:${Math.ceil(height)}px" aria-hidden="true"></div>`;
}

function pruneLibraryArtworkQueue(mountedIds) {
  if (!libraryArtworkQueue.length) return;
  libraryArtworkQueue = libraryArtworkQueue.filter(gameId => mountedIds.has(gameId));
  const stillQueued = new Set(libraryArtworkQueue);
  for (const gameId of libraryArtworkQueuedIds) {
    if (!stillQueued.has(gameId) && !libraryArtworkActiveIds.has(gameId)) libraryArtworkQueuedIds.delete(gameId);
  }
}

function renderLibraryWindow(force = false) {
  if (state.view !== "library" || !libraryFilteredGames.length) return;
  const isGrid = state.layout === "grid";
  const container = isGrid ? $("#gameGrid") : $("#gameList");
  if (!container || container.classList.contains("hidden")) return;

  const rect = container.getBoundingClientRect();
  const scrollOffset = Math.max(0, -rect.top);
  const viewportSize = Math.max(1, window.innerHeight || 700);
  const style = getComputedStyle(container);
  const columns = isGrid ? visibleGridColumns(container) : 1;
  const gap = isGrid ? (parseFloat(style.rowGap) || 0) : 0;
  let itemHeight = libraryRowMetrics[isGrid ? "grid" : "list"] || (isGrid ? 205 : 52);
  const windowInfo = computeLibraryWindow({
    totalItems: libraryFilteredGames.length,
    scrollOffset,
    viewportSize,
    itemHeight,
    columns,
    gap,
    overscanRows: LIBRARY_OVERSCAN_ROWS
  });
  const key = `${state.layout}:${libraryFilteredGames.length}:${windowInfo.startIndex}:${windowInfo.endIndex}:${columns}:${itemHeight.toFixed(2)}:${Math.round(container.clientWidth)}`;
  if (!force && key === libraryWindowKey) return;
  libraryWindowKey = key;

  const visibleGames = libraryFilteredGames.slice(windowInfo.startIndex, windowInfo.endIndex);
  pruneLibraryArtworkQueue(new Set(visibleGames.map(game => game.id)));
  // The window is replaced on scroll. Disconnect the previous observer so it
  // cannot retain thousands of detached card nodes after long browsing sessions.
  libraryArtworkObserver?.disconnect();
  libraryArtworkObserver = null;
  const cardsMarkup = isGrid
    ? visibleGames.map(gameCard).join("")
    : visibleGames.map(game => {
        const info = systemInfo(game.system);
        const cover = Boolean(game.hasCover || game.coverBlob || game.coverUrl || coverObjectUrls.has(game.id));
        return `<div class="game-list-row" data-game-id="${safeText(game.id)}" tabindex="0" role="button"><div class="list-cover ${cover ? "has-cover" : ""}" style="${gameCoverStyle(game)}">${coverImageMarkup(game, "list-cover-image")}<span>${safeText(info.glyph)}</span></div><div><div class="list-name">${safeText(game.title)}</div><div class="list-system">${safeText(info.name.toUpperCase())}</div></div><div class="list-size">${safeText(formatSize(game.size))}</div><span class="game-card-arrow">↗</span></div>`;
      }).join("");

  if (isGrid) {
    container.innerHTML = `${virtualSpacer(windowInfo.topSpacer, true)}${cardsMarkup}${virtualSpacer(windowInfo.bottomSpacer, true)}`;
  } else {
    container.innerHTML = `${virtualSpacer(windowInfo.topSpacer, false)}${cardsMarkup}${virtualSpacer(windowInfo.bottomSpacer, false)}`;
  }
  bindCoverImageFallbacks(container);
  observeVisibleArtwork(container);

  // Measure one real item once so spacer math matches the responsive layout.
  const firstItem = container.querySelector(isGrid ? ".game-card" : ".game-list-row");
  if (firstItem) {
    const measured = firstItem.getBoundingClientRect().height;
    if (measured > 0 && Math.abs(measured - itemHeight) > 1) {
      libraryRowMetrics[isGrid ? "grid" : "list"] = measured;
      libraryWindowKey = "";
      requestAnimationFrame(() => renderLibraryWindow(true));
    }
  }
}

function scheduleLibraryVirtualRender() {
  if (libraryVirtualFrame) return;
  libraryVirtualFrame = requestAnimationFrame(() => {
    libraryVirtualFrame = 0;
    renderLibraryWindow(false);
  });
}

function scheduleLibraryFilterRender() {
  if (libraryFilterFrame) return;
  libraryFilterFrame = requestAnimationFrame(() => {
    libraryFilterFrame = 0;
    renderLibrary(true);
  });
}

function observeVisibleArtwork(container) {
  const items = container.querySelectorAll(".game-card[data-game-id], .game-list-row[data-game-id]");
  if (!("IntersectionObserver" in window)) {
    const viewportItems = [...items].filter(item => {
      const rect = item.getBoundingClientRect();
      return rect.bottom >= 0 && rect.top <= window.innerHeight;
    });
    viewportItems.forEach(item => {
      const game = libraryGamesById.get(item.dataset.gameId);
      if (game) enqueueVisibleArtwork(game);
    });
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const game = libraryGamesById.get(entry.target.dataset.gameId);
      if (game) enqueueVisibleArtwork(game);
    }
  }, { root: null, rootMargin: "80px 0px", threshold: 0.01 });
  libraryArtworkObserver = observer;
  items.forEach(item => observer.observe(item));
}

function enqueueVisibleArtwork(game) {
  if (!game || libraryArtworkQueuedIds.has(game.id)) return;
  const cached = coverObjectUrls.has(game.id);
  if (cached || (game.coverUrl && !game.hasCoverBlob) || (!game.hasCover && !game.coverBlob && game.coverUrl)) return;
  libraryArtworkQueuedIds.add(game.id);
  libraryArtworkQueue.push(game.id);
  drainVisibleArtworkQueue();
}

function drainVisibleArtworkQueue() {
  while (libraryArtworkWorkers < LIBRARY_ARTWORK_WORKERS && libraryArtworkQueue.length) {
    const gameId = libraryArtworkQueue.shift();
    libraryArtworkActiveIds.add(gameId);
    libraryArtworkWorkers++;
    (async () => {
      try {
        const game = libraryGamesById.get(gameId);
        if (!game || state.view !== "library") return;
        // A queued card may have left the virtual window before a worker became
        // available. Do not start disk reads or network artwork fetches for it.
        const mounted = [...document.querySelectorAll("#gameGrid [data-game-id], #gameList [data-game-id]")]
          .find(element => element.dataset.gameId === gameId);
        if (!mounted) return;
        const bounds = mounted.getBoundingClientRect();
        if (bounds.bottom < -80 || bounds.top > window.innerHeight + 80) return;
        if (game.hasCoverBlob && !coverObjectUrls.has(game.id)) {
          const blob = await getGameCoverBlob(game.id);
          if (blob) {
            rememberCoverBlob(game.id, blob);
            updateMountedGameArtwork(game);
          } else {
            // A stale legacy cover marker must not block a fresh lookup.
            game.hasCover = false;
            game.hasCoverBlob = false;
            updateMountedGameArtwork(game);
            await lookupGameBoxArt(game);
          }
        } else if (!game.hasCover && !game.coverUrl) {
          await lookupGameBoxArt(game);
        }
      } catch (error) {
        console.debug("RETROWEB: visible artwork load skipped:", error);
      } finally {
        libraryArtworkQueuedIds.delete(gameId);
        libraryArtworkActiveIds.delete(gameId);
        libraryArtworkWorkers--;
        drainVisibleArtworkQueue();
      }
    })();
  }
}

function bindCoverImageFallbacks(root = document) {
  root.querySelectorAll(".game-cover-image, .list-cover-image, .game-modal-cover-image").forEach(image => {
    if (image.dataset.errorBound === "true") return;
    image.dataset.errorBound = "true";
    image.addEventListener("error", () => { void recoverFailedCover(image); }, { once: true });
  });
}

async function recoverFailedCover(image) {
  const gameId = image.dataset.gameId || image.closest("[data-game-id]")?.dataset.gameId || state.selectedGame?.id;
  const failedUrl = image.currentSrc || image.src;
  image.remove();
  image.closest(".has-cover")?.classList.remove("has-cover");
  const game = libraryGamesById.get(gameId);
  if (!game) return;

  const cachedObjectUrl = coverObjectUrls.get(game.id);
  const isAutomaticCover = String(game.coverSource || "").startsWith("Libretro thumbnails") || String(game.coverSource || "").startsWith("SteamGridDB");
  const isLibretroCover = Boolean(game.coverUrl || ((game.hasCoverBlob || cachedObjectUrl) && isAutomaticCover));
  if (!isLibretroCover) return;

  let excluded = failedArtUrls.get(game.id);
  if (!excluded) failedArtUrls.set(game.id, excluded = new Set());
  if (failedUrl) excluded.add(failedUrl);
  if (game.coverOriginalUrl) excluded.add(game.coverOriginalUrl);
  if (cachedObjectUrl?.url === failedUrl) {
    URL.revokeObjectURL(cachedObjectUrl.url);
    coverObjectUrls.delete(game.id);
  }

  game.hasCover = false;
  game.hasCoverBlob = false;
  game.coverUrl = null;
  game.coverSource = null;
  game.coverOriginalUrl = null;
  try {
    await patchGame(game.id, { coverBlob: null, coverUrl: null, coverSource: null, coverOriginalUrl: null });
    updateMountedGameArtwork(game);
    if (state.selectedGame?.id === game.id && $("#gameModal").classList.contains("open")) {
      state.selectedGame.coverBlob = null;
      state.selectedGame.coverUrl = null;
      state.selectedGame.coverSource = null;
      state.selectedGame.coverOriginalUrl = null;
      renderGameModalCover(state.selectedGame);
    }
    // Retry through the remaining thumbnail mirrors instead of leaving a
    // broken cached URL in IndexedDB forever.
    await lookupGameBoxArt(game, excluded);
  } catch (error) {
    console.debug("RETROWEB: failed cover could not be reset:", error);
  }
}

function renderGameModalCover(game) {
  const element = $("#gameModalCover");
  const info = systemInfo(game.system);
  const src = gameCoverSource(game);
  element.style.cssText = gameCoverStyle(game);
  element.classList.toggle("has-cover", Boolean(src));
  let image = element.querySelector(".game-modal-cover-image");
  if (src) {
    if (!image) {
      image = document.createElement("img");
      image.className = "game-modal-cover-image";
      image.alt = `${game.title} box art`;
      image.dataset.gameId = game.id;
      element.prepend(image);
    }
    image.dataset.gameId = game.id;
    image.crossOrigin = "anonymous";
    image.src = src;
    bindCoverImageFallbacks(element);
  } else if (image) image.remove();
  element.querySelector(".cover-glyph").textContent = info.glyph;
  const editButton = element.querySelector(".cover-edit-button");
  if (editButton) editButton.textContent = src ? "✎ Change art" : "＋ Add art";
}

async function lookupGameBoxArt(game, excludedUrls = failedArtUrls.get(game?.id) || new Set()) {
  if (!game || artLookupInProgress.has(game.id)) return;
  const apiKey = getSteamGridDbApiKey();
  const isCustomCover = game.coverSource === "Custom artwork";
  if (isCustomCover || game.hasCover || game.coverBlob || game.coverUrl || coverObjectUrls.has(game.id)) return;

  artLookupInProgress.add(game.id);
  try {
    const latest = libraryGamesById.get(game.id) || game;

    // Libretro thumbnails are the primary source for every system. If a
    // thumbnail is found but cannot be fetched/cached, try SteamGridDB before
    // leaving the remote Libretro URL as a last-resort display option.
    let libretroUrl = null;
    let cachedLibretroBlob = null;
    try {
      libretroUrl = await findLibretroBoxArt(latest, excludedUrls);
      if (libretroUrl) {
        const response = await fetch(libretroUrl, { mode: "cors", credentials: "omit", cache: "force-cache" });
        const contentType = response.headers.get("content-type") || "";
        if (response.ok && contentType.toLowerCase().startsWith("image/")) {
          const candidate = await response.blob();
          if (candidate.size > 0 && candidate.size <= 8 * 1024 * 1024) cachedLibretroBlob = candidate;
        }
      }
    } catch (libretroError) {
      console.debug("RETROWEB: Libretro artwork could not be cached; trying SteamGridDB fallback:", libretroError);
    }

    // Another lookup or manual edit may have completed while a request ran.
    if (latest.coverSource === "Custom artwork" || latest.hasCover || latest.coverBlob || latest.coverUrl || coverObjectUrls.has(latest.id)) return;

    if (cachedLibretroBlob && libretroUrl) {
      latest.coverOriginalUrl = libretroUrl;
      latest.coverUrl = null;
      latest.coverSource = "Libretro thumbnails · cached locally";
      latest.hasCover = true;
      latest.hasCoverBlob = true;
      await patchGame(latest.id, { coverOriginalUrl: libretroUrl, coverBlob: cachedLibretroBlob, coverUrl: null, coverSource: latest.coverSource });
      rememberCoverBlob(latest.id, cachedLibretroBlob);
      failedArtUrls.delete(latest.id);
      // `latest` is the same metadata object referenced by state.games; keep the
      // direct lookup map synchronized without scanning the full library.
      libraryGamesById.set(latest.id, latest);
      updateMountedGameArtwork(latest);
      if (state.selectedGame?.id === latest.id && $("#gameModal").classList.contains("open")) renderGameModalCover(latest);
      return;
    }

    // SteamGridDB is a cross-system fallback when Libretro has no image or its
    // image could not be fetched. The API key is sent only to the local helper.
    if (apiKey) {
      try {
        const result = await fetchSteamGridDbCover(latest, apiKey);
        if (result?.blob) {
          if (latest.coverSource === "Custom artwork" || latest.hasCover || latest.coverBlob || latest.coverUrl || coverObjectUrls.has(latest.id)) return;
          latest.coverUrl = null;
          latest.coverOriginalUrl = null;
          latest.coverSource = `SteamGridDB fallback · ${result.matchedTitle} · cached locally`;
          latest.hasCover = true;
          latest.hasCoverBlob = true;
          await patchGame(latest.id, { coverBlob: result.blob, coverUrl: null, coverOriginalUrl: null, coverSource: latest.coverSource });
          rememberCoverBlob(latest.id, result.blob);
          failedArtUrls.delete(latest.id);
          libraryGamesById.set(latest.id, latest);
          updateMountedGameArtwork(latest);
          if (state.selectedGame?.id === latest.id && $("#gameModal").classList.contains("open")) renderGameModalCover(latest);
          return;
        }
      } catch (steamGridError) {
        console.debug("RETROWEB: SteamGridDB fallback lookup unavailable:", steamGridError);
      }
    }

    // If SteamGridDB has no match (or no key was configured), retain a valid
    // Libretro image URL as a display fallback even when local caching failed.
    if (libretroUrl && !latest.coverBlob && !latest.coverUrl && latest.coverSource !== "Custom artwork") {
      latest.coverOriginalUrl = libretroUrl;
      latest.coverUrl = libretroUrl;
      latest.coverSource = "Libretro thumbnails · online";
      latest.hasCover = true;
      latest.hasCoverBlob = false;
      await patchGame(latest.id, { coverOriginalUrl: libretroUrl, coverUrl: libretroUrl, coverSource: latest.coverSource });
      // `latest` is the same metadata object referenced by state.games; keep the
      // direct lookup map synchronized without scanning the full library.
      libraryGamesById.set(latest.id, latest);
      updateMountedGameArtwork(latest);
      if (state.selectedGame?.id === latest.id && $("#gameModal").classList.contains("open")) renderGameModalCover(latest);
    }
  } catch (error) {
    console.debug("RETROWEB: box-art lookup skipped:", error);
  } finally {
    artLookupInProgress.delete(game.id);
  }
}

function lookupMissingBoxArt() {
  // Inspect only mounted cards that are in or immediately adjacent to the
  // viewport. There is no full-library artwork scan, even for 10,000 entries.
  const mounted = document.querySelectorAll("#gameGrid .game-card[data-game-id], #gameList .game-list-row[data-game-id]");
  for (const element of mounted) {
    const rect = element.getBoundingClientRect();
    if (rect.bottom < -80 || rect.top > window.innerHeight + 80) continue;
    const game = libraryGamesById.get(element.dataset.gameId);
    if (game && !game.hasCover && !game.coverUrl && game.coverSource !== "Custom artwork") {
      enqueueVisibleArtwork(game);
    }
  }
}

function syncSteamGridDbSettingsUI(message = "") {
  const configured = Boolean(getSteamGridDbApiKey());
  const status = $("#steamGridDbStatus");
  if (!status) return;
  status.textContent = message || (configured
    ? `SteamGridDB key configured${isSteamGridDbKeyRemembered() ? " · remembered on this device" : " · saved for this browser session"}. RETROWEB tries Libretro artwork first, then SteamGridDB for any system if no Libretro cover exists.`
    : "No SteamGridDB key configured. Libretro remains the primary artwork source; SteamGridDB is an optional fallback for missing covers across all systems.");
  $("#steamGridDbRememberKey").checked = isSteamGridDbKeyRemembered();
  $("#forgetSteamGridDbKeyButton").disabled = !configured;
  $("#retryMissingArtworkButton").disabled = !configured || !state.games.some(game => game.coverSource !== "Custom artwork" && !game.hasCover && !game.coverUrl && !game.coverBlob);
}

async function saveAndTestSteamGridDbKey() {
  const input = $("#steamGridDbKeyInput");
  const key = input.value.trim();
  if (!key) { toast("Paste your SteamGridDB API key first.", "error"); input.focus(); return; }
  const button = $("#saveSteamGridDbKeyButton");
  button.disabled = true;
  syncSteamGridDbSettingsUI("Checking the SteamGridDB API key…");
  try {
    await testSteamGridDbApiKey(key);
    saveSteamGridDbApiKey(key, $("#steamGridDbRememberKey").checked);
    input.value = "";
    syncSteamGridDbSettingsUI("SteamGridDB key verified. Missing artwork will load as you browse the library…");
    toast("SteamGridDB connected. Missing covers will load as you browse.");
    await lookupMissingBoxArt();
    syncSteamGridDbSettingsUI("SteamGridDB connected. Visible covers were checked; remaining missing covers will load as you scroll.");
  } catch (error) {
    syncSteamGridDbSettingsUI(error.message || "Could not verify the SteamGridDB key.");
    toast(error.message || "SteamGridDB setup failed.", "error");
  } finally {
    button.disabled = false;
  }
}

async function saveManualBoxArt(file) {
  const game = state.selectedGame;
  if (!game || !file) return;
  if (!file.type.startsWith("image/")) { toast("Choose a PNG, JPG, WebP, or AVIF image.", "error"); return; }
  if (file.size > 12 * 1024 * 1024) { toast("Cover images must be 12 MB or smaller.", "error"); return; }
  try {
    const bitmap = await createImageBitmap(file);
    const validDimensions = bitmap.width > 0 && bitmap.height > 0 && bitmap.width <= 6000 && bitmap.height <= 9000;
    bitmap.close?.();
    if (!validDimensions) throw new Error("That image has unsupported dimensions.");
    game.coverBlob = file;
    game.coverUrl = null;
    game.coverSource = "Custom artwork";
    game.coverOriginalUrl = null;
    await putGame(game);
    rememberCoverBlob(game.id, file);
    await refreshData();
    state.selectedGame = await getGameRecord(game.id) || game;
    renderGameModalCover(state.selectedGame);
    toast("Box art saved to your local library.");
  } catch (error) {
    toast(`Could not save artwork: ${error.message}`, "error");
  }
}

function renderCores() {
  $("#coreEmpty").classList.toggle("hidden", state.cores.length > 0);
  $("#coreList").innerHTML = state.cores.map(core => {
    const systems = core.systems?.length ? core.systems : [core.system];
    const systemLabel = systems.map(system => systemInfo(system).short).join(" / ");
    const sourceLabel = core.backend === "nostalgist" ? `RETROARCH EMSCRIPTEN · ${core.version || "PINNED BUILD"}` : core.backend === "emulatorjs" ? `EMULATORJS CDN · ${core.version || "STABLE"}` : "CUSTOM WASI CORE";
    return `<div class="core-row"><div class="core-row-icon">◈</div><div class="core-row-main"><strong>${safeText(core.name)}</strong><small>${safeText(core.filename)} · ${safeText(formatSize(core.size))} · ${safeText(sourceLabel)}</small></div><div class="core-row-system"><b>${safeText(systemLabel)}</b><small>${safeText(core.backend === "nostalgist" ? "Nostalgist / RetroArch" : core.backend === "emulatorjs" ? "Isolated EmulatorJS iframe" : "WASI host shim")}</small></div><button class="core-remove" data-remove-core="${safeText(core.id)}" title="Remove core" aria-label="Remove ${safeText(core.name)}">×</button></div>`;
  }).join("");
}

function activeGamepad() {
  return getConnectedGamepads()[0] || null;
}

function renderControllerMapping() {
  const grid = $("#controllerMappingGrid");
  if (!grid) return;
  const groups = [...new Set(CONTROLLER_ACTIONS.map(action => action.group))];
  grid.innerHTML = groups.map(group => {
    const rows = CONTROLLER_ACTIONS.filter(action => action.group === group).map(action => {
      const binding = state.controllerSettings.bindings[action.key];
      const waiting = state.remappingAction === action.key;
      return `<div class="controller-map-row ${waiting ? "is-remapping" : ""}"><div class="controller-map-action"><span class="controller-map-key">${safeText(action.key.toUpperCase())}</span><div><strong>${safeText(action.label)}</strong><small>${safeText(describeBinding(binding))}</small></div></div><button class="controller-remap-button" type="button" data-remap-action="${safeText(action.key)}">${waiting ? "LISTENING…" : "REMAP"}</button></div>`;
    }).join("");
    return `<section class="controller-map-group"><div class="controller-map-group-title">${safeText(group)}</div>${rows}</section>`;
  }).join("");
}

function renderKeyboardMapping() {
  const grid = $("#keyboardMappingGrid");
  if (!grid) return;
  const groups = [...new Set(CONTROLLER_ACTIONS.map(action => action.group))];
  grid.innerHTML = groups.map(group => {
    const rows = CONTROLLER_ACTIONS.filter(action => action.group === group).map(action => {
      const code = state.keyboardSettings[action.key];
      const waiting = state.remappingKeyboardAction === action.key;
      return `<div class="controller-map-row ${waiting ? "is-remapping" : ""}"><div class="controller-map-action"><span class="controller-map-key keyboard-keycap">${safeText(describeKeyboardBinding(code))}</span><div><strong>${safeText(action.label)}</strong><small>${safeText(code || "Not assigned")}</small></div></div><button class="controller-remap-button" type="button" data-keyboard-remap-action="${safeText(action.key)}">${waiting ? "PRESS A KEY…" : "CHANGE"}</button></div>`;
    }).join("");
    return `<section class="controller-map-group"><div class="controller-map-group-title">${safeText(group)}</div>${rows}</section>`;
  }).join("");
  renderKeyboardAnalogMapping();
}

function renderKeyboardAnalogMapping() {
  const grid = $("#keyboardAnalogMappingGrid");
  if (!grid) return;
  const groups = [...new Set(ANALOG_KEYBOARD_ACTIONS.map(action => action.group))];
  grid.innerHTML = groups.map(group => {
    const rows = ANALOG_KEYBOARD_ACTIONS.filter(action => action.group === group).map(action => {
      const code = state.keyboardSettings[action.key];
      const waiting = state.remappingKeyboardAction === action.key;
      return `<div class="controller-map-row ${waiting ? "is-remapping" : ""}"><div class="controller-map-action"><span class="controller-map-key keyboard-keycap">${safeText(describeKeyboardBinding(code))}</span><div><strong>${safeText(action.label)}</strong><small>${safeText(code || "Not assigned")}</small></div></div><button class="controller-remap-button" type="button" data-keyboard-remap-action="${safeText(action.key)}">${waiting ? "PRESS A KEY…" : "CHANGE"}</button></div>`;
    }).join("");
    return `<section class="controller-map-group"><div class="controller-map-group-title">${safeText(group)}</div>${rows}</section>`;
  }).join("");
}

function renderControllers() {
  const pad = activeGamepad();
  const dot = $("#controllerStatusDot");
  dot?.classList.toggle("connected", Boolean(pad));
  $("#controllerStatusTitle").textContent = pad ? "Controller connected" : "No controller detected";
  $("#controllerDeviceName").textContent = pad ? pad.id : "Connect a USB or Bluetooth gamepad";
  $("#controllerDeviceMeta").textContent = pad ? `${pad.buttons.length} BUTTONS · ${pad.axes.length} AXES · ${pad.mapping === "standard" ? "STANDARD LAYOUT" : "CUSTOM / UNKNOWN LAYOUT"}` : "Waiting for browser input";
  $("#controllerConnectionHint").textContent = pad ? "Ready. Press Remap beside any action to customize it." : "Click scan, then press any button on your controller.";
  const deadzone = Math.round(state.controllerSettings.deadzone * 100);
  $("#controllerDeadzone").value = deadzone;
  $("#controllerDeadzoneValue").textContent = `${deadzone}%`;
  renderControllerMapping();
  renderAnalogStickMapping();
  renderKeyboardMapping();
}

function renderAnalogStickMapping() {
  const grid = $("#analogStickMappingGrid");
  if (!grid) return;
  grid.innerHTML = ANALOG_STICK_ACTIONS.map(action => {
    const binding = state.controllerSettings.analog?.[action.key] || DEFAULT_CONTROLLER_SETTINGS.analog[action.key];
    const waiting = state.remappingAnalogAction === action.key;
    return `<div class="controller-map-row ${waiting ? "is-remapping" : ""}"><div class="controller-map-action"><span class="controller-map-key">${action.key === "leftX" ? "LX" : action.key === "leftY" ? "LY" : action.key === "rightX" ? "RX" : "RY"}</span><div><strong>${safeText(action.label)}</strong><small>${safeText(describeAxisBinding(binding))}</small></div></div><div class="analog-map-actions"><button class="controller-remap-button" type="button" data-remap-analog="${safeText(action.key)}">${waiting ? "MOVE STICK…" : "REMAP AXIS"}</button><button class="controller-invert-button ${binding.invert ? "is-active" : ""}" type="button" data-invert-analog="${safeText(action.key)}" aria-pressed="${binding.invert ? "true" : "false"}">INV</button></div></div>`;
  }).join("");
}

function saveCurrentControllerSettings() {
  saveControllerSettings(state.controllerSettings);
  renderControllerMapping();
  renderAnalogStickMapping();
}

function beginControllerRemap(action) {
  if (!CONTROLLER_ACTIONS.some(item => item.key === action)) return;
  state.remappingKeyboardAction = null;
  state.remappingAnalogAction = null;
  renderAnalogStickMapping();
  renderKeyboardMapping();
  if (!activeGamepad()) {
    $("#controllerRemapStatus").textContent = "No controller is visible yet. Click Scan for controller, then press a gamepad button to wake it up.";
    toast("Connect or wake a controller before remapping.", "error");
    return;
  }
  state.remappingAction = action;
  state.remapArmedAt = Date.now() + 250;
  $("#controllerRemapStatus").textContent = `Listening for ${action.toUpperCase()}… press a controller button or move a stick direction.`;
  renderControllerMapping();
}

function cancelControllerRemap() {
  if (!state.remappingAction && !state.remappingAnalogAction) return;
  state.remappingAction = null;
  state.remappingAnalogAction = null;
  $("#controllerRemapStatus").textContent = "Remapping cancelled. Your previous layout is unchanged.";
  renderControllerMapping();
  renderAnalogStickMapping();
}

function beginAnalogStickRemap(action) {
  if (!ANALOG_STICK_ACTIONS.some(item => item.key === action)) return;
  if (!activeGamepad()) {
    $("#analogStickRemapStatus").textContent = "Connect or wake your controller first, then retry.";
    toast("Connect a controller before mapping its analog sticks.", "error");
    return;
  }
  state.remappingAction = null;
  state.remappingKeyboardAction = null;
  state.remappingAnalogAction = action;
  state.remapArmedAt = Date.now() + 350;
  $("#analogStickRemapStatus").textContent = `Move the ${action.includes("left") ? "left" : "right"} stick ${action.endsWith("X") ? "left or right" : "up or down"} to detect its axis.`;
  renderControllerMapping();
  renderAnalogStickMapping();
}

function captureAnalogControllerInput(pad) {
  const action = state.remappingAnalogAction;
  if (!action || Date.now() < state.remapArmedAt || !pad) return false;
  const threshold = 0.72;
  let axisIndex = -1;
  for (let index = 0; index < (pad.axes?.length || 0); index++) {
    if (Math.abs(Number(pad.axes[index] || 0)) >= threshold) { axisIndex = index; break; }
  }
  if (axisIndex < 0) return false;
  state.controllerSettings.analog[action] = { axis: axisIndex, invert: false };
  state.remappingAnalogAction = null;
  saveCurrentControllerSettings();
  $("#analogStickRemapStatus").textContent = `${action} mapped to gamepad axis ${axisIndex + 1}. Full analog range is preserved in supported cores.`;
  toast(`${action} axis mapped.`);
  return true;
}

function saveCurrentKeyboardSettings() {
  saveKeyboardSettings(state.keyboardSettings);
  renderKeyboardMapping();
}

function beginKeyboardRemap(action) {
  if (!ALL_KEYBOARD_ACTIONS.some(item => item.key === action)) return;
  state.remappingAction = null;
  state.remappingAnalogAction = null;
  state.remappingKeyboardAction = action;
  const remapAction = ALL_KEYBOARD_ACTIONS.find(item => item.key === action);
  const statusTarget = ANALOG_KEYBOARD_ACTIONS.some(item => item.key === action) ? $("#keyboardAnalogRemapStatus") : $("#keyboardRemapStatus");
  statusTarget.textContent = `Listening for ${remapAction?.label || action}… press the key you want to use. ESC cancels.`;
  renderControllerMapping();
  renderKeyboardMapping();
}

function cancelKeyboardRemap(message = "Keyboard remapping cancelled. Your previous layout is unchanged.") {
  if (!state.remappingKeyboardAction) return;
  const wasAnalogAction = ANALOG_KEYBOARD_ACTIONS.some(item => item.key === state.remappingKeyboardAction);
  state.remappingKeyboardAction = null;
  (wasAnalogAction ? $("#keyboardAnalogRemapStatus") : $("#keyboardRemapStatus")).textContent = message;
  renderKeyboardMapping();
}

function captureKeyboardRemap(event) {
  const action = state.remappingKeyboardAction;
  if (!action || event.repeat) return Boolean(action);
  event.preventDefault();
  event.stopPropagation();
  if (event.code === "Escape") {
    cancelKeyboardRemap();
    return true;
  }
  const retroKey = retroArchKeyFromCode(event.code);
  if (!retroKey) {
    const target = ANALOG_KEYBOARD_ACTIONS.some(item => item.key === action) ? $("#keyboardAnalogRemapStatus") : $("#keyboardRemapStatus");
    target.textContent = "That key is not supported. Try a letter, number, arrow, Enter, Shift, Space, or function key.";
    return true;
  }
  const conflict = ALL_KEYBOARD_ACTIONS.find(item => item.key !== action && state.keyboardSettings[item.key] === event.code);
  if (conflict) {
    const target = ANALOG_KEYBOARD_ACTIONS.some(item => item.key === action) ? $("#keyboardAnalogRemapStatus") : $("#keyboardRemapStatus");
    target.textContent = `${describeKeyboardBinding(event.code)} is already assigned to ${conflict.label.toUpperCase()}. Choose another key first.`;
    return true;
  }
  state.keyboardSettings[action] = event.code;
  state.remappingKeyboardAction = null;
  saveCurrentKeyboardSettings();
  const remappedAction = ALL_KEYBOARD_ACTIONS.find(item => item.key === action);
  const statusTarget = ANALOG_KEYBOARD_ACTIONS.some(item => item.key === action) ? $("#keyboardAnalogRemapStatus") : $("#keyboardRemapStatus");
  statusTarget.textContent = `${remappedAction?.label || action} is now ${describeKeyboardBinding(event.code)}. Your keyboard layout is saved in this browser.`;
  toast(`${remappedAction?.label || action} mapped to ${describeKeyboardBinding(event.code)}.`);
  return true;
}

function captureControllerInput(pad) {
  if (!state.remappingAction || Date.now() < state.remapArmedAt || !pad) return false;
  let binding = null;
  for (let index = 0; index < (pad.buttons?.length || 0); index++) {
    const button = pad.buttons[index];
    if (button && (button.pressed || button.value >= 0.72)) {
      binding = { type: "button", index };
      break;
    }
  }
  if (!binding) {
    for (let index = 0; index < (pad.axes?.length || 0); index++) {
      const value = Number(pad.axes[index] || 0);
      if (Math.abs(value) >= 0.72) {
        binding = { type: "axis", index, direction: value < 0 ? -1 : 1 };
        break;
      }
    }
  }
  if (!binding) return false;
  const action = state.remappingAction;
  state.controllerSettings.bindings[action] = binding;
  state.remappingAction = null;
  saveCurrentControllerSettings();
  $("#controllerRemapStatus").textContent = `${action.toUpperCase()} assigned to ${describeBinding(binding)}. Mapping saved locally.`;
  $("#controllerLiveInput").textContent = `${describeBinding(binding)} captured`;
  toast(`${action.toUpperCase()} remapped.`);
  return true;
}

function releaseSentControllerActions() {
  if (state.runner?.pressUp) {
    state.sentControllerActions.forEach(action => state.runner.pressUp(action));
  }
  state.sentControllerActions.clear();
}

function releaseSentKeyboardActions() {
  if (state.runner?.pressUp) {
    state.sentKeyboardActions.forEach(action => state.runner.pressUp(action));
  }
  state.sentKeyboardActions.clear();
}

function keyboardActionForCode(code) {
  return CONTROLLER_ACTIONS.find(action => state.keyboardSettings[action.key] === code)?.key || null;
}

function isInteractiveKeyboardTarget(target) {
  return target instanceof Element && Boolean(target.closest(
    'input, textarea, select, [contenteditable="true"]'
  ));
}

function pollControllerState() {
  const pad = activeGamepad();
  if (state.view === "controllers") {
    const fingerprint = pad ? `${pad.index}:${pad.id}:${pad.buttons.length}:${pad.axes.length}` : "none";
    if (fingerprint !== state.lastControllerFingerprint) {
      state.lastControllerFingerprint = fingerprint;
      renderControllers();
    }
    if (pad && !state.remappingAction) {
      const liveActions = CONTROLLER_ACTIONS
        .filter(action => isControllerActionPressed(pad, action.key, state.controllerSettings))
        .map(action => action.key.toUpperCase());
      const axes = [...(pad.axes || [])].slice(0, 4).map((value, index) => `A${index + 1}:${Number(value || 0).toFixed(2)}`).join("  ");
      const liveText = `${liveActions.length ? liveActions.join(" · ") : "No buttons pressed"}${axes ? `  |  ${axes}` : ""}`;
      if (state.lastControllerLiveText !== liveText) {
        state.lastControllerLiveText = liveText;
        $("#controllerLiveInput").textContent = liveText;
      }
    } else if (!pad && state.lastControllerLiveText !== "No input yet") {
      state.lastControllerLiveText = "No input yet";
      $("#controllerLiveInput").textContent = "No input yet";
    }
  }

  if (state.remappingAction && pad) captureControllerInput(pad);
  if (state.remappingAnalogAction && pad) captureAnalogControllerInput(pad);

  const playerOpen = $("#playerModal")?.classList.contains("open");
  if (!playerOpen || !state.runner || !state.playerReady || !pad) {
    if (state.runner?.pressUp && state.sentControllerActions.size) releaseSentControllerActions();
    state.lastPauseCombo = false;
    return;
  }

  const pressed = new Set(CONTROLLER_ACTIONS.filter(action => isControllerActionPressed(pad, action.key, state.controllerSettings)).map(action => action.key));
  const pauseCombo = pressed.has("select") && pressed.has("start");
  if (pauseCombo && !state.lastPauseCombo) togglePauseMenu();
  state.lastPauseCombo = pauseCombo;

  if (state.runner.nativeGamepadInput) {
    if (state.sentControllerActions.size) releaseSentControllerActions();
    return;
  }

  if (!state.runner.pressDown || !state.runner.pressUp || state.runner.paused) {
    if (state.sentControllerActions.size) releaseSentControllerActions();
    return;
  }

  if (state.lastControllerRunner !== state.runner) {
    state.sentControllerActions.clear();
    state.lastControllerRunner = state.runner;
  }
  for (const action of state.sentControllerActions) {
    if (!pressed.has(action)) state.runner.pressUp(action);
  }
  for (const action of pressed) {
    if (!state.sentControllerActions.has(action)) state.runner.pressDown(action);
  }
  state.sentControllerActions = pressed;

  const live = [...pressed].map(action => action.toUpperCase());
  if (live.length && state.view === "controllers") $("#controllerLiveInput").textContent = live.join(" · ");
}

async function togglePauseMenu(forcePaused) {
  if (!state.runner || !state.playerReady || state.pauseTransitionInProgress || state.closingPlayer) return;
  const shouldPause = typeof forcePaused === "boolean" ? forcePaused : !state.runner.paused;
  if (shouldPause) {
    // Pause and reveal the menu immediately. Save operations are deliberately
    // background work: a slow core snapshot must never make Pause look broken.
    state.pauseTransitionInProgress = true;
    releaseSentControllerActions();
    releaseSentKeyboardActions();
    try { state.runner.pause(); }
    catch (error) { console.warn("RETROWEB: emulator pause failed", error); }
    $("#pauseOverlay").classList.remove("hidden");
    $("#pauseButton").innerHTML = "▶ <span>Resume</span>";
    $("#playerStatusText").textContent = "PAUSED · SAVING";
    $("#mobilePauseButton").setAttribute("aria-label", "Close pause menu");
    state.pauseTransitionInProgress = false;
    const gameId = state.currentGame?.id;
    void persistSessionSaves({ quiet: true }).then(() => {
      if (state.currentGame?.id === gameId && state.runner?.paused) {
        $("#playerStatusText").textContent = "PAUSED";
        void renderSaveSlots();
      }
    });
    await renderSaveSlots();
    requestAnimationFrame(() => $("#resumeGameButton")?.focus());
  } else {
    $("#pauseOverlay").classList.add("hidden");
    state.runner.resume();
    $("#pauseButton").innerHTML = "Ⅱ <span>Pause</span>";
    $("#playerStatusText").textContent = "RUNNING";
    $("#mobilePauseButton").setAttribute("aria-label", "Open pause menu");
    // Keep gameplay keys out of the pause button after the menu closes.
    document.activeElement?.blur?.();
  }
}

function renderOnlineCores() {
  const grid = $("#onlineCoreGrid");
  if (!grid) return;
  const installableCards = ONLINE_CORE_CATALOG.map(entry => {
    const entryVersion = entry.version || (entry.bundleFile ? CORE_ARCHIVE_VERSION : CORE_BUNDLE_VERSION);
    const installedRecord = state.cores.find(core => core.id === `online-${entry.key}`);
    const installed = Boolean(installedRecord && installedRecord.version === entryVersion);
    const needsUpdate = Boolean(installedRecord && installedRecord.version !== entryVersion);
    const isInstalling = state.installingCore === entry.key;
    const installVerb = entry.backend === "emulatorjs" ? "Add runtime" : "Install core";
    const label = isInstalling ? (needsUpdate ? "Updating…" : "Installing…") : installed ? "Installed ✓" : needsUpdate ? (entry.backend === "emulatorjs" ? "Update runtime ↻" : "Update core ↻") : `${installVerb} ↓`;
    const buildLabel = entry.sourceLabel || (entry.backend === "emulatorjs" ? "OFFICIAL CDN · ON-DEMAND CORE DOWNLOAD" : entry.remoteFiles ? "COMMUNITY BUILD" : entry.bundleFile ? `PINNED ZIP · ${CORE_ARCHIVE_VERSION}` : CORE_BUNDLE_VERSION);
    const dreamcastReady = state.systemFiles.some(file => file.id === "DREAMCAST:dc_boot.bin") && state.systemFiles.some(file => file.id === "DREAMCAST:dc_flash.bin");
    const dreamcastActions = entry.system === "DREAMCAST" ? `<div class="dreamcast-setup-actions"><span class="dreamcast-bios-status ${dreamcastReady ? "ready" : "missing"}">${dreamcastReady ? "BIOS FILES SAVED IN THIS BROWSER" : "BIOS REQUIRED · dc_boot.bin + dc_flash.bin"}</span><div><button class="secondary-button" type="button" data-import-dreamcast-bios>${dreamcastReady ? "Replace BIOS files" : "＋ Add BIOS files"}</button><button class="secondary-button" type="button" data-import-dreamcast-games>Import Dreamcast games</button></div></div>` : "";
    return `<article class="online-core-card"><div class="online-core-card-top"><span class="online-core-platform">${safeText(entry.platform)}</span>${entry.recommendation ? `<span class="online-core-recommendation">${safeText(entry.recommendation)}</span>` : ""}</div><h3>${safeText(entry.name)}</h3><p>${safeText(entry.description)}</p><div class="online-core-meta"><span>${safeText(entry.extensions)}</span><span>${safeText(buildLabel)}</span></div><button class="primary-button online-core-install" data-install-online-core="${safeText(entry.key)}" ${installed || isInstalling ? "disabled" : ""}>${label}</button>${dreamcastActions}</article>`;
  }).join("");
  const unavailableCards = UNSUPPORTED_SYSTEM_CARDS.map(entry => `<article class="online-core-card online-core-disabled"><div class="online-core-card-top"><span class="online-core-platform">${safeText(entry.platform)}</span><span class="online-core-unavailable">${entry.launchUrl ? "EXTERNAL PREVIEW" : "NOT READY"}</span></div><h3>${safeText(entry.name)}</h3><p>${safeText(entry.description)}</p><div class="online-core-meta"><span>SEPARATE RUNTIME</span><span>${entry.launchUrl ? "NOT A LOCAL CORE" : "NOT INSTALLABLE"}</span></div>${entry.launchUrl ? `<a class="secondary-button online-core-install" href="${safeText(entry.launchUrl)}" target="_blank" rel="noopener noreferrer">Open 3DS preview ↗</a>` : `<button class="secondary-button online-core-install" type="button" disabled>Not available yet</button>`}</article>`).join("");
  grid.innerHTML = installableCards + unavailableCards;
}

async function installOnlineCore(key) {
  const entry = ONLINE_CORE_CATALOG.find(item => item.key === key);
  if (!entry || state.installingCore) return;
  const priorInstall = state.cores.find(core => core.id === `online-${key}`);
  const isUpdate = Boolean(priorInstall);
  state.installingCore = key;
  const status = $("#onlineCoreStatus");
  if (status) status.textContent = entry.backend === "emulatorjs"
    ? `Registering the official EmulatorJS runtime profile. Core files will be fetched from its CDN when a game launches…`
    : isUpdate
      ? `Updating ${entry.name} in place. Your games and save records will be left alone…`
      : `Connecting to the selected upstream source for ${entry.name}…`;
  renderOnlineCores();
  try {
    const core = await downloadOnlineCore(key, message => {
      if (status) status.textContent = `${entry.name}: ${message}`;
    });
    await putCore(core);
    await refreshData();
    if (status) status.textContent = entry.backend === "emulatorjs"
      ? `${entry.name} registered. Its official runtime and selected core will load from the CDN when you launch a compatible game.`
      : `${entry.name} ${isUpdate ? "updated" : "installed"} and saved in this browser. You can now launch a matching game.`;
    toast(entry.backend === "emulatorjs" ? "EmulatorJS multi-system runtime added." : `${entry.name} ${isUpdate ? "updated" : "installed"} successfully.`);
  } catch (error) {
    console.error("RETROWEB core installation failed:", error);
    if (status) status.textContent = `Installation failed: ${error.message}`;
    toast(`Could not install ${entry.name}: ${error.message}`, "error");
  } finally {
    state.installingCore = null;
    renderOnlineCores();
  }
}

function inferSystem(filename) {
  return inferSystemFromFilename(filename, EXTENSIONS);
}

const MAX_IMPORT_SELECTIONS = 100;
const MAX_EXTRACTED_GAME_FILES = 10_000;
const MAX_NESTED_ZIP_DEPTH = 6;
const MAX_ARCHIVES_PER_BATCH = 10_000;
const MAX_BATCH_UNCOMPRESSED_BYTES = MAX_IMPORT_EXPANDED_BYTES;
const SUPPORTED_ARCHIVE_EXTENSIONS = new Set([
  ...Object.keys(EXTENSIONS),
  "fds", "chd", "cue", "iso", "bin", "m3u", "pbp", "rom", "zip", "7z"
]);

function renderImportProgress(batch = state.importBatch) {
  const panel = $("#importProgressPanel");
  if (!panel) return;
  panel.classList.toggle("hidden", !batch);
  if (!batch) return;

  const percent = batch.total ? Math.round((batch.processed / batch.total) * 100) : 0;
  const complete = Boolean(batch.finished);
  $("#importProgressTitle").textContent = complete
    ? (batch.failed ? "Import finished with some issues" : "Import complete")
    : batch.phase === "scan" ? (batch.scanHasZip ? "Inspecting archives…" : "Preparing your files…") : "Importing your games…";
  $("#importProgressDetail").textContent = complete
    ? `${batch.processed} of ${batch.total} items processed.`
    : batch.phase === "scan"
      ? `Checking file ${Math.min(batch.scanned + 1, batch.scanTotal)} of ${batch.scanTotal}: ${batch.currentFile || "Preparing…"}`
      : `Item ${Math.min(batch.processed + 1, batch.total)} of ${batch.total}: ${batch.currentFile || "Preparing…"}`;
  $("#importProgressCounts").textContent = `${batch.added} added · ${batch.skipped} duplicates skipped · ${batch.failed} failed`;
  $("#importProgressPercent").textContent = `${percent}%`;
  $("#importProgressFill").style.width = `${percent}%`;
  $("#importProgressTrack").setAttribute("aria-valuenow", String(percent));
  $("#dismissImportProgress").disabled = !complete;
  const errors = $("#importProgressErrors");
  if (batch.errors.length) {
    errors.textContent = `Could not import:\n${batch.errors.slice(0, 5).join("\n")}${batch.errors.length > 5 ? `\n…and ${batch.errors.length - 5} more.` : ""}`;
    errors.classList.remove("hidden");
  } else {
    errors.textContent = "";
    errors.classList.add("hidden");
  }
}

function importDuplicateKey(system, filename, size) {
  return `${system}\u0000${String(filename).toLocaleLowerCase()}\u0000${Number(size) || 0}`;
}

function fileExtension(filename) {
  const base = String(filename || "").split(/[\\/]/).pop() || "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

async function prepareImportTasks(selectedFiles, forcedSystem, batch) {
  const tasks = [];
  let totalUncompressedBytes = 0;
  let queuedGames = 0;
  let reportedImportErrors = 0;
  let omittedImportErrors = 0;
  const MAX_BATCH_ERROR_ITEMS = 1_000;
  const appendTask = task => {
    if (task.kind === "error") {
      if (reportedImportErrors >= MAX_BATCH_ERROR_ITEMS) {
        omittedImportErrors++;
        return;
      }
      reportedImportErrors++;
    }
    tasks.push(task);
  };
  let inspectedArchives = 0;
  if (!(batch.sevenZipSessions instanceof Set)) batch.sevenZipSessions = new Set();
  batch.phase = "scan";
  batch.scanTotal = selectedFiles.length;
  batch.scanned = 0;

  for (const file of selectedFiles) {
    batch.currentFile = file.name;
    renderImportProgress(batch);

    if (!["zip", "7z"].includes(fileExtension(file.name))) {
      if (totalUncompressedBytes + file.size > MAX_BATCH_UNCOMPRESSED_BYTES) {
        appendTask({ kind: "error", name: file.name, error: "Adding this file would exceed the 15 GB batch data safety limit. Split the selection into smaller batches." });
      } else if (queuedGames >= MAX_EXTRACTED_GAME_FILES) {
        throw new Error(`This batch contains more than ${MAX_EXTRACTED_GAME_FILES.toLocaleString()} games. Split the selection into smaller batches.`);
      } else {
        totalUncompressedBytes += file.size;
        queuedGames++;
        appendTask({ kind: "file", file, forcedSystem });
      }
      batch.scanned++;
      batch.processed = batch.scanned;
      batch.total = batch.scanTotal;
      renderImportProgress(batch);
      continue;
    }

    batch.scanHasZip = true;
    try {
      const expanded = await expandArchiveFile(file, SUPPORTED_ARCHIVE_EXTENSIONS, {
        archiveName: file.name,
        sessions: batch.sevenZipSessions,
        maxDepth: MAX_NESTED_ZIP_DEPTH,
        maxGames: MAX_EXTRACTED_GAME_FILES - queuedGames,
        maxArchives: MAX_ARCHIVES_PER_BATCH - inspectedArchives,
        maxExpandedBytes: MAX_BATCH_UNCOMPRESSED_BYTES - totalUncompressedBytes,
        onProgress: progress => {
          batch.currentFile = progress.archivePath
            ? `${file.name} › ${progress.archivePath}`
            : progress.currentName;
          renderImportProgress(batch);
        }
      });
      totalUncompressedBytes += expanded.expandedBytes;
      queuedGames += expanded.gameCount;
      inspectedArchives += expanded.archiveCount;
      for (const task of expanded.tasks) appendTask({ ...task, forcedSystem });
    } catch (error) {
      appendTask({ kind: "error", name: file.name, error: error?.message || "Could not inspect archive" });
    }

    batch.scanned++;
    batch.processed = batch.scanned;
    batch.total = batch.scanTotal;
    renderImportProgress(batch);
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  if (omittedImportErrors) {
    tasks.push({ kind: "error", name: "Import batch", error: `${omittedImportErrors.toLocaleString()} additional errors were omitted; only the first ${MAX_BATCH_ERROR_ITEMS.toLocaleString()} individual errors are listed.` });
  }
  if (queuedGames > MAX_EXTRACTED_GAME_FILES) {
    throw new Error(`This batch expands to more than ${MAX_EXTRACTED_GAME_FILES.toLocaleString()} games.`);
  }
  return tasks;
}

async function importGames(files, forcedSystem = null) {
  // Copy FileList before callers clear the native input. A FileList can be live.
  const selectedFiles = Array.from(files || []);
  if (!selectedFiles.length) return;
  if (selectedFiles.length > MAX_IMPORT_SELECTIONS) {
    toast(`You selected ${selectedFiles.length} files. RETROWEB supports up to ${MAX_IMPORT_SELECTIONS} files or ZIP/7z archives per batch; nothing was imported.`, "error");
    return;
  }

  const batch = {
    total: selectedFiles.length, processed: 0, added: 0, skipped: 0, failed: 0,
    currentFile: "", errors: [], finished: false, phase: "scan", scanTotal: selectedFiles.length, scanned: 0
  };
  state.importBatch = batch;
  renderImportProgress(batch);

  let tasks;
  try {
    tasks = await prepareImportTasks(selectedFiles, forcedSystem, batch);
  } catch (error) {
    cleanupSevenZipSessions(batch.sevenZipSessions);
    batch.failed++;
    batch.errors.push(error?.message || "Could not prepare the import batch");
    batch.total = batch.processed = 1;
    batch.finished = true;
    batch.phase = "import";
    batch.currentFile = "";
    renderImportProgress(batch);
    toast(error?.message || "Could not prepare the import batch.", "error");
    return;
  }

  batch.phase = "import";
  batch.total = tasks.length;
  batch.processed = 0;
  if (!tasks.length) {
    batch.failed++;
    batch.errors.push("No supported ROM files were found in the selected files or ZIP/7z archives.");
    batch.total = 1;
    batch.processed = 1;
  }
  renderImportProgress(batch);

  const existingKeys = new Set(state.games.map(game => importDuplicateKey(game.system, game.filename, game.size)));
  const newlyImportedIds = [];
  let needsPlatformChoice = false;

  for (let index = 0; index < tasks.length; index++) {
    const task = tasks[index];
    batch.currentFile = task.kind === "zip-entry" || task.kind === "7z-entry"
      ? `${task.archiveName} › ${task.archivePath}`
      : task.kind === "archive-file"
        ? `${task.archiveName}${task.archivePath ? ` › ${task.archivePath}` : ""}`
        : task.kind === "error" ? task.name : task.file.name;

    if (task.kind === "error") {
      batch.failed++;
      batch.errors.push(`${task.name}: ${task.error}`);
    } else {
      try {
        let romBlob;
        let baseName;
        let sourceArchive = null;
        let archivePath = null;
        let forcedForItem = task.forcedSystem || forcedSystem;

        let importMethod = "file";
        if (task.kind === "zip-entry") {
          if (task.entry.reason) throw new Error(task.entry.reason);
          romBlob = await extractZipEntry(task.archive, task.entry);
          baseName = task.entry.basename;
          sourceArchive = task.archiveName;
          archivePath = task.archivePath;
          importMethod = "zip";
        } else if (task.kind === "7z-entry") {
          romBlob = await task.archiveSession.extract(task.entry);
          baseName = task.entry.basename;
          sourceArchive = task.archiveName;
          archivePath = task.archivePath;
          importMethod = "7z";
        } else if (task.kind === "archive-file") {
          romBlob = task.blob;
          baseName = task.filename;
          if (task.depth > 0) {
            sourceArchive = task.archiveName;
            archivePath = task.archivePath;
            importMethod = task.archiveFormat === "7z" ? "nested-7z-arcade" : "nested-zip-arcade";
          } else {
            importMethod = task.archiveFormat === "7z" ? "7z-arcade" : "zip-arcade";
          }
          if (!forcedForItem) forcedForItem = "ARCADE";
        } else {
          romBlob = task.file;
          baseName = task.file.name;
        }

        const system = forcedForItem || inferSystem(baseName);
        const duplicateKey = importDuplicateKey(system, baseName, romBlob.size);
        if (system === "UNKNOWN" && !forcedForItem) needsPlatformChoice = true;

        if (existingKeys.has(duplicateKey)) {
          batch.skipped++;
        } else {
          const record = {
            id: id(), title: titleFromFilename(baseName), filename: baseName, system,
            size: romBlob.size, addedAt: Date.now(), lastModified: task.file?.lastModified || 0,
            blob: romBlob, preferredBackend: "nostalgist",
            importMethod,
            ...(sourceArchive ? { sourceArchive, archivePath } : {})
          };
          await putGame(record);
          existingKeys.add(duplicateKey);
          newlyImportedIds.push(record.id);
          batch.added++;
        }
      } catch (error) {
        batch.failed++;
        batch.errors.push(`${batch.currentFile}: ${error?.message || "Storage or extraction error"}`);
      }
    }

    batch.processed++;
    renderImportProgress(batch);
    // Yield regularly so a 10,000-item batch keeps the interface responsive.
    if (index % 8 === 7 && index < tasks.length - 1) await new Promise(resolve => setTimeout(resolve, 0));
  }

  cleanupSevenZipSessions(batch.sevenZipSessions);

  try {
    if (batch.added) await refreshData();
  } catch (error) {
    batch.errors.push(`Library refresh: ${error?.message || "Could not refresh the library view"}`);
    batch.failed++;
  }

  batch.finished = true;
  batch.currentFile = "";
  renderImportProgress(batch);
  if (batch.added) void lookupMissingBoxArt();

  const summary = `${batch.added} imported, ${batch.skipped} duplicates skipped, ${batch.failed} failed.`;
  toast(`${summary}${needsPlatformChoice ? " Some disc formats are shared by multiple consoles; assign their system in Game Details." : ""}`, batch.failed ? "error" : "success");

  if (newlyImportedIds.length === 1 && tasks.length === 1) openGame(newlyImportedIds[0]);
}

const LEGACY_ARCADE_ARCHIVE_RESCAN_VERSION = 2;
let legacyArcadeRescanPromise = null;

function setLegacyArcadeRescanStatus(message) {
  const status = $("#legacyArchiveRescanStatus");
  if (status) status.textContent = message;
}

function legacyArchiveBlobFromRecord(record) {
  if (!record || typeof record !== "object") return null;
  const fields = ["blob", "romBlob", "archiveBlob", "fileBlob", "data", "file", "rom"];
  for (const field of fields) {
    const value = record[field];
    if (value instanceof Blob) return value;
    if (value instanceof ArrayBuffer) return new Blob([value], { type: "application/octet-stream" });
    if (ArrayBuffer.isView(value)) {
      return new Blob([value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)], { type: "application/octet-stream" });
    }
  }
  return null;
}

/**
 * Version 2 revisits every saved Arcade record, not just rows whose filename
 * ends in .zip/.7z and whose metadata happens to expose a blob flag. Older
 * builds normalized filenames inconsistently and version 1 could mark an
 * archive as "kept-as-arcade-set" without checking its actual signature.
 */
async function rescanLegacyArcadeArchives({ force = false, notify = false } = {}) {
  if (legacyArcadeRescanPromise) return legacyArcadeRescanPromise;
  const retryDelayMs = 24 * 60 * 60 * 1000;
  const retryableStatuses = new Set(["partial-extraction", "scan-error", "missing-archive-data"]);
  const candidates = state.games.filter(game => {
    if (String(game.system || "").toUpperCase() !== "ARCADE") return false;
    if (force) return true;
    const version = Number(game.archiveRescanVersion || 0);
    const status = String(game.archiveRescanStatus || "");
    const extension = fileExtension(game.filename);
    const method = String(game.importMethod || "").toLowerCase();
    // Version-1 records are explicitly included even when an older importer
    // normalized away the filename extension. Newer clean arcade records are
    // not needlessly opened during startup.
    const looksLikeArchive = ["zip", "7z"].includes(extension) || /(?:zip|7z|archive)/.test(method) || version === 1;
    if (!looksLikeArchive) return false;
    // Always invalidate version 1 immediately, including rows whose previous
    // attempt was partial. The retry cooldown applies only to version-2 errors.
    if (version === 1) return true;
    if (retryableStatuses.has(status)) {
      return Date.now() - Number(game.archiveRescanAt || 0) >= retryDelayMs;
    }
    return version < LEGACY_ARCADE_ARCHIVE_RESCAN_VERSION;
  });

  if (!candidates.length) {
    if (notify) {
      setLegacyArcadeRescanStatus("No unchecked Arcade records were found. Use Recheck library to force another pass.");
      toast("No unchecked Arcade records found.");
    }
    return { scanned: 0, archives: 0, imported: 0, kept: 0, failed: 0 };
  }

  legacyArcadeRescanPromise = (async () => {
    const existingKeys = new Set(state.games.map(game => importDuplicateKey(game.system, game.filename, game.size)));
    let imported = 0;
    let removedArchiveWrappers = 0;
    let archives = 0;
    let kept = 0;
    let nonArchives = 0;
    let missingData = 0;
    let failed = 0;
    let scanned = 0;
    const button = $("#recheckLegacyArcadeButton");
    if (button) button.disabled = true;
    setLegacyArcadeRescanStatus(`Checking ${candidates.length.toLocaleString()} saved Arcade record${candidates.length === 1 ? "" : "s"}…`);

    try {
      for (let index = 0; index < candidates.length; index++) {
        const metadata = candidates[index];
        const label = metadata.filename || metadata.title || `Arcade item ${index + 1}`;
        setLegacyArcadeRescanStatus(`Checking ${index + 1} of ${candidates.length}: ${label}`);
        let sourceRecord = null;
        let extractionComplete = true;
        let foundPlayableEntries = false;
        const migrationSessions = new Set();
        try {
          sourceRecord = await getGameRecord(metadata.id);
          const archiveBlob = legacyArchiveBlobFromRecord(sourceRecord);
          if (!(archiveBlob instanceof Blob)) {
            missingData++;
            await patchGame(metadata.id, {
              archiveRescanVersion: LEGACY_ARCADE_ARCHIVE_RESCAN_VERSION,
              archiveRescanStatus: "missing-archive-data",
              archiveRescanAt: Date.now()
            });
            continue;
          }

          const archiveName = sourceRecord.filename || sourceRecord.name || metadata.filename || metadata.title || "legacy-arcade-archive";
          const archiveFormat = await detectArchiveFormat(archiveBlob, archiveName);
          if (!archiveFormat) {
            nonArchives++;
            await patchGame(metadata.id, {
              archiveRescanVersion: LEGACY_ARCADE_ARCHIVE_RESCAN_VERSION,
              archiveRescanStatus: "not-an-archive",
              archiveRescanAt: Date.now()
            });
            continue;
          }

          archives++;
          const expanded = await expandArchiveFile(archiveBlob, SUPPORTED_ARCHIVE_EXTENSIONS, {
            archiveName,
            archiveFormat,
            sessions: migrationSessions,
            maxDepth: MAX_NESTED_ZIP_DEPTH,
            maxGames: MAX_EXTRACTED_GAME_FILES,
            maxArchives: MAX_ARCHIVES_PER_BATCH,
            maxExpandedBytes: MAX_BATCH_UNCOMPRESSED_BYTES
          });
          const archiveEntryTasks = expanded.tasks.filter(task => task.kind === "zip-entry" || task.kind === "7z-entry");
          const romTasks = archiveEntryTasks.filter(task =>
            !["UNKNOWN", "ARCADE"].includes(inferSystem(task.entry.basename))
          );
          foundPlayableEntries = romTasks.length > 0;
          const hasUnclassifiedArchivePayload = expanded.tasks.some(task => task.kind === "archive-file") ||
            archiveEntryTasks.some(task => ["UNKNOWN", "ARCADE"].includes(inferSystem(task.entry.basename)));
          if (expanded.tasks.some(task => task.kind === "error") || hasUnclassifiedArchivePayload) extractionComplete = false;

          for (const task of romTasks) {
            try {
              const romBlob = task.kind === "zip-entry"
                ? await extractZipEntry(task.archive, task.entry)
                : await task.archiveSession.extract(task.entry);
              const filename = task.entry.basename;
              const system = inferSystem(filename);
              const duplicateKey = importDuplicateKey(system, filename, romBlob.size);
              if (!existingKeys.has(duplicateKey)) {
                const record = {
                  id: id(), title: titleFromFilename(filename), filename, system,
                  size: romBlob.size, addedAt: Date.now(), lastModified: 0,
                  blob: romBlob, preferredBackend: "nostalgist",
                  importMethod: task.kind === "zip-entry" ? "zip" : "7z",
                  sourceArchive: archiveName,
                  archivePath: task.archivePath || filename
                };
                await putGame(record);
                existingKeys.add(duplicateKey);
                imported++;
              }
            } catch (error) {
              extractionComplete = false;
              console.warn("RETROWEB legacy Arcade entry could not be extracted:", task.archivePath, error);
            }
          }

          if (foundPlayableEntries && extractionComplete) {
            await deleteGame(metadata.id);
            removedArchiveWrappers++;
          } else {
            const hasScanErrors = expanded.tasks.some(task => task.kind === "error");
            if (!foundPlayableEntries && !hasScanErrors) kept++;
            await patchGame(metadata.id, {
              archiveRescanVersion: hasScanErrors || !extractionComplete ? 0 : LEGACY_ARCADE_ARCHIVE_RESCAN_VERSION,
              archiveRescanStatus: hasScanErrors || !extractionComplete
                ? (foundPlayableEntries ? "partial-extraction" : "scan-error")
                : "kept-as-arcade-set",
              archiveRescanAt: Date.now()
            });
          }
        } catch (error) {
          failed++;
          console.warn("RETROWEB legacy Arcade archive recheck failed:", label, error);
          await patchGame(metadata.id, {
            archiveRescanVersion: 0,
            archiveRescanStatus: "scan-error",
            archiveRescanAt: Date.now()
          }).catch(() => {});
        } finally {
          cleanupSevenZipSessions(migrationSessions);
          scanned++;
        }

        if (index % 3 === 2 && index < candidates.length - 1) await new Promise(resolve => setTimeout(resolve, 0));
      }

      if (imported || removedArchiveWrappers) await refreshData();
      if (imported) void lookupMissingBoxArt();

      const summary = `Checked ${scanned} Arcade records: ${archives} archives, ${imported} ROMs recovered, ${kept} Arcade sets kept, ${nonArchives} non-archives, ${missingData} missing data, ${failed} errors.`;
      setLegacyArcadeRescanStatus(summary);
      if (notify) toast(imported
        ? `Archive recheck recovered ${imported} playable ROM${imported === 1 ? "" : "s"}.`
        : `Recheck complete. ${archives} archive${archives === 1 ? "" : "s"} inspected; no new playable ROMs found.`);
      return { scanned, archives, imported, kept, nonArchives, missingData, failed };
    } finally {
      if (button) button.disabled = false;
    }
  })().finally(() => { legacyArcadeRescanPromise = null; });
  return legacyArcadeRescanPromise;
}
function syncEmulatorJSBiosStatus() {
  const status = $("#emulatorJSBiosStatus");
  if (!status) return;
  const supported = new Set(["PS1", "SATURN", "3DO", "PCE", "PCFX"]);
  const records = state.systemFiles.filter(file => supported.has(file.system));
  status.textContent = records.length
    ? `${records.length} firmware file${records.length === 1 ? "" : "s"} saved locally: ${records.map(file => `${systemInfo(file.system).short} · ${file.filename}`).join("; ")}`
    : "No optional BIOS/firmware files saved. Many games work without them, but some systems need a matching file.";
}

async function importEmulatorJSBios(files) {
  if (!files?.length) return;
  const system = $("#emulatorJSBiosSystemSelect")?.value || "PS1";
  const allowedExtensions = new Set(["bin", "rom", "pce", "fx"]);
  try {
    for (const file of files) {
      const extension = file.name.toLowerCase().split(".").pop();
      if (!allowedExtensions.has(extension)) throw new Error(`${file.name}: choose a .bin, .rom, .pce or .fx firmware file.`);
      if (!file.size || file.size > 32 * 1024 * 1024) throw new Error(`${file.name}: firmware file must be smaller than 32 MB.`);
      const filename = file.name.split(/[\/]/).pop();
      await putSystemFile({
        id: `EJSBIOS:${system}:${filename.toLowerCase()}`,
        system, filename, blob: file, size: file.size, updatedAt: Date.now(), source: "user-import"
      });
    }
    await refreshData();
    toast(`${files.length} ${systemInfo(system).short} firmware file${files.length === 1 ? "" : "s"} saved in this browser.`);
  } catch (error) {
    toast(`Could not save firmware: ${error.message}`, "error");
  }
}

async function importDreamcastBios(files) {
  if (!files?.length) return;
  const required = ["dc_boot.bin", "dc_flash.bin"];
  const accepted = [];
  for (const file of files) {
    const filename = file.name.split(/[\\/]/).pop().toLowerCase();
    if (!required.includes(filename)) {
      toast(`Unsupported Dreamcast BIOS filename: ${file.name}. Use dc_boot.bin or dc_flash.bin.`, "error");
      return;
    }
    if (file.size < 64 * 1024 || file.size > 4 * 1024 * 1024) {
      toast(`${file.name} has an unexpected size. Check that it is a valid BIOS dump.`, "error");
      return;
    }
    accepted.push({ file, filename });
  }
  try {
    for (const { file, filename } of accepted) {
      await putSystemFile({ id: `DREAMCAST:${filename}`, system: "DREAMCAST", filename, blob: file, size: file.size, updatedAt: Date.now() });
    }
    await refreshData();
    const missing = required.filter(filename => !state.systemFiles.some(item => item.id === `DREAMCAST:${filename}` && item.blob instanceof Blob && item.blob.size));
    if (missing.length) {
      toast(`${accepted.length} Dreamcast BIOS file${accepted.length === 1 ? "" : "s"} saved. Still add: ${missing.join(" and ")}.`);
    } else {
      toast("Both Dreamcast BIOS files are saved locally and ready for Flycast.");
    }
  } catch (error) {
    toast(`Could not save Dreamcast BIOS files: ${error.message}`, "error");
  }
}

function startCoreInstall(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".wasm")) { toast("Choose a .wasm core file.", "error"); return; }
  state.pendingCoreFile = file;
  $("#coreFileName").textContent = file.name;
  $("#coreFileSize").textContent = `WEBASSEMBLY · ${formatSize(file.size)}`;
  showModal("coreModal");
}

async function saveCore() {
  const file = state.pendingCoreFile;
  if (!file) return;
  const system = $("#coreSystemSelect").value;
  try {
    const compiled = await WebAssembly.compile(await file.arrayBuffer());
    const importNamespaces = WebAssembly.Module.imports(compiled).map(item => item.module);
    const isWasiCore = importNamespaces.some(name => name.startsWith("wasi_snapshot_preview1") || name.startsWith("wasi_unstable"));
    if (!isWasiCore) {
      throw new Error("This file does not look like a WASI Preview 1 module. A standard RetroArch Emscripten core needs its matching .js loader and .wasm file; install it from the online catalog instead.");
    }
    const core = { id: id(), name: CORE_HINTS[system] || titleFromFilename(file.name), filename: file.name, system, size: file.size, addedAt: Date.now(), backend: "wasi", blob: file };
    await putCore(core);
    closeModal("coreModal");
    state.pendingCoreFile = null;
    await refreshData();
    toast(`${core.name} added for ${systemInfo(system).name}.`);
  } catch (error) { toast(`Could not save core: ${error.message}`, "error"); }
}

async function openGame(gameId) {
  const metadata = libraryGamesById.get(gameId);
  if (!metadata) return;
  let game;
  try { game = await getGameRecord(gameId); }
  catch (error) { toast(`Could not open game: ${error?.message || "Library read failed"}`, "error"); return; }
  if (!game) { toast("That game is no longer in your library.", "error"); return; }
  state.selectedGame = game;
  const info = systemInfo(game.system);
  const matchingCores = state.cores.filter(core => coreSupportsSystem(core, game.system, EMULATORJS_SYSTEMS));
  // Prefer the standard Emscripten pair installed from the online catalog.
  // The single-file WASI shim importer is an advanced/legacy path.
  const preferredBackend = game.preferredBackend || "nostalgist";
  const compatibleCore = matchingCores.find(core => core.backend === preferredBackend)
    || matchingCores.find(core => core.backend === "nostalgist")
    || matchingCores.find(core => core.backend === "emulatorjs")
    || matchingCores[0];
  $("#gameModalTitle").textContent = game.title;
  $("#gameModalSystem").textContent = info.name.toUpperCase();
  $("#gameSystemSelect").value = game.system;
  $("#gameModalMeta").textContent = `${game.filename} · ${formatSize(game.size)} · ADDED ${new Date(game.addedAt).toLocaleDateString()}`;
  renderGameModalCover(game);
  lookupGameBoxArt(game);
  const sortedCores = [...matchingCores].sort((a, b) => {
    const rank = core => core.backend === "nostalgist" ? 0 : core.backend === "emulatorjs" ? 1 : 2;
    return rank(a) - rank(b);
  });
  const coreSelect = $("#gameCoreSelect");
  if (coreSelect) {
    coreSelect.innerHTML = sortedCores.map(core => `<option value="${safeText(core.id)}">${safeText(coreDisplayName(core, game.system, EMULATORJS_SYSTEMS, systemInfo(game.system).short))}</option>`).join("");
    coreSelect.value = compatibleCore?.id || "";
    // Show the concrete profile (for example PSP · PPSSPP), not only the
    // generic multi-system runtime. Keep a single profile visible/selectable.
    coreSelect.disabled = sortedCores.length === 0;
    coreSelect.closest(".game-core-choice")?.classList.toggle("hidden", sortedCores.length === 0);
  }
  state.selectedCoreId = compatibleCore?.id || null;
  $("#launch3dsPreviewButton")?.classList.add("hidden");
  const ejsProfile = EMULATORJS_SYSTEMS[game.system];
  const ejsNote = game.system === "3DS"
    ? " 3DS uses the experimental Azahar preview and requires cross-origin isolation."
    : game.system === "PSP"
      ? " PSP uses the experimental threaded PPSSPP profile and requires cross-origin isolation. PPSSPP supports PSP CHD images in compatible builds."
      : "";
  const backendPreferenceNote = compatibleCore?.backend === "nostalgist"
    ? " RETROWEB selected the local Libretro core as the preferred backend."
    : compatibleCore?.backend === "emulatorjs"
      ? " No compatible local Libretro core is installed, so EmulatorJS is being used as the fallback."
      : "";
  $("#gameCompatibility").textContent = compatibleCore
    ? `Compatible profile: ${compatibleCore.backend === "emulatorjs" && ejsProfile ? coreDisplayName(compatibleCore, game.system, EMULATORJS_SYSTEMS, info.short) : compatibleCore.name}. Ready to launch.${ejsNote}${backendPreferenceNote}`
    : game.system === "UNKNOWN" ? "System not assigned. Choose the correct System / platform above. CHD, ISO, CUE, BIN, M3U and PBP files can belong to different consoles."
    : `No ${info.short} core installed yet. RETROWEB prefers a matching local Libretro core; install one in Core Manager. EmulatorJS is only a fallback for systems without a compatible Libretro core.`;
  $("#launchGameButton").disabled = !compatibleCore;
  $("#launchGameButton").style.opacity = compatibleCore ? "1" : ".45";
  showModal("gameModal");
}

function showPlayerError(message) {
  state.playerReady = false;
  $("#playerLoading").classList.add("hidden");
  $("#mobilePauseButton").classList.add("hidden");
  $("#touchControls").classList.add("hidden");
  $("#playerError").classList.remove("hidden");
  $("#playerErrorMessage").textContent = message;
  $("#playerStatusText").textContent = "COULD NOT START";
}

async function resolveCoreBackend(core) {
  if (core.backend === "nostalgist" || core.backend === "wasi" || core.backend === "emulatorjs") return core.backend;

  // 0.2.0 records from the single-file importer predate the explicit backend
  // field. Safely identify those old records instead of guessing and routing
  // a RetroArch Emscripten binary into the incompatible WASI host.
  let compiled;
  try {
    compiled = await WebAssembly.compile(await core.blob.arrayBuffer());
  } catch (error) {
    throw new Error(`This older imported core is not a valid WebAssembly module: ${error.message}`);
  }
  const namespaces = WebAssembly.Module.imports(compiled).map(item => item.module);
  const isWasiCore = namespaces.some(name => name.startsWith("wasi_snapshot_preview1") || name.startsWith("wasi_unstable"));
  if (!isWasiCore) {
    throw new Error("This older imported core is not a WASI Preview 1 module. It may be a standard RetroArch Emscripten .wasm file, which needs its matching .js loader. Remove this custom import and install the core from the online catalog.");
  }
  core.backend = "wasi";
  await putCore(core);
  return "wasi";
}

const SAVE_SLOT_COUNT = 3;
const AUTO_STATE_SLOT = 0;
const SRAM_AUTOSAVE_INTERVAL_MS = 20000;

function sramTypeForCore(core, system) {
  // EmulatorJS exports standard .sav battery data through its save-update hook.
  if (core?.backend === "emulatorjs") return "sav";
  return system === "DS" || /melonds/i.test(core?.coreId || "") ? "sav" : "srm";
}

function setSaveStatus(message, tone = "neutral") {
  const status = $("#saveManagerStatus");
  if (!status) return;
  status.textContent = message;
  status.dataset.tone = tone;
}

function triggerBlobDownload(blob, filename) {
  if (!(blob instanceof Blob) || !blob.size) throw new Error("There is no save data to export yet.");
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function currentSaveFileBase() {
  const name = state.currentGame?.filename || state.currentGame?.title || "game";
  return name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9._-]+/gi, "_").slice(0, 90) || "game";
}

async function persistCurrentSram({ quiet = false } = {}) {
  const game = state.currentGame;
  const runner = state.runner;
  if (!game || !runner || !state.playerReady || typeof runner.saveSRAM !== "function") return false;
  const gameId = game.id;
  const filename = `${currentSaveFileBase()}.${state.currentSramType || "srm"}`;
  const sramTypeAtStart = state.currentSramType || "srm";
  const coreIdAtStart = state.currentCore?.backend === "emulatorjs"
    ? `emulatorjs:${state.runner?.coreId || "unknown"}`
    : (state.currentCore?.coreId || "unknown");
  // If a save is already running, callers such as Exit or game switching must
  // await that same write before stopping the core, not silently skip it.
  if (state.sramSavePromise) return state.sramSavePromise;
  // An imported battery file must survive until the next launch consumes it;
  // don't let the still-running game's older RAM overwrite it in the meantime.
  if (state.pendingImportedSramGameId === game.id) return false;
  state.sramSaveInFlight = true;
  const savePromise = (async () => {
    try {
      const sram = await runner.saveSRAM();
      // Some cores simply have no battery-backed RAM for a particular title.
      if (!(sram instanceof Blob) || sram.size === 0) {
        if (!quiet) setSaveStatus("No battery-backed save data is exposed by this game/core. Save states are still available.", "warning");
        return false;
      }
      const sramType = sramTypeAtStart;
      await putSave({
        id: `${gameId}:sram`, gameId, kind: "sram", blob: sram,
        filename, sramType,
        coreId: coreIdAtStart, system: game.system,
        updatedAt: Date.now(), size: sram.size
      });
      state.lastSramSavedAt = Date.now();
      const sizeText = formatSize(sram.size);
      setSaveStatus(`Battery save auto-saved · ${sizeText} · ${new Date(state.lastSramSavedAt).toLocaleTimeString()}`, "success");
      return true;
    } catch (error) {
      console.warn("RETROWEB: battery save failed", error);
      if (!quiet) setSaveStatus(`Battery save unavailable: ${error.message}`, "warning");
      return false;
    } finally {
      // A timed-out old session must not clear or overwrite a newer session's
      // in-flight save lock.
      if (state.sramSavePromise === savePromise) {
        state.sramSaveInFlight = false;
        state.sramSavePromise = null;
      }
    }
  })();
  state.sramSavePromise = savePromise;
  return savePromise;
}

function startSramAutosave() {
  window.clearInterval(state.saveAutosaveTimer);
  state.saveAutosaveTimer = window.setInterval(() => {
    void persistCurrentSram({ quiet: true });
  }, SRAM_AUTOSAVE_INTERVAL_MS);
}

async function persistAutoState({ quiet = true } = {}) {
  const game = state.currentGame;
  const runner = state.runner;
  if (!game || !runner || !state.playerReady || typeof runner.saveState !== "function") return false;
  const gameId = game.id;
  const filename = `${currentSaveFileBase()}.auto.state`;
  const coreIdAtStart = state.currentCore?.coreId || "unknown";
  // Serialize automatic checkpoints and let exit/game-switch callers await an
  // in-progress snapshot before destroying the current emulator instance.
  if (state.stateSavePromise) return state.stateSavePromise;
  state.stateSaveInFlight = true;
  const savePromise = (async () => {
    try {
      const result = await runner.saveState();
      await putSave({
        id: `${gameId}:state:${AUTO_STATE_SLOT}`, gameId, kind: "state", slot: AUTO_STATE_SLOT,
        state: result.state, thumbnail: result.thumbnail,
        filename, coreId: coreIdAtStart, system: game.system,
        updatedAt: Date.now(), size: result.state.size, automatic: true
      });
      setSaveStatus(`Auto checkpoint updated · ${new Date().toLocaleTimeString()}`, "success");
      return true;
    } catch (error) {
      console.warn("RETROWEB: automatic state checkpoint failed", error);
      if (!quiet) setSaveStatus(`Auto checkpoint unavailable: ${error.message}`, "warning");
      return false;
    } finally {
      if (state.stateSavePromise === savePromise) {
        state.stateSaveInFlight = false;
        state.stateSavePromise = null;
      }
    }
  })();
  state.stateSavePromise = savePromise;
  return savePromise;
}

async function persistSessionSaves({ quiet = true } = {}) {
  // Keep core save APIs serialized. Some WebAssembly cores are not safe to
  // snapshot SRAM and a full save state concurrently.
  const batterySaved = await persistCurrentSram({ quiet });
  const stateSaved = await persistAutoState({ quiet });
  return { batterySaved, stateSaved };
}

async function renderSaveSlots() {
  const host = $("#saveSlotGrid");
  if (!host || !state.currentGame) return;
  let records = [];
  try { records = await getGameSaves(state.currentGame.id); }
  catch (error) { console.warn("RETROWEB: save-slot list could not be read", error); }
  const states = new Map(records.filter(record => record.kind === "state").map(record => [Number(record.slot), record]));
  const canSaveBattery = typeof state.runner?.saveSRAM === "function";
  ["#saveBatteryNowButton", "#exportBatterySaveButton", "#importBatterySaveButton"].forEach(selector => {
    const button = $(selector);
    if (button) button.disabled = !canSaveBattery;
  });
  host.innerHTML = [AUTO_STATE_SLOT, ...Array.from({ length: SAVE_SLOT_COUNT }, (_, index) => index + 1)].map(slot => {
    const record = states.get(slot);
    const label = slot === AUTO_STATE_SLOT ? "AUTO CHECKPOINT" : `SLOT ${slot}`;
    const timestamp = record?.updatedAt ? new Date(record.updatedAt).toLocaleString() : "EMPTY SLOT";
    const thumb = record?.thumbnail instanceof Blob
      ? `<img class="save-slot-thumbnail" src="${URL.createObjectURL(record.thumbnail)}" alt="${safeText(label)} screenshot">`
      : `<span class="save-slot-thumbnail-placeholder">${slot === AUTO_STATE_SLOT ? "A" : slot}</span>`;
    const fileSuffix = slot === AUTO_STATE_SLOT ? "auto" : `slot-${slot}`;
    return `<article class="save-slot-card ${record ? "is-saved" : "is-empty"} ${slot === AUTO_STATE_SLOT ? "is-auto-slot" : ""}" data-slot-card="${slot}">
      <div class="save-slot-thumb">${thumb}</div>
      <div class="save-slot-copy"><strong>${label}</strong><small>${safeText(timestamp)}</small>${record ? `<small>${formatSize(record.size || record.state?.size || 0)}</small>` : ""}</div>
      <div class="save-slot-actions"><button type="button" class="secondary-button" data-save-state-slot="${slot}" ${typeof state.runner?.saveState === "function" ? "" : "disabled"}>${slot === AUTO_STATE_SLOT ? "Checkpoint" : "Save"}</button><button type="button" class="secondary-button" data-load-state-slot="${slot}" ${record && typeof state.runner?.loadState === "function" ? "" : "disabled"}>Load</button><button type="button" class="save-slot-export" data-export-state-slot="${slot}" ${record ? "" : "disabled"} aria-label="Export ${safeText(label)}">↓</button><button type="button" class="save-slot-export" data-import-state-slot="${slot}" ${typeof state.runner?.loadState === "function" ? "" : "disabled"} title="Import state into ${safeText(label)}" aria-label="Import into ${safeText(label)}">↑</button></div>
    </article>`;
  }).join("");
  // Revoke old thumbnail URLs whenever the slot grid is rebuilt.
  host.querySelectorAll("img.save-slot-thumbnail").forEach(img => {
    const url = img.src;
    const revoke = () => URL.revokeObjectURL(url);
    img.addEventListener("load", revoke, { once: true });
    img.addEventListener("error", () => { revoke(); img.remove(); }, { once: true });
  });
}

async function saveStateToSlot(slot) {
  const game = state.currentGame;
  const runner = state.runner;
  if (!game || !runner || !state.playerReady || typeof runner.saveState !== "function") {
    setSaveStatus("Save states are not available for this custom core.", "warning");
    return;
  }
  const button = $(`[data-save-state-slot="${slot}"]`);
  if (button) { button.disabled = true; button.textContent = "Saving…"; }
  try {
    const result = await runner.saveState();
    const slotSuffix = slot === AUTO_STATE_SLOT ? "auto" : `slot-${slot}`;
    await putSave({
      id: `${game.id}:state:${slot}`, gameId: game.id, kind: "state", slot,
      state: result.state, thumbnail: result.thumbnail,
      filename: `${currentSaveFileBase()}.${slotSuffix}.state`,
      coreId: state.currentCore?.coreId || "unknown", system: game.system,
      updatedAt: Date.now(), size: result.state.size
    });
    setSaveStatus(`${slot === AUTO_STATE_SLOT ? "Auto checkpoint" : `Save state written to Slot ${slot}`} · ${formatSize(result.state.size)}`, "success");
    await renderSaveSlots();
  } catch (error) {
    console.error("RETROWEB: could not save state", error);
    setSaveStatus(`Save state failed: ${error.message}`, "warning");
    if (button) { button.disabled = false; button.textContent = "Save"; }
  }
}

async function loadStateFromSlot(slot) {
  const game = state.currentGame;
  const runner = state.runner;
  if (!game || !runner || !state.playerReady || typeof runner.loadState !== "function") return;
  try {
    const record = await getGameSave(game.id, "state", slot);
    if (!record?.state) throw new Error(`Slot ${slot} is empty.`);
    if (record.coreId && state.currentCore?.coreId && record.coreId !== state.currentCore.coreId) {
      throw new Error(`This save state was created with ${record.coreId}, but the active core is ${state.currentCore.coreId}. Launch with the original core to avoid loading an incompatible state.`);
    }
    await runner.loadState(record.state);
    const label = slot === AUTO_STATE_SLOT ? "Auto checkpoint" : `Slot ${slot}`;
    setSaveStatus(`Loaded ${label} · ${new Date(record.updatedAt).toLocaleString()}`, "success");
    toast(`${label} loaded.`);
  } catch (error) {
    console.error("RETROWEB: could not load state", error);
    setSaveStatus(`Could not load Slot ${slot}: ${error.message}`, "warning");
  }
}

async function exportStateFromSlot(slot) {
  try {
    const record = await getGameSave(state.currentGame?.id, "state", slot);
    if (!record?.state) throw new Error(slot === AUTO_STATE_SLOT ? "The auto checkpoint is empty." : `Slot ${slot} is empty.`);
    triggerBlobDownload(record.state, record.filename || `${currentSaveFileBase()}.${slot === AUTO_STATE_SLOT ? "auto" : `slot-${slot}`}.state`);
    toast(`${slot === AUTO_STATE_SLOT ? "Auto checkpoint" : `Slot ${slot}`} exported.`);
  } catch (error) { setSaveStatus(error.message, "warning"); }
}

async function exportBatterySave() {
  if (!state.currentGame) return;
  // Get a fresh snapshot so the download includes the most recent play.
  await persistCurrentSram();
  const record = await getGameSave(state.currentGame.id, "sram");
  if (!record?.blob?.size) { setSaveStatus("No battery save exists for this game yet.", "warning"); return; }
  triggerBlobDownload(record.blob, record.filename || `${currentSaveFileBase()}.${record.sramType || "srm"}`);
  toast("Battery save exported.");
}

async function importBatterySave(file) {
  if (!file || !state.currentGame) return;
  const game = state.currentGame;
  const extension = file.name.split(".").pop().toLowerCase();
  if (!['srm', 'sav'].includes(extension)) {
    setSaveStatus("Choose a .srm or .sav battery-save file.", "warning");
    return;
  }
  if (!file.size) { setSaveStatus("That save file is empty.", "warning"); return; }
  // Wait for any periodic snapshot already in flight so it cannot finish after
  // this import and overwrite the file the user explicitly chose.
  if (state.sramSavePromise) await state.sramSavePromise;
  if (state.currentGame?.id !== game.id) throw new Error("The active game changed before the save import finished. Try again.");
  const sramType = extension === "sav" ? "sav" : "srm";
  await putSave({
    id: `${game.id}:sram`, gameId: game.id, kind: "sram",
    blob: file, filename: `${currentSaveFileBase()}.${sramType}`, sramType,
    coreId: state.currentCore?.coreId || "unknown", system: game.system,
    updatedAt: Date.now(), size: file.size, imported: true
  });
  state.pendingImportedSramGameId = game.id;
  setSaveStatus(`Imported ${file.name}. Close and relaunch the game to load this battery save.`, "success");
  toast("Battery save imported for the next launch.");
}

async function importStateFile(slot, file) {
  if (!file || !state.currentGame) return;
  if (!/\.state(?:[0-9]+)?$/i.test(file.name)) {
    setSaveStatus("Choose a RetroArch .state or numbered .state1/.state2 file.", "warning");
    return;
  }
  if (!file.size) { setSaveStatus("That state file is empty.", "warning"); return; }
  await putSave({
    id: `${state.currentGame.id}:state:${slot}`, gameId: state.currentGame.id, kind: "state", slot,
    state: file, thumbnail: null, filename: `${currentSaveFileBase()}.${slot === AUTO_STATE_SLOT ? "auto" : `slot-${slot}`}.state`,
    coreId: state.currentCore?.coreId || "unknown", system: state.currentGame.system,
    updatedAt: Date.now(), size: file.size, imported: true
  });
  await renderSaveSlots();
  setSaveStatus(`Imported state into Slot ${slot}. Load it when ready.`, "success");
}

async function launchSelectedGame() {
  const game = state.selectedGame;
  if (!game) return;
  if (closePlayerTask) await closePlayerTask;
  // Finish the previous emulator before reusing the player window. Emscripten
  // owns its WebGL context until exit() completes.
  if (state.runner) {
    const previousRunner = state.runner;
    const saveResult = await settleWithin(persistSessionSaves({ quiet: true }), PLAYER_CLOSE_SAVE_TIMEOUT_MS);
    if (!saveResult.settled) {
      console.warn("RETROWEB: game-switch save timed out; continuing to core shutdown");
      releaseTimedOutSaveLocks();
    }
    window.clearInterval(state.saveAutosaveTimer);
    state.saveAutosaveTimer = 0;
    releaseSentKeyboardActions();
    releaseSentControllerActions();
    state.runner = null;
    const stopResult = await settleWithin(previousRunner.stop(), PLAYER_CLOSE_STOP_TIMEOUT_MS);
    if (!stopResult.settled) console.warn("RETROWEB: game-switch core shutdown timed out");
  }
  const matchingCores = state.cores.filter(item => coreSupportsSystem(item, game.system, EMULATORJS_SYSTEMS));
  const chosenCoreId = state.selectedCoreId || $("#gameCoreSelect")?.value;
  const core = matchingCores.find(item => item.id === chosenCoreId)
    || matchingCores.find(item => item.backend === "nostalgist")
    || matchingCores.find(item => item.backend === "emulatorjs")
    || matchingCores[0];
  if (!core) { toast("No matching core installed for this game.", "error"); return; }
  closeModal("gameModal");
  $("#playerGameTitle").textContent = game.title.toUpperCase();
  $("#pauseMenuGameName").textContent = game.title;
  $("#playerCoreLabel").textContent = core.name.toUpperCase();
  $("#pauseOverlay").classList.add("hidden");
  $("#mobilePauseButton").setAttribute("aria-label", "Open pause menu");
  state.playerReady = false;
  state.pauseTransitionInProgress = false;
  state.stateSaveInFlight = false;
  state.sramSaveInFlight = false;
  state.currentGame = game;
  state.currentCore = core;
  state.currentSramType = sramTypeForCore(core, game.system);
  state.lastSramSavedAt = 0;
  state.sramSaveInFlight = false;
  state.sentControllerActions.clear();
  state.sentKeyboardActions.clear();
  state.lastControllerRunner = null;
  state.lastPauseCombo = false;
  $("#playerLoading").classList.remove("hidden");
  $("#mobilePauseButton").classList.add("hidden");
  $("#touchControls").classList.add("hidden");
  $("#pauseButton").classList.remove("hidden");
  $("#muteButton").classList.remove("hidden");
  $("#playerError").classList.add("hidden");
  $("#playerLoadingText").textContent = "Loading browser emulator runtime...";
  $("#playerStatusText").textContent = "CORE INITIALIZING";
  $(".save-manager")?.classList.remove("emulatorjs-save-manager");
  closeDisplaySettings();
  applyPlayerWindowSize();
  showModal("playerModal");
  try {
    const backend = await resolveCoreBackend(core);
    // WebGL and Canvas2D contexts cannot share a canvas. Keep one canvas per
    // backend so switching between catalog Emscripten cores and advanced WASI
    // modules never leaves the player with a context that cannot be recreated.
    const usesNostalgist = backend === "nostalgist";
    const usesEmulatorJS = backend === "emulatorjs";
    const screenFrame = $(".screen-frame");
    if (!screenFrame) throw new Error("The player screen container is missing. Reload RETROWEB and try again.");
    screenFrame.querySelectorAll("canvas, iframe.emulatorjs-frame").forEach(surface => surface.remove());
    const onStatus = text => { $("#playerLoadingText").textContent = text; $("#playerStatusText").textContent = text.toUpperCase(); };
    let gameCanvas = null;
    if (!usesEmulatorJS) {
      // Keep a fresh canvas for each Canvas/WebGL session. EmulatorJS lives in
      // its own iframe so it cannot mutate RETROWEB's DOM or event handlers.
      gameCanvas = document.createElement("canvas");
      gameCanvas.id = usesNostalgist ? "gameCanvas" : "wasiCanvas";
      gameCanvas.width = 640;
      gameCanvas.height = 480;
      gameCanvas.setAttribute("aria-label", usesNostalgist ? "Emulated game video" : "Custom WASI core video");
      gameCanvas.style.display = "block";
      const screenGlow = screenFrame.querySelector(".screen-glow");
      screenFrame.insertBefore(gameCanvas, screenGlow || screenFrame.firstChild);
      $("#gameCanvas")?.classList.toggle("hidden", !usesNostalgist);
      $("#wasiCanvas")?.classList.toggle("hidden", usesNostalgist);
      watchDisplayCanvas(gameCanvas);
    } else {
      $("#gameCanvas")?.classList.add("hidden");
      $("#wasiCanvas")?.classList.add("hidden");
    }
    if (usesEmulatorJS) {
      state.runner = new EmulatorJSRunner({
        container: screenFrame,
        onStatus,
        onSaveUpdate: async payload => {
          const filename = `${(game.title || game.filename).replace(/[^a-z0-9_-]+/gi, "_")}.sav`;
          await putSave({
            id: `${game.id}:sram`, gameId: game.id, kind: "sram", blob: payload.blob,
            filename, sramType: "sav", coreId: `emulatorjs:${payload.core}`, system: game.system,
            updatedAt: Date.now(), size: payload.blob.size, sourceHash: payload.hash, backend: "emulatorjs"
          });
          setSaveStatus(`EmulatorJS battery data mirrored to RETROWEB · ${formatSize(payload.blob.size)}`, "success");
        }
      });
      state.runner.gameId = game.id;
      await state.runner.start(core, game, state.systemFiles, state.keyboardSettings, state.controllerSettings, activeGamepad()?.index ?? -1);
      setSaveStatus("EmulatorJS keyboard bindings are synced from Controllers. Use its built-in toolbar for save states and save-file import/export; battery updates are mirrored into RETROWEB.", "neutral");
    } else if (usesNostalgist) {
      let biosFiles = [];
      if (core.coreId === "flycast") {
        if (!window.crossOriginIsolated) {
          throw new Error("Dreamcast needs cross-origin isolation (COOP + COEP headers). Close RETROWEB and start it with the included serve.bat (Windows) or `python serve.py`, then reopen http://localhost:8000.");
        }
        const gl = document.createElement("canvas").getContext("webgl2");
        if (!gl) throw new Error("Dreamcast Flycast WASM requires WebGL 2, which this browser/device does not provide.");
        const boot = state.systemFiles.find(file => file.id === "DREAMCAST:dc_boot.bin");
        const flash = state.systemFiles.find(file => file.id === "DREAMCAST:dc_flash.bin");
        if (!boot || !flash) throw new Error("Dreamcast needs your own legally dumped BIOS files named dc_boot.bin and dc_flash.bin. Open Core Manager and choose Add Dreamcast BIOS files first.");
        biosFiles = [boot, flash];
      }
      state.runner = new NostalgistRunner({ canvas: gameCanvas, onStatus });
      state.runner.gameId = game.id;
      const previousBatterySave = await getGameSave(game.id, "sram");
      const launchSram = previousBatterySave?.blob instanceof Blob && previousBatterySave.blob.size
        ? previousBatterySave.blob : null;
      if (launchSram) {
        state.currentSramType = previousBatterySave.sramType || state.currentSramType;
        setSaveStatus(`Restoring battery save · ${formatSize(launchSram.size)}`, "success");
      } else {
        setSaveStatus("Battery auto-save is ready. Save states are available from this menu.", "neutral");
      }
      await state.runner.start(core, game, state.keyboardSettings, biosFiles, state.controllerSettings, activeGamepad()?.index ?? 0, game.system, {
        sram: launchSram, sramType: state.currentSramType
      });
      if (previousBatterySave?.imported && state.pendingImportedSramGameId === game.id) state.pendingImportedSramGameId = null;
    } else {
      const { RetroWebLibretro } = await import("./libretro.js?v=0.5.41");
      state.runner = new RetroWebLibretro({
        canvas: gameCanvas,
        onStatus,
        onError: error => showPlayerError(error.message || String(error)),
        isMuted: () => state.muted,
        keyboardSettings: state.keyboardSettings,
        system: game.system
      });
      state.runner.gameId = game.id;
      const [coreBuffer, gameFile] = await Promise.all([core.blob.arrayBuffer(), Promise.resolve(game.blob)]);
      await state.runner.start(coreBuffer, gameFile);
    }
    state.playerReady = true;
    if (typeof state.runner.saveSRAM === "function") startSramAutosave();
    else {
      window.clearInterval(state.saveAutosaveTimer);
      state.saveAutosaveTimer = 0;
      if (!usesEmulatorJS) setSaveStatus("This custom WASI core does not expose persistent battery-save or save-state APIs.", "warning");
    }
    await renderSaveSlots();
    const saveManager = $(".save-manager");
    if (saveManager) saveManager.classList.toggle("emulatorjs-save-manager", usesEmulatorJS);
    $("#playerLoading").classList.add("hidden");
    $("#mobilePauseButton").classList.toggle("hidden", usesEmulatorJS);
    $("#touchControls").classList.toggle("hidden", usesEmulatorJS);
    $("#pauseButton").classList.toggle("hidden", usesEmulatorJS);
    $("#muteButton").classList.toggle("hidden", usesEmulatorJS);
    $("#playerStatusText").textContent = usesEmulatorJS ? `EMULATORJS · ${core.name.toUpperCase()}` : "RUNNING";
    // Remove focus from the Launch button/modal so the next keyboard press
    // is treated as gameplay input rather than UI activation.
    document.activeElement?.blur?.();
    toast(`${game.title} is running · ESC to pause.`);
  } catch (error) {
    console.error(error);
    const failedRunner = state.runner;
    state.runner = null;
    window.clearInterval(state.saveAutosaveTimer);
    state.saveAutosaveTimer = 0;
    state.currentGame = null;
    state.currentCore = null;
    try { await failedRunner?.stop(); } catch (stopError) { console.warn("RETROWEB: cleanup after launch failure failed", stopError); }
    showPlayerError(error.message || "An unexpected error occurred while starting the emulator.");
  }
}

function releaseTimedOutSaveLocks() {
  // The underlying core promise may still settle later, but a stuck operation
  // from the previous game must not block saves in the next game.
  state.sramSavePromise = null;
  state.sramSaveInFlight = false;
  state.stateSavePromise = null;
  state.stateSaveInFlight = false;
}

function settleWithin(promise, timeoutMs) {
  let timer = 0;
  const observed = Promise.resolve(promise).then(
    value => ({ settled: true, value }),
    error => ({ settled: true, error })
  );
  const timeout = new Promise(resolve => {
    timer = window.setTimeout(() => resolve({ settled: false }), timeoutMs);
  });
  return Promise.race([observed, timeout]).finally(() => window.clearTimeout(timer));
}

function closePlayer() {
  if (closePlayerTask) return closePlayerTask;
  closePlayerTask = Promise.resolve().then(async () => {
    const runner = state.runner;
    const exitButtons = [$("#exitPlayerButton"), $("#exitPausedGameButton"), $("#playerErrorExitButton")].filter(Boolean);
    const previousLabels = exitButtons.map(button => button.textContent);
    state.closingPlayer = true;
    state.pauseTransitionInProgress = true;
    exitButtons.forEach(button => {
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.textContent = button.id === "exitPlayerButton" ? "…" : "Saving & closing…";
    });
    closeDisplaySettings();
    displayCanvasObserver?.disconnect();
    displayCanvasObserver = null;
    window.clearInterval(state.saveAutosaveTimer);
    state.saveAutosaveTimer = 0;
    releaseSentKeyboardActions();
    releaseSentControllerActions();
    // Prevent further game input while the final snapshots are attempted.
    try { runner?.pause?.(); } catch (error) { console.debug("RETROWEB: pause before exit was unavailable", error); }
    $("#playerStatusText").textContent = "SAVING & CLOSING";
    toast("Saving game and closing player…");

    try {
      if (state.playerReady && runner) {
        // Keep emulator save calls sequential and bounded. Some browser cores
        // take unusually long to serialize a state; they must not trap the UI.
        const saveResult = await settleWithin(persistSessionSaves({ quiet: true }), PLAYER_CLOSE_SAVE_TIMEOUT_MS);
        if (!saveResult.settled) {
          console.warn("RETROWEB: final save timed out; closing without waiting for the remaining snapshot");
          releaseTimedOutSaveLocks();
          toast("Final save is taking too long. Closing the game now; your latest completed autosave is kept.", "error");
        } else if (saveResult.error) {
          console.warn("RETROWEB: final save failed during close", saveResult.error);
        }
      }

      state.runner = null;
      state.playerReady = false;
      state.pauseTransitionInProgress = false;
      state.sentControllerActions.clear();
      state.lastControllerRunner = null;
      state.lastPauseCombo = false;
      if (runner?.stop) {
        const stopResult = await settleWithin(runner.stop(), PLAYER_CLOSE_STOP_TIMEOUT_MS);
        if (!stopResult.settled) console.warn("RETROWEB: emulator shutdown timed out; closing the player UI anyway");
        else if (stopResult.error) console.warn("RETROWEB: emulator shutdown failed", stopResult.error);
      }
    } catch (error) {
      console.error("RETROWEB: close sequence failed; forcing player cleanup", error);
      try {
        const stopResult = runner?.stop ? await settleWithin(runner.stop(), PLAYER_CLOSE_STOP_TIMEOUT_MS) : { settled: true };
        if (!stopResult.settled) console.warn("RETROWEB: forced emulator shutdown timed out");
      } catch (stopError) { console.warn("RETROWEB: forced emulator shutdown failed", stopError); }
    } finally {
      state.runner = null;
      state.playerReady = false;
      state.pauseTransitionInProgress = false;
      state.closingPlayer = false;
      state.currentGame = null;
      state.currentCore = null;
      if (state.pendingImportedSramGameId === runner?.gameId) state.pendingImportedSramGameId = null;
      if (document.fullscreenElement === $(".player-window")) {
        const fullscreenResult = await settleWithin(document.exitFullscreen(), 900);
        if (!fullscreenResult.settled) console.debug("RETROWEB: fullscreen exit timed out");
      }
      $("#pauseOverlay").classList.add("hidden");
      $("#mobilePauseButton").classList.add("hidden");
      $("#touchControls").classList.add("hidden");
      closeModal("playerModal");
      $("#pauseButton").innerHTML = "Ⅱ <span>Pause</span>";
      exitButtons.forEach((button, index) => {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        if (button.id === "exitPlayerButton") button.textContent = "×";
        else button.textContent = previousLabels[index] || (button.id === "exitPausedGameButton" ? "Exit to library" : "Back to library");
      });
    }
  }).finally(() => { closePlayerTask = null; });
  return closePlayerTask;
}

function bindTouchControls() {
  $$(".touch-controls [data-pad]").forEach(button => {
    const pad = Number(button.dataset.pad);
    const touchNames = { 0: "b", 1: "y", 2: "select", 3: "start", 4: "up", 5: "down", 6: "left", 7: "right", 8: "a", 9: "x", 10: "l", 11: "r" };
    const down = event => {
      event.preventDefault();
      if (!state.playerReady) return;
      if (state.runner?.pressDown) state.runner.pressDown(touchNames[pad]);
      else state.runner?.touchButtons.add(pad);
      button.setPointerCapture?.(event.pointerId);
    };
    const up = event => {
      event.preventDefault();
      if (!state.playerReady) return;
      if (state.runner?.pressUp) state.runner.pressUp(touchNames[pad]);
      else state.runner?.touchButtons.delete(pad);
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("lostpointercapture", up);
  });
}

function updateClock() {
  const now = new Date();
  $("#footerClock").textContent = `LOCAL · ${now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
}

function bindEvents() {
  $("#heroAddGame").addEventListener("click", () => $("#gameFileInput").click());
  $("#emptyAddGame").addEventListener("click", () => $("#gameFileInput").click());
  $("#heroAddCore").addEventListener("click", () => $("#coreFileInput").click());
  $("#emptyAddCore").addEventListener("click", () => openView("cores"));
  $("#addCoreButton").addEventListener("click", () => $("#coreFileInput").click());
  $("#coreEmptyAdd").addEventListener("click", () => $("#coreFileInput").click());
  $("#onlineCoreGrid").addEventListener("click", event => {
    const installButton = event.target.closest("[data-install-online-core]");
    if (installButton) { installOnlineCore(installButton.dataset.installOnlineCore); return; }
    if (event.target.closest("[data-import-dreamcast-bios]")) { $("#systemBiosInput").click(); return; }
    if (event.target.closest("[data-import-dreamcast-games]")) { $("#dreamcastGameInput").click(); return; }
  });
  $("#gameFileInput").addEventListener("change", event => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    void importGames(files).catch(error => {
      console.error("Batch game import failed:", error);
      toast(`Game import stopped: ${error?.message || "Unexpected error"}`, "error");
    });
  });
  $("#dreamcastGameInput").addEventListener("change", event => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    void importGames(files, "DREAMCAST").catch(error => {
      console.error("Dreamcast batch import failed:", error);
      toast(`Dreamcast import stopped: ${error?.message || "Unexpected error"}`, "error");
    });
  });
  $("#dismissImportProgress").addEventListener("click", () => {
    if (!state.importBatch?.finished) return;
    state.importBatch = null;
    renderImportProgress(null);
  });
  $("#systemBiosInput").addEventListener("change", event => { importDreamcastBios(event.target.files); event.target.value = ""; });
  $("#importEmulatorJSBiosButton")?.addEventListener("click", () => $("#emulatorJSBiosInput")?.click());
  $("#emulatorJSBiosInput")?.addEventListener("change", event => { void importEmulatorJSBios(event.target.files); event.target.value = ""; });
  $("#coreFileInput").addEventListener("change", event => { startCoreInstall(event.target.files?.[0]); event.target.value = ""; });
  $("#coverFileInput").addEventListener("change", event => { saveManualBoxArt(event.target.files?.[0]); event.target.value = ""; });
  $("#saveCoreButton").addEventListener("click", saveCore);
  $("#recheckLegacyArcadeButton")?.addEventListener("click", () => {
    void rescanLegacyArcadeArchives({ force: true, notify: true }).catch(error => {
      console.error("Manual Arcade archive recheck failed:", error);
      setLegacyArcadeRescanStatus(`Recheck failed: ${error?.message || "Unexpected error"}`);
      toast("Could not recheck old Arcade archives.", "error");
    });
  });
  $("#gameSearch").addEventListener("input", scheduleLibraryFilterRender);
  $$(".nav-item").forEach(button => button.addEventListener("click", () => openView(button.dataset.view)));
  $$(".platform-filter").forEach(button => button.addEventListener("click", () => { state.activeFilter = button.dataset.system; renderLibrary(true); }));
  $("#gridViewButton").addEventListener("click", () => setLayout("grid"));
  $("#listViewButton").addEventListener("click", () => setLayout("list"));
  $("#gameGrid").addEventListener("click", event => { const card = event.target.closest("[data-game-id]"); if (card) openGame(card.dataset.gameId); });
  $("#gameList").addEventListener("click", event => { const row = event.target.closest("[data-game-id]"); if (row) openGame(row.dataset.gameId); });
  $("#gameGrid").addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { const card = event.target.closest("[data-game-id]"); if (card) openGame(card.dataset.gameId); } });
  $("#gameList").addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { const row = event.target.closest("[data-game-id]"); if (row) openGame(row.dataset.gameId); } });
  $("#coreList").addEventListener("click", async event => { const button = event.target.closest("[data-remove-core]"); if (!button) return; const core = state.cores.find(item => item.id === button.dataset.removeCore); if (core && confirm(`Remove ${core.name} from RETROWEB?`)) { await deleteCore(core.id); await refreshData(); toast("Core removed."); } });
  $("#launchGameButton").addEventListener("click", launchSelectedGame);
  $("#gameCoreSelect").addEventListener("change", event => { state.selectedCoreId = event.target.value || null; });
  $("#gameSystemSelect").innerHTML = `<option value="UNKNOWN">Choose system…</option>` + Object.entries(SYSTEMS).filter(([key]) => key !== "CUSTOM" && key !== "UNKNOWN").map(([key, system]) => `<option value="${safeText(key)}">${safeText(system.name)}</option>`).join("");
  $("#gameSystemSelect").addEventListener("change", async event => {
    const game = state.selectedGame;
    const nextSystem = event.target.value;
    if (!game || !SYSTEMS[nextSystem] || game.system === nextSystem) return;
    game.system = nextSystem;
    state.selectedCoreId = null;
    await putGame(game);
    await refreshData();
    await openGame(game.id);
    toast(`Assigned ${game.title} to ${systemInfo(nextSystem).name}.`);
  });
  $("#changeCoverButton").addEventListener("click", () => $("#coverFileInput").click());
  $("#removeGameButton").addEventListener("click", async () => { if (!state.selectedGame) return; if (confirm(`Remove ${state.selectedGame.title} from your library?`)) { await deleteGame(state.selectedGame.id); closeModal("gameModal"); await refreshData(); toast("Game removed from your library."); } });
  $$("[data-close]").forEach(button => button.addEventListener("click", () => closeModal(button.dataset.close)));
  $$(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", event => { if (event.target === backdrop && backdrop.id !== "playerModal") closeModal(backdrop.id); }));
  $("#helpButton").addEventListener("click", () => showModal("helpModal"));
  $$('[data-open-view]').forEach(button => button.addEventListener("click", () => openView(button.dataset.openView)));
  $$('[data-copy]').forEach(button => button.addEventListener("click", async () => {
    const text = button.dataset.copy || "";
    try {
      await navigator.clipboard.writeText(text);
      const old = button.textContent;
      button.textContent = "COPIED";
      setTimeout(() => { button.textContent = old; }, 1300);
      toast("Copied to clipboard.");
    } catch {
      toast("Clipboard access is unavailable. Select and copy the command manually.", "error");
    }
  }));
  $("#exitPlayerButton").addEventListener("click", event => { event.preventDefault(); void closePlayer(); });
  // The pause overlay has its own Exit to library button. It is not inside a
  // data-close modal, so it needs an explicit click handler like the topbar X.
  $("#exitPausedGameButton").addEventListener("click", event => { event.preventDefault(); void closePlayer(); });
  $("#playerErrorExitButton").addEventListener("click", event => { event.preventDefault(); void closePlayer(); });
  $("#pauseButton").addEventListener("click", () => togglePauseMenu());
  $("#mobilePauseButton").addEventListener("click", () => togglePauseMenu());
  $("#resumeGameButton").addEventListener("click", () => togglePauseMenu(false));
  $("#saveBatteryNowButton").addEventListener("click", async () => {
    const saved = await persistCurrentSram();
    if (saved) toast("Battery save written to this browser.");
  });
  $("#exportBatterySaveButton").addEventListener("click", exportBatterySave);
  $("#importBatterySaveButton").addEventListener("click", () => $("#batterySaveFileInput").click());
  $("#batterySaveFileInput").addEventListener("change", event => {
    const file = event.target.files?.[0];
    void importBatterySave(file).catch(error => setSaveStatus(error.message, "warning"));
    event.target.value = "";
  });
  $("#saveSlotGrid").addEventListener("click", event => {
    const saveButton = event.target.closest("[data-save-state-slot]");
    const loadButton = event.target.closest("[data-load-state-slot]");
    const exportButton = event.target.closest("[data-export-state-slot]");
    const importButton = event.target.closest("[data-import-state-slot]");
    if (saveButton) void saveStateToSlot(Number(saveButton.dataset.saveStateSlot));
    else if (loadButton) void loadStateFromSlot(Number(loadButton.dataset.loadStateSlot));
    else if (exportButton) void exportStateFromSlot(Number(exportButton.dataset.exportStateSlot));
    else if (importButton) {
      state.importingStateSlot = Number(importButton.dataset.importStateSlot);
      $("#stateFileInput").click();
    }
  });
  $("#stateFileInput").addEventListener("change", event => {
    const file = event.target.files?.[0];
    const slot = state.importingStateSlot;
    state.importingStateSlot = null;
    if (file && slot !== null) void importStateFile(slot, file).catch(error => setSaveStatus(error.message, "warning"));
    event.target.value = "";
  });
  $("#pauseDisplaySettingsButton").addEventListener("click", async () => {
    togglePauseMenu(true);
    if (document.fullscreenElement === $(".player-window")) {
      try { await document.exitFullscreen(); } catch (error) { console.warn("RETROWEB: could not exit fullscreen for display settings", error); }
    }
    // Keep emulation paused but uncover the display panel so it is interactive.
    $("#pauseOverlay").classList.add("hidden");
    openDisplaySettings();
  });
  $("#pauseFullscreenButton").addEventListener("click", async () => {
    const target = $(".player-window");
    try {
      if (!document.fullscreenElement) {
        closeDisplaySettings();
        await target.requestFullscreen({ navigationUI: "hide" });
      }
      else await document.exitFullscreen();
    } catch { toast("Browser fullscreen is unavailable. You can keep playing in the windowed player.", "error"); }
  });
  $("#muteButton").addEventListener("click", () => { state.muted = !state.muted; state.runner?.setMuted(state.muted); $("#muteButton").innerHTML = state.muted ? "♪ <span>Unmute</span>" : "♫ <span>Mute</span>"; });
  $("#fullscreenButton").addEventListener("click", async () => {
    const target = $(".player-window");
    try {
      if (!document.fullscreenElement) {
        closeDisplaySettings();
        await target.requestFullscreen({ navigationUI: "hide" });
      }
      else await document.exitFullscreen();
    } catch { toast("Browser fullscreen is unavailable. You can keep playing in the windowed player.", "error"); }
  });
  $("#displaySettingsButton").addEventListener("click", () => {
    if ($("#displaySettingsPanel").classList.contains("hidden")) openDisplaySettings();
    else closeDisplaySettings();
  });
  $("#closeDisplaySettingsButton").addEventListener("click", closeDisplaySettings);
  $("#displayScaleSelect").addEventListener("change", event => {
    const nextScale = Number(event.target.value);
    if (![1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4].includes(nextScale)) return;
    state.displaySettings.scale = nextScale;
    saveDisplaySettings();
    applyDisplayScaling();
  });
  $("#displaySmoothing").addEventListener("change", event => {
    state.displaySettings.smoothing = event.target.checked;
    saveDisplaySettings();
    applyDisplayScaling();
  });
  $("#windowSizePreset").addEventListener("change", event => {
    if (event.target.value === "fit") { fitPlayerWindowToScreen(); return; }
    const match = /^(\d+)x(\d+)$/.exec(event.target.value);
    if (!match) return;
    $("#windowWidthInput").value = match[1];
    $("#windowHeightInput").value = match[2];
    applyManualWindowSize();
  });
  $("#applyWindowSizeButton").addEventListener("click", applyManualWindowSize);
  $("#fitWindowButton").addEventListener("click", fitPlayerWindowToScreen);
  ["#windowWidthInput", "#windowHeightInput"].forEach(selector => {
    $(selector).addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyManualWindowSize();
      }
    });
    $(selector).addEventListener("input", () => { $("#windowSizePreset").value = "custom"; });
  });
  document.addEventListener("pointerdown", event => {
    const panel = $("#displaySettingsPanel");
    if (!panel.classList.contains("hidden") && !panel.contains(event.target) && !$("#displaySettingsButton").contains(event.target)) {
      closeDisplaySettings();
    }
  });
  document.addEventListener("fullscreenchange", () => {
    const isPlayerFullscreen = document.fullscreenElement === $(".player-window");
    const exitedPlayerFullscreen = wasPlayerFullscreen && !isPlayerFullscreen;
    wasPlayerFullscreen = isPlayerFullscreen;
    if (isPlayerFullscreen) closeDisplaySettings();
    applyPlayerWindowSize();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      applyDisplayScaling();
      // Most browsers reserve Escape to exit fullscreen and may not dispatch
      // that key event to the page. Recreate the expected Escape -> options
      // behavior on the corresponding fullscreen exit as a safe fallback.
      if (exitedPlayerFullscreen && $("#playerModal").classList.contains("open") && state.playerReady && state.runner && !state.runner.paused) {
        togglePauseMenu(true);
      }
    }));
  });
  window.addEventListener("resize", () => {
    applyPlayerWindowSize();
    requestAnimationFrame(applyDisplayScaling);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void persistSessionSaves({ quiet: true });
  });
  window.addEventListener("pagehide", () => {
    // The periodic and visibility saves are the durable path; pagehide is a
    // final best-effort flush for normal tab/window closes.
    void persistSessionSaves({ quiet: true });
  });
  if ("ResizeObserver" in window) {
    playerFrameObserver = new ResizeObserver(() => requestAnimationFrame(applyDisplayScaling));
    const screenFrame = $(".screen-frame");
    if (screenFrame) playerFrameObserver.observe(screenFrame);
  }
  $("#scanControllerButton").addEventListener("click", () => {
    const pad = activeGamepad();
    if (pad) {
      $("#controllerRemapStatus").textContent = `Detected ${pad.id}. You can now remap any action.`;
      toast("Controller detected.");
    } else {
      $("#controllerConnectionHint").textContent = "Now press any button or move a stick on your controller, then click Scan again.";
      $("#controllerRemapStatus").textContent = "Waiting for controller input. Some browsers wake the Gamepad API only after the first physical button press.";
    }
    renderControllers();
  });
  $("#controllerMappingGrid").addEventListener("click", event => {
    const button = event.target.closest("[data-remap-action]");
    if (button) beginControllerRemap(button.dataset.remapAction);
  });
  $("#analogStickMappingGrid").addEventListener("click", event => {
    const remap = event.target.closest("[data-remap-analog]");
    if (remap) { beginAnalogStickRemap(remap.dataset.remapAnalog); return; }
    const invert = event.target.closest("[data-invert-analog]");
    if (invert) {
      const key = invert.dataset.invertAnalog;
      const current = state.controllerSettings.analog[key] || DEFAULT_CONTROLLER_SETTINGS.analog[key];
      state.controllerSettings.analog[key] = { ...current, invert: !current.invert };
      saveCurrentControllerSettings();
      $("#analogStickRemapStatus").textContent = `${key} axis ${state.controllerSettings.analog[key].invert ? "inverted" : "normal"}.`;
    }
  });
  const handleKeyboardRemapClick = event => {
    const button = event.target.closest("[data-keyboard-remap-action]");
    if (button) beginKeyboardRemap(button.dataset.keyboardRemapAction);
  };
  $("#keyboardMappingGrid").addEventListener("click", handleKeyboardRemapClick);
  $("#keyboardAnalogMappingGrid").addEventListener("click", handleKeyboardRemapClick);
  $("#resetKeyboardButton").addEventListener("click", () => {
    state.keyboardSettings = JSON.parse(JSON.stringify(DEFAULT_KEYBOARD_SETTINGS));
    state.remappingKeyboardAction = null;
    saveCurrentKeyboardSettings();
    $("#keyboardRemapStatus").textContent = "Default keyboard layout restored and saved.";
    $("#keyboardAnalogRemapStatus").textContent = "Defaults restored: I/K/J/L = left stick; T/G/F/H = right stick.";
    toast("Keyboard and joystick keys reset.");
  });
  $("#resetControllerButton").addEventListener("click", () => {
    state.controllerSettings = JSON.parse(JSON.stringify(DEFAULT_CONTROLLER_SETTINGS));
    state.remappingAction = null;
    state.remappingAnalogAction = null;
    saveCurrentControllerSettings();
    $("#controllerRemapStatus").textContent = "Default standard-gamepad mapping restored, including both analog sticks.";
    $("#analogStickRemapStatus").textContent = "Default left/right stick axes restored.";
    toast("Controller mapping reset.");
  });
  $("#controllerDeadzone").addEventListener("input", event => {
    state.controllerSettings.deadzone = Number(event.target.value) / 100;
    $("#controllerDeadzoneValue").textContent = `${event.target.value}%`;
    saveCurrentControllerSettings();
  });
  $("#accentSelect").addEventListener("change", event => { document.documentElement.dataset.accent = event.target.value; localStorage.setItem("retroweb-accent", event.target.value); });
  $("#reduceMotion").addEventListener("change", event => { document.body.classList.toggle("reduce-motion", event.target.checked); localStorage.setItem("retroweb-reduce-motion", String(event.target.checked)); });
  $("#saveSteamGridDbKeyButton").addEventListener("click", saveAndTestSteamGridDbKey);
  $("#steamGridDbKeyInput").addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); saveAndTestSteamGridDbKey(); } });
  $("#forgetSteamGridDbKeyButton").addEventListener("click", () => {
    clearSteamGridDbApiKey();
    $("#steamGridDbKeyInput").value = "";
    syncSteamGridDbSettingsUI("SteamGridDB key removed. Existing cached cover images remain in your library.");
    toast("SteamGridDB key forgotten.");
  });
  $("#retryMissingArtworkButton").addEventListener("click", () => {
    if (!getSteamGridDbApiKey()) { syncSteamGridDbSettingsUI("Add and verify a SteamGridDB API key before retrying missing library artwork."); return; }
    syncSteamGridDbSettingsUI("Retrying missing artwork for visible games. Remaining covers will be checked as you scroll…");
    lookupMissingBoxArt();
  });
  $("#clearLibraryButton").addEventListener("click", async () => { if (!confirm("Clear every imported game and core from this browser? This cannot be undone.")) return; await clearAllData(); await refreshData(); toast("Local library cleared."); });
  document.addEventListener("keydown", event => {
    if (state.remappingKeyboardAction) { captureKeyboardRemap(event); return; }
    const playerOpen = $("#playerModal").classList.contains("open");

    if (event.key === "Escape" && playerOpen) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) {
        closeDisplaySettings();
        togglePauseMenu();
      }
      return;
    }

    // Nostalgist sessions consume all mapped keyboard keys through RetroArch's
    // native keyboard bridge. Prevent browser defaults without stopping event
    // propagation, so analog-stick keys reach RetroArch as analog directions.
    if (playerOpen && state.playerReady && state.runner?.nativeKeyboardInput &&
        !state.runner.paused && !isInteractiveKeyboardTarget(event.target) &&
        ALL_KEYBOARD_ACTIONS.some(action => state.keyboardSettings[action.key] === event.code)) {
      event.preventDefault();
      return;
    }

    // Custom WASI runners use RETROWEB's pressDown/pressUp path. Nostalgist
    // sessions use RetroArch's native keyboard bindings instead, including
    // the eight analog-stick direction keys, so the same key cannot be sent
    // twice and analog input is not reduced to a digital D-pad tap.
    if (playerOpen && state.playerReady && state.runner && !state.runner.nativeKeyboardInput &&
        typeof state.runner.pressDown === "function" && typeof state.runner.pressUp === "function" &&
        !state.runner.paused && !isInteractiveKeyboardTarget(event.target)) {
      const action = keyboardActionForCode(event.code);
      if (action) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat && !state.sentKeyboardActions.has(action)) {
          const accepted = state.runner.pressDown?.(action);
          if (accepted !== false) state.sentKeyboardActions.add(action);
        }
        return;
      }
    }

    if (event.key === "Escape") { ["coreModal","gameModal","helpModal"].forEach(closeModal); cancelControllerRemap(); }
    if (event.target instanceof Element && event.target.matches("input,select,textarea") && !playerOpen) return;
    if (event.key === "/" && !playerOpen) { event.preventDefault(); $("#gameSearch").focus(); }
    if (["1","2","3","4","5"].includes(event.key) && !playerOpen) openView(({1:"library",2:"cores",3:"install",4:"controllers",5:"settings"})[event.key]);
  }, true);

  document.addEventListener("keyup", event => {
    const action = keyboardActionForCode(event.code);
    if (!action || !state.sentKeyboardActions.has(action)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    state.runner?.pressUp?.(action);
    state.sentKeyboardActions.delete(action);
  }, true);

  const releaseAllBrowserInputs = () => {
    releaseSentKeyboardActions();
    releaseSentControllerActions();
  };
  window.addEventListener("blur", releaseAllBrowserInputs);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) releaseAllBrowserInputs();
  });
  window.addEventListener("gamepadconnected", event => {
    if (event.__retrowebReplay) return;
    state.lastControllerFingerprint = null;
    if (state.view === "controllers") renderControllers();
    toast(`Controller connected: ${event.gamepad.id}`);
  });
  window.addEventListener("gamepaddisconnected", event => {
    state.lastControllerFingerprint = null;
    state.sentControllerActions.clear();
    if (state.view === "controllers") renderControllers();
    toast("Controller disconnected.", "error");
  });
  window.addEventListener("scroll", scheduleLibraryVirtualRender, { passive: true });
  window.addEventListener("resize", () => {
    libraryWindowKey = "";
    scheduleLibraryVirtualRender();
  }, { passive: true });
  state.controllerPollTimer = window.setInterval(pollControllerState, 24);
  window.addEventListener("pagehide", () => {
    if (state.controllerPollTimer) clearInterval(state.controllerPollTimer);
  }, { once: true });
  bindTouchControls();
}

function setLayout(layout) {
  state.layout = layout;
  $("#gridViewButton").classList.toggle("active", layout === "grid");
  $("#listViewButton").classList.toggle("active", layout === "list");
  renderLibrary();
}

async function boot() {
  try {
    const accent = localStorage.getItem("retroweb-accent") || "mint";
    document.documentElement.dataset.accent = accent;
    $("#accentSelect").value = accent;
    const reduceMotion = localStorage.getItem("retroweb-reduce-motion") === "true";
    $("#reduceMotion").checked = reduceMotion;
    document.body.classList.toggle("reduce-motion", reduceMotion);
    syncDisplaySettingsControls();
    syncSteamGridDbSettingsUI();
    await refreshData();
    syncSteamGridDbSettingsUI();
    renderControllers();
    bindEvents();
    lookupMissingBoxArt();
    updateClock(); setInterval(updateClock, 30000);
    setTimeout(() => {
      $("#appShell").classList.add("ready");
      $("#appShell").setAttribute("aria-hidden", "false");
      $("#bootScreen").classList.add("done");
      // Legacy archive rescans are user-triggered in this release. This avoids
      // racing the explicit NES Force Repair bookmarklet or unexpectedly
      // reclassifying a large imported library during startup.
    }, 950);
  } catch (error) {
    console.error(error);
    $("#bootCaption").textContent = `STARTUP ERROR: ${error.message}`;
    toast(`RETROWEB could not start: ${error.message}`, "error");
  }
}

boot();
