/* Browser Gamepad API helpers shared by RETROWEB, RetroArch and the WASI adapter. */
export const CONTROLLER_ACTIONS = [
  { key: "up", label: "D-pad up", group: "DIRECTION" },
  { key: "down", label: "D-pad down", group: "DIRECTION" },
  { key: "left", label: "D-pad left", group: "DIRECTION" },
  { key: "right", label: "D-pad right", group: "DIRECTION" },
  { key: "b", label: "B button · south", group: "FACE BUTTONS" },
  { key: "a", label: "A button · east", group: "FACE BUTTONS" },
  { key: "y", label: "Y button · west", group: "FACE BUTTONS" },
  { key: "x", label: "X button · north", group: "FACE BUTTONS" },
  { key: "l", label: "Left shoulder · L1", group: "SHOULDERS" },
  { key: "r", label: "Right shoulder · R1", group: "SHOULDERS" },
  { key: "l2", label: "Left trigger · L2", group: "TRIGGERS / STICK CLICKS" },
  { key: "r2", label: "Right trigger · R2", group: "TRIGGERS / STICK CLICKS" },
  { key: "z", label: "Z trigger · Nintendo 64 only", group: "N64 CONTROLS" },
  { key: "l3", label: "Left stick click · L3", group: "TRIGGERS / STICK CLICKS" },
  { key: "r3", label: "Right stick click · R3", group: "TRIGGERS / STICK CLICKS" },
  { key: "select", label: "Select / View", group: "SYSTEM" },
  { key: "start", label: "Start / Menu", group: "SYSTEM" }
];

export const ANALOG_STICK_ACTIONS = [
  { key: "leftX", label: "Left stick · horizontal", retroKey: "l_x" },
  { key: "leftY", label: "Left stick · vertical", retroKey: "l_y" },
  { key: "rightX", label: "Right stick · horizontal", retroKey: "r_x" },
  { key: "rightY", label: "Right stick · vertical", retroKey: "r_y" }
];

// Keyboard-to-analog bindings use RetroArch's native directional axis keys.
// Unlike Nostalgist.pressDown(), these map keyboard keys onto the analog stick
// signal itself, allowing PS1/N64/Dreamcast games to receive stick movement.
export const ANALOG_KEYBOARD_ACTIONS = [
  { key: "leftStickUp", label: "Left stick · up", retroKey: "l_y_minus", group: "LEFT STICK" },
  { key: "leftStickDown", label: "Left stick · down", retroKey: "l_y_plus", group: "LEFT STICK" },
  { key: "leftStickLeft", label: "Left stick · left", retroKey: "l_x_minus", group: "LEFT STICK" },
  { key: "leftStickRight", label: "Left stick · right", retroKey: "l_x_plus", group: "LEFT STICK" },
  { key: "rightStickUp", label: "Right stick · up", retroKey: "r_y_minus", group: "RIGHT STICK" },
  { key: "rightStickDown", label: "Right stick · down", retroKey: "r_y_plus", group: "RIGHT STICK" },
  { key: "rightStickLeft", label: "Right stick · left", retroKey: "r_x_minus", group: "RIGHT STICK" },
  { key: "rightStickRight", label: "Right stick · right", retroKey: "r_x_plus", group: "RIGHT STICK" }
];

export const ALL_KEYBOARD_ACTIONS = [...CONTROLLER_ACTIONS, ...ANALOG_KEYBOARD_ACTIONS];

export const DEFAULT_CONTROLLER_SETTINGS = {
  deadzone: 0.18,
  bindings: {
    up: { type: "button", index: 12 },
    down: { type: "button", index: 13 },
    left: { type: "button", index: 14 },
    right: { type: "button", index: 15 },
    // Browser Standard Gamepad layout: south/east/west/north = 0/1/2/3.
    a: { type: "button", index: 1 },
    b: { type: "button", index: 0 },
    x: { type: "button", index: 3 },
    y: { type: "button", index: 2 },
    l: { type: "button", index: 4 },
    r: { type: "button", index: 5 },
    l2: { type: "button", index: 6 },
    r2: { type: "button", index: 7 },
    // Standard controller left trigger is the natural default for N64 Z.
    // N64 sessions route this dedicated action to RetroArch's L2/Z-Trigger.
    z: { type: "button", index: 6 },
    l3: { type: "button", index: 10 },
    r3: { type: "button", index: 11 },
    select: { type: "button", index: 8 },
    start: { type: "button", index: 9 }
  },
  analog: {
    leftX: { axis: 0, invert: false },
    leftY: { axis: 1, invert: false },
    rightX: { axis: 2, invert: false },
    rightY: { axis: 3, invert: false }
  }
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function clamp(value, min, max) { return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min)); }

export function loadControllerSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("retroweb-controller-settings") || "null");
    if (!saved || typeof saved !== "object") return clone(DEFAULT_CONTROLLER_SETTINGS);
    const mergedBindings = { ...clone(DEFAULT_CONTROLLER_SETTINGS.bindings), ...(saved.bindings || {}) };
    const mergedAnalog = { ...clone(DEFAULT_CONTROLLER_SETTINGS.analog), ...(saved.analog || {}) };
    for (const action of CONTROLLER_ACTIONS) {
      const binding = mergedBindings[action.key];
      if (!binding || !["button", "axis"].includes(binding.type) || !Number.isInteger(Number(binding.index)) || Number(binding.index) < 0) {
        mergedBindings[action.key] = clone(DEFAULT_CONTROLLER_SETTINGS.bindings[action.key]);
      } else {
        mergedBindings[action.key] = { ...binding, index: Number(binding.index), ...(binding.type === "axis" ? { direction: Number(binding.direction) < 0 ? -1 : 1 } : {}) };
      }
    }
    for (const action of ANALOG_STICK_ACTIONS) {
      const axis = mergedAnalog[action.key];
      mergedAnalog[action.key] = axis && Number.isInteger(Number(axis.axis)) && Number(axis.axis) >= 0
        ? { axis: Number(axis.axis), invert: axis.invert === true }
        : clone(DEFAULT_CONTROLLER_SETTINGS.analog[action.key]);
    }
    return {
      deadzone: clamp(Number(saved.deadzone ?? DEFAULT_CONTROLLER_SETTINGS.deadzone), 0.05, 0.6),
      bindings: mergedBindings,
      analog: mergedAnalog
    };
  } catch {
    return clone(DEFAULT_CONTROLLER_SETTINGS);
  }
}

export function saveControllerSettings(settings) {
  localStorage.setItem("retroweb-controller-settings", JSON.stringify(settings));
}

export function getConnectedGamepads() {
  try { return [...(navigator.getGamepads?.() || [])].filter(pad => pad && pad.connected); }
  catch { return []; }
}

export function isBindingPressed(gamepad, binding, deadzone = 0.18) {
  if (!gamepad || !binding) return false;
  if (binding.type === "axis") {
    const value = Number(gamepad.axes?.[binding.index] || 0);
    return value * (binding.direction || 1) >= deadzone;
  }
  const button = gamepad.buttons?.[binding.index];
  return Boolean(button && (button.pressed || button.value >= 0.5));
}

export function isControllerActionPressed(gamepad, action, settings) {
  const deadzone = settings?.deadzone ?? DEFAULT_CONTROLLER_SETTINGS.deadzone;
  const binding = settings?.bindings?.[action] || DEFAULT_CONTROLLER_SETTINGS.bindings[action];
  if (isBindingPressed(gamepad, binding, deadzone)) return true;
  const axes = gamepad?.axes || [];
  if (action === "up") return Number(axes[1] || 0) <= -deadzone;
  if (action === "down") return Number(axes[1] || 0) >= deadzone;
  if (action === "left") return Number(axes[0] || 0) <= -deadzone;
  if (action === "right") return Number(axes[0] || 0) >= deadzone;
  return false;
}

export function describeBinding(binding) {
  if (!binding) return "Not assigned";
  if (binding.type === "axis") return `Stick axis ${Number(binding.index) + 1} ${binding.direction < 0 ? "−" : "+"}`;
  const names = ["A / Cross", "B / Circle", "X / Square", "Y / Triangle", "L1 / LB", "R1 / RB", "L2 / LT", "R2 / RT", "Select / View", "Start / Menu", "L3", "R3", "D-pad ↑", "D-pad ↓", "D-pad ←", "D-pad →", "Home"];
  return names[binding.index] || `Button ${Number(binding.index) + 1}`;
}

export function describeAxisBinding(binding) {
  if (!binding || !Number.isInteger(Number(binding.axis))) return "Not assigned";
  return `Gamepad axis ${Number(binding.axis) + 1}${binding.invert ? " · inverted" : ""}`;
}

/* RetroArch reads physical gamepad axes directly. Unlike Nostalgist's
   pressDown/pressUp API, these config bindings preserve the full -1..1
   analog value, which is required for DualShock, N64 and Dreamcast sticks. */
export function buildRetroarchGamepadConfig(settings = DEFAULT_CONTROLLER_SETTINGS, gamepadIndex = 0, system = "") {
  const config = {
    input_player1_joypad_index: String(Number.isInteger(gamepadIndex) && gamepadIndex >= 0 ? gamepadIndex : 0),
    input_analog_deadzone: String(clamp(Number(settings?.deadzone ?? DEFAULT_CONTROLLER_SETTINGS.deadzone), 0.05, 0.6))
  };
  const systemKey = String(system || "").toUpperCase();
  const isN64 = systemKey === "N64";
  const analogSystems = new Set(["PS1", "N64", "DREAMCAST", "3DS"]);
  // Mupen64Plus-Next advertises the N64 controller port as RETRO_DEVICE_JOYPAD
  // (device 1). It separately requests RETRO_DEVICE_ANALOG for the Control
  // Stick X/Y descriptors, so choosing device 5 here is incorrect for this core.
  // Other systems in this set may use RetroPad-with-Analog (device 5).
  if (analogSystems.has(systemKey)) config.input_libretro_device_p1 = isN64 ? "1" : "5";
  if (isN64) {
    // RetroArch's Emscripten build uses its browser Gamepad API driver.
    // Select it explicitly so the N64 axis binds below are read by the
    // same driver that receives the browser's gamepadconnected events.
    config.input_joypad_driver = "rwebpad";
  }

  const retroButtonNames = { a: "a", b: "b", x: "x", y: "y", l: "l", r: "r", l2: "l2", r2: "r2", l3: "l3", r3: "r3", select: "select", start: "start", up: "up", down: "down", left: "left", right: "right" };
  if (isN64) {
    // N64 Z is a dedicated action. Route it to RetroArch's L2/Z-Trigger
    // descriptor instead of sharing the generic L2 mapping.
    delete retroButtonNames.l2;
    retroButtonNames.z = "l2";

  }
  for (const [action, retroName] of Object.entries(retroButtonNames)) {
    const binding = settings?.bindings?.[action] || DEFAULT_CONTROLLER_SETTINGS.bindings[action];
    if (!binding) continue;
    if (binding.type === "axis") {
      const sign = Number(binding.direction) < 0 ? "-" : "+";
      config[`input_player1_${retroName}_axis`] = `${sign}${Number(binding.index)}`;
    } else {
      config[`input_player1_${retroName}_btn`] = String(Number(binding.index));
    }
  }
  for (const action of ANALOG_STICK_ACTIONS) {
    // On N64 the right stick is the D-pad, not the C-button camera stick.
    // Only LX/LY are sent through RetroArch's analog Control Stick descriptors.
    if (isN64 && action.key.startsWith("right")) continue;
    const savedBinding = settings?.analog?.[action.key] || DEFAULT_CONTROLLER_SETTINGS.analog[action.key];
    const binding = isN64 && action.key === "leftX" ? { axis: 0, invert: false }
      : isN64 && action.key === "leftY" ? { axis: 1, invert: false }
      : savedBinding;
    const axis = Number(binding.axis);
    // RetroArch's + axis means right/down and - means left/up. Each axis
    // produces both directions; invert simply swaps those signs.
    const positive = binding.invert ? "-" : "+";
    const negative = binding.invert ? "+" : "-";
    config[`input_player1_${action.retroKey}_plus_axis`] = `${positive}${axis}`;
    config[`input_player1_${action.retroKey}_minus_axis`] = `${negative}${axis}`;
  }
  if (isN64) {
    // RETROWEB's N64 layout is intentionally modernized:
    //   left stick  -> N64 Control Stick (Mario movement)
    //   right stick -> N64 digital D-pad
    // Keep the physical D-pad button binds from above as well.
    const rightX = settings?.analog?.rightX || DEFAULT_CONTROLLER_SETTINGS.analog.rightX;
    const rightY = settings?.analog?.rightY || DEFAULT_CONTROLLER_SETTINGS.analog.rightY;
    const rightXPositive = rightX.invert ? "-" : "+";
    const rightXNegative = rightX.invert ? "+" : "-";
    const rightYPositive = rightY.invert ? "-" : "+";
    const rightYNegative = rightY.invert ? "+" : "-";
    config.input_player1_left_axis = `${rightXNegative}${Number(rightX.axis)}`;
    config.input_player1_right_axis = `${rightXPositive}${Number(rightX.axis)}`;
    config.input_player1_up_axis = `${rightYNegative}${Number(rightY.axis)}`;
    config.input_player1_down_axis = `${rightYPositive}${Number(rightY.axis)}`;

    // Explicitly disable both C-button analog axes. RetroArch treats "nul"
    // as a real disabled binding; an empty string can leave the bind unset
    // and allow a default/autoconfig C-button axis to take over.
    for (const axis of ["r_x", "r_y"]) {
      config[`input_player1_${axis}_plus_axis`] = "nul";
      config[`input_player1_${axis}_minus_axis`] = "nul";
    }
  }
  return config;
}

/* Keyboard bindings are stored as KeyboardEvent.code values so they remain
   stable across keyboard layouts. The values are translated to RetroArch's
   symbolic key names when the Emscripten frontend starts. */
export const DEFAULT_KEYBOARD_SETTINGS = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  b: "KeyZ",
  a: "KeyX",
  y: "KeyA",
  x: "KeyS",
  l: "KeyQ",
  r: "KeyW",
  l2: "KeyC",
  r2: "KeyV",
  // Separate N64 Z key; it is sent to RetroArch's L2/Z-Trigger input only
  // when an N64 game is running.
  z: "KeyB",
  l3: "KeyM",
  r3: "KeyN",
  select: "ShiftRight",
  start: "Enter",
  // Keyboard players get two complete digital-to-analog sticks by default.
  // WASD is already partly occupied by face buttons, so use IJKL and TFGH.
  leftStickUp: "KeyI",
  leftStickDown: "KeyK",
  leftStickLeft: "KeyJ",
  leftStickRight: "KeyL",
  rightStickUp: "KeyT",
  rightStickDown: "KeyG",
  rightStickLeft: "KeyF",
  rightStickRight: "KeyH"
};

const RETROARCH_KEY_BY_CODE = {
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
  Enter: "enter", NumpadEnter: "kp_enter", Space: "space", Tab: "tab",
  Backspace: "backspace", Delete: "del", Insert: "insert", Home: "home",
  End: "end", PageUp: "pageup", PageDown: "pagedown",
  ShiftLeft: "shift", ShiftRight: "rshift",
  ControlLeft: "ctrl", ControlRight: "rctrl",
  AltLeft: "alt", AltRight: "ralt",
  Escape: "escape", CapsLock: "capslock",
  Minus: "minus", Equal: "equals", BracketLeft: "leftbracket",
  BracketRight: "rightbracket", Backslash: "backslash", Semicolon: "semicolon",
  Quote: "quote", Backquote: "backquote", Comma: "comma", Period: "period", Slash: "slash",
  NumpadAdd: "kp_plus", NumpadSubtract: "kp_minus", NumpadMultiply: "kp_multiply",
  NumpadDivide: "kp_divide", NumpadDecimal: "kp_period"
};

export function retroArchKeyFromCode(code) {
  if (RETROARCH_KEY_BY_CODE[code]) return RETROARCH_KEY_BY_CODE[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `kp${code.slice(6)}`;
  if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
  return null;
}

export function describeKeyboardBinding(code) {
  if (!code) return "Not assigned";
  const labels = {
    ArrowUp: "↑ Arrow Up", ArrowDown: "↓ Arrow Down", ArrowLeft: "← Arrow Left", ArrowRight: "→ Arrow Right",
    ShiftLeft: "Left Shift", ShiftRight: "Right Shift", ControlLeft: "Left Ctrl", ControlRight: "Right Ctrl",
    AltLeft: "Left Alt", AltRight: "Right Alt", Space: "Space", Enter: "Enter", NumpadEnter: "Numpad Enter",
    Tab: "Tab", Backspace: "Backspace", Escape: "Escape", CapsLock: "Caps Lock"
  };
  if (labels[code]) return labels[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  return code.replace(/([A-Z])/g, " $1").trim();
}

export function loadKeyboardSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("retroweb-keyboard-settings") || "null");
    if (!saved || typeof saved !== "object") return clone(DEFAULT_KEYBOARD_SETTINGS);
    const merged = { ...clone(DEFAULT_KEYBOARD_SETTINGS) };
    for (const action of ALL_KEYBOARD_ACTIONS) {
      if (typeof saved[action.key] === "string" && retroArchKeyFromCode(saved[action.key])) merged[action.key] = saved[action.key];
    }
    // The dedicated N64 Z key was introduced after older custom layouts.
    // If its new default (B) was already chosen by an existing mapping,
    // move only the new Z default to a free fallback and preserve that layout.
    if (!(typeof saved.z === "string" && retroArchKeyFromCode(saved.z))) {
      const existingSavedKeys = new Set(
        [...CONTROLLER_ACTIONS, ...ANALOG_KEYBOARD_ACTIONS]
          .filter(action => action.key !== "z" && typeof saved[action.key] === "string")
          .map(action => saved[action.key])
      );
      if (existingSavedKeys.has(merged.z)) {
        const replacement = ["Space", "Backquote", "ControlLeft", "ControlRight", "KeyP"]
          .find(code => !existingSavedKeys.has(code) && retroArchKeyFromCode(code));
        if (replacement) merged.z = replacement;
      }
    }
    // 0.5.14 and earlier used G/H for L3/R3. Move those exact legacy
    // defaults to M/N because G/H are now the right-stick vertical keys.
    if (saved.l3 === "KeyG" && (saved.r3 === "KeyH" || !saved.r3)) merged.l3 = "KeyM";
    if (saved.r3 === "KeyH" && (saved.l3 === "KeyG" || !saved.l3)) merged.r3 = "KeyN";

    // Preserve any genuinely custom old button assignment. If it happens to
    // collide with a newly introduced analog default, move only the analog
    // default to a free alternate key. Users can still remap everything later.
    const used = new Set(CONTROLLER_ACTIONS.map(action => merged[action.key]));
    const collisionFallbacks = {
      leftStickUp: ["KeyI", "KeyU", "KeyR"], leftStickDown: ["KeyK", "KeyO", "KeyB"],
      leftStickLeft: ["KeyJ", "KeyF", "KeyP"], leftStickRight: ["KeyL", "KeyD", "KeyE"],
      rightStickUp: ["KeyT", "KeyY", "KeyC"], rightStickDown: ["KeyG", "KeyV", "KeyO"],
      rightStickLeft: ["KeyF", "KeyP", "KeyJ"], rightStickRight: ["KeyH", "KeyR", "KeyL"]
    };
    for (const action of ANALOG_KEYBOARD_ACTIONS) {
      if (!used.has(merged[action.key])) { used.add(merged[action.key]); continue; }
      const replacement = collisionFallbacks[action.key].find(code => !used.has(code) && retroArchKeyFromCode(code));
      if (replacement) merged[action.key] = replacement;
      used.add(merged[action.key]);
    }
    return merged;
  } catch {
    return clone(DEFAULT_KEYBOARD_SETTINGS);
  }
}

export function saveKeyboardSettings(settings) {
  localStorage.setItem("retroweb-keyboard-settings", JSON.stringify(settings));
}

export function buildRetroarchKeyboardConfig(settings = DEFAULT_KEYBOARD_SETTINGS, system = "") {
  const config = {};
  const isN64 = String(system || "").toUpperCase() === "N64";
  for (const action of CONTROLLER_ACTIONS) {
    // N64 Z occupies RetroArch's L2/Z-Trigger input. Keep generic L2 for
    // other systems, and avoid writing two values to the same N64 input.
    if (isN64 && action.key === "l2") continue;
    if (!isN64 && action.key === "z") continue;
    const code = settings?.[action.key] || DEFAULT_KEYBOARD_SETTINGS[action.key];
    const retroKey = retroArchKeyFromCode(code);
    if (!retroKey) throw new Error(`Unsupported keyboard key for ${action.label}: ${code}`);
    const retroAction = action.key === "z" ? "l2" : action.key;
    config[`input_player1_${retroAction}`] = retroKey;
  }
  for (const action of ANALOG_KEYBOARD_ACTIONS) {
    const code = settings?.[action.key] || DEFAULT_KEYBOARD_SETTINGS[action.key];
    const retroKey = retroArchKeyFromCode(code);
    if (!retroKey) throw new Error(`Unsupported keyboard key for ${action.label}: ${code}`);
    // RetroArch documents these eight keys separately from the D-pad binds.
    // Positive X is right and positive Y is down; *_minus is left/up.
    config[`input_player1_${action.retroKey}`] = retroKey;
  }
  return config;
}
