import type { Candidate, Visit } from './types.ts';

const DB_NAME = 'sekai-gourmet';
const DB_VERSION = 1;
export type StoreName = 'visits' | 'candidates' | 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('visits')) db.createObjectStore('visits', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('candidates')) db.createObjectStore('candidates', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export async function getAll<T>(name: 'visits' | 'candidates'): Promise<T[]> {
  return wrap((await store(name, 'readonly')).getAll()) as Promise<T[]>;
}
export async function get<T>(name: 'visits' | 'candidates', id: string): Promise<T | undefined> {
  return wrap((await store(name, 'readonly')).get(id)) as Promise<T | undefined>;
}
export async function put(name: 'visits' | 'candidates', value: Visit | Candidate): Promise<void> {
  await wrap((await store(name, 'readwrite')).put(value));
}
export async function remove(name: 'visits' | 'candidates', id: string): Promise<void> {
  await wrap((await store(name, 'readwrite')).delete(id));
}
export async function clear(name: StoreName): Promise<void> {
  await wrap((await store(name, 'readwrite')).clear());
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return wrap((await store('settings', 'readonly')).get(key)) as Promise<T | undefined>;
}
export async function setSetting(key: string, value: unknown): Promise<void> {
  await wrap((await store('settings', 'readwrite')).put(value, key));
}

/** iPhoneでデータが自動削除されにくくなるよう永続保存を申請する */
export async function requestPersist(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export function newId(): string {
  return crypto.randomUUID();
}
