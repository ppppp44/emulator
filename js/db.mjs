const DB_NAME = "retroweb-local";

// Keep the schema declarative. RETROWEB opens the database at its existing
// version first, then upgrades only when a required store/index is missing.
// This prevents an older cached frontend from requesting version 2 after a
// newer frontend has already created version 3 (or later).
const STORE_SCHEMA = {
  games: {
    keyPath: "id",
    indexes: {
      system: { keyPath: "system", unique: false },
      title: { keyPath: "title", unique: false }
    }
  },
  cores: {
    keyPath: "id",
    indexes: { system: { keyPath: "system", unique: false } }
  },
  artCache: { keyPath: "key", indexes: {} },
  systemFiles: {
    keyPath: "id",
    indexes: { system: { keyPath: "system", unique: false } }
  },
  // Battery saves and manual save-state slots are isolated from game/core
  // records so schema upgrades never rewrite or replace existing library data.
  saves: {
    keyPath: "id",
    indexes: {
      gameId: { keyPath: "gameId", unique: false },
      kind: { keyPath: "kind", unique: false }
    }
  }
};

let dbPromise;

function applySchema(db, transaction) {
  for (const [storeName, definition] of Object.entries(STORE_SCHEMA)) {
    const store = db.objectStoreNames.contains(storeName)
      ? transaction.objectStore(storeName)
      : db.createObjectStore(storeName, { keyPath: definition.keyPath });

    for (const [indexName, indexDefinition] of Object.entries(definition.indexes)) {
      if (!store.indexNames.contains(indexName)) {
        store.createIndex(indexName, indexDefinition.keyPath, { unique: indexDefinition.unique });
      }
    }
  }
}

function openRequest(version) {
  return new Promise((resolve, reject) => {
    let request;
    try {
      // Omitting the version opens the current version, never a lower one.
      request = version === undefined
        ? indexedDB.open(DB_NAME)
        : indexedDB.open(DB_NAME, version);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = event => {
      try {
        applySchema(request.result, request.transaction);
      } catch (error) {
        try { request.transaction.abort(); } catch {}
        reject(error);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local database."));
    request.onblocked = () => reject(new Error("The RETROWEB database upgrade is blocked by another open tab. Close other RETROWEB tabs, then reload."));
  });
}

function schemaIsComplete(db) {
  for (const [storeName, definition] of Object.entries(STORE_SCHEMA)) {
    if (!db.objectStoreNames.contains(storeName)) return false;
    const store = db.transaction(storeName, "readonly").objectStore(storeName);
    for (const indexName of Object.keys(definition.indexes)) {
      if (!store.indexNames.contains(indexName)) return false;
    }
  }
  return true;
}

async function openCurrentDatabase() {
  // First open whatever version is already present. A request with no version
  // cannot trigger a VersionError from asking for an older schema version.
  let db = await openRequest(undefined);
  if (schemaIsComplete(db)) return db;

  // Older releases may have a valid database but lack a newer store or index.
  // Upgrade by exactly one version, adding only missing schema elements.
  const nextVersion = db.version + 1;
  db.close();
  try {
    db = await openRequest(nextVersion);
  } catch (error) {
    // Another RETROWEB tab may have upgraded the database between inspection
    // and the versioned open. Re-open at its current version and re-check.
    if (error?.name !== "VersionError") throw error;
    db = await openRequest(undefined);
  }

  if (!schemaIsComplete(db)) {
    db.close();
    throw new Error("RETROWEB could not finish its local database schema upgrade. Your existing library data has not been deleted.");
  }
  return db;
}

export function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = openCurrentDatabase().then(db => {
    db.onversionchange = () => db.close();
    return db;
  }).catch(error => {
    // Allow a later retry if the user closes another tab and reloads.
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}

async function transaction(storeName, mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(storeName, mode);
    } catch (error) {
      reject(error);
      return;
    }
    const store = tx.objectStore(storeName);
    let request;
    try { request = action(store); }
    catch (error) { reject(error); return; }
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error || request?.error || new Error("Database operation failed."));
    tx.onabort = () => reject(tx.error || new Error("Database operation was cancelled."));
  });
}

export const getAllGames = () => transaction("games", "readonly", store => store.getAll());

// Library screens need metadata only. Avoid keeping thousands of ROM and cover
// Blob handles alive in app state; fetch full records only when a game opens.
export async function getAllGameMetadata() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("games", "readonly");
    const request = tx.objectStore("games").openCursor();
    const rows = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const record = cursor.value;
      const metadata = { ...record };
      const romDataFields = ["blob", "romBlob", "archiveBlob", "fileBlob", "data", "file", "rom"];
      metadata.hasRomBlob = romDataFields.some(field => Boolean(record[field]));
      for (const field of romDataFields) delete metadata[field];
      delete metadata.coverBlob;
      metadata.hasCover = Boolean(record.coverBlob || record.coverUrl);
      metadata.hasCoverBlob = Boolean(record.coverBlob);
      rows.push(metadata);
      cursor.continue();
    };
    request.onerror = () => reject(request.error || new Error("Could not read library metadata."));
    tx.oncomplete = () => resolve(rows);
    tx.onerror = () => reject(tx.error || new Error("Could not read library metadata."));
    tx.onabort = () => reject(tx.error || new Error("Library metadata read was cancelled."));
  });
}

export const getGameRecord = id => transaction("games", "readonly", store => store.get(id));

export async function getGameCoverBlob(id) {
  const record = await getGameRecord(id);
  return record?.coverBlob instanceof Blob ? record.coverBlob : null;
}

// Apply metadata/artwork changes without replacing the ROM Blob with a
// metadata-only object. This keeps large game files safe after lazy loading.
export async function patchGame(id, patch) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("games", "readwrite");
    const store = tx.objectStore("games");
    const request = store.get(id);
    request.onsuccess = () => {
      if (!request.result) return;
      store.put({ ...request.result, ...patch, id });
    };
    request.onerror = () => reject(request.error || new Error("Could not read game for update."));
    tx.oncomplete = () => resolve(Boolean(request.result));
    tx.onerror = () => reject(tx.error || request.error || new Error("Could not update game metadata."));
    tx.onabort = () => reject(tx.error || new Error("Game metadata update was cancelled."));
  });
}
export const getAllCores = () => transaction("cores", "readonly", store => store.getAll());
export const getAllSystemFiles = () => transaction("systemFiles", "readonly", store => store.getAll());
export const getAllSaves = () => transaction("saves", "readonly", store => store.getAll());
export async function getGameSaves(gameId) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("saves", "readonly");
    const request = tx.objectStore("saves").index("gameId").getAll(gameId);
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Could not read game saves."));
    tx.onabort = () => reject(tx.error || new Error("Could not read game saves."));
  });
}
export const getGameSave = async (gameId, kind, slot = null) => {
  const records = await getGameSaves(gameId);
  return records.find(record => record.kind === kind && (kind !== "state" || Number(record.slot) === Number(slot))) || null;
};
export const putSave = save => transaction("saves", "readwrite", store => store.put(save));
export const deleteSave = id => transaction("saves", "readwrite", store => store.delete(id));
export const putGame = game => transaction("games", "readwrite", store => store.put(game));
export const putCore = core => transaction("cores", "readwrite", store => store.put(core));
export const putSystemFile = file => transaction("systemFiles", "readwrite", store => store.put(file));
export async function deleteGame(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["games", "saves"], "readwrite");
    tx.objectStore("games").delete(id);
    const saveStore = tx.objectStore("saves");
    const request = saveStore.index("gameId").getAllKeys(id);
    request.onsuccess = () => request.result.forEach(key => saveStore.delete(key));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Could not remove game and its saves."));
    tx.onabort = () => reject(tx.error || new Error("Could not remove game and its saves."));
  });
}
export const deleteCore = id => transaction("cores", "readwrite", store => store.delete(id));
export const getArtCache = key => transaction("artCache", "readonly", store => store.get(key));
export const putArtCache = entry => transaction("artCache", "readwrite", store => store.put(entry));

export async function clearAllData() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["games", "cores", "systemFiles", "saves"], "readwrite");
    tx.objectStore("games").clear();
    tx.objectStore("cores").clear();
    tx.objectStore("systemFiles").clear();
    tx.objectStore("saves").clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Could not clear local data."));
  });
}
