(async () => {
  const RUN_KEY = "__RETROWEB_NES_FORCE_REPAIR_RUNNING__";
  if (window[RUN_KEY]) {
    alert("RETROWEB NES Force Repair is already running.");
    return;
  }
  window[RUN_KEY] = true;

  const panel = document.createElement("div");
  panel.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:min(540px,calc(100vw - 32px));max-height:55vh;overflow:auto;padding:14px 16px;border:1px solid #64748b;border-radius:12px;background:#111827;color:#f8fafc;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 32px #0008;white-space:pre-wrap";
  panel.textContent = "RETROWEB NES Force Repair: loading library tools…";
  document.body.appendChild(panel);
  const say = message => {
    panel.textContent = message;
    console.log("[RETROWEB NES Force Repair]", message);
  };

  let sessions = new Set();
  try {
    if (location.protocol === "file:") {
      throw new Error("Open RETROWEB through its local HTTP server (http://localhost…), not directly as a file.");
    }

    const moduleUrl = path => new URL(path, location.href).href;
    const [db, zip, sevenZip] = await Promise.all([
      import(moduleUrl("./js/db.js?v=0.5.37")),
      import(moduleUrl("./js/zip-import.js?v=0.5.37")),
      import(moduleUrl("./js/sevenzip-import.js?v=0.5.37"))
    ]);

    const metadata = await db.getAllGameMetadata();
    const candidates = metadata.filter(game => String(game.system || "").toUpperCase() === "ARCADE");
    if (!candidates.length) {
      say("No records are currently classified as Arcade. Nothing was changed.");
      return;
    }

    const confirmed = confirm(
      `RETROWEB NES FORCE REPAIR\n\n` +
      `This will process ALL ${candidates.length.toLocaleString()} records currently classified as Arcade.\n\n` +
      `• Every Arcade record will be forced to NES.\n` +
      `• ZIP and 7z files will be extracted recursively (including nested archives).\n` +
      `• EVERY extracted file will be imported as an NES game, regardless of extension or file signature.\n` +
      `• Direct non-archive records will simply be reclassified as NES.\n` +
      `• Original archive records are removed only after successful extraction; records with saves or extraction errors are kept.\n\n` +
      `This intentionally does not verify whether extracted files are really NES ROMs.\n` +
      `Continue?`
    );
    if (!confirmed) {
      say("Cancelled. No library records were changed.");
      return;
    }

    const supportedExtensions = new Set(["zip", "7z"]);
    const fields = ["blob", "romBlob", "archiveBlob", "fileBlob", "data", "file", "rom", "romData", "content", "bytes", "buffer", "payload"];
    const toBlob = value => {
      if (value instanceof Blob) return value;
      if (value instanceof ArrayBuffer) return new Blob([value], { type: "application/octet-stream" });
      if (ArrayBuffer.isView(value)) return new Blob([value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)], { type: "application/octet-stream" });
      return null;
    };
    const blobFromRecord = record => {
      if (!record || typeof record !== "object") return null;
      for (const field of fields) {
        const blob = toBlob(record[field]);
        if (blob) return blob;
      }
      return null;
    };
    const extensionOf = name => {
      const base = String(name || "").split(/[\\/]/).pop() || "";
      const dot = base.lastIndexOf(".");
      return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
    };
    const duplicateKey = (system, filename, size) => `${system}\u0000${String(filename || "").toLocaleLowerCase()}\u0000${Number(size) || 0}`;
    const makeId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const titleFromFilename = name => String(name || "Untitled NES game").split(/[\\/]/).pop().replace(/\.[^.]+$/, "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim() || "Untitled NES game";

    const existingKeys = new Set(metadata.map(game => duplicateKey(game.system, game.filename, game.size)));
    const stats = { scanned: 0, archives: 0, directRelabeled: 0, extracted: 0, duplicates: 0, wrappersRemoved: 0, wrappersKept: 0, missingData: 0, errors: 0, ignoredEmpty: 0 };
    const MAX_EXPANDED_BYTES = 15 * 1024 * 1024 * 1024;

    for (let index = 0; index < candidates.length; index++) {
      const meta = candidates[index];
      const label = meta.filename || meta.title || `Arcade record ${index + 1}`;
      sessions = new Set();
      say(`NES FORCE REPAIR ${index + 1}/${candidates.length}\n${label}\n\nOpening stored game data…`);

      let record;
      try {
        record = await db.getGameRecord(meta.id);
        const blob = blobFromRecord(record);
        const filename = record?.filename || record?.name || meta.filename || meta.title || `arcade-record-${index + 1}`;

        if (!blob) {
          await db.patchGame(meta.id, {
            system: "NES",
            preferredBackend: "nostalgist",
            nesForceRepairVersion: 1,
            nesForceRepairStatus: "reclassified-missing-blob",
            nesForceRepairAt: Date.now()
          });
          stats.missingData++;
          stats.scanned++;
          continue;
        }

        const format = await zip.detectArchiveFormat(blob, filename);
        if (!format) {
          await db.patchGame(meta.id, {
            system: "NES",
            preferredBackend: "nostalgist",
            nesForceRepairVersion: 1,
            nesForceRepairStatus: "direct-record-forced-to-nes",
            nesForceRepairAt: Date.now()
          });
          existingKeys.add(duplicateKey("NES", filename, blob.size));
          stats.directRelabeled++;
          stats.scanned++;
          continue;
        }

        stats.archives++;
        let expanded;
        try {
          expanded = await zip.expandArchiveFile(blob, supportedExtensions, {
            archiveName: filename,
            archiveFormat: format,
            sessions,
            forceAllFiles: true,
            maxDepth: 6,
            maxGames: 10_000,
            maxArchives: 10_000,
            maxExpandedBytes: MAX_EXPANDED_BYTES,
            onProgress: progress => {
              const path = progress.archivePath ? `\n${progress.archivePath}` : "";
              say(`NES FORCE REPAIR ${index + 1}/${candidates.length}\n${label}${path}\n\nExtracting every file as NES…`);
            }
          });
        } catch (error) {
          // The record is still forced to NES, but the original Blob is retained for manual recovery.
          await db.patchGame(meta.id, {
            system: "NES",
            preferredBackend: "nostalgist",
            nesForceRepairVersion: 1,
            nesForceRepairStatus: "archive-extraction-failed",
            nesForceRepairError: error?.message || String(error),
            nesForceRepairAt: Date.now()
          });
          stats.errors++;
          stats.scanned++;
          console.warn("Could not unpack Arcade record:", label, error);
          continue;
        }

        let leafTasks = 0;
        let itemFailed = false;
        for (const task of expanded.tasks || []) {
          if (task.kind === "error") {
            stats.errors++;
            itemFailed = true;
            console.warn("NES extraction item failed:", task.name, task.error);
            continue;
          }
          if (task.kind === "archive-file") {
            // This is an empty/unrecognized inner container. Never store a ZIP/7z as a playable NES ROM.
            stats.ignoredEmpty++;
            itemFailed = true;
            continue;
          }
          if (task.kind !== "zip-entry" && task.kind !== "7z-entry") continue;

          leafTasks++;
          try {
            const romBlob = task.kind === "zip-entry"
              ? await zip.extractZipEntry(task.archive, task.entry)
              : await task.archiveSession.extract(task.entry);
            const romFilename = task.entry?.basename || task.entry?.path?.split(/[\\/]/).pop() || "extracted-file.nes";
            const key = duplicateKey("NES", romFilename, romBlob.size);
            if (existingKeys.has(key)) {
              stats.duplicates++;
              continue;
            }

            const id = makeId();
            await db.putGame({
              id,
              title: titleFromFilename(romFilename),
              filename: romFilename,
              system: "NES",
              size: romBlob.size,
              addedAt: Date.now(),
              lastModified: 0,
              blob: romBlob,
              preferredBackend: "nostalgist",
              importMethod: task.kind === "zip-entry" ? "zip" : "7z",
              sourceArchive: filename,
              archivePath: task.archivePath || romFilename,
              nesForceRepairVersion: 1,
              nesForceRepairStatus: "extracted-as-nes"
            });
            existingKeys.add(key);
            stats.extracted++;
          } catch (error) {
            stats.errors++;
            itemFailed = true;
            console.warn("Could not extract/import entry:", task.archivePath, error);
          }
          await new Promise(resolve => setTimeout(resolve, 0));
        }

        // Force the original record out of Arcade even when extraction is incomplete.
        if (leafTasks > 0 && !itemFailed) {
          let savedData = [];
          let saveLookupSucceeded = true;
          try { savedData = await db.getGameSaves(meta.id); }
          catch { saveLookupSucceeded = false; }
          if (!saveLookupSucceeded || savedData.length) {
            await db.patchGame(meta.id, {
              system: "NES",
              preferredBackend: "nostalgist",
              nesForceRepairVersion: 1,
              nesForceRepairStatus: "extracted-but-kept-to-preserve-saves",
              nesForceRepairAt: Date.now()
            });
            stats.wrappersKept++;
          } else {
            await db.deleteGame(meta.id);
            stats.wrappersRemoved++;
          }
        } else {
          await db.patchGame(meta.id, {
            system: "NES",
            preferredBackend: "nostalgist",
            nesForceRepairVersion: 1,
            nesForceRepairStatus: leafTasks ? "partial-extraction-kept-original" : "no-leaf-files-found-kept-original",
            nesForceRepairAt: Date.now()
          });
          stats.wrappersKept++;
        }
      } catch (error) {
        stats.errors++;
        console.error("NES FORCE REPAIR failed for", label, error);
        try {
          await db.patchGame(meta.id, {
            system: "NES",
            preferredBackend: "nostalgist",
            nesForceRepairVersion: 1,
            nesForceRepairStatus: "repair-error-kept-original",
            nesForceRepairError: error?.message || String(error),
            nesForceRepairAt: Date.now()
          });
        } catch (patchError) {
          console.error("Could not force NES label after repair error:", patchError);
        }
      } finally {
        sevenZip.cleanupSevenZipSessions(sessions);
      }

      stats.scanned++;
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    const summary =
      `RETROWEB NES FORCE REPAIR COMPLETE\n\n` +
      `Arcade records forced to NES: ${stats.scanned}\n` +
      `ZIP/7z archives inspected: ${stats.archives}\n` +
      `Direct records relabeled: ${stats.directRelabeled}\n` +
      `Files extracted/imported as NES: ${stats.extracted}\n` +
      `Existing NES duplicates skipped: ${stats.duplicates}\n` +
      `Old archive wrappers removed: ${stats.wrappersRemoved}\n` +
      `Wrappers retained for saves/errors/empty archives: ${stats.wrappersKept}\n` +
      `Records with missing data: ${stats.missingData}\n` +
      `Empty nested archives: ${stats.ignoredEmpty}\n` +
      `Errors: ${stats.errors}\n\n` +
      `Reload RETROWEB to refresh the library. Original archive files on your computer are untouched.`;
    say(summary);
    alert(summary);
  } catch (error) {
    console.error("RETROWEB NES FORCE REPAIR stopped:", error);
    say(`Repair stopped: ${error?.message || error}`);
    alert(`RETROWEB NES FORCE REPAIR stopped:\n${error?.message || error}`);
  } finally {
    sevenZip.cleanupSevenZipSessions(sessions);
    delete window[RUN_KEY];
  }
})();
