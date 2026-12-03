/*
 * RETROWEB Libretro adapter.
 * Host implementation: konsumer/libretro-wasm (MIT), loaded as browser ES modules.
 * WASI Preview 1 shim: @easywasm/wasi.
 * Core binaries must be built for this host's libretro_host shim ABI.
 */

import { loadControllerSettings, loadKeyboardSettings, isControllerActionPressed, isBindingPressed } from "./controller-map.js?v=0.5.41";

const HOST_URL = "https://cdn.jsdelivr.net/gh/konsumer/libretro-wasm@main/web/libretro-host.js";
const WASI_URL = "https://cdn.jsdelivr.net/gh/konsumer/libretro-wasm@main/web/wasi.js";

let hostModulePromise;

async function loadHostModules() {
  if (!hostModulePromise) {
    hostModulePromise = Promise.all([import(HOST_URL), import(WASI_URL)])
      .catch(error => {
        hostModulePromise = null;
        throw new Error(`Could not load the Libretro browser host. Check your internet connection. Details: ${error.message}`);
      });
  }
  const [hostModule, wasiModule] = await hostModulePromise;
  return { LibretroHost: hostModule.LibretroHost, createWasiImports: wasiModule.createWasiImports };
}

export class RetroWebLibretro {
  constructor({ canvas, onStatus = () => {}, onError = () => {}, isMuted = () => false, keyboardSettings = null, system = "" }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    this.onStatus = onStatus;
    this.onError = onError;
    this.isMuted = isMuted;
    this.host = null;
    this.wasi = null;
    this.gamepadIndex = null;
    this.controllerSettings = loadControllerSettings();
    this.keyboardSettings = keyboardSettings || loadKeyboardSettings();
    this.system = String(system || "").toUpperCase();
    this.keys = new Set();
    this.touchButtons = new Set();
    this.animationFrame = 0;
    this.running = false;
    this.paused = false;
    this.audioContext = null;
    this.nextAudioTime = 0;
    this.audioMuted = false;
    this.hardwareFrameWarningShown = false;
    this._onKeyDown = event => this.keys.add(event.code);
    this._onKeyUp = event => this.keys.delete(event.code);
    this._onPadConnected = event => { this.gamepadIndex = event.gamepad.index; };
    this._onPadDisconnected = event => { if (this.gamepadIndex === event.gamepad.index) this.gamepadIndex = null; };
  }

  async start(coreBuffer, gameFile) {
    this.stop();
    this.onStatus("Loading Libretro WASM host...");
    const { LibretroHost, createWasiImports } = await loadHostModules();
    this.wasi = createWasiImports();
    this.host = new LibretroHost({
      wasiBridge: this.wasi,
      callbacks: {
        videoRefresh: (frame, width, height, pitch) => this.drawFrame(frame, width, height, pitch),
        audioSampleBatch: (samples, frames, host) => this.queueAudio(samples, frames, host),
        inputPoll: () => {},
        inputState: ({ port, device, index, id }) => this.readInput({ port, device, index, id }),
        environment: () => false,
        log: (level, message) => {
          if (level >= 2) console.warn(`[Libretro] ${message}`);
        }
      }
    });

    this.onStatus("Instantiating emulator core...");
    await this.host.load(coreBuffer, { imports: this.wasi.imports });
    this.wasi.initialize(this.host.instance);
    this.host.initializeCore();

    const romBuffer = await gameFile.arrayBuffer();
    const success = this.host.loadGame({
      path: `/${gameFile.name.replace(/[\\/]/g, "_")}`,
      data: new Uint8Array(romBuffer)
    });
    if (!success) throw new Error("The core rejected this game file. Check that the core and game system match.");

    const avInfo = this.host.getSystemAvInfo();
    const fps = avInfo?.timing?.fps || 60;
    this.frameInterval = 1000 / Math.min(120, Math.max(1, fps));
    this.sampleRate = avInfo?.timing?.sampleRate || 48000;
    this.onStatus(`${this.host.systemInfo?.libraryName || "LIBRETRO CORE"} · ${Math.round(fps)} FPS`);
    await this.startAudio();
    this.attachInput();
    this.running = true;
    this.paused = false;
    this.lastFrameAt = 0;
    this.animationFrame = requestAnimationFrame(time => this.loop(time));
  }

  attachInput() {
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("gamepadconnected", this._onPadConnected);
    window.addEventListener("gamepaddisconnected", this._onPadDisconnected);
  }

  detachInput() {
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("gamepadconnected", this._onPadConnected);
    window.removeEventListener("gamepaddisconnected", this._onPadDisconnected);
  }

  readInput({ port, device, index = 0, id }) {
    if (port !== 0) return 0;
    if (device === 5) return this.readAnalogInput(index, id); // RETRO_DEVICE_ANALOG
    if (device !== 1) return 0; // RETRO_DEVICE_JOYPAD
    const libretroActions = {
      0: "b", 1: "y", 2: "select", 3: "start",
      4: "up", 5: "down", 6: "left", 7: "right",
      8: "a", 9: "x", 10: "l", 11: "r", 12: this.system === "N64" ? "z" : "l2", 13: "r2", 14: "l3", 15: "r3"
    };
    const keyboardCode = this.keyboardSettings[libretroActions[id]];
    if (keyboardCode && this.keys.has(keyboardCode)) return 1;
    if (this.touchButtons.has(id)) return 1;

    const pads = navigator.getGamepads?.() || [];
    const pad = this.gamepadIndex !== null ? pads[this.gamepadIndex] : [...pads].find(candidate => candidate?.connected);
    if (!pad) return 0;
    const action = libretroActions[id];
    const physicallyPressed = action && (this.system === "N64"
      ? isBindingPressed(pad, this.controllerSettings?.bindings?.[action], this.controllerSettings?.deadzone ?? 0.18)
      : isControllerActionPressed(pad, action, this.controllerSettings));
    return physicallyPressed || (this.system === "N64" && this.isN64RightStickDpadPressed(pad, action)) ? 1 : 0;
  }

  isN64RightStickDpadPressed(pad, action) {
    if (!["up", "down", "left", "right"].includes(action)) return false;
    const deadzone = this.controllerSettings?.deadzone ?? 0.18;
    const readAxis = key => {
      const binding = this.controllerSettings?.analog?.[key];
      if (!binding) return 0;
      const raw = Number(pad?.axes?.[binding.axis] || 0);
      return binding.invert ? -raw : raw;
    };
    const x = readAxis("rightX");
    const y = readAxis("rightY");
    if (action === "up") return y <= -deadzone;
    if (action === "down") return y >= deadzone;
    if (action === "left") return x <= -deadzone;
    if (action === "right") return x >= deadzone;
    return false;
  }

  readAnalogInput(stickIndex, axisId) {
    // In RETROWEB's N64 profile the right stick is a digital D-pad, not the
    // core's C-button camera stick. Keep the actual N64 Control Stick on LX/LY.
    if (this.system === "N64" && stickIndex !== 0) return 0;
    const action = stickIndex === 0
      ? (axisId === 0 ? "leftX" : "leftY")
      : (axisId === 0 ? "rightX" : "rightY");
    // GameSir G8+ wired mode reports its left stick on A1/A2, which are
    // Gamepad API axes[0]/axes[1]. Use these directly for N64 Control Stick.
    const binding = this.system === "N64"
      ? { axis: axisId === 0 ? 0 : 1, invert: false }
      : this.controllerSettings.analog?.[action];
    if (!binding) return 0;
    const pads = navigator.getGamepads?.() || [];
    const pad = this.gamepadIndex !== null ? pads[this.gamepadIndex] : [...pads].find(candidate => candidate?.connected);
    // Keyboard-only users must still get analog input when no physical pad is
    // connected. Treat an absent gamepad as a centered stick, then apply keys.
    let value = pad ? Number(pad.axes?.[binding.axis] || 0) : 0;
    if (binding.invert) value *= -1;

    // WASI Preview 1 custom cores do not have RetroArch's own keyboard map.
    // Combine the configured keyboard directions with the physical axis so
    // keyboard-only players can still operate true analog-only game controls.
    const keyboardDirections = {
      leftX: { negative: "leftStickLeft", positive: "leftStickRight" },
      leftY: { negative: "leftStickUp", positive: "leftStickDown" },
      rightX: { negative: "rightStickLeft", positive: "rightStickRight" },
      rightY: { negative: "rightStickUp", positive: "rightStickDown" }
    }[action];
    if (keyboardDirections) {
      const negativePressed = this.keys.has(this.keyboardSettings[keyboardDirections.negative]);
      const positivePressed = this.keys.has(this.keyboardSettings[keyboardDirections.positive]);
      if (negativePressed !== positivePressed) value += positivePressed ? 1 : -1;
    }

    const deadzone = this.controllerSettings.deadzone ?? 0.18;
    if (Math.abs(value) <= deadzone) return 0;
    const scaled = Math.sign(value) * ((Math.abs(value) - deadzone) / (1 - deadzone));
    return Math.round(Math.max(-1, Math.min(1, scaled)) * 32767);
  }

  drawFrame(frame, width, height, pitch) {
    if (frame === "hw") {
      if (!this.hardwareFrameWarningShown) {
        this.hardwareFrameWarningShown = true;
        this.onError(new Error("This custom WASI core requested hardware-rendered video. RETROWEB's advanced WASI player currently supports software video frames only. Install a browser-ready core from the online catalog instead."));
      }
      return;
    }
    if (!frame || !width || !height) return;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const image = this.ctx.createImageData(width, height);
    const output = image.data;
    const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * pitch;
      for (let x = 0; x < width; x++) {
        const pixel = view.getUint16(rowOffset + x * 2, true);
        const i = (y * width + x) * 4;
        const r = (pixel >> 11) & 0x1f;
        const g = (pixel >> 5) & 0x3f;
        const b = pixel & 0x1f;
        output[i] = (r << 3) | (r >> 2);
        output[i + 1] = (g << 2) | (g >> 4);
        output[i + 2] = (b << 3) | (b >> 2);
        output[i + 3] = 255;
      }
    }
    this.ctx.putImageData(image, 0, 0);
  }

  async startAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      this.audioContext = new AudioContextClass({ sampleRate: this.sampleRate });
      if (this.audioContext.state === "suspended") await this.audioContext.resume();
      this.nextAudioTime = this.audioContext.currentTime + 0.04;
    } catch (error) {
      console.warn("RETROWEB audio unavailable:", error);
      this.audioContext = null;
    }
  }

  queueAudio(samples, frames) {
    if (!this.audioContext || this.isMuted() || this.audioMuted || !frames) return frames;
    const ctx = this.audioContext;
    const buffer = ctx.createBuffer(2, frames, this.sampleRate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    for (let i = 0; i < frames; i++) {
      left[i] = samples[i * 2] / 32768;
      right[i] = samples[i * 2 + 1] / 32768;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const startAt = Math.max(this.nextAudioTime, ctx.currentTime + 0.015);
    source.start(startAt);
    this.nextAudioTime = startAt + buffer.duration;
    return frames;
  }

  loop(time) {
    if (!this.running) return;
    if (!this.paused && (time - this.lastFrameAt >= (this.frameInterval || 16.67))) {
      try { this.host.runFrame(); }
      catch (error) { this.onError(error); this.stop(); return; }
      this.lastFrameAt = time;
    }
    this.animationFrame = requestAnimationFrame(nextTime => this.loop(nextTime));
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this.lastFrameAt = 0; }
  setMuted(muted) { this.audioMuted = Boolean(muted); }

  stop() {
    this.running = false;
    if (this.animationFrame) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = 0;
    this.detachInput();
    if (this.host) {
      try { this.host.unloadGame(); this.host.shutdownCore(); } catch (error) { console.warn(error); }
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.host = null;
    this.wasi = null;
    this.keys.clear();
    this.touchButtons.clear();
  }
}
