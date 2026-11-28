export type MediaRole = "original" | "accomp" | "video" | "other";

export type StoredMediaRecord = {
  id: string;
  workId: string;
  name: string;
  kind: "audio" | "video";
  role: MediaRole;
  blob: Blob;
  size: number;
  addedAt: number;
};

const DB_NAME = "yapu-classroom-media";
const DB_VERSION = 1;
const STORE_NAME = "media";

/** 根据文件名与媒体类型推断课堂角色（原曲 / 伴奏 / 视频 / 素材）。 */
export function inferMediaRole(fileName: string, kind: "audio" | "video"): MediaRole {
  if (kind === "video") return "video";
  if (/伴奏|消音|纯音乐|karaoke|accompan|inst\b/i.test(fileName)) return "accomp";
  return "original";
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("byWork", "workId", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listStoredMedia(workId: string): Promise<StoredMediaRecord[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const index = tx.objectStore(STORE_NAME).index("byWork");
      const req = index.getAll(workId);
      req.onsuccess = () => {
        const list = (req.result as StoredMediaRecord[] | undefined) ?? [];
        resolve(list.sort((a, b) => a.addedAt - b.addedAt));
      };
      req.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function saveStoredMedia(record: StoredMediaRecord): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function updateStoredMediaRole(id: string, role: MediaRole): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredMediaRecord | undefined;
        if (existing) store.put({ ...existing, role });
      };
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function deleteStoredMedia(id: string): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}
