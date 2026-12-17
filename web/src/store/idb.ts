// Minimal IndexedDB key-value store. Personal data lives only here, on this device.
// Falls back to memory when IndexedDB is unavailable (some private browsing modes).

const DB = "titan";
const STORE = "kv";
let dbPromise: Promise<IDBDatabase | null> | null = null;
const memory = new Map<string, unknown>();

function open(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) return resolve(undefined);
        const req = run(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      }),
  );
}

export async function getAll(): Promise<Record<string, unknown>> {
  const db = await open();
  if (!db) return Object.fromEntries(memory);
  return new Promise((resolve) => {
    const out: Record<string, unknown> = {};
    const req = db.transaction(STORE, "readonly").objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve(out);
      out[String(c.key)] = c.value;
      c.continue();
    };
    req.onerror = () => resolve(out);
  });
}

export async function put(key: string, value: unknown) {
  memory.set(key, value);
  await tx("readwrite", (s) => s.put(value, key));
}

export async function clearAll() {
  memory.clear();
  await tx("readwrite", (s) => s.clear());
}
