/* RETROWEB adapter for Nostalgist.js / RetroArch Emscripten core bundles.
 * Use the package-root CDN URLs shown in Nostalgist's official browser guide.
 */

import { buildRetroarchKeyboardConfig, buildRetroarchGamepadConfig } from "./controller-map.js?v=0.5.41";

const NOSTALGIST_SCRIPT_URLS = [
  "https://cdn.jsdelivr.net/npm/nostalgist@0.23.0/dist/nostalgist.umd.js",
  "https://unpkg.com/nostalgist@0.23.0/dist/nostalgist.umd.js"
];
let nostalgistLoadPromise;

// Emscripten can sample its browser display/canvas size before the modal's
// first layout pass has completed. Wait until the actual player canvas has a
// measurable box, then give Nostalgist an explicit backing-buffer size.
function getRetroArchBrowserGamepads() {
  try {
    return [...(navigator.getGamepads?.() || [])].filter(pad =>
      pad?.connected && Number.isInteger(pad.index) && pad.index >= 0 && pad.index < 4
    );
  } catch {
    return [];
  }
}

/*
 * RetroArch's Emscripten rwebpad driver marks a pad live only when it receives
 * a `gamepadconnected` event. RETROWEB's controller screen polls Gamepad API
 * before a core is launched, so Chrome may already have fired that one-time
 * event before RetroArch registers its listener. Replay the currently
 * connected browser Gamepads after Nostalgist has initialized RetroArch.
 * The event carries the original Gamepad object, preserving its axes, buttons,
 * id and index for rwebpad. RETROWEB's own UI ignores these replay events.
 */
export function replayConnectedGamepadsToRetroArch() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return 0;
  const pads = getRetroArchBrowserGamepads();
  let replayed = 0;

  for (const pad of pads) {
    let event = null;
    if (typeof GamepadEvent === "function") {
      try { event = new GamepadEvent("gamepadconnected", { gamepad: pad }); } catch {}
    }
    if (!event) {
      event = new Event("gamepadconnected");
      Object.defineProperty(event, "gamepad", { value: pad, enumerable: true });
    }
    try { Object.defineProperty(event, "__retrowebReplay", { value: true }); } catch {}
    window.dispatchEvent(event);
    replayed++;
  }

  if (replayed) {
    console.info(`[RETROWEB] Synced ${replayed} already-connected gamepad(s) with RetroArch rwebpad.`);
  }
  return replayed;
}

async function waitForCanvasSize(canvas, timeoutMs = 5000) {
  const startedAt = performance.now();
  while (performance.now() - startedAt < timeoutMs) {
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (!canvas.isConnected) continue;

    // Measure the visible viewport, not the displayed canvas itself. RETROWEB
    // can magnify the canvas for pixel zoom, but that must not inflate the
    // Emscripten backing buffer or accidentally request an oversized startup
    // resolution from the core.
    const measurementElement = canvas.closest(".screen-frame") || canvas;
    const rect = measurementElement.getBoundingClientRect();
    if (rect.width >= 1 && rect.height >= 1) {
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
      const width = Math.max(1, Math.min(1920, Math.round(rect.width * dpr)));
      const height = Math.max(1, Math.min(1200, Math.round(rect.height * dpr)));
      return { width, height };
    }
  }

  throw new Error(
    "The emulator video area never received a visible size. Close the player, reopen it, and try again."
  );
}

/**
 * The community Flycast v1.0 release is NOT a standard RetroArch core loader.
 * It is compiled for EmulatorJS-style frontends with:
 *   -s MODULARIZE=1 -s EXPORT_NAME=EJS_Runtime
 *
 * Nostalgist detects Emscripten loaders by looking for either a classic
 * `var Module` script or an ES module containing `import.meta.url`, then
 * generates its `getEmscripten()` factory. The Flycast release exposes the
 * factory as `EJS_Runtime` instead, so Nostalgist otherwise imports the file
 * without generating the factory and crashes with:
 *   TypeError: getEmscripten is not a function
 *
 * Add the exact factory alias Nostalgist expects and an ESM marker. This keeps
 * the original Emscripten factory intact; Nostalgist's normal ESM adaptation
 * then invokes `EJS_Runtime(Module)` and wraps the returned Module object.
 */
async function adaptFlycastCoreLoader(file) {
  const source = await file.text();
  const hasFactory = /\bEJS_Runtime\s*=/.test(source) || /\bfunction\s+EJS_Runtime\b/.test(source);
  if (!hasFactory) {
    throw new Error(
      "The installed Flycast core is not the expected EmulatorJS-style Emscripten build (EJS_Runtime factory missing). Reinstall Flycast from Core Manager, then try again."
    );
  }

  // Avoid changing a previously adapted cached copy if this helper is ever
  // called more than once for the same blob.
  if (/\bvar\s+libretro_flycast\s*=\s*EJS_Runtime\b/.test(source) && source.includes("/* RETROWEB_NOSTALGIST_ESM_BRIDGE */")) {
    return file;
  }

  const bridge = `\n\n;var libretro_flycast = EJS_Runtime;\n/* import.meta.url */ /* RETROWEB_NOSTALGIST_ESM_BRIDGE */\n`;
  return new File([source, bridge], file.name || "flycast_libretro.js", {
    type: "text/javascript"
  });
}

async function loadNostalgist() {
  // Use the package's published browser UMD build instead of a CDN-rewritten
  // ESM bundle. The latter can introduce a second transform layer around the
  // Emscripten dependencies and has produced opaque minified runtime errors.
  if (window.__RETROWEB_NOSTALGIST_023?.launch) {
    return window.__RETROWEB_NOSTALGIST_023;
  }

  if (!nostalgistLoadPromise) {
    nostalgistLoadPromise = (async () => {
      const errors = [];
      for (const url of NOSTALGIST_SCRIPT_URLS) {
        try {
          const previousGlobal = window.Nostalgist;
          await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            const timeout = window.setTimeout(() => {
              script.remove();
              reject(new Error("The CDN script request timed out after 15 seconds."));
            }, 15000);
            script.src = `${url}?retroweb=0.5.41`;
            script.async = true;
            script.crossOrigin = "anonymous";
            script.onload = () => {
              window.clearTimeout(timeout);
              if (typeof window.Nostalgist?.launch === "function") resolve();
              else {
                script.remove();
                reject(new Error("The script loaded, but window.Nostalgist.launch was not found."));
              }
            };
            script.onerror = () => {
              window.clearTimeout(timeout);
              script.remove();
              reject(new Error("The CDN request failed."));
            };
            document.head.append(script);
          });

          const api = window.Nostalgist;
          if (typeof api?.launch !== "function") {
            throw new Error("The published browser bundle does not expose Nostalgist.launch().");
          }
          // If a page already had a global with the same API, the loaded script
          // still must have completed successfully before we accept it.
          window.__RETROWEB_NOSTALGIST_023 = api;
          return api;
        } catch (error) {
          errors.push(`${new URL(url, location.href).host}: ${error?.message || error}`);
          console.warn("RETROWEB: Nostalgist browser bundle failed:", url, error);
        }
      }
      throw new Error(`Could not load the pinned Nostalgist.js browser runtime. Check your internet connection, content blockers, or CDN access. ${errors.join(" | ")}`);
    })().catch(error => {
      nostalgistLoadPromise = null;
      throw error;
    });
  }
  return nostalgistLoadPromise;
}

async function stageFlycastBiosBeforeLaunch(nostalgist, biosPayloads) {
  // Nostalgist creates its Emscripten filesystem during setupFileSystem(). Its
  // beforeLaunch callback runs after that setup and before RetroArch callMain(),
  // so the FS is guaranteed to be available here (unlike the core's preRun,
  // where this Flycast build does not expose Module.FS yet).
  if (typeof nostalgist?.getEmscriptenFS !== "function") {
    throw new Error("Dreamcast BIOS staging failed: this Nostalgist runtime does not expose getEmscriptenFS() in beforeLaunch. Check the browser runtime version.");
  }

  let FS;
  try {
    FS = nostalgist.getEmscriptenFS();
  } catch (error) {
    throw new Error(`Dreamcast BIOS staging failed: could not access the initialized Emscripten filesystem: ${error?.message || error}`);
  }
  if (!FS || typeof FS.writeFile !== "function") {
    throw new Error("Dreamcast BIOS staging failed: the initialized Emscripten filesystem does not expose writeFile().");
  }

  // Nostalgist 0.23.0 configures RetroArch's system directory here. Flycast
  // looks for Dreamcast firmware in the `dc/` child of that exact directory.
  const directory = "/home/web_user/retroarch/userdata/system/dc";
  if (typeof FS.mkdirTree === "function") {
    try {
      FS.mkdirTree(directory);
    } catch (error) {
      const exists = typeof FS.analyzePath === "function" && FS.analyzePath(directory)?.exists;
      if (!exists) throw error;
    }
  } else if (typeof FS.mkdir === "function") {
    let current = "";
    for (const segment of directory.split("/").filter(Boolean)) {
      current += `/${segment}`;
      try {
        FS.mkdir(current);
      } catch (error) {
        const exists = typeof FS.analyzePath === "function" && FS.analyzePath(current)?.exists;
        if (!exists) throw error;
      }
    }
  } else {
    throw new Error("Dreamcast BIOS staging failed: initialized Emscripten FS has no mkdirTree() or mkdir() method.");
  }

  for (const { filename, bytes } of biosPayloads) {
    FS.writeFile(`${directory}/${filename}`, bytes);
  }

  // Verify that the complete BIOS payloads landed in Flycast's actual system
  // path, not merely in the generic RetroArch system directory.
  for (const { filename, bytes } of biosPayloads) {
    const filePath = `${directory}/${filename}`;
    if (typeof FS.stat === "function") {
      let stat;
      try { stat = FS.stat(filePath); } catch { stat = null; }
      if (!stat || stat.size !== bytes.byteLength) {
        throw new Error(`Dreamcast BIOS verification failed for userdata/system/dc/${filename}.`);
      }
    } else if (typeof FS.readFile === "function") {
      const stored = FS.readFile(filePath);
      if (!stored || stored.byteLength !== bytes.byteLength) {
        throw new Error(`Dreamcast BIOS verification failed for userdata/system/dc/${filename}.`);
      }
    }
  }
}

export class NostalgistRunner {
  constructor({ canvas, onStatus = () => {} }) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new TypeError("The RETROWEB WebGL player canvas was not found.");
    }
    this.canvas = canvas;
    this.onStatus = onStatus;
    this.instance = null;
    this.paused = false;
    this.muted = false;
    this.nativeGamepadInput = false;
  }

  async start(core, game, keyboardSettings = {}, biosFiles = [], controllerSettings = {}, gamepadIndex = 0, system = "", saveData = {}) {
    if (!core?.jsBlob || !core?.blob) {
      throw new Error("This browser core is incomplete. Reinstall it from Core Manager so RETROWEB has both the .js loader and .wasm binary.");
    }
    if (!game?.blob || !game?.filename) {
      throw new Error("The selected game file is missing from local browser storage. Re-import the game and try again.");
    }

    this.onStatus("Loading Nostalgist browser runtime...");
    const Nostalgist = await loadNostalgist();
    this.onStatus(`Preparing ${core.name} core and game...`);
    const canvasSize = await waitForCanvasSize(this.canvas);
    // Set the backing buffer to the visible player dimensions. This avoids
    // relying on the Emscripten 300x150 default canvas size during startup.
    this.canvas.width = canvasSize.width;
    this.canvas.height = canvasSize.height;

    const romFile = game.blob instanceof File
      ? game.blob
      : new File([game.blob], game.filename, { type: "application/octet-stream" });
    let jsFile = core.jsBlob instanceof File
      ? core.jsBlob
      : new File([core.jsBlob], core.jsFilename || `${core.coreId}_libretro.js`, { type: "text/javascript" });
    const isFlycast = core.coreId === "flycast";
    if (isFlycast) {
      this.onStatus("Adapting Flycast's EJS_Runtime loader for Nostalgist...");
      jsFile = await adaptFlycastCoreLoader(jsFile);
    }
    const wasmFile = core.blob instanceof File
      ? core.blob
      : new File([core.blob], core.filename || `${core.coreId}_libretro.wasm`, { type: "application/wasm" });

    if (!jsFile.name.endsWith(".js") || !wasmFile.name.endsWith(".wasm")) {
      throw new Error("The installed core files do not form a valid Emscripten .js + .wasm pair. Remove and reinstall this core.");
    }

    this.onStatus("Starting RetroArch video and audio...");
    const keyboardConfig = buildRetroarchKeyboardConfig(keyboardSettings, system);
    const availableRetroArchPads = getRetroArchBrowserGamepads();
    const requestedPadIndex = Number.isInteger(gamepadIndex) ? gamepadIndex : -1;
    const selectedPadIndex = availableRetroArchPads.some(pad => pad.index === requestedPadIndex)
      ? requestedPadIndex
      : (availableRetroArchPads[0]?.index ?? 0);
    const gamepadConfig = buildRetroarchGamepadConfig(controllerSettings, selectedPadIndex, system);

    // Nostalgist resolves Blob/File input as a Blob and generates a generic
    // dataN.bin name. Its documented { fileName, fileContent } form preserves
    // filenames, which matters for ROM extension detection and the paired
    // Emscripten loader/WASM files.
    const namedFile = file => ({ fileName: file.name, fileContent: file });
    // Stage Dreamcast firmware in Nostalgist's beforeLaunch lifecycle hook.
    // Nostalgist has completed its own filesystem setup by this point, while
    // RetroArch's main() has not yet started. This is the supported point to
    // access getEmscriptenFS() and write Flycast's BIOS subdirectory.
    const flycastBiosPayloads = [];
    if (isFlycast) {
      for (const filename of ["dc_boot.bin", "dc_flash.bin"]) {
        const entry = biosFiles.find(item => String(item.filename || "").toLowerCase() === filename);
        if (!(entry?.blob instanceof Blob) || entry.blob.size === 0) {
          throw new Error(`Dreamcast BIOS staging failed: ${filename} is not available or is empty in RETROWEB's local BIOS storage. Re-add both files in Core Manager.`);
        }
        flycastBiosPayloads.push({ filename, bytes: new Uint8Array(await entry.blob.arrayBuffer()) });
      }
    }
    const biosNamedFiles = isFlycast ? [] : biosFiles.map(entry => {
      const file = entry.blob instanceof File ? entry.blob : new File([entry.blob], entry.filename, { type: "application/octet-stream" });
      return namedFile(file);
    });

    this.instance = await Nostalgist.launch({
      element: this.canvas,
      core: {
        name: core.coreId,
        js: namedFile(jsFile),
        wasm: namedFile(wasmFile)
      },
      rom: namedFile(romFile),
      ...(biosNamedFiles.length ? { bios: biosNamedFiles } : {}),
      ...(isFlycast ? {
        beforeLaunch: nostalgist => stageFlycastBiosBeforeLaunch(nostalgist, flycastBiosPayloads)
      } : {}),
      // Nostalgist restores battery-backed RAM during launch. melonDS uses a
      // .sav file while most RetroArch cores use .srm.
      ...(saveData.sram instanceof Blob && saveData.sram.size ? { sram: saveData.sram } : {}),
      sramType: saveData.sramType === "sav" ? "sav" : "srm",
      cache: true,
      size: canvasSize,
      // RetroArch owns the complete keyboard map in this runner, including
      // digital buttons and all eight analog-stick directions. RETROWEB's
      // capture-phase handlers reserve Escape for pause and capture keys only
      // while a user is remapping; ordinary gameplay events reach Nostalgist.
      // Physical gamepads use RetroArch's native polling for true analog values.
      respondToGlobalEvents: true,
      retroarchConfig: {
        log_verbosity: true,
        ...keyboardConfig,
        ...gamepadConfig,
        video_smooth: "false",
        video_vsync: "false"
      },
      // Match the browser-safe N64 defaults used by upstream WebRetro v6.5.
      // In particular, leave threaded GL calls disabled and avoid forcing
      // color/depth framebuffer copies to RDRAM on WebGL-backed browsers.
      ...(core.coreId === "mupen64plus_next" ? {
        retroarchCoreConfig: {
          "mupen64plus-ThreadedRenderer": "False",
          "mupen64plus-EnableCopyColorToRDRAM": "Off",
          "mupen64plus-EnableCopyDepthToRDRAM": "Off"
        }
      } : {}),
      ...(core.coreId === "flycast" ? {
        retroarchCoreConfig: {
          reicast_boot_to_bios: "disabled",
          reicast_hle_bios: "disabled",
          reicast_threaded_rendering: "disabled",
          reicast_synchronous_rendering: "disabled",
          reicast_internal_resolution: "640x480",
          reicast_mipmapping: "disabled",
          reicast_anisotropic_filtering: "1",
          reicast_texupscale: "disabled",
          reicast_enable_rttb: "disabled",
          reicast_enable_purupuru: "disabled",
          reicast_alpha_sorting: "per-strip (fast, least accurate)",
          reicast_delay_frame_swapping: "disabled",
          reicast_frame_skipping: "enabled",
          reicast_framerate: "normal"
        }
      } : {}),
      onLog: event => {
        const logEvent = event && typeof event === "object" ? event : {};
        const { level, message, source } = logEvent;
        const text = String(message ?? "");
        // RetroArch's GLES backend writes this compatibility fallback to the
        // Emscripten diagnostic stream. Nostalgist can surface stderr as an
        // error even though RetroArch itself emits it as a warning. WebGL
        // lacks BGRA8888 here, so RetroArch converts the 32-bit path instead.
        // Keep it visible in the browser console as a warning, but do not
        // report it as a failed core launch in the player UI.
        const isGlConversionFallback = /(?:GLES implementation does not have BGRA8888 extension|32-bit path will require conversion)/i.test(text);
        // Some RetroArch Emscripten builds report this when they cannot read
        // physical display dimensions. The core can still initialize against
        // its canvas; keep the diagnostic visible without marking the game
        // launch as failed. Other Emscripten errors remain untouched.
        const isScreenDimensionsFallback = /(?:\[EMSCRIPTEN\]\s*)?Could not get screen dimensions!?/i.test(text);
        if (isGlConversionFallback || isScreenDimensionsFallback) {
          console.warn(`[RETROWEB / ${core.name} / ${source} / compatibility warning]`, text);
          return;
        }

        const log = level === "error" ? console.error : level === "warn" ? console.warn : console.info;
        log(`[RETROWEB / ${core.name} / ${source} / ${level}]`, message);
        if (level === "error") this.onStatus(`Core reported an error: ${message}`);
      }
    });

    // Replay connections after RetroArch is initialized. Its Emscripten
    // rwebpad driver can otherwise miss the one-time browser event if RETROWEB
    // discovered the G8+ earlier on this page.
    replayConnectedGamepadsToRetroArch();

    if (typeof this.instance?.pressDown !== "function" || typeof this.instance?.pressUp !== "function") {
      throw new Error("The loaded Nostalgist runtime does not expose RetroPad input methods. Reload the page and reinstall the browser runtime.");
    }

    this.paused = false;
    this.nativeGamepadInput = true;
    this.nativeKeyboardInput = true;
    this.onStatus(`${core.name} · RUNNING`);
  }

  pause() {
    this.instance?.pause();
    this.paused = true;
  }

  resume() {
    this.instance?.resume();
    this.paused = false;
  }

  pressDown(button) {
    if (!this.instance || typeof this.instance.pressDown !== "function") return false;
    this.instance.pressDown(button);
    return true;
  }

  pressUp(button) {
    if (!this.instance || typeof this.instance.pressUp !== "function") return false;
    this.instance.pressUp(button);
    return true;
  }

  async saveSRAM() {
    if (!this.instance || typeof this.instance.saveSRAM !== "function") {
      throw new Error("This emulator runtime does not expose battery-save support.");
    }
    const sram = await this.instance.saveSRAM();
    if (!(sram instanceof Blob)) throw new Error("The emulator did not return a battery-save file.");
    return sram;
  }

  async saveState() {
    if (!this.instance || typeof this.instance.saveState !== "function") {
      throw new Error("This emulator runtime does not expose save-state support.");
    }
    const result = await this.instance.saveState();
    if (!(result?.state instanceof Blob)) throw new Error("The emulator did not return a valid save state.");
    return { state: result.state, thumbnail: result.thumbnail instanceof Blob ? result.thumbnail : null };
  }

  async loadState(stateBlob) {
    if (!this.instance || typeof this.instance.loadState !== "function") {
      throw new Error("This emulator runtime does not expose save-state loading.");
    }
    if (!(stateBlob instanceof Blob) || !stateBlob.size) throw new Error("The selected save-state file is empty or invalid.");
    await this.instance.loadState(stateBlob);
  }

  setMuted(muted) {
    if (!this.instance || this.muted === Boolean(muted)) return;
    this.instance.sendCommand("MUTE");
    this.muted = Boolean(muted);
  }

  async stop() {
    const instance = this.instance;
    this.instance = null;
    this.paused = false;
    this.nativeGamepadInput = false;
    if (instance) {
      try { await instance.exit(); }
      catch (error) { console.warn("RETROWEB: emulator exit failed", error); }
    }
  }
}
