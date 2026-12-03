import { EMULATORJS_SYSTEMS } from "./online-cores.js";

const EJS_CDN_ROOT = "https://cdn.emulatorjs.org";
const FRAME_PATH = new URL("../emulatorjs-frame.html", import.meta.url).href;
const START_TIMEOUT_MS = 120000;

function emulatorJsKeyFromCode(code) {
  const named = {
    ArrowUp: "up arrow", ArrowDown: "down arrow", ArrowLeft: "left arrow", ArrowRight: "right arrow",
    Enter: "enter", NumpadEnter: "enter", Space: "space", Tab: "tab", Backspace: "backspace",
    ShiftLeft: "shift", ShiftRight: "right shift", ControlLeft: "ctrl", ControlRight: "right ctrl",
    AltLeft: "alt", AltRight: "right alt", Escape: "escape", CapsLock: "caps lock",
    NumpadAdd: "add", NumpadSubtract: "subtract", NumpadMultiply: "multiply", NumpadDivide: "divide",
    NumpadDecimal: "decimal"
  };
  if (named[code]) return named[code];
  if (/^Key[A-Z]$/.test(code || "")) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code || "")) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code || "")) return `num ${code.slice(6)}`;
  if (/^F([1-9]|1[0-2])$/.test(code || "")) return code.toLowerCase();
  return "";
}

export function buildEmulatorJSDefaultControls(settings = {}, system = "") {
  const key = action => emulatorJsKeyFromCode(settings?.[action] || "");
  const isN64 = String(system || "").toUpperCase() === "N64";
  const bindings = [
    ["a", "BUTTON_2"], ["x", "BUTTON_4"], ["select", "SELECT"], ["start", "START"],
    ["up", "DPAD_UP"], ["down", "DPAD_DOWN"], ["left", "DPAD_LEFT"], ["right", "DPAD_RIGHT"],
    ["b", "BUTTON_1"], ["y", "BUTTON_3"], ["l", "LEFT_TOP_SHOULDER"], ["r", "RIGHT_TOP_SHOULDER"],
    [isN64 ? "z" : "l2", "LEFT_BOTTOM_SHOULDER"], ["r2", "RIGHT_BOTTOM_SHOULDER"], ["l3", "LEFT_STICK"], ["r3", "RIGHT_STICK"],
    ["leftStickRight", "LEFT_STICK_X:+1"], ["leftStickLeft", "LEFT_STICK_X:-1"],
    ["leftStickDown", "LEFT_STICK_Y:+1"], ["leftStickUp", "LEFT_STICK_Y:-1"],
    ["rightStickRight", "RIGHT_STICK_X:+1"], ["rightStickLeft", "RIGHT_STICK_X:-1"],
    ["rightStickDown", "RIGHT_STICK_Y:+1"], ["rightStickUp", "RIGHT_STICK_Y:-1"]
  ];
  const playerOne = {};
  bindings.forEach(([action, value2], index) => {
    playerOne[index] = { value: key(action), value2 };
  });
  return { 0: playerOne, 1: {}, 2: {}, 3: {} };
}

function toSaveBlob(value) {
  if (value instanceof Blob) return value;
  if (value instanceof ArrayBuffer) return new Blob([value], { type: "application/octet-stream" });
  if (ArrayBuffer.isView(value)) return new Blob([new Uint8Array(value.buffer, value.byteOffset, value.byteLength)], { type: "application/octet-stream" });
  if (Array.isArray(value)) return new Blob([new Uint8Array(value)], { type: "application/octet-stream" });
  return null;
}

function numericGameId(value) {
  const text = String(value || "retroweb-game");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

export class EmulatorJSRunner {
  constructor({ container, onStatus = () => {}, onSaveUpdate = () => {} }) {
    if (!(container instanceof HTMLElement)) throw new TypeError("The EmulatorJS screen container is missing.");
    this.container = container;
    this.onStatus = onStatus;
    this.onSaveUpdate = onSaveUpdate;
    this.iframe = null;
    this.objectUrls = [];
    this.backend = "emulatorjs";
    this.paused = false;
    this.ready = false;
    this._messageHandler = null;
    this.lastSaveBlob = null;
  }

  async start(core, game, systemFiles = [], keyboardSettings = {}, controllerSettings = {}, gamepadIndex = -1) {
    const config = EMULATORJS_SYSTEMS[game?.system];
    if (!config) throw new Error(`EmulatorJS does not list ${game?.system || "this system"} as a supported browser core.`);
    if (!game?.blob || !game?.filename) throw new Error("The selected game file is missing from local browser storage.");
    if (config.threads && !window.crossOriginIsolated) {
      throw new Error(`${game.system} needs SharedArrayBuffer threading. Close RETROWEB and launch it with the included serve.bat or python serve.py, then open http://localhost:8000.`);
    }
    const runtimeVersion = config.version || "stable";
    const runtimeDataPath = `${EJS_CDN_ROOT}/${runtimeVersion}/data/`;
    const gameUrl = URL.createObjectURL(game.blob);
    this.objectUrls.push(gameUrl);

    const biosCandidates = systemFiles.filter(file => file?.system === game.system && file?.blob instanceof Blob && file.blob.size);
    const preferredBios = {
      PS1: ["scph5501.bin", "scph5502.bin", "scph5500.bin", "psxonpsp660.bin", "scph101.bin", "scph1001.bin"],
      SATURN: ["mpr-17933.bin", "sega_101.bin", "saturn_bios.bin", "boot.rom"],
      "3DO": ["panafz1.bin", "panafz10.bin", "panafz10-norsa.bin", "panafz1j.bin"],
      PCE: ["syscard3.pce", "syscard2.pce", "syscard1.pce"],
      PCFX: ["pcfx.rom", "pcfxbios.bin"]
    }[game.system] || [];
    const biosRecord = biosCandidates.find(file => preferredBios.includes(String(file.filename || "").toLowerCase())) || biosCandidates[0] || null;
    let biosUrl = "";
    if (biosRecord) {
      biosUrl = URL.createObjectURL(biosRecord.blob);
      this.objectUrls.push(biosUrl);
    }

    const params = new URLSearchParams({
      core: config.core, version: runtimeVersion, appBuild: "0.5.41", gameUrl, gameName: game.title || game.filename,
      gameId: String(numericGameId(game.id)), threads: config.threads ? "1" : "0",
      controlScheme: config.controlScheme || "", biosUrl, system: game.system,
      defaultControls: JSON.stringify(buildEmulatorJSDefaultControls(keyboardSettings, game.system)),
      controllerSettings: JSON.stringify(controllerSettings || {}),
      gamepadIndex: String(Number.isInteger(gamepadIndex) ? gamepadIndex : -1)
    });
    this.onStatus(`Loading official EmulatorJS ${runtimeVersion} · ${config.core}...`);
    const iframe = document.createElement("iframe");
    iframe.className = "emulatorjs-frame";
    iframe.title = `${game.title || game.filename} · EmulatorJS`;
    iframe.setAttribute("allow", "autoplay; fullscreen; gamepad; clipboard-read; clipboard-write");
    iframe.setAttribute("referrerpolicy", "no-referrer");
    iframe.setAttribute("allowfullscreen", "true");
    iframe.src = `${FRAME_PATH}?${params.toString()}`;
    this.iframe = iframe;
    this.container.append(iframe);

    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error = null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", this._messageHandler);
        this._messageHandler = null;
        if (error) reject(error); else resolve();
      };
      const timer = setTimeout(() => finish(new Error("EmulatorJS did not finish starting within 120 seconds. Check your connection to cdn.emulatorjs.org, the selected BIOS, or the browser console.")), START_TIMEOUT_MS);
      this._messageHandler = event => {
        if (event.source !== iframe.contentWindow || event.origin !== location.origin) return;
        const payload = event.data || {};
        if (payload.type === "RETROWEB_EJS_STATUS") this.onStatus(String(payload.message || "Loading EmulatorJS..."));
        if (payload.type === "RETROWEB_EJS_SAVE_UPDATE") {
          const saveBlob = toSaveBlob(payload.save);
          if (saveBlob?.size) {
            this.lastSaveBlob = saveBlob;
            Promise.resolve(this.onSaveUpdate({ blob: saveBlob, hash: String(payload.hash || ""), gameId: game.id, core: config.core, system: game.system }))
              .catch(error => console.warn("RETROWEB: EmulatorJS save mirror failed", error));
          }
        }
        if (payload.type === "RETROWEB_EJS_READY") {
          this.ready = true;
          this.onStatus(`EmulatorJS ${config.core} · RUNNING`);
          finish();
        }
        if (payload.type === "RETROWEB_EJS_ERROR") finish(new Error(String(payload.message || "EmulatorJS could not start this game.")));
      };
      window.addEventListener("message", this._messageHandler);
      iframe.addEventListener("error", () => finish(new Error("The EmulatorJS player frame could not be loaded.")), { once: true });
    });
    this.gameId = game.id;
    this.coreId = config.core;
    this.runtimeVersion = runtimeVersion;
  }

  pause() {
    // EmulatorJS owns its pause and control toolbar within the isolated frame.
    // RETROWEB hides its separate pause controls for this backend rather than
    // using undocumented cross-frame internals.
    this.paused = true;
  }

  resume() { this.paused = false; }

  setMuted() {
    // Use the documented EmulatorJS volume toolbar inside the iframe.
  }

  async saveSRAM() {
    if (!this.lastSaveBlob?.size) throw new Error("EmulatorJS has not emitted a battery-save update yet. Use its Save SAV Files toolbar button to create one.");
    return this.lastSaveBlob;
  }

  async stop() {
    if (this._messageHandler) window.removeEventListener("message", this._messageHandler);
    this._messageHandler = null;
    if (this.iframe) {
      this.iframe.src = "about:blank";
      this.iframe.remove();
      this.iframe = null;
    }
    for (const url of this.objectUrls.splice(0)) URL.revokeObjectURL(url);
    this.ready = false;
    this.paused = false;
  }
}
