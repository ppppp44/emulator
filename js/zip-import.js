/*
 * Streaming, dependency-free ZIP reader for RETROWEB's browser importer.
 * Supports classic ZIP and ZIP64 (single-disk), STORE and DEFLATE entries.
 * Nested ZIP and 7z containers are inspected recursively before an archive is
 * ever retained as an Arcade set. All expanded data stays in Blob storage.
 */

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const ZIP64_EXTRA_ID = 0x0001;
const MAX_EOCD_SEARCH = 22 + 0xffff;
const MAX_ARCHIVE_ENTRIES = 100_000;
const MAX_CENTRAL_DIRECTORY_BYTES = 64 * 1024 * 1024;
export const MAX_IMPORT_EXPANDED_BYTES = 15 * 1024 * 1024 * 1024;
export const MAX_ZIP_ENTRY_BYTES = MAX_IMPORT_EXPANDED_BYTES;

/** Identify ZIP / 7z data from its bytes, falling back to a filename hint.
 * This is also used for legacy IndexedDB records whose original filename may
 * have been normalized or lost by older importers.
 */
export async function detectArchiveFormat(blob, filename = "") {
  if (!(blob instanceof Blob) || blob.size < 6) return null;
  const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 64)).arrayBuffer());
  const is7z = head.length >= 6 && head[0] === 0x37 && head[1] === 0x7a && head[2] === 0xbc && head[3] === 0xaf && head[4] === 0x27 && head[5] === 0x1c;
  if (is7z) return "7z";

  const isZipHeader = head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b &&
    ((head[2] === 0x03 && head[3] === 0x04) || (head[2] === 0x05 && head[3] === 0x06) || (head[2] === 0x07 && head[3] === 0x08));
  if (isZipHeader) return "zip";

  // Self-extracting ZIPs can have a prefix before the local header. Their
  // end-of-central-directory record is still required near the end of file.
  const tailStart = Math.max(0, blob.size - MAX_EOCD_SEARCH);
  const tail = new Uint8Array(await blob.slice(tailStart).arrayBuffer());
  for (let offset = tail.length - 22; offset >= 0; offset--) {
    if (tail[offset] === 0x50 && tail[offset + 1] === 0x4b && tail[offset + 2] === 0x05 && tail[offset + 3] === 0x06) {
      const commentLength = tail[offset + 20] | (tail[offset + 21] << 8);
      if (offset + 22 + commentLength <= tail.length) return "zip";
    }
  }

  const extension = String(filename || "").split(/[\\/]/).pop()?.split(".").pop()?.toLowerCase();
  if (extension === "7z" || extension === "zip") return extension;
  return null;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function crc32Blob(blob) {
  let crc = 0xffffffff;
  const reader = blob.stream().getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      for (let i = 0; i < value.length; i++) crc = crcTable[(crc ^ value[i]) & 0xff] ^ (crc >>> 8);
    }
  } finally {
    reader.releaseLock();
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readUint32(view, offset) {
  if (offset < 0 || offset + 4 > view.byteLength) throw new Error("ZIP directory is truncated.");
  return view.getUint32(offset, true);
}

function readUint64(view, offset, label = "ZIP64 value") {
  if (offset < 0 || offset + 8 > view.byteLength) throw new Error(`${label} is truncated.`);
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`${label} is too large for safe browser extraction.`);
  return Number(value);
}

function decodeZipName(bytes, utf8) {
  try {
    return new TextDecoder(utf8 ? "utf-8" : "windows-1252", { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function normalizeEntryPath(rawName) {
  const name = String(rawName || "").replace(/\\/g, "/");
  if (!name || name.startsWith("/") || /^[a-z]:/i.test(name) || name.includes("\0")) return null;
  const segments = name.split("/").filter(Boolean);
  if (!segments.length || segments.some(segment => segment === "." || segment === "..")) return null;
  if (segments.some(segment => segment.length > 240)) return null;
  return segments.join("/");
}

function formatSizeLimit(bytes) {
  const gib = bytes / (1024 ** 3);
  if (gib >= 1) return `${Number(gib.toFixed(1))} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
}

function getExtension(path) {
  const basename = String(path || "").split("/").pop() || "";
  const dot = basename.lastIndexOf(".");
  return dot > 0 ? basename.slice(dot + 1).toLowerCase() : "";
}

export function isSupportedRomPath(path, supportedExtensions) {
  const normalized = normalizeEntryPath(path);
  if (!normalized) return false;
  const segments = normalized.split("/");
  if (segments.some(segment => segment.startsWith(".") || segment.toUpperCase() === "__MACOSX")) return false;
  return supportedExtensions.has(getExtension(normalized));
}

function findEndRecord(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - MAX_EOCD_SEARCH); offset--) {
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;
    const commentLength = view.getUint16(offset + 20, true);
    if (offset + 22 + commentLength <= bytes.length) return { view, offset };
  }
  throw new Error("This file is not a complete ZIP archive (end-of-directory record not found).");
}

function parseZip64Extra(extraBytes, needs) {
  const view = new DataView(extraBytes.buffer, extraBytes.byteOffset, extraBytes.byteLength);
  let offset = 0;
  while (offset + 4 <= extraBytes.length) {
    const id = view.getUint16(offset, true);
    const length = view.getUint16(offset + 2, true);
    const start = offset + 4;
    const end = start + length;
    if (end > extraBytes.length) throw new Error("A ZIP extra-field record is truncated.");
    if (id === ZIP64_EXTRA_ID) {
      const zip64 = new DataView(extraBytes.buffer, extraBytes.byteOffset + start, length);
      let cursor = 0;
      const values = {};
      for (const [field, required] of Object.entries(needs)) {
        if (!required) continue;
        if (field === "diskStart") {
          if (cursor + 4 > length) throw new Error("ZIP64 disk-start metadata is missing.");
          values[field] = zip64.getUint32(cursor, true);
          cursor += 4;
        } else {
          values[field] = readUint64(zip64, cursor, `ZIP64 ${field}`);
          cursor += 8;
        }
      }
      return values;
    }
    offset = end;
  }
  if (offset !== extraBytes.length) throw new Error("A ZIP extra-field header is truncated.");
  return null;
}

async function readDirectoryLocation(blob, tail, eocdOffset) {
  const view = tail.view;
  const diskNumberClassic = view.getUint16(eocdOffset + 4, true);
  const centralDiskClassic = view.getUint16(eocdOffset + 6, true);
  const entriesOnDiskClassic = view.getUint16(eocdOffset + 8, true);
  const entryCountClassic = view.getUint16(eocdOffset + 10, true);
  const centralSizeClassic = readUint32(view, eocdOffset + 12);
  const centralOffsetClassic = readUint32(view, eocdOffset + 16);

  const needsZip64 = entryCountClassic === 0xffff || entriesOnDiskClassic === 0xffff ||
    centralSizeClassic === 0xffffffff || centralOffsetClassic === 0xffffffff;
  const locatorOffset = eocdOffset - 20;
  let hasZip64Locator = locatorOffset >= 0 && view.getUint32(locatorOffset, true) === ZIP64_LOCATOR_SIGNATURE;

  if (!hasZip64Locator && needsZip64) {
    throw new Error("This ZIP64 archive is missing its ZIP64 end-directory locator.");
  }

  if (!hasZip64Locator) {
    if (diskNumberClassic !== 0 || centralDiskClassic !== 0 || entriesOnDiskClassic !== entryCountClassic) {
      throw new Error("Split or multi-disk ZIP archives are not supported. Use a single ZIP file.");
    }
    return {
      entryCount: entryCountClassic,
      centralSize: centralSizeClassic,
      centralOffset: centralOffsetClassic,
      diskNumber: diskNumberClassic,
      centralDisk: centralDiskClassic,
      entriesOnDisk: entriesOnDiskClassic,
      zip64: false
    };
  }

  const locator = view;
  const locatorDisk = locator.getUint32(locatorOffset + 4, true);
  const zip64EndOffset = readUint64(locator, locatorOffset + 8, "ZIP64 end-directory offset");
  const totalDisks = locator.getUint32(locatorOffset + 16, true);
  if (locatorDisk !== 0 || totalDisks !== 1) {
    throw new Error("Split or multi-disk ZIP64 archives are not supported. Use a single ZIP file.");
  }
  if (zip64EndOffset + 56 > blob.size) throw new Error("The ZIP64 end-directory record points outside the archive.");

  const zip64Header = new DataView(await blob.slice(zip64EndOffset, zip64EndOffset + 56).arrayBuffer());
  if (zip64Header.byteLength < 56 || zip64Header.getUint32(0, true) !== ZIP64_EOCD_SIGNATURE) {
    throw new Error("The ZIP64 end-directory record is missing or damaged.");
  }
  const recordSize = readUint64(zip64Header, 4, "ZIP64 end-directory record size");
  if (recordSize < 44 || zip64EndOffset + 12 + recordSize > blob.size) {
    throw new Error("The ZIP64 end-directory record has an invalid size.");
  }

  const diskNumber = zip64Header.getUint32(16, true);
  const centralDisk = zip64Header.getUint32(20, true);
  const entriesOnDisk = readUint64(zip64Header, 24, "ZIP64 entries-on-disk count");
  const entryCount = readUint64(zip64Header, 32, "ZIP64 total-entry count");
  const centralSize = readUint64(zip64Header, 40, "ZIP64 central-directory size");
  const centralOffset = readUint64(zip64Header, 48, "ZIP64 central-directory offset");
  if (diskNumber !== 0 || centralDisk !== 0 || entriesOnDisk !== entryCount) {
    throw new Error("Split or multi-disk ZIP64 archives are not supported. Use a single ZIP file.");
  }
  return { entryCount, centralSize, centralOffset, diskNumber, centralDisk, entriesOnDisk, zip64: true };
}

/** Read archive metadata without decompressing ROM contents. */
export async function inspectZipArchive(blob, supportedExtensions, { forceAllFiles = false } = {}) {
  if (!(blob instanceof Blob)) throw new TypeError("ZIP input must be a File or Blob.");
  if (blob.size < 22) throw new Error("This ZIP archive is too small or damaged.");

  const tailStart = Math.max(0, blob.size - MAX_EOCD_SEARCH);
  const tailBytes = new Uint8Array(await blob.slice(tailStart).arrayBuffer());
  const end = findEndRecord(tailBytes);
  const directoryInfo = await readDirectoryLocation(blob, end, end.offset);
  const { entryCount, centralSize, centralOffset } = directoryInfo;

  if (entryCount > MAX_ARCHIVE_ENTRIES) throw new Error("This archive contains an unreasonable number of entries.");
  if (centralSize > MAX_CENTRAL_DIRECTORY_BYTES) throw new Error("This ZIP has an unusually large file directory and was blocked for safety.");
  if (centralOffset + centralSize > blob.size || centralOffset < 0) throw new Error("The ZIP central directory points outside the archive.");

  const directory = new Uint8Array(await blob.slice(centralOffset, centralOffset + centralSize).arrayBuffer());
  const dirView = new DataView(directory.buffer, directory.byteOffset, directory.byteLength);
  const entries = [];
  let offset = 0;

  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > directory.length || dirView.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw new Error("The ZIP central directory is damaged or incomplete.");
    }
    const madeBy = dirView.getUint16(offset + 4, true);
    const flags = dirView.getUint16(offset + 8, true);
    const method = dirView.getUint16(offset + 10, true);
    const checksum = readUint32(dirView, offset + 16);
    const legacyCompressedSize = readUint32(dirView, offset + 20);
    const legacyUncompressedSize = readUint32(dirView, offset + 24);
    const nameLength = dirView.getUint16(offset + 28, true);
    const extraLength = dirView.getUint16(offset + 30, true);
    const commentLength = dirView.getUint16(offset + 32, true);
    const legacyDiskStart = dirView.getUint16(offset + 34, true);
    const externalAttributes = readUint32(dirView, offset + 38);
    const legacyLocalHeaderOffset = readUint32(dirView, offset + 42);
    const recordEnd = offset + 46 + nameLength + extraLength + commentLength;
    if (recordEnd > directory.length) throw new Error("A ZIP filename or metadata record is truncated.");

    const rawNameBytes = directory.subarray(offset + 46, offset + 46 + nameLength);
    const extraBytes = directory.subarray(offset + 46 + nameLength, offset + 46 + nameLength + extraLength);
    const rawName = decodeZipName(rawNameBytes, Boolean(flags & 0x0800));
    const path = normalizeEntryPath(rawName);
    const unixHost = (madeBy >>> 8) === 3;
    const unixMode = externalAttributes >>> 16;
    const isSymlink = unixHost && (unixMode & 0xf000) === 0xa000;
    const isDirectory = rawName.endsWith("/") || Boolean(externalAttributes & 0x10) || (unixHost && (unixMode & 0xf000) === 0x4000);
    const encrypted = Boolean(flags & 0x0001);

    const needs = {
      uncompressedSize: legacyUncompressedSize === 0xffffffff,
      compressedSize: legacyCompressedSize === 0xffffffff,
      localHeaderOffset: legacyLocalHeaderOffset === 0xffffffff,
      diskStart: legacyDiskStart === 0xffff
    };
    let zip64Values = null;
    let metadataError = "";
    if (Object.values(needs).some(Boolean)) {
      try { zip64Values = parseZip64Extra(extraBytes, needs); }
      catch (error) { metadataError = error?.message || "Invalid ZIP64 entry metadata."; }
      if (!zip64Values && !metadataError) metadataError = "ZIP64 entry metadata is missing.";
    }

    const compressedSize = needs.compressedSize ? zip64Values?.compressedSize : legacyCompressedSize;
    const uncompressedSize = needs.uncompressedSize ? zip64Values?.uncompressedSize : legacyUncompressedSize;
    const localHeaderOffset = needs.localHeaderOffset ? zip64Values?.localHeaderOffset : legacyLocalHeaderOffset;
    const diskStart = needs.diskStart ? zip64Values?.diskStart : legacyDiskStart;

    if (!isDirectory && !isSymlink && path && (forceAllFiles || isSupportedRomPath(path, supportedExtensions))) {
      let reason = metadataError;
      if (!reason && encrypted) reason = "encrypted ZIP entries are not supported";
      else if (!reason && diskStart !== 0) reason = "multi-disk ZIP entries are not supported";
      else if (!reason && (!Number.isSafeInteger(compressedSize) || !Number.isSafeInteger(uncompressedSize) || !Number.isSafeInteger(localHeaderOffset))) {
        reason = "ZIP64 entry sizes or offsets exceed the safe browser extraction range";
      }
      else if (!reason && ![0, 8].includes(method)) reason = `compression method ${method} is not supported (use STORE or DEFLATE)`;
      else if (!reason && uncompressedSize > MAX_ZIP_ENTRY_BYTES) reason = `file exceeds the ${formatSizeLimit(MAX_ZIP_ENTRY_BYTES)} per-ROM safety limit`;
      entries.push({
        path,
        basename: path.split("/").pop(),
        extension: getExtension(path),
        flags,
        method,
        checksum,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
        reason
      });
    }
    offset = recordEnd;
  }

  return { entries, entryCount, archiveSize: blob.size, zip64: directoryInfo.zip64 };
}

async function streamToBlob(stream, type) {
  const response = new Response(stream);
  return response.blob().then(blob => type ? new Blob([blob], { type }) : blob);
}

/** Extract one validated entry, checking size and CRC before import. */
export async function extractZipEntry(archive, entry) {
  if (!(archive instanceof Blob)) throw new TypeError("ZIP archive is no longer available.");
  if (entry?.reason) throw new Error(entry.reason);
  if (!entry || !Number.isSafeInteger(entry.localHeaderOffset)) throw new Error("Invalid ZIP entry metadata.");
  if (entry.uncompressedSize > MAX_ZIP_ENTRY_BYTES) throw new Error(`ROM exceeds the ${formatSizeLimit(MAX_ZIP_ENTRY_BYTES)} per-file extraction safety limit.`);

  const localHeaderBlob = archive.slice(entry.localHeaderOffset, entry.localHeaderOffset + 30);
  const localHeader = new DataView(await localHeaderBlob.arrayBuffer());
  if (localHeader.byteLength < 30 || localHeader.getUint32(0, true) !== LOCAL_SIGNATURE) {
    throw new Error("The ZIP entry's local file header is missing or damaged.");
  }
  const localFlags = localHeader.getUint16(6, true);
  const localMethod = localHeader.getUint16(8, true);
  const localNameLength = localHeader.getUint16(26, true);
  const localExtraLength = localHeader.getUint16(28, true);
  if ((localFlags & 1) || localMethod !== entry.method) throw new Error("ZIP entry flags or compression metadata do not match the directory.");
  const dataStart = entry.localHeaderOffset + 30 + localNameLength + localExtraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > archive.size || dataStart < entry.localHeaderOffset) throw new Error("Compressed ROM data points outside the ZIP archive.");

  const compressedBlob = archive.slice(dataStart, dataEnd);
  let outputBlob;
  if (entry.method === 0) {
    outputBlob = compressedBlob;
  } else if (entry.method === 8) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser does not support ZIP DEFLATE extraction. Use a current version of Chrome or Edge.");
    }
    try {
      outputBlob = await streamToBlob(compressedBlob.stream().pipeThrough(new DecompressionStream("deflate-raw")), "application/octet-stream");
    } catch (error) {
      throw new Error(`Could not decompress ${entry.basename}: ${error?.message || "invalid DEFLATE stream"}`);
    }
  } else {
    throw new Error(`Unsupported ZIP compression method ${entry.method}.`);
  }

  if (outputBlob.size !== entry.uncompressedSize) {
    throw new Error(`Extracted size mismatch for ${entry.basename}; the archive may be damaged.`);
  }
  if (await crc32Blob(outputBlob) !== entry.checksum) throw new Error(`CRC check failed for ${entry.basename}; the archive entry is damaged.`);
  return outputBlob.type === "application/octet-stream" ? outputBlob : new Blob([outputBlob], { type: "application/octet-stream" });
}

class ZipBatchLimitError extends Error {
  constructor(message) { super(message); this.name = "ZipBatchLimitError"; }
}

/**
 * Recursively extracts supported ROM files from ZIP/7z containers. A container
 * is preserved as an Arcade set only after every nested archive was inspected
 * and no supported standalone ROM entries were found.
 */
export async function expandZipArchive(archive, supportedExtensions, options = {}) {
  const {
    archiveName = archive?.name || "archive.zip",
    archivePath: initialArchivePath = "",
    depth: initialDepth = 0,
    archiveAlreadyAccounted = false,
    maxDepth = 6,
    maxGames = 10_000,
    maxArchives = 10_000,
    maxExpandedBytes = MAX_IMPORT_EXPANDED_BYTES,
    onProgress = null,
    sessions = new Set(),
    forceAllFiles = false
  } = options;

  if (!(archive instanceof Blob)) throw new TypeError("ZIP input must be a File or Blob.");
  const tasks = [];
  let gameCount = 0;
  let archiveCount = 0;
  let expandedBytes = 0;
  let reportedErrors = 0;
  let omittedErrors = 0;
  const MAX_REPORTED_ERRORS = 1_000;

  const addError = task => {
    if (reportedErrors < MAX_REPORTED_ERRORS) { tasks.push(task); reportedErrors++; }
    else omittedErrors++;
  };
  const accountBytes = (amount, label) => {
    const size = Number(amount) || 0;
    if (size < 0 || !Number.isSafeInteger(size)) throw new Error(`Invalid expanded size reported for ${label || "ZIP entry"}.`);
    if (expandedBytes + size > maxExpandedBytes) {
      throw new ZipBatchLimitError(`This batch would exceed the ${Math.floor(maxExpandedBytes / (1024 ** 3) * 100) / 100} GB expanded-data safety limit while reading ${label || "a ZIP entry"}.`);
    }
    expandedBytes += size;
  };
  const addGame = task => {
    if (gameCount >= maxGames) throw new ZipBatchLimitError(`This batch contains more than ${maxGames.toLocaleString()} games. Split the selection into smaller batches.`);
    gameCount++;
    tasks.push(task);
  };

  async function visit(currentArchive, currentName, archivePath, depth, isRoot = false) {
    archiveCount++;
    if (archiveCount > maxArchives) throw new ZipBatchLimitError(`This batch contains more than ${maxArchives.toLocaleString()} archives, including nested archives.`);
    if (depth > maxDepth) {
      addError({ kind: "error", name: `${archiveName} › ${archivePath || currentName}`, error: `Nested archive depth exceeds the ${maxDepth}-level safety limit.` });
      return;
    }
    onProgress?.({ archiveName, currentName, archivePath, depth, archiveCount });

    let inspected;
    try {
      inspected = await inspectZipArchive(currentArchive, supportedExtensions, { forceAllFiles });
    } catch (error) {
      if (isRoot) throw error;
      addError({ kind: "error", name: `${archiveName} › ${archivePath || currentName}`, error: error?.message || "Could not inspect nested ZIP archive" });
      return;
    }

    if (!inspected.entries.length) {
      // Genuine arcade ZIPs often contain chip files with opaque extensions.
      // Retain them intact only after nested containers have been explored.
      if (isRoot && !archiveAlreadyAccounted) accountBytes(currentArchive.size, archivePath || currentName);
      addGame({
        kind: "archive-file",
        blob: currentArchive,
        filename: currentName,
        archiveName,
        archivePath: archivePath || "",
        depth,
        archiveFormat: "zip"
      });
      return;
    }

    for (const entry of inspected.entries) {
      const entryPath = archivePath ? `${archivePath} › ${entry.path}` : entry.path;
      const displayName = `${archiveName} › ${entryPath}`;
      if (entry.reason) {
        addError({ kind: "error", name: displayName, error: entry.reason });
        continue;
      }

      if (entry.extension === "zip" || entry.extension === "7z") {
        if (depth >= maxDepth) {
          addError({ kind: "error", name: displayName, error: `Nested archive depth exceeds the ${maxDepth}-level safety limit.` });
          continue;
        }
        try {
          accountBytes(entry.uncompressedSize, displayName);
          const nestedBlob = await extractZipEntry(currentArchive, entry);
          if (entry.extension === "7z") {
            const { expandSevenZipArchive } = await import("./sevenzip-import.js?v=0.5.41");
            const nested = await expandSevenZipArchive(nestedBlob, supportedExtensions, {
              archiveName,
              archivePath: entryPath,
              currentName: entry.basename,
              depth: depth + 1,
              maxDepth,
              maxGames: maxGames - gameCount,
              maxArchives: maxArchives - archiveCount,
              maxExpandedBytes: maxExpandedBytes - expandedBytes,
              archiveAlreadyAccounted: true,
              onProgress,
              sessions,
              forceAllFiles
            });
            mergeNested(nested);
          } else {
            await visit(nestedBlob, entry.basename, entryPath, depth + 1, false);
          }
        } catch (error) {
          if (error?.name === "ZipBatchLimitError") throw error;
          addError({ kind: "error", name: displayName, error: error?.message || `Could not inspect nested ${entry.extension.toUpperCase()} archive` });
        }
        continue;
      }

      try {
        accountBytes(entry.uncompressedSize, displayName);
        addGame({
          kind: "zip-entry",
          archive: currentArchive,
          archiveName,
          archivePath: entryPath,
          entry,
          depth
        });
      } catch (error) {
        if (error instanceof ZipBatchLimitError) throw error;
        addError({ kind: "error", name: displayName, error: error?.message || "Could not queue ZIP entry" });
      }
    }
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

  await visit(archive, archive.name || "archive.zip", initialArchivePath, initialDepth, true);
  if (omittedErrors) {
    tasks.push({
      kind: "error",
      name: archiveName,
      error: `${omittedErrors.toLocaleString()} additional ZIP entries were skipped; only the first ${MAX_REPORTED_ERRORS.toLocaleString()} individual errors are listed.`
    });
  }
  return { tasks, gameCount, archiveCount, expandedBytes, sessions: Array.from(sessions) };
}

/** Dispatch top-level ZIP and 7z files through their lazy archive readers. */
export async function expandArchiveFile(archive, supportedExtensions, options = {}) {
  const archiveName = options.archiveName || archive?.name || "archive.zip";
  const extension = options.archiveFormat || await detectArchiveFormat(archive, archiveName);
  if (extension === "7z") {
    const { expandSevenZipArchive } = await import("./sevenzip-import.js?v=0.5.41");
    return expandSevenZipArchive(archive, supportedExtensions, { ...options, archiveName });
  }
  if (extension === "zip") return expandZipArchive(archive, supportedExtensions, { ...options, archiveName });
  throw new Error(`Could not identify ${archiveName} as a ZIP or 7z archive.`);
}
