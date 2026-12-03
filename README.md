# RETROWEB — Web Edition 0.5.41

## What's new in 0.5.41
- Corrected the Mupen64Plus-Next player device selection: N64 now uses the core-supported Joypad device type (`1`). The N64 Control Stick remains mapped through RetroArch's separate analog X/Y axis bindings (`axes[0]` and `axes[1]` for the GameSir G8+ wired layout).
- The right stick remains mapped to the N64 digital D-pad. Both right-stick C-button analog axes are explicitly disabled with RetroArch's `nul` binding so inherited autoconfig cannot route them to the camera.
- Preserved the dedicated Z-trigger mapping and the existing gamepad connection replay path.

# RETROWEB Web Edition 0.5.41

## 0.5.41 Libretro / GameSir G8+ connection and analog input fix
- Fixed the Emscripten RetroArch `rwebpad` connection lifecycle: after Nostalgist finishes initializing RetroArch, RETROWEB replays `gamepadconnected` events for controllers the page discovered earlier. This prevents RetroArch from missing a one-time browser connection event and treating an already-connected GameSir as disconnected.
- Explicitly selects RetroArch's `rwebpad` joypad driver for N64 sessions.
- Explicitly selects Libretro device `5` (RetroPad with analog sticks) for N64, and binds the GameSir G8+'s A1/A2 Gamepad API axes (`axes[0]` / `axes[1]`) to the N64 left analog stick.
- Keeps the right stick mapped to N64 D-pad directions, keeps the physical D-pad, and preserves the dedicated Z-trigger mapping.
- Uses a connected browser Gamepad index supported by RetroArch's Emscripten driver (ports 0–3) when generating the RetroArch configuration.
- Local checks cover generated RetroArch config values, synthetic `gamepadconnected` replay, JavaScript syntax, and ZIP integrity. A live Chrome + GameSir G8+ + Mario 64 session is still required for hardware confirmation.

## 0.5.37 Nintendo 64 Z-trigger mapping
- Added a dedicated **Z Trigger · Nintendo 64 only** action to the controller and keyboard mapping screens.
- The controller Z action defaults to the physical left trigger and can be remapped independently from the generic L2 action.
- N64 RetroArch sessions route the dedicated Z action to the libretro L2 / Z-Trigger input; generic L2 remains unchanged for other systems.
- N64 keyboard input has its own remappable Z key. EmulatorJS and custom WASI/Libretro sessions also route that key to their N64 Z-trigger input.
- Existing saved controller and keyboard layouts are kept; the new action is filled in automatically when settings are loaded.

# RETROWEB Web Edition 0.5.36

## 0.5.36 Dreamcast core-loader compatibility fix
- Confirmed the Dreamcast Flycast v1.0 release is compiled for EmulatorJS-style frontends with `MODULARIZE=1` and `EXPORT_NAME=EJS_Runtime`, not as a standard `var Module` Libretro loader.
- The previous Nostalgist integration passed that loader through without generating Nostalgist's required `getEmscripten` factory, causing `TypeError: getEmscripten is not a function` inside `Emulator.setupEmscripten`.
- Added a guarded Flycast-only adapter that verifies the `EJS_Runtime` factory, aliases it to the factory name Nostalgist expects (`libretro_flycast`), and marks the script for Nostalgist's ESM adaptation. No BIOS accessor APIs are used during this adaptation.
- The adapter operates on the installed core blob in memory. Existing core, BIOS, ROM, save, and IndexedDB records are preserved; Flycast does not need to be re-downloaded or re-imported.
- Verification: adapter syntax and a simulated Emscripten `EJS_Runtime(Module)` factory pass local tests. A live Chrome + Flycast gameplay session is still required to verify the rest of this experimental core's startup and video path.

## 0.5.35 Dreamcast core-loader compatibility fix
- Confirmed Flycast WASM v1.0 is compiled for an EmulatorJS-style frontend with `MODULARIZE=1` and `EXPORT_NAME=EJS_Runtime`, rather than the standard RetroArch Emscripten loader shape.
- Added a guarded Flycast-only factory bridge so Nostalgist 0.23.0 can create its required `getEmscripten` adapter. The bridge operates on the installed core blob in memory and does not require reinstalling the core.
- Static adapter tests passed; actual Chrome + Flycast gameplay still requires browser validation.

## 0.5.34 Dreamcast BIOS staging rewrite
- Removed the Dreamcast `beforeLaunch` callback's use of Nostalgist Emscripten filesystem instance accessors. The previous implementation still called `getEmscriptenFS()`, which can internally reach the same missing `getEmscripten()` method and reproduce the crash.
- Stages `dc_boot.bin` and `dc_flash.bin` using the Emscripten `Module.preRun` hook. The BIOS bytes are read from IndexedDB before core startup, then written to `/home/web_user/retroarch/system/dc/` after Emscripten initializes its filesystem and before RetroArch main starts.
- Validates both BIOS records before launch, creates the `dc/` directory defensively, and checks staged file sizes when `FS.stat` is available.
- No IndexedDB schema changes, library resets, or changes to existing ROM/core/save records.
- Static syntax and mocked `Module.preRun` filesystem tests pass. This does not constitute a live Chrome + Flycast gameplay test; the upstream Flycast WASM preview remains experimental.

## 0.5.33 Dreamcast BIOS accessor correction
- Removed every call to `getEmscripten()` from Dreamcast BIOS staging. This method was being invoked through optional-call syntax even when a runtime wrapper exposed a non-function value under that property, producing `getEmscripten is not a function`.
- Uses only type-checked, documented Nostalgist accessors: `getEmscriptenFS()` first, then `getEmscriptenModule().FS` as a guarded fallback.
- Accessors are invoked with the Nostalgist instance as `this`; unavailable methods now produce a clear RETROWEB diagnostic instead of an opaque TypeError.
- No database or IndexedDB changes. Existing games, cores, BIOS records, and saves are preserved.
- Static source checks and filesystem-accessor mock tests pass. Actual Chrome + Flycast gameplay still requires an end-to-end browser run.


## 0.5.32 stability update
- Replaced the CDN-rewritten Nostalgist ESM imports with the pinned published browser UMD bundle to avoid transformed-module interop failures.
- Dreamcast BIOS staging previously attempted several Emscripten accessors, including an unsafe optional call to `getEmscripten()`. Version 0.5.33 removes that call.
- Added guarded recursive directory creation and safer logging/BIOS validation so startup failures produce a readable error instead of an opaque TypeError.
- This is a defensive integration fix, not a guarantee that the experimental Flycast WASM v1.0 core itself is crash-free.

# RETROWEB — Web Edition 0.5.32

## What's new in 0.5.32
- Fixed the Dreamcast Flycast BIOS handoff by loading the pinned Nostalgist 0.23.0 browser UMD build.
- Validated the Emscripten filesystem API before writing Dreamcast BIOS files into `/home/web_user/retroarch/system/dc/` and improved the error shown if that API is unavailable.
- Bumped module cache keys throughout the project so browsers do not keep an old `nostalgist-runner.js` after an update.

## What's new in 0.5.30
- Fixed Dreamcast BIOS placement for Flycast. Nostalgist's standard BIOS option writes files to RetroArch's system root, while Flycast expects Dreamcast firmware in `system/dc/`; RETROWEB now stages `dc_boot.bin` and `dc_flash.bin` into that exact subdirectory before the core starts and verifies both files exist.
- Dreamcast BIOS import now accepts `dc_boot.bin` and `dc_flash.bin` in separate selections or together. RETROWEB reports which file is still missing instead of rejecting the first file before it can be saved.
- No IndexedDB schema change. Existing games, saves, installed cores, artwork, and BIOS records are preserved.


## Force Arcade records to NES

For libraries where every record labeled Arcade is known to be a misclassified NES import, the project includes `RETROWEB-NES-Force-Repair-Bookmarklet.txt` and `retroweb-nes-force-repair.js` in the project root. Serve RETROWEB over HTTP, add the bookmarklet text as a Chrome bookmark URL, open RETROWEB, then click the bookmark. It forces every Arcade record to NES and recursively extracts ZIP/7z entries, importing every extracted file as an NES record without checking ROM signatures or file extensions. Direct non-archive Arcade records are relabeled NES. Original archive records are retained if extraction is incomplete, no leaf files are found, or save data is attached. ZIP/7z extraction retains the normal path, CRC, size, 15 GB batch, six-level nesting, and 512 MB per-7z-entry safety limits.

## Legacy Arcade recovery in 0.5.29

- Rescans every saved Arcade record from earlier builds, not only records whose filename ends in `.zip` or `.7z`.
- Detects ZIP and 7z containers from their stored bytes, including old records with renamed or normalized filenames.
- Extracts playable entries into individual games and removes the wrapper only when extraction completes successfully.
- Adds Settings → Local Data → Recheck library for a manual full pass.

## What's new in 0.5.29
- Added single-disk ZIP64 support, including 64-bit entry sizes, local-header offsets, and central-directory offsets. ZIP extraction still verifies uncompressed size and CRC-32.
- Added `.7z` import using a lazily loaded 7-Zip WebAssembly worker. The decoder is fetched from the pinned CDN only when a 7z archive is first selected, so an internet connection is needed for the first 7z import; the worker reads the original archive through WORKERFS and extracts entries one at a time.
- ZIP and 7z archives are inspected recursively, including ZIP-inside-ZIP, ZIP-inside-7z, and 7z-inside-ZIP/7z containers. A nested archive is no longer automatically mislabeled as an Arcade game.
- Recognized ROMs are extracted into IndexedDB as ordinary game records, so they can be opened directly without keeping the original ZIP/7z wrapper as the game.
- Legacy Arcade archive rechecking is on-demand rather than automatic at startup, so it cannot race a user-invoked repair on a large existing library. Settings → Local Data retains the manual Recheck library action.
- Startup remains metadata-only and lightweight. The existing library index is read from IndexedDB without decompressing stored archives.
- Batch limits remain 10,000 game entries, six nested archive levels, and 15 GB total expanded data. 7z entries have a 512 MB per-ROM extraction limit to avoid exhausting browser memory.

## What's new in 0.5.33
- Replaced full-library grid/list rendering with a virtualized window. Only the visible area plus two rows of overscan is mounted, even with 10,000+ games.
- Scrolling, search, and platform filtering use the same virtualized renderer. The library keeps the full scroll height using top/bottom spacers while recycling card DOM outside the viewport.
- Artwork lookup is visibility-driven. Existing games without box art are checked only as their cards approach the viewport, instead of launching a startup-wide artwork crawl.
- Cached cover Blobs are fetched from IndexedDB only when their card approaches the viewport. A bounded 120-cover object-URL cache avoids retaining every visited cover in memory.
- Library state now loads metadata without retaining ROM Blobs or cover Blobs for every game. The full ROM record is fetched only when a game is opened; artwork writes patch the existing record without replacing its ROM Blob.
- Artwork completion updates only the mounted card instead of re-rendering the whole library.
- No IndexedDB schema change or library reset. Existing ROMs, artwork, saves, cores, and settings are preserved.

## What's new in 0.5.25
- Raised the aggregate expanded import limit to 15 GB per batch and the individual extracted file limit to 15 GB, subject to browser storage quota.
- Kept the 100 selected archive/file limit, 10,000 game-entry limit, six-level nested ZIP support, CRC checks and path-safety checks.

## What's new in 0.5.24
- Added recursive nested ZIP extraction, up to six levels deep, with a 10,000-game batch ceiling.
- Preserved ZIP-only arcade sets as individual sets instead of flattening unknown internal files.

## Previous release: 0.5.23

## What's new in 0.5.23

- The game picker accepts up to **100 ROM files or ZIP archives** in one selection. Each selected ZIP is inspected in the browser and supported ROM files inside it are extracted and imported automatically.
- ZIP extraction supports classic single-disk ZIP archives using STORE and DEFLATE compression. Each extracted ROM is checked against the central-directory size and CRC-32 before it is stored.
- ZIP entry paths are normalized and traversal paths, absolute paths, symlinks, hidden metadata, and unsupported compression methods are rejected or skipped. Encrypted, split/multi-disk, and ZIP64 archives are reported as unsupported rather than partially trusted.
- A batch can import up to **1,000 ROM files / 2 GB of uncompressed game data**. Files are extracted and committed sequentially so the importer does not build an entire collection of expanded ROMs in memory at once. A failed archive member does not stop the remaining queue.
- ZIPs containing recognizable ROM files are expanded. A ZIP with no recognized ROM extensions is retained as a single Arcade set, supporting common MAME/FBNeo archives whose inner chip files have unusual extensions. ZIPs inside a collection are treated as individual Arcade sets, not recursively unpacked.
- Each newly imported game records `preferredBackend: "nostalgist"`. Game Details selects a compatible local Libretro/Nostalgist core first; the EmulatorJS multi-system runtime remains a fallback for systems without an installed compatible Libretro core.
- Box-art lookup now tries the matching **Libretro thumbnail playlist first for every supported system**. When no matching Libretro cover is available, SteamGridDB is queried as a cross-system fallback if the user has added an API key.
- Startup now backfills the existing library: every old game with no cached or online cover is queued for a new artwork lookup. Custom artwork and existing covers are never replaced. Settings includes **Retry missing artwork** for another pass.
- SteamGridDB fallback supports portrait art first, then square/landscape community grids when no portrait art exists, which makes it more useful for arcade, handheld, and computer libraries.
- The SteamGridDB API key remains in browser session/local storage and is sent only to RETROWEB's same-origin Python helper. Returned images are saved in each game's existing IndexedDB record.
- No IndexedDB schema change. Existing ROMs, saves, cores, controller preferences, SteamGridDB credentials, and manually assigned artwork are preserved.

## What's new in 0.5.21

- Ambiguous disc-image extensions (`.chd`, `.cue`, `.iso`, `.bin`, `.m3u`, `.pbp`) now import as **Unassigned** instead of being incorrectly labeled as PlayStation.
- Game Details now makes the **System / platform** choice explicit and offers a “Choose system…” placeholder for unassigned files.
- The emulator selector shows the actual EmulatorJS profile for the selected system, including **PSP · PPSSPP**, rather than the generic multi-system runtime name.
- The single compatible core/profile remains visible and selectable.
- System compatibility checks resolve EmulatorJS per-system profiles from the shared runtime, including older runtime records missing their `systems` array.
- Selecting PSP on a CHD opens the threaded PPSSPP profile; the local server must provide cross-origin isolation headers.

# RETROWEB — Web Edition 0.5.20

## What's new in 0.5.20

- Integrated the official EmulatorJS runtime as a second in-player backend, launched inside an isolated iframe and fed from the existing local IndexedDB ROM library. Add the single **EmulatorJS · Multi-System Runtime** once in Core Manager; compatible games then offer EmulatorJS as a selectable core without re-importing ROMs.
- Added runtime profiles for NES, SNES, N64, GB/GBC/GBA, DS, experimental 3DS (Azahar 4.3.0-pre), Virtual Boy, Sega Master System/Game Gear/Genesis/CD/32X/Saturn, PS1, experimental threaded PSP, Atari 2600/5200/7800/Lynx/Jaguar, 3DO, PC Engine, PC-FX, Neo Geo Pocket/Color, WonderSwan/Color, ColecoVision, Arcade, Commodore 64/128/PET/Plus4/VIC-20, Amiga, and experimental threaded DOSBox Pure.
- Corrected EmulatorJS core identifiers to the names used by its runtime, including `ppsspp`, `dosbox_pure`, `vice_x64sc`, `vice_x128`, `puae`, `vice_xpet`, `vice_xplus4`, and `vice_xvic`. PS1 and 3DS no longer receive unlisted controller-scheme overrides.
- EmulatorJS receives RETROWEB's saved keyboard bindings, including both analog sticks, through its documented `EJS_defaultControls` configuration. EmulatorJS retains its built-in gamepad/keyboard remapping and save/load toolbar inside the isolated player.
- Expanded ROM import and manual system assignment for PC-FX, DOS and the systems supported by the EmulatorJS runtime. Corrected the compatibility matrix to distinguish stable, experimental, separate-runtime, and not-yet-integrated systems.
- Kept Dreamcast on the separate experimental Flycast WASM core because it is not in EmulatorJS's official core map. Its two release assets are fetched through the local Python server proxy to avoid browser CORS failures; Flycast still requires WebGL 2, cross-origin isolation and user-provided BIOS files.
- EmulatorJS battery-save updates are mirrored into RETROWEB's existing per-game save store as `.sav` backups. EmulatorJS's own save-state and battery save/load toolbar remains available inside its frame.
- No IndexedDB schema reset: existing games, covers, saves, installed cores, controller settings and SteamGridDB credentials are preserved.

## What's new in 0.5.19

- Fixed an unresponsive pause/exit flow: the pause menu now appears immediately and battery/state saves run in the background instead of blocking the UI.
- Game close now shows a clear saving/closing state, guards against repeated clicks, and places time limits on final save and emulator shutdown so a stalled core cannot keep the player window open forever.
- Final SRAM and checkpoint writes capture their game ID, filename, core ID, and save type before asynchronous work begins. A late save can no longer accidentally be attributed to a newly launched game.
- Preserved all 0.5.18 save slots, SRAM autosave, import/export, artwork, controller mappings, and IndexedDB data. No database schema change.

## What's new in 0.5.18

- Added persistent per-game battery-save storage in a new IndexedDB `saves` store. The upgrade is additive: an existing version-3 library is upgraded in place, preserving games, cores, system files, and artwork.
- Nostalgist/RetroArch games restore their saved SRAM when launched and auto-save battery data every 20 seconds, on pause, when the tab is hidden, before normal player exit, and before switching games.
- Added a manual **Save battery data** action plus `.srm` / `.sav` import and export from the pause menu. Imported battery saves are applied on the next launch and cannot be overwritten by an older in-flight autosave.
- Added an **Auto checkpoint** plus three per-game manual save-state slots. Each slot supports save, load, export, and import of `.state` files; numbered `.state1` / `.state2` files are accepted too.
- Save-state screenshots, core IDs, sizes, and timestamps are stored with their slots. Loading a state created by a different core is blocked with a warning to avoid incompatible-state crashes.
- Automatic checkpoint and SRAM writes are serialized so Exit/game switching waits for an in-progress write before stopping the emulator.
- Removing a game also removes its saves; **Clear local library** clears the save store as well. Browser saves are local to this browser profile/device, not cloud-synced; export important files before clearing site data.
- melonDS / Nintendo DS uses Nostalgist's `sramType: "sav"`; other RetroArch cores default to `.srm`. PCSX-ReARMed's Libretro `.srm` savedata contains its primary memory-card save.
- Custom WASI cores do not expose the documented Nostalgist SRAM/state methods, so save controls report that limitation rather than claiming unsupported persistence.


## What's new in 0.5.17

- Fixed the controller settings startup error by importing `describeAxisBinding` from the controller-map module before the analog-axis mapper renders.
- Removed duplicate NES/PC Engine extension keys from the import registry so each file extension has one authoritative system mapping.
- Added eight remappable keyboard-to-analog directions for the left and right sticks. The default left stick uses I/K/J/L (up/down/left/right); the right stick uses T/G/F/H.
- Sends keyboard analog directions through RetroArch's documented `input_player1_l_x_plus`, `input_player1_l_x_minus`, `input_player1_l_y_plus`, `input_player1_l_y_minus`, and matching right-stick binds. Keyboard input now produces stick tilt for analog-only PS1, N64 and Dreamcast controls instead of merely pressing the D-pad.
- Nostalgist's global keyboard bridge is enabled for Emscripten sessions. RETROWEB continues to intercept Escape for its pause/options menu and captures keys only while a mapping is being edited. Other keyboard input uses RetroArch's native bindings to avoid duplicate presses.
- The custom Libretro/WASI adapter also combines keyboard stick directions with physical analog-axis input, so its analog controls remain usable without a gamepad.
- Added a separate **Analog joystick keys** remapping section under Controllers. Keyboard binds cannot collide with any existing button or stick-direction bind.
- Updated the legacy default L3/R3 keys from G/H to M/N, and automatically migrates the previous defaults so G/H can serve the right stick without creating duplicate bindings. Existing custom key choices are otherwise preserved.
- Existing ROMs, covers, saves, installed cores, and SteamGridDB credentials remain untouched.

RETROWEB is a browser-based retro gaming frontend built with HTML, CSS, and vanilla JavaScript. Browser-ready Libretro cores can be installed from the in-app catalog with one click.

- Added SteamGridDB API v2.10.0 as the artwork fallback service (expanded to all systems in 0.5.23). RETROWEB uses the documented `search/autocomplete/{term}` and `grids/game/{gameId}` endpoints with `Authorization: Bearer …`, `dimensions=600x900`, and `types=static`; results are stored as image blobs in the existing IndexedDB game records.
- Added **Settings → Missing box art fallback · SteamGridDB** for entering, testing, remembering, and forgetting a user's own SteamGridDB API key. The key is stored in browser storage only (session storage by default, optional local storage on this device) and is never included in the project ZIP or written to the local server's files/logs.
- Added a same-origin local Python API helper to avoid browser CORS restrictions. The helper calls SteamGridDB over HTTPS, filters to static portrait covers, validates the image response, and returns only image bytes to the browser.
- Libretro thumbnails are the primary artwork source for every supported system. When no Libretro cover can be found, SteamGridDB is an optional fallback across the library. Existing covers and custom user artwork are never replaced by this missing-art backfill.
- Adding a key queues every game without a cover, across all systems. Existing automatic covers are left in place, while previously imported games with missing artwork are backfilled at startup. User-added custom covers are never replaced.
- Fixed PS1 search-title expansion so cleaned region/language/disc variants are actually queried instead of being dropped by an early two-title limit. Filenames containing only track/disc labels are skipped.
- Added a cache-busting version to the artwork module's IndexedDB import so browsers do not retain an older database-opening module after upgrading.
- The included `serve.bat` / `serve.py` is now required for SteamGridDB lookups. It listens on loopback, keeps the API key out of URLs, and does not write the key to disk.
- Preserved the safe IndexedDB schema-opening logic from 0.5.13 so the app opens the database's current version instead of requesting an older fixed version. Existing games, saves, installed cores, and cached art are retained.

## What's new in 0.5.13

- Rebuilt box-art lookup around a shared registry for every system RETROWEB recognizes: NES, N64, GB, GBC, GBA, SNES, Mega Drive, Atari 2600, PC Engine, Neo Geo Pocket/Color, Master System, Game Gear, PlayStation, Arcade, Lynx, Virtual Boy, WonderSwan, ColecoVision, SG-1000, Odyssey², Commodore 64, Sega 32X, and Dreamcast.
- Each system now points to the matching official Libretro thumbnail playlist and per-system thumbnail repository. The Dreamcast playlist is `Sega - Dreamcast`; the Arcade lookup checks both MAME and FBNeo playlists.
- Canonical-title matching supports both clrmamepro and XML/Redump DAT formats, plus region/title variants and ROM checksum normalization where practical.
- Added the experimental Dreamcast Flycast WASM preview, dedicated Dreamcast game import, local BIOS storage, and SHA-256 verification for the downloaded core pair.
- Added `serve.py` and `serve.bat` for local COOP/COEP headers required by the experimental Dreamcast runtime. The standard Python static server instructions remain suitable for the other systems.
- Fixed Dreamcast BIOS handoff so the emulator receives the original BIOS filenames (`dc_boot.bin` and `dc_flash.bin`).
- Existing IndexedDB games, installed cores, and cover cache are preserved by the version-3 database upgrade.

## What's new in 0.5.11

- Added Nintendo 64 to the Libretro artwork lookup configuration, including its official `Nintendo - Nintendo 64` thumbnail playlist, GitHub thumbnail repository, and No-Intro DAT metadata file. The previous lookup returned immediately for every N64 game because there was no N64 artwork source entry.
- Expanded name matching for short and renamed ROM files with common region suffixes and title aliases for Rad Racer, Cybernoid - The Fighting Machine, Super Mario Bros., and Super Mario 64.
- Reworked No-Intro DAT checksum parsing to read game blocks and ROM checksum lines directly, and bumped the DAT cache key so old cached metadata is not reused.
- NES checksum fallback now checks both the full file and headerless payload, including the trainer-stripped payload when an iNES trainer is present.
- N64 metadata fallback now also normalizes `.v64` and `.n64` byte orders to canonical `.z64` order before checking the No-Intro CRC index.
- Box-art candidate lookups are tested in small batches across the official thumbnail host and mirrors, reducing long serial waits when a title has several possible region/name variants.

## What's new in 0.5.10

- Replaced the old N64 community-fork binary with the version-pinned upstream WebRetro v6.5 Mupen64Plus-Next Emscripten pair. The v6.5 release notes explicitly list the Mupen64Plus-Next renderer fix.
- Added the browser-safe N64 core defaults used by WebRetro v6.5: threaded rendering disabled, color-to-RDRAM copies off, and depth-to-RDRAM copies off.
- Existing N64 installs now show **Update core** when their stored version is older. The new `.js` / `.wasm` pair replaces the same core record in IndexedDB; ROMs and other core records are not modified.
- Added jsDelivr and raw-GitHub fallbacks for the pinned upstream v6.5 core files.

## What's new in 0.5.9

- Fixed the game-import file picker so Nintendo 64 `.z64`, `.n64`, and `.v64` ROMs can actually be selected. The previous picker filtered these formats out even though RETROWEB already recognized them and listed them in the N64 core card.
- Added `.ndd` recognition and file-picker support for Nintendo 64DD images.
- Expanded the import picker to include the other formats already advertised by the installed core catalog, including PS1, arcade ZIP, Atari, WonderSwan, ColecoVision, SG-1000, Odyssey², C64, and Sega 32X formats.
- N64 ROM data is passed to Mupen64Plus-Next unchanged. `.z64` is a supported native big-endian format; `.v64` and `.n64` are alternate byte orders that the core supports.

## What's new in 0.5.8

- Fullscreen now calculates an exact aspect-ratio-preserving canvas size from the measured fullscreen viewport and forces the game image to **Fit to window**. The user's saved windowed zoom is restored after leaving fullscreen.
- Escape opens or closes the pause/options overlay while a game is running. Since browsers reserve Escape to exit fullscreen, RETROWEB also opens the pause menu when fullscreen exits. The pause menu includes a Display options shortcut. Escape is reserved for this action outside keyboard-remapping mode.
- Expanded the online core catalog to 21 installable entries: PlayStation 1, experimental Nintendo 64, Atari 2600, PC Engine, two arcade options, Atari Lynx, Virtual Boy, WonderSwan, Neo Geo Pocket/Color, ColecoVision, Sega SG-1000, Odyssey², Commodore 64, and Sega 32X, plus the original systems.
- Added ZIP-based core installation. RETROWEB extracts the matching Emscripten `.js` + `.wasm` pair in-browser, verifies file names/sizes and the WASM signature, then compiles the WASM module before saving it.
- Added an experimental N64 entry sourced from a community WebRetro build. It is labelled experimental and its external `master` assets are not cryptographically pinned.
- GameCube and Wii are shown as unavailable rather than exposed as false Libretro install options. They require a separate Dolphin browser runtime and different runtime/input integration.
- Existing game files, installed cores, and saves remain in the same IndexedDB database; this update does not clear or migrate user data.

## What's new in 0.5.7

- Adds a player **Display** panel with image scaling from Fit / 100% through 400%, keeping the game's aspect ratio intact.
- Adds optional smooth scaling; pixel-sharp nearest-neighbor scaling remains the default.
- Adds preset and custom player-window dimensions, plus a Fit screen action. Custom dimensions are clamped to the available browser viewport so the player controls stay reachable.
- Magnified video uses a scrollable viewport rather than silently cropping the game image.
- Keeps Emscripten's startup backing-buffer size tied to the visible screen frame, not the magnified CSS canvas size.
- Saves display preferences in local storage for the current browser profile.

## What's new in 0.5.6

- Routes keyboard controls through Nostalgist's documented `pressDown` / `pressUp` API, so gameplay no longer depends on which player-modal element has keyboard focus.
- Uses the same RetroPad action path for keyboard, physical Gamepad API input, and touch controls.
- Disables Nostalgist's automatic global-event handling to prevent duplicate or focus-dependent input; RETROWEB owns the input lifecycle and releases held actions on blur, tab hide, pause, and exit.
- Checks that the loaded Nostalgist runtime exposes both press and release methods before marking the game as running.

## What's new in 0.5.5

- Waits for the player canvas to have a real, visible layout size before starting an Emscripten core.
- Passes Nostalgist an explicit canvas backing-buffer size based on the measured player area, rather than relying on Emscripten's small default canvas dimensions.
- Treats RetroArch's `Could not get screen dimensions!` diagnostic as a compatibility warning, not a failed launch. Other core errors remain visible.

## What's new in 0.5.4

- Recognizes RetroArch's WebGL `BGRA8888` / 32-bit conversion fallback as a graphics compatibility warning rather than a core-launch error. The diagnostic remains visible in the browser console, while genuine core errors continue to be reported in the player UI.

## What's new in 0.5.3

- Fixed the NES No-Intro metadata path so CRC-based artwork matching can find canonical game titles for renamed ROMs.
- Added an iNES-headerless CRC fallback for NES files, so databases containing headerless dumps can still match headered ROM files.
- Failed cached Libretro artwork URLs are cleared and retried against the remaining thumbnail mirrors instead of getting stuck in IndexedDB.
- Windowed gameplay now uses a centered, fitted player with visible controls. Edge-to-edge sizing is applied only when the player itself is in browser fullscreen.

## What's new in 0.5.2

- Fixed switching between games after an emulator exits. Nostalgist assigns the canvas the ID `canvas` while initializing it, so the old `#gameCanvas` selector can return `null` on the next launch. The player now removes any leftover canvas and creates a fresh one from the persistent screen container every time.
- Rebuilt automatic artwork lookup with three official Libretro thumbnail delivery paths: the Libretro thumbnail host, the matching per-system GitHub thumbnail repository, and jsDelivr's GitHub CDN.
- Added a metadata fallback for games whose filenames do not match thumbnail filenames. RETROWEB calculates the ROM's CRC-32, matches it against Libretro database metadata where available, and uses the canonical title to look up the correct cover.
- Caches downloaded Libretro metadata in a new IndexedDB store so a system's metadata does not need to be fetched again on every launch or page refresh.

## What's new in 0.5.1

- Fixed a core-launch filename bug: RETROWEB now passes the ROM, Emscripten JavaScript loader, and WASM binary to Nostalgist using its documented `{ fileName, fileContent }` structure. This preserves the game extension (for example, `.nes`) and the paired core filenames instead of letting Blob resolution generate generic `.bin` names.
- Pinned the browser host to the explicit Nostalgist `0.23.0` UMD bundle path, with a second CDN fallback.
- Rebuilt the controller illustration and its layout around a fixed 520:280 aspect ratio. The image no longer shrinks inside the device-status card, and the layout rearranges at tablet and phone widths.
- Keyboard setup is available in **Controller Studio**: remap Player 1 actions, avoid duplicate key assignments, reset the layout, and keep Escape reserved for the pause menu.

## What's new in 0.4.0

- Added automatic box-art lookup from the official Libretro/RetroArch thumbnail catalog (`Named_Boxarts`) using the matching RetroArch playlist name and the ROM filename/title.
- Artwork is cached into IndexedDB when the thumbnail host permits CORS; otherwise RETROWEB keeps the HTTPS image URL as a fallback. Users can also add their own PNG, JPG, WebP, or AVIF cover from a game's detail card.
- Added a dedicated **Controller Studio** with Gamepad API detection, a live input monitor, per-action remapping, and a configurable stick deadzone. Mapping preferences are saved locally in the browser.
- Standard browser gamepads now drive Nostalgist sessions through its documented virtual-button API, and the advanced WASI player reads the same saved mappings.
- Touchscreen controls include D-pad, face buttons, L/R shoulders, Start, and Select.
- The player now occupies the entire browser viewport with no dashboard chrome while a game is running. Desktop users press **Escape** to pause/resume; phones and tablets get an always-visible pause button. The pause menu includes resume, optional browser fullscreen, and exit-to-library actions.

## What's new in 0.2.1

- Separated the Nostalgist/RetroArch WebGL canvas from the advanced WASI player Canvas2D canvas. The two backends can no longer lock each other into an incompatible canvas context. A fresh canvas is created for each launch, and the previous emulator is fully exited before the next session starts.
- Pinned the Nostalgist `0.23.0` UMD browser bundle to its explicit jsDelivr path and added an unpkg fallback. This follows the official Nostalgist CDN integration documented by its maintainers.
- Added clearer Emscripten stdout/stderr and RetroArch core log diagnostics.
- The custom single-file importer now checks for WASI Preview 1 imports before saving, so regular RetroArch Emscripten `.wasm` files are rejected instead of being sent to the wrong host.
- Browser-ready Emscripten cores are preferred over advanced custom WASI cores when both match a game.
- The legacy WASI renderer now reports unsupported hardware-rendered frames instead of silently leaving a blank screen.

## What's new in 0.2.0

- One-click online core installer in **Core Manager**.
- Downloads the matching Emscripten JavaScript loader and WebAssembly binary as a pair.
- Validates the WebAssembly magic header and compiles the module before saving it.
- Saves installed core files in the browser's IndexedDB database.
- Uses Nostalgist.js / RetroArch Emscripten builds for browser gameplay.
- Keeps the previous custom WASI-shim core path as an advanced/legacy option.

## Run RETROWEB

Serve the folder over localhost or HTTPS. Do not open `index.html` directly using `file://` because browsers restrict ES modules and WebAssembly on file URLs.

### Windows

1. Extract the project ZIP.
2. Double-click `serve.bat` from the `retroweb` folder (or run it from PowerShell / Command Prompt).
3. Open <http://localhost:8000> in a modern browser.

### Linux / macOS

Run this from the extracted `retroweb` folder:

```bash
python3 serve.py
```

Then open <http://localhost:8000>.

Use the included server rather than `python -m http.server`: it adds the isolation headers required by the experimental Dreamcast preview and provides the same-origin SteamGridDB artwork helper. RETROWEB itself remains HTML, CSS, and JavaScript.

## Missing box art fallback with SteamGridDB

1. Open **Settings** in RETROWEB.
2. Find **Missing box art fallback · SteamGridDB**.
3. Create your own API key from the linked SteamGridDB API preferences page, paste it into RETROWEB, then choose **Save & test key**.
4. RETROWEB searches games with missing artwork across all supported systems automatically after trying the relevant Libretro thumbnail playlist first. If no Libretro cover is found, it uses the SteamGridDB v2 autocomplete and grids endpoints as a fallback. It tries cleaned region, language, and disc-title variants when needed. You can use **Retry missing artwork** later if you import more games.

The key is not bundled with RETROWEB and must be supplied by the user. By default it stays in the current browser session; **Remember this key on this device** stores it in that browser's local storage for future sessions. Covers that are found are saved in the game's existing local record, so the key is not needed again to display them. Libretro remains the first-choice artwork source across all platforms; SteamGridDB is the optional fallback only when the corresponding Libretro thumbnail cannot be found.

## Install a core with one click

1. Open **Core Manager**.
2. Find the console you want to play and click **Install core**.
3. RETROWEB downloads either a matching `<core>_libretro.js` + `<core>_libretro.wasm` pair or a pinned core ZIP archive and extracts the matching files in-browser.
4. It checks the loader, WASM binary signature, extracted file sizes and WebAssembly compilation before saving the pair in IndexedDB.
5. Import a game file that you own or are allowed to use, then open it and choose **Launch**.

ZIP catalog packages are from the version-pinned `v1.22.2` Libretro Emscripten mirror, which describes its contents as unmodified extractions from the official Libretro Buildbot. The original direct-pair core entries remain pinned to `v1.22.0` for compatibility with existing installations. The N64 entry uses the upstream WebRetro v6.5 Mupen64Plus-Next build, pinned to the `v6.5` release tag (`ef0068a`). The installer checks the JavaScript loader, WebAssembly signature, and browser compilation before storing the files; it does not cryptographically verify the upstream binaries.

### Available one-click cores

| Core | Systems | Common game extensions |
|---|---|---|
| FCEUmm / Nestopia UE | NES / Famicom | `.nes`, `.fds` |
| Gambatte | Game Boy / Game Boy Color | `.gb`, `.gbc` |
| mGBA | Game Boy Advance | `.gba` |
| Snes9x | Super Nintendo | `.sfc`, `.smc` |
| Genesis Plus GX | Mega Drive / Genesis, Master System, Game Gear | `.md`, `.gen`, `.sms`, `.gg` |
| PCSX-ReARMed | PlayStation 1 | `.cue`, `.chd`, `.pbp`, `.iso` |
| Mupen64Plus-Next (WebRetro v6.5 upstream build) | Nintendo 64 | `.z64`, `.n64`, `.v64`, `.ndd` |
| FinalBurn Neo | Arcade | `.zip` ROM sets |
| Beetle Lynx | Atari Lynx | `.lnx`, `.lyx` |
| Beetle VB | Nintendo Virtual Boy | `.vb` |
| Beetle WonderSwan | WonderSwan / WonderSwan Color | `.ws`, `.wsc` |
| Beetle Neo Geo Pocket | Neo Geo Pocket / Color | `.ngp`, `.ngc` |
| Gearcoleco | ColecoVision | `.col` |
| Gearsystem | Sega SG-1000 | `.sg`, `.sc` |
| O2EM | Magnavox Odyssey² / Videopac | `.o2` |
| VICE x64sc | Commodore 64 | `.d64`, `.g64`, `.t64`, `.tap`, `.prg`, `.crt` |
| PicoDrive | Sega 32X | `.32x` |
| Ardens | Atari 2600 | `.a26` (rename Atari-specific `.bin` files to `.a26` before importing; `.bin` is associated with PS1 tracks) |
| Geargrafx | PC Engine / TurboGrafx-16 | `.pce`, `.sgx` |
| MAME 2003-Plus | Arcade | `.zip` ROM sets |

GameCube and Wii are not installable in this release. The Dolphin Libretro core is not present in the pinned Emscripten core bundle, and the separate browser Dolphin projects need a different emulator backend and controller/runtime integration. RETROWEB shows them as unavailable in this Libretro catalog rather than treating a desktop core as browser-ready. A separate open-source Dolphin WebAssembly project demonstrates a distinct browser runtime, but it requires COOP/COEP headers, SharedArrayBuffer, WebGPU/Chromium support and a different input/file host; it is not a safe drop-in replacement for Nostalgist's Libretro path.

The catalog follows Nostalgist.js's browser-core interface. Existing installations are left untouched; new catalog downloads are added to the same IndexedDB database.

## How box-art matching works

RETROWEB uses the official Libretro/RetroArch thumbnail library rather than SteamDB. It tries the Libretro thumbnail host and GitHub-backed mirrors using the system's real playlist/repository name. The filename/title is checked first. If that misses, RETROWEB can calculate the imported ROM's CRC-32 and match it against the corresponding Libretro metadata DAT to obtain the canonical game name. The DAT response is cached in IndexedDB so it does not need to be downloaded again on every page load. This is metadata matching only; no game file is uploaded.

The official thumbnail naming rules and folder layout are documented at <https://docs.libretro.com/guides/roms-playlists-thumbnails/>. The thumbnail repository is <https://github.com/libretro-thumbnails/libretro-thumbnails>.

## Why the `.js` and `.wasm` files come as a pair

These are RetroArch Emscripten builds. The JavaScript file is Emscripten-generated glue/runtime code, and the WebAssembly file is the compiled core. RETROWEB downloads and stores both. The filenames are preserved when the files are passed to Nostalgist.js because the Emscripten loader may use the companion filename when locating the WASM binary.

RETROWEB uses Nostalgist.js `0.23.0` as the browser host. It loads the documented UMD browser bundle from a pinned jsDelivr URL, with an unpkg fallback, when the first game is launched. The core files themselves are fetched and stored when you click **Install core**.

## Core source and reliability

The default download source is the version-pinned jsDelivr path for [`arianrhodsandlot/retroarch-emscripten-build`](https://github.com/arianrhodsandlot/retroarch-emscripten-build). Its repository describes the files as unmodified extractions from the official [Libretro Buildbot](https://buildbot.libretro.com/). Nostalgist.js documents this mirror and uses it for its default browser core downloads.

The installer also performs basic file validation before storing a core. This catches empty downloads, HTML error pages in place of the loader, invalid WASM headers, and modules the browser cannot compile. It does not cryptographically sign or independently audit upstream core binaries, so the pinned upstream source remains part of the trust model.

## The two core formats are different

### Recommended: RetroArch Emscripten pairs

Use the one-click online catalog. These cores have a matched JavaScript loader and WASM binary and are launched with Nostalgist.js.

### Advanced / legacy: custom WASI-shim modules

The manual **Import custom core** control is retained for developers who build a WASI Preview 1 core specifically for the separate [`konsumer/libretro-wasm`](https://github.com/konsumer/libretro-wasm) host shim. RETROWEB checks the module imports for a WASI namespace before saving. These custom modules are not ordinary RetroArch Emscripten core pairs.

Do not import a normal `fceumm_libretro.wasm` or `nestopia_libretro.wasm` into the custom WASI importer. Install those from the online catalog so the matching `.js` file is stored too.

## Installation and troubleshooting page

RETROWEB includes an in-app Installation page covering:

- The one-click catalog workflow.
- The difference between Emscripten core pairs and custom WASI-shim modules.
- Localhost hosting, CORS, and WebAssembly MIME types.
- When COOP/COEP headers are needed for threaded builds.
- NES core choices and the Famicom Disk System firmware requirement.
- Common install and launch errors, including black-screen causes, canvas context separation, and Emscripten diagnostics.

## RETROWEB 0.5.11 N64 renderer update

- Replaced the older `BigFatJoeMama/retroontheweb` Mupen64Plus-Next pair with the WebRetro v6.5 upstream pair.
- Added the upstream browser-safe Mupen64Plus-Next core options through Nostalgist `retroarchCoreConfig`.
- Existing installs with the previous version can be updated in place from Core Manager.
- The upstream WebRetro README notes that its Mupen64Plus-Next build can still encounter a stack overflow in some games after long sessions; ParaLLEl N64 is mentioned upstream as a fallback, but it is not automatically substituted here.

## RETROWEB 0.5.3 fixes

- Corrected the NES artwork metadata source to Libretro's No-Intro DAT under `metadat/no-intro/`.
- Added full-file and headerless CRC checks for iNES ROMs, improving canonical title matching when filenames are short or renamed.
- Removed broken cached Libretro cover URLs and retried the other thumbnail mirrors when an artwork image fails to load.
- Reworked the player so windowed play fits inside the browser viewport without cropping, while true browser fullscreen remains edge-to-edge.

## RETROWEB 0.5.2 fixes

- The Nostalgist adapter now passes ROM, core JavaScript, and WebAssembly files using the documented `{ fileName, fileContent }` resolvable-file structure. This preserves the original `.nes`, `.js`, and `.wasm` filenames instead of allowing Blob handling to generate generic `.bin` names.
- The Nostalgist browser bundle is loaded from its explicit, version-pinned UMD file path with a second CDN fallback.
- The controller illustration now uses a locked 520:280 aspect ratio and responsive grid sizing. The graphic no longer participates in flex shrinking, which prevents it from being compressed on narrow layouts.
- Keyboard setup remains in Controller Studio. Each Player 1 action can be remapped, duplicate keys are prevented, Escape remains reserved for pause, and settings are saved in the current browser profile.

Nostalgist documents `{ fileName, fileContent }` as the way to preserve a file name when providing a file to its resolver. See the [resolvable-file API](https://nostalgist.js.org/apis/resolvable-file/) and [launch API](https://nostalgist.js.org/apis/launch/).

## Controls

| Action | Keyboard |
|---|---|
| D-pad | Arrow keys |
| B | Z |
| A | X |
| Y | A |
| X | S |
| L / R | Q / W |
| Start | Enter |
| Select | Shift |

A connected gamepad is detected through the browser Gamepad API. Open **Controllers** to see the device, watch live input, change the deadzone, or remap any action. Press **Escape** while playing to open or close the pause menu. On touch devices, use the floating pause button and the on-screen D-pad / face buttons / Start / Select controls. Standard gamepad mappings are saved in this browser profile.

## Storage, network, and privacy

- Imported games and installed core bundles are stored in IndexedDB in the current browser profile.
- The first core installation needs an internet connection to retrieve the core pair.
- The first game launch also needs an internet connection to load the pinned Nostalgist.js browser runtime if it is not already cached by the browser.
- Installed cores remain in IndexedDB for the same browser profile and origin. Browser storage may be cleared by browser settings or under storage pressure; do not treat it as a backup.
- Using a different browser profile, another device, or a different site origin creates a separate local library.
- RETROWEB does not distribute commercial ROMs or BIOS files. Import only game and firmware files you own or are otherwise permitted to use.

## Project structure

```text
retroweb/
├── index.html
├── style.css
├── README.md
├── LICENSE.txt
├── serve.py
├── serve.bat
└── js/
    ├── app.js
    ├── db.js
    ├── libretro.js
    ├── nostalgist-runner.js
    ├── online-cores.js
    ├── boxart.js
    └── controller-map.js
```

## Current prototype limitations

- This release has passed JavaScript syntax, HTML structure, CSS parsing, and controller-mapping logic checks. Hardware controller behavior and artwork availability still depend on the actual browser/device and should be tested on the target device.
- The core catalog is pinned to `v1.22.0`; updating that version should be treated as a tested app update, not an automatic floating change.
- Browser storage is local to one profile and origin. Save-file import/export is available from the pause menu, but there is no cloud sync.
- Automatic box-art lookup tries the official Libretro thumbnail host plus GitHub-backed mirrors. It first matches the ROM filename/title, then can use a Libretro metadata CRC match to find the canonical database title. If no matching thumbnail exists, use **Add art** on the game detail card to choose a local image.
- Browser gamepad support depends on the browser exposing the controller through the Gamepad API. Some controllers require a button press before they appear; remapping can handle non-standard button layouts.
- Rewind, shaders, playlists, metadata scraping, and per-game core selection are not implemented yet.
- The old WASI-shim player remains a separate compatibility path and is not used by the one-click browser core catalog.


## Dreamcast browser preview

The Flycast WASM entry is an experimental community build, not a guaranteed production-ready emulator. It requires a browser with WebGL 2, cross-origin isolation (COOP/COEP), and the user's own legally obtained BIOS files named exactly `dc_boot.bin` and `dc_flash.bin`. Use the Core Manager's **Add BIOS files** control and **Import Dreamcast games** control. Supported disc/container formats include CDI, GDI, CHD, CUE, and ISO. Because `.cue`, `.chd`, and `.iso` are also used by PlayStation imports, use the dedicated Dreamcast import button to force the platform assignment.

On Windows, run `serve.bat` from the extracted project folder. On systems with Python 3, run `python serve.py`. Then visit `http://localhost:8000`. The server adds COOP/COEP headers for the isolated browser context. The public Flycast WASM v1.0 build has known community-reported video-initialization and frame-loop problems; installation validates the JS/WASM files and their published SHA-256 digests, but cannot guarantee that every browser/device will run it.


## EmulatorJS multi-system integration (0.5.20)

RETROWEB now includes EmulatorJS as a second, integrated player backend. Add **EmulatorJS · Multi-System Runtime** from the online core catalog once. The core profile is stored in IndexedDB; the official EmulatorJS runtime, selected core and supporting assets are fetched from the official CDN when a compatible game launches. No ROM has to be uploaded again: RETROWEB creates a local Blob URL from the game already in your library and loads it inside `emulatorjs-frame.html`.

The isolated iframe is intentional. EmulatorJS documents that single-page applications should embed it in an iframe rather than sharing its global runtime and event listeners with the host app. Keyboard bindings from Controllers are converted to EmulatorJS's documented `EJS_defaultControls` layout, including both analog sticks. Physical controllers can be remapped using EmulatorJS's in-player Gamepad settings.

The integrated profiles include NES, SNES, N64, Game Boy / Color / Advance, Nintendo DS, experimental 3DS (Azahar preview), Virtual Boy, Sega Master System / Game Gear / Mega Drive / CD / 32X / Saturn, PlayStation, experimental PSP, Atari 2600 / 5200 / 7800 / Lynx / Jaguar, 3DO, PC Engine, PC-FX, Neo Geo Pocket / Color, WonderSwan, ColecoVision, Arcade, Commodore 64 / 128 / Amiga / PET / Plus4 / VIC-20, and DOSBox Pure. Actual compatibility varies by core, ROM, BIOS and browser. 3DS, PSP and DOS use threaded cores and require the included COOP/COEP server headers.

EmulatorJS maintains its own browser save database and save-state toolbar in the iframe. RETROWEB mirrors EmulatorJS battery-save update events into its own per-game save store as a backup record; use the in-player save/load toolbar for states and save-file import/export. The iframe runtime remains internet-dependent when launching for the first time. After it has cached core data, EmulatorJS may reuse its browser cache.

Dreamcast is deliberately separate: the official EmulatorJS system/core matrix does not provide Flycast as a standard stable system. RETROWEB retains the experimental Flycast WASM v1.0 download, routed through `/api/core-assets/` on the local Python server to avoid browser CORS failures when following GitHub release-asset redirects. It still needs WebGL 2, COOP/COEP headers, and user-supplied Dreamcast BIOS files. A successful download does not guarantee graphics/runtime compatibility.

### Compatibility table

| System | Official Libretro WASM | EmulatorJS / community WASM | Notes |
|---|---|---|---|
| NES / Famicom | Yes | Yes | FCEUmm, Nestopia, QuickNES |
| SNES / Super Famicom | Yes | Yes | Snes9x, bsnes |
| Nintendo 64 | Limited / experimental | Yes | Mupen64Plus-Next, Parallel N64 |
| GB / GBC / GBA | Yes | Yes | Gambatte, mGBA, VBA Next, TGB Dual |
| Nintendo DS | Limited / legacy build | Yes | melonDS, DeSmuME |
| Nintendo 3DS | No | Experimental | Azahar 4.3.0-pre |
| Virtual Boy | Yes | Yes | Beetle VB |
| Sega Master System / Game Gear / Genesis / CD / 32X | Yes | Yes | Genesis Plus GX, PicoDrive |
| Sega Saturn | Not in current bundled Libretro list | Yes | Yabause |
| Sega Dreamcast | No | Experimental separate runtime | Flycast WASM v1.0 |
| PlayStation | Yes | Yes | PCSX-ReARMed, Mednafen PSX |
| PSP | No | Experimental / threaded | PPSSPP |
| PC Engine / TurboGrafx | Yes | Yes | Mednafen PCE |
| PC-FX | Yes | Yes | Mednafen PC-FX |
| Atari 2600 / 5200 / 7800 / Lynx / Jaguar | Yes | Yes | Stella, A5200, ProSystem, Handy, Virtual Jaguar |
| 3DO | Yes | Yes | Opera |
| WonderSwan / Neo Geo Pocket | Yes | Yes | Mednafen WonderSwan / NGP |
| ColecoVision | Yes | Yes | Gearcoleco |
| Arcade / home computers | Yes | Yes | FBNeo, MAME, VICE, PUAE |
| CD-i / Intellivision | Not verified in RETROWEB | Not verified | Listed as possible community cores; no launch profile yet |
| GameCube / Wii | No practical browser core | No | Not integrated |

The matrix is a compatibility overview, not a guarantee that every individual ROM will boot. Some platforms require a specific BIOS, firmware, disc layout, thread isolation, or suitable browser hardware.
