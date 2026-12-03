/*
 * Isolated 7z worker. WORKERFS reads the original File/Blob directly, instead
 * of copying a potentially multi-GB archive into the WebAssembly heap.
 */
const SEVENZIP_CDN_ROOT = "https://cdn.jsdelivr.net/npm/7z-wasm@1.2.0/";
let sevenZipModulePromise;
let archivePath = "";
let outputRoot = "/retroweb-output";

async function getSevenZipModule() {
  if (!sevenZipModulePromise) {
    sevenZipModulePromise = (async () => {
      const packageUrl = `${SEVENZIP_CDN_ROOT}7zz.es6.js`;
      const imported = await import(packageUrl);
      const factory = imported.default || imported.SevenZip || imported;
      if (typeof factory !== "function") throw new Error("The 7z decoder module did not expose its WebAssembly factory.");
      return factory({
        noInitialRun: true,
        locateFile: path => path.endsWith(".wasm") ? `${SEVENZIP_CDN_ROOT}${path}` : path,
        print: line => { stdout.push(String(line)); },
        printErr: line => { stderr.push(String(line)); }
      });
    })();
  }
  return sevenZipModulePromise;
}

let stdout = [];
let stderr = [];

function runSevenZip(module, args) {
  stdout = [];
  stderr = [];
  let exitCode = 0;
  try {
    const result = module.callMain(args);
    if (typeof result === "number") exitCode = result;
  } catch (error) {
    if (error?.name === "ExitStatus") {
      const status = Number(error.status);
      exitCode = Number.isFinite(status) ? status : 1;
    }
    else throw error;
  }
  if (exitCode !== 0) {
    const detail = stderr.join("\n").trim() || stdout.join("\n").trim();
    throw new Error(detail || `7-Zip could not complete the requested operation (code ${exitCode}).`);
  }
  return stdout.join("\n");
}

function parseTechnicalListing(text, mountedFileName) {
  const entries = [];
  let current = Object.create(null);
  let sawSeparator = false;
  const commit = () => {
    if (!sawSeparator || !current.Path) { current = Object.create(null); return; }
    const path = current.Path;
    const size = current.Size === undefined ? 0 : Number(current.Size);
    const folder = current.Folder === "+" || /\bD\b/i.test(current.Attributes || "");
    const attributes = String(current.Attributes || "");
    const link = /\bl[rwx-]{9}\b/i.test(attributes) || /symlink|symbolic link/i.test(attributes);
    entries.push({
      path,
      size: Number.isSafeInteger(size) && size >= 0 ? size : null,
      folder,
      link,
      encrypted: current.Encrypted === "+"
    });
    current = Object.create(null);
  };

  for (const line of String(text || "").split(/\r?\n/)) {
    if (/^-{5,}\s*$/.test(line.trim())) {
      commit();
      sawSeparator = true;
      continue;
    }
    const splitAt = line.indexOf(" = ");
    if (splitAt < 0) continue;
    const key = line.slice(0, splitAt).trim();
    const value = line.slice(splitAt + 3).trim();
    if (key) current[key] = value;
  }
  commit();
  return entries.filter(entry => entry.path && entry.path !== mountedFileName);
}

function removeOutputTree(module, path) {
  const FS = module.FS;
  let entries = [];
  try { entries = FS.readdir(path).filter(name => name !== "." && name !== ".."); } catch { return; }
  for (const name of entries) {
    const child = `${path}/${name}`;
    try {
      const stat = FS.stat(child);
      if (FS.isDir(stat.mode)) removeOutputTree(module, child);
      else FS.unlink(child);
    } catch {}
  }
  try { FS.rmdir(path); } catch {}
}

self.onmessage = async event => {
  const message = event.data || {};
  const { id, action } = message;
  try {
    if (action === "open") {
      const file = message.file;
      if (!(file instanceof Blob)) throw new Error("The selected 7z archive is no longer available.");
      const module = await getSevenZipModule();
      const FS = module.FS;
      const mountRoot = "/retroweb-archive";
      const mountedFile = file instanceof File
        ? file
        : new File([file], "retroweb-input.7z", { type: "application/x-7z-compressed" });
      FS.mkdir(mountRoot);
      FS.mount(module.WORKERFS, { files: [mountedFile] }, mountRoot);
      archivePath = `${mountRoot}/${mountedFile.name}`;
      try { FS.mkdir(outputRoot); } catch {}
      const listing = runSevenZip(module, ["l", "-slt", "-bd", archivePath]);
      const entries = parseTechnicalListing(listing, mountedFile.name);
      self.postMessage({ id, ok: true, entries });
      return;
    }

    if (action === "extract") {
      const module = await getSevenZipModule();
      const path = String(message.path || "");
      if (!path || path.startsWith("/") || path.split(/[\\/]/).some(part => !part || part === "." || part === "..")) {
        throw new Error("The 7z entry path is not safe to extract.");
      }
      removeOutputTree(module, outputRoot);
      try { module.FS.mkdir(outputRoot); } catch {}
      runSevenZip(module, ["x", "-y", "-bd", "-snl-", "-spd", `-o${outputRoot}`, archivePath, `-i!${path}`]);
      const outputPath = `${outputRoot}/${path.replace(/\\/g, "/")}`;
      let data;
      try { data = module.FS.readFile(outputPath); }
      catch { throw new Error(`7-Zip did not produce the requested entry: ${path}`); }
      // Emscripten returns an exact Uint8Array for readFile(). Transfer its
      // backing buffer instead of copying a second full ROM-sized allocation.
      const transferred = data.byteOffset === 0 && data.byteLength === data.buffer.byteLength
        ? data.buffer
        : data.slice().buffer;
      removeOutputTree(module, outputRoot);
      self.postMessage({ id, ok: true, buffer: transferred }, [transferred]);
      return;
    }

    if (action === "dispose") {
      self.postMessage({ id, ok: true });
      self.close();
      return;
    }
    throw new Error(`Unknown 7z worker action: ${String(action)}`);
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || "7z operation failed." });
  }
};
