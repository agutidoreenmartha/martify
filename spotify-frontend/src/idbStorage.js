// The phone's own database (IndexedDB). It only knows how to keep, find and delete records;
// localApi.js decides what to keep.

const DB_NAME = "martify";

// one "box" for each kind of thing
const STORES = {
  songs: { keyPath: "id", autoIncrement: true },
  playlists: { keyPath: "id", autoIncrement: true },
  likes: { keyPath: "songId" },
  plays: { keyPath: "id", autoIncrement: true },
};

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        for (const [name, options] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

// Runs one action on one box and resolves with its result
function run(storeName, mode, action) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const request = action(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request ? request.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      })
  );
}

export const idbStorage = {
  getAll: (store) => run(store, "readonly", (s) => s.getAll()),
  get: (store, key) => run(store, "readonly", (s) => s.get(key)),
  add: (store, record) => run(store, "readwrite", (s) => s.add(record)), // gives back the new id
  put: (store, record) => run(store, "readwrite", (s) => s.put(record)),
  remove: (store, key) => run(store, "readwrite", (s) => s.delete(key)),
  clear: async () => {
    for (const name of Object.keys(STORES)) {
      await run(name, "readwrite", (s) => s.clear());
    }
  },
};
