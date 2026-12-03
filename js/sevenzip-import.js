/* Lazy 7z archive reader. The ~1.6 MB WebAssembly decoder is loaded only when
 * a .7z file is imported, and each source archive is mounted in a Worker using
 * WORKERFS so the complete archive is never copied into JS/WASM memory.
 */
const MAX_ARCHIVE_ENTRIES = 100_000;
const MAX_7Z_ENTRY_BYTES = 512 * 1024 * 1024;
let nextRequestId = 1;

function extensionOf(path) {
  const base = String(path || "").split(/[\\/]/).pop() || "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

function normalizeEntryPath(rawName) {
  const name = String(rawName || "").replace(/\\/g, "/");
  if (!name || name.startsWith("/") || /^[a-z]:/i.test(name) || name.includes("\0")) return null;
  const segments = name.split("/").filter(Boolean);
  if (!segments.length || segments.some(part => part === "." || part === ".." || part.length > 240)) return null;
  if (segments.some(part => part.startsWith(".") || part.toUpperCase() === "__MACOSX")) return null;
  return segments.join("/");
}

function sizeLabel(bytes) {
  const gb = bytes / (1024 ** 3);
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / (1024 ** 2))} MB`;
}

class SevenZipSession {
  constructor(file) {
    this.worker = new Worker(new URL("./sevenzip-worker.js", import.meta.url), { type: "module", name: "retroweb-7z-import" });
    this.pending = new Map();
    this.disposed = false;
    this.worker.onmessage = event => {
      const data = event.data || {};
      const pending = this.pending.get(data.id);
      if (!pending) return;
      this.pending.delete(data.id);
      if (data.ok) pending.resolve(data);
      else pending.reject(new Error(data.error || "7z operation failed."));
    };
    this.worker.onerror = event => {
      const error = new Error(event.message || "The 7z WebAssembly worker failed to load.");
      for (const pending of this.pending.values()) pending.reject(error);
      this.pending.clear();
    };
    this.ready = this.request("open", { file });
  }

  request(action, extra = {}) {
    if (this.disposed) return Promise.reject(new Error("The 7z archive session has already closed."));
    const id = nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try { this.worker.postMessage({ id, action, ...extra }); }
      catch (error) { this.pending.delete(id); reject(error); }
    });
  }

  async extract(entry) {
    const result = await this.request("extract", { path: entry.path });
    return new Blob([result.buffer], { type: "application/octet-stream" });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.worker.terminate();
    for (const pending of this.pending.values()) pending.reject(new Error("The 7z import session was closed."));
    this.pending.clear();
  }
}

export function cleanupSevenZipSessions(sessions) {
  for (const session of sessions || []) session?.dispose?.();
  sessions?.clear?.();
}

class SevenZipBatchLimitError extends Error {
  constructor(message) { super(message); this.name = "ZipBatchLimitError"; }
}

/** Recursively lists 7z contents and queues only supported ROMs / nested archives. */
export async function expandSevenZipArchive(archive, supportedExtensions, options = {}) {
  const {
    archiveName = archive?.name || "archive.7z",
    archivePath = "",
    currentName = archive?.name || "archive.7z",
    depth: initialDepth = 0,
    archiveAlreadyAccounted = false,
    maxDepth = 6,
    maxGames = 10_000,
    maxArchives = 10_000,
    maxExpandedBytes = 15 * 1024 * 1024 * 1024,
    onProgress = null,
    sessions = new Set(),
    forceAllFiles = false
  } = options;

  if (!(archive instanceof Blob)) throw new TypeError("7z input must be a File or Blob.");
  const tasks = [];
  let gameCount = 0;
  let archiveCount = 0;
  let expandedBytes = 0;
  let errorsReported = 0;
  let omittedErrors = 0;
  const MAX_REPORTED_ERRORS = 1_000;

  const addError = task => {
    if (errorsReported < MAX_REPORTED_ERRORS) { tasks.push(task); errorsReported++; }
    else omittedErrors++;
  };
  const accountBytes = (amount, label) => {
    const size = Number(amount) || 0;
    if (!Number.isSafeInteger(size) || size < 0) throw new Error(`Invalid expanded size reported for ${label || "7z entry"}.`);
    if (expandedBytes + size > maxExpandedBytes) {
      throw new SevenZipBatchLimitError(`This batch would exceed the ${Math.floor(maxExpandedBytes / (1024 ** 3) * 100) / 100} GB expanded-data safety limit while reading ${label || "a 7z entry"}.`);
    }
    expandedBytes += size;
  };
  const addGame = task => {
    if (gameCount >= maxGames) throw new SevenZipBatchLimitError(`This batch contains more than ${maxGames.toLocaleString()} games. Split the selection into smaller batches.`);
    gameCount++;
    tasks.push(task);
  };

  async function visit(currentArchive, currentName, currentPath, currentDepth, isRoot = false) {
    archiveCount++;
    if (archiveCount > maxArchives) throw new SevenZipBatchLimitError(`This batch contains more than ${maxArchives.toLocaleString()} archives, including nested archives.`);
    if (currentDepth > maxDepth) {
      addError({ kind: "error", name: `${archiveName} › ${currentPath}`, error: `Nested archive depth exceeds the ${maxDepth}-level safety limit.` });
      return;
    }
    onProgress?.({ archiveName, currentName, archivePath: currentPath, depth: currentDepth, archiveCount });

    const mountedFile = currentArchive instanceof File
      ? currentArchive
      : new File([currentArchive], "retroweb-input.7z", { type: "application/x-7z-compressed" });
    const session = new SevenZipSession(mountedFile);
    sessions.add(session);
    const result = await session.ready;
    const entries = (result.entries || []).slice(0, MAX_ARCHIVE_ENTRIES);
    if ((result.entries || []).length > MAX_ARCHIVE_ENTRIES) throw new Error("This 7z archive contains an unreasonable number of entries.");

    let recognized = 0;
    for (const rawEntry of entries) {
      if (rawEntry.folder || rawEntry.link) continue;
      const path = normalizeEntryPath(rawEntry.path);
      if (!path) continue;
      const extension = extensionOf(path);
      const nestedArchive = extension === "zip" || extension === "7z";
      if (!nestedArchive && !forceAllFiles && !supportedExtensions.has(extension)) continue;
      recognized++;
      const entry = { ...rawEntry, path, basename: path.split("/").pop(), extension };
      const displayPath = currentPath ? `${currentPath} › ${path}` : path;
      const displayName = `${archiveName} › ${displayPath}`;

      if (entry.encrypted) {
        addError({ kind: "error", name: displayName, error: "Encrypted 7z entries are not supported." });
        continue;
      }
      if (!Number.isSafeInteger(entry.size) || entry.size < 0) {
        addError({ kind: "error", name: displayName, error: "The 7z entry reported an invalid or unsupported size." });
        continue;
      }

      if (nestedArchive) {
        if (currentDepth >= maxDepth) {
          addError({ kind: "error", name: displayName, error: `Nested archive depth exceeds the ${maxDepth}-level safety limit.` });
          continue;
        }
        try {
          accountBytes(entry.size, displayName);
          const nestedBlob = await session.extract(entry);
          if (extension === "7z") {
            const nested = await visitNestedSevenZip(nestedBlob, entry.basename, displayPath, currentDepth + 1);
            mergeNested(nested);
          } else {
            const { expandZipArchive } = await import("./zip-import.js?v=0.5.41");
            const nested = await expandZipArchive(nestedBlob, supportedExtensions, {
              archiveName, archivePath: displayPath, depth: currentDepth + 1,
              archiveAlreadyAccounted: true, maxDepth, maxGames: maxGames - gameCount, maxArchives: maxArchives - archiveCount,
              maxExpandedBytes: maxExpandedBytes - expandedBytes, onProgress, sessions, forceAllFiles
            });
            mergeNested(nested);
          }
        } catch (error) {
          if (error?.name === "ZipBatchLimitError") throw error;
          addError({ kind: "error", name: displayName, error: error?.message || `Could not inspect nested ${extension.toUpperCase()} archive` });
        }
        continue;
      }

      if (entry.size > MAX_7Z_ENTRY_BYTES) {
        addError({ kind: "error", name: displayName, error: `7z extraction is limited to ${sizeLabel(MAX_7Z_ENTRY_BYTES)} per ROM to protect browser memory. This limit applies only to 7z entries.` });
        continue;
      }
      try {
        accountBytes(entry.size, displayName);
        addGame({ kind: "7z-entry", archiveSession: session, archiveName, archivePath: displayPath, entry, depth: currentDepth, archiveFormat: "7z" });
      } catch (error) {
        if (error?.name === "ZipBatchLimitError") throw error;
        addError({ kind: "error", name: displayName, error: error?.message || "Could not queue 7z entry" });
      }
    }

    if (!recognized) {
      if (isRoot && !archiveAlreadyAccounted) accountBytes(currentArchive.size, currentPath || currentName);
      addGame({ kind: "archive-file", blob: currentArchive, filename: currentName, archiveName, archivePath: currentPath, depth: currentDepth, archiveFormat: "7z" });
    }
  }

  async function visitNestedSevenZip(blob, name, path, depth) {
    return expandSevenZipArchive(blob, supportedExtensions, {
      archiveName, archivePath: path, currentName: name, depth, archiveAlreadyAccounted: true, maxDepth,
      maxGames: maxGames - gameCount, maxArchives: maxArchives - archiveCount,
      maxExpandedBytes: maxExpandedBytes - expandedBytes, onProgress, sessions, forceAllFiles
    });
  }

  function mergeNested(nested) {
    if (!nested) return;
    gameCount += nested.gameCount || 0;
    archiveCount += nested.archiveCount || 0;
    expandedBytes += nested.expandedBytes || 0;
    for (const task of nested.tasks || []) {
      if (task.kind === "error") addError(task);
      else tasks.push(task);
    }
  }

  await visit(archive, currentName, archivePath, initialDepth, true);
  if (omittedErrors) tasks.push({ kind: "error", name: archiveName, error: `${omittedErrors.toLocaleString()} additional 7z entries were skipped; only the first ${MAX_REPORTED_ERRORS.toLocaleString()} individual errors are listed.` });
  return { tasks, gameCount, archiveCount, expandedBytes, sessions: Array.from(sessions) };
}
