/* RETROWEB system detection and per-platform core routing. */

// These are container formats shared by several disc-based consoles. Their
// extension alone cannot reliably identify a platform, so leave them
// unassigned until the user chooses the system in Game Details.
export const AMBIGUOUS_DISC_EXTENSIONS = new Set([
  "chd", "cue", "iso", "bin", "m3u", "pbp"
]);

export function inferSystemFromFilename(filename, extensions = {}) {
  const name = String(filename || "");
  const extension = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  if (AMBIGUOUS_DISC_EXTENSIONS.has(extension)) return "UNKNOWN";
  return extensions[extension] || "UNKNOWN";
}

export function coreSupportsSystem(core, system, emulatorJsSystems = {}) {
  if (!core || !system || system === "UNKNOWN" || system === "CUSTOM") return false;
  if (core.system === system || core.systems?.includes?.(system)) return true;
  // The installed EmulatorJS record is one multi-system runtime. Resolve its
  // actual platform profile from the game's selected system, not its generic
  // MULTI registration label. This also repairs older runtime records that
  // were saved without the `systems` array.
  return core.backend === "emulatorjs" && Boolean(emulatorJsSystems[system]);
}

export function coreDisplayName(core, system, emulatorJsSystems = {}, systemLabel = system) {
  if (core?.backend === "emulatorjs") {
    const profile = emulatorJsSystems[system];
    if (profile) {
      const suffix = [profile.threads ? "threaded" : "", profile.experimental ? "experimental" : ""]
        .filter(Boolean).join(" · ");
      return `${systemLabel} · ${profile.core.toUpperCase()} (EmulatorJS)${suffix ? ` · ${suffix}` : ""}`;
    }
    return "EmulatorJS · Multi-System Runtime";
  }
  return `${core?.name || "Unknown core"} · ${core?.backend === "nostalgist" ? "Libretro" : core?.backend === "wasi" ? "WASI" : "Core"}`;
}
