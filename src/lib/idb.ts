// Simple IndexedDB wrapper for KNOTLINE CMS.
// Two stores: "publications" (metadata, keyPath "id") and "blobs" (binary data, explicit keys).

const DB_NAME = "knotline-cms";
const DB_VERSION = 1;

export const IDB_META = "publications";
export const IDB_BLOBS = "blobs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_META))
        db.createObjectStore(IDB_META, { keyPath: "id" });
      if (!db.objectStoreNames.contains(IDB_BLOBS))
        db.createObjectStore(IDB_BLOBS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const idbGetAll = <T>(store: string): Promise<T[]> =>
  run(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);

export const idbGet = <T>(store: string, key: string): Promise<T | undefined> =>
  run(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);

/** For META store (keyPath "id"): pass key=null, value must have .id.
 *  For BLOBS store: pass explicit key string. */
export function idbPut(store: string, key: string | null, value: unknown): Promise<IDBValidKey> {
  return run<IDBValidKey>(store, "readwrite", (s) =>
    key !== null
      ? (s.put(value, key) as IDBRequest<IDBValidKey>)
      : (s.put(value) as IDBRequest<IDBValidKey>),
  );
}

export const idbDelete = (store: string, key: string): Promise<void> =>
  run<void>(store, "readwrite", (s) => s.delete(key) as unknown as IDBRequest<void>);
