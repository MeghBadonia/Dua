/* Local accounts. Everything saved on this device is AES-GCM encrypted with a key made from the password. */
import { createUserIdentity, exportUserIdentity, importUserIdentity } from 'trystero';
import type { AnyRec, FileMeta } from './types';

interface Box { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }
interface FileRow { head: Box; body: Box }
interface PackedBox { iv: string; data: string }
type Store = 'rec' | 'files' | 'meta';
export interface StoredFile extends FileMeta { blob: Blob }

const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (buf: ArrayBuffer | Uint8Array) => { const b = new Uint8Array(buf as ArrayBuffer); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf: ArrayBuffer | Uint8Array) => [...new Uint8Array(buf as ArrayBuffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (data: string | ArrayBuffer) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
export const uid = (n = 10) => hex(crypto.getRandomValues(new Uint8Array(n)));

let db: IDBDatabase | null = null, key: CryptoKey | null = null;
const open = (name: string) => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('rec'); r.result.createObjectStore('files'); r.result.createObjectStore('meta'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(asError(r.error));
});
const asError = (e: unknown) => (e instanceof Error ? e : new Error(e instanceof DOMException ? e.message : 'Storage failed'));
const run = <R>(database: IDBDatabase, store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>) => new Promise<R>((ok, no) => {
  const t = database.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(asError(t.error));
});
const current = () => { if (!db) throw new Error('No account is open'); return db; };
const unlocked = () => { if (!key) throw new Error('No account is unlocked'); return key; };
// what comes back from IndexedDB is only as typed as what we wrote into it
const read = async <R>(store: Store, fn: (s: IDBObjectStore) => IDBRequest) => (await run(current(), store, 'readonly', fn)) as R;
const write = async (store: Store, fn: (s: IDBObjectStore) => IDBRequest) => { await run(current(), store, 'readwrite', fn); };

async function sealWith(k: CryptoKey, bytes: BufferSource): Promise<Box> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes) };
}
const seal = (bytes: BufferSource) => sealWith(unlocked(), bytes);
const unsealWith = (k: CryptoKey, box: Box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, k, box.data);
const unseal = (box: Box) => unsealWith(unlocked(), box);
const sealJSON = (v: unknown) => seal(enc.encode(JSON.stringify(v)));
const openJSON = async <V>(box: Box) => JSON.parse(dec.decode(await unseal(box))) as V;

export const accounts = (): string[] => {
  try { const saved: unknown = JSON.parse(localStorage.getItem('commons-accounts') || '[]'); return Array.isArray(saved) ? saved.filter((a): a is string => typeof a === 'string') : []; } catch { return []; }
};
const remember = (list: string[]) => localStorage.setItem('commons-accounts', JSON.stringify(list));
const dbName = (name: string) => 'commons-' + name.toLowerCase();
// "session" is reserved: its database name is the one that keeps you signed in
const taken = (name: string) => name.toLowerCase() === 'session' || accounts().some((a) => a.toLowerCase() === name.toLowerCase());
let writable: Promise<unknown> = Promise.resolve(); // held while the password changes, so nothing is saved with the old key
const tabs = new BroadcastChannel('dua-tabs');
tabs.onmessage = ({ data }) => { if (data === db?.name) location.reload(); }; // another tab changed this account's key

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* Staying signed in: the browser keeps the unlock key, never the password. The key can be used but not read out. */
interface Session { name: string; key: CryptoKey }
async function session<R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>) {
  const store = await open('commons-session');
  try { return await run(store, 'meta', mode, fn); } finally { store.close(); }
}
const startSession = (name: string) => session('readwrite', (s) => s.put({ name, key: unlocked() }, 'current'));
export const endSession = () => session('readwrite', (s) => s.delete('current'));
export async function resume() {
  const saved = (await session('readonly', (s) => s.get('current'))) as Session | undefined;
  if (!saved || !accounts().includes(saved.name)) return null;
  db = await open(dbName(saved.name));
  key = saved.key;
  try {
    const { userKey } = await openJSON<{ userKey: string }>(await read('meta', (s) => s.get('identity')));
    return { name: saved.name, identity: await importUserIdentity(userKey) };
  } catch { key = null; await endSession(); return null; }
}

export async function createAccount(name: string, password: string) {
  if (taken(name)) throw new Error('That name is not available on this device');
  db = await open(dbName(name));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(password, salt);
  const identity = await createUserIdentity();
  const box = await sealJSON({ userKey: exportUserIdentity(identity) });
  await write('meta', (s) => s.put(salt, 'salt'));
  await write('meta', (s) => s.put(box, 'identity'));
  remember([...accounts(), name]);
  await startSession(name);
  return identity;
}
export async function login(name: string, password: string) {
  db = await open(dbName(name));
  const salt = await read<Uint8Array<ArrayBuffer> | undefined>('meta', (s) => s.get('salt'));
  if (!salt) throw new Error('No data found for this account');
  key = await derive(password, salt);
  let saved: { userKey: string };
  try { saved = await openJSON(await read('meta', (s) => s.get('identity'))); }
  catch { key = null; throw new Error('Wrong password'); }
  await startSession(name);
  return importUserIdentity(saved.userKey);
}
export async function deleteAccount(name: string) {
  await endSession();
  db?.close(); remember(accounts().filter((a) => a !== name));
  return new Promise<void>((ok) => { const r = indexedDB.deleteDatabase(dbName(name)); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
}
export async function metaSet(k: string, v: unknown) { await writable; const box = await sealJSON(v); await write('meta', (s) => s.put(box, k)); }
// a damaged entry is skipped rather than stopping the app from opening
export async function metaGet<V>(k: string): Promise<V | undefined> {
  const box = await read<Box | undefined>('meta', (s) => s.get(k));
  return box ? openJSON<V>(box).catch(() => undefined) : undefined;
}
export async function saveRecord(k: string, rec: AnyRec) { await writable; const [slot, box] = [await sha(k), await sealJSON(rec)]; await write('rec', (s) => s.put(box, slot)); }
export async function deleteRecord(k: string) { const slot = await sha(k); await write('rec', (s) => s.delete(slot)); }
/** Also says whether every saved record could be read. */
export async function allRecords() {
  const boxes = await read<Box[]>('rec', (s) => s.getAll());
  const rows = await Promise.allSettled(boxes.map((b) => openJSON<unknown>(b)));
  return { rows: rows.filter((r) => r.status === 'fulfilled').map((r) => r.value), complete: rows.every((r) => r.status === 'fulfilled') };
}
export async function putFile({ id, name, mime, blob }: StoredFile) {
  await writable;
  const [slot, body, head] = [await sha(id), await seal(await blob.arrayBuffer()), await sealJSON({ id, name, mime })];
  await write('files', (s) => s.put({ head, body }, slot));
}
export async function getFile(id: string): Promise<StoredFile | null> {
  const slot = await sha(id), row = await read<FileRow | undefined>('files', (s) => s.get(slot));
  if (!row) return null;
  const head = await openJSON<FileMeta>(row.head);
  return { ...head, blob: new Blob([await unseal(row.body)], { type: head.mime }) };
}

export async function deleteFile(id: string) { await writable; const slot = await sha(id); await write('files', (s) => s.delete(slot)); }
/** Removes saved files that nothing refers to any more. */
export async function sweepFiles(keep: Iterable<string>) {
  const slots = await read<string[]>('files', (s) => s.getAllKeys());
  const wanted = new Set(await Promise.all([...keep].map((id) => sha(id))));
  for (const slot of slots) if (!wanted.has(slot)) await write('files', (s) => s.delete(slot));
}

const entries = async (store: Store) => {
  const [keys, vals] = [await read<IDBValidKey[]>(store, (s) => s.getAllKeys()), await read<unknown[]>(store, (s) => s.getAll())];
  return keys.map((k, i) => [k, vals[i]] as const);
};

/* Re-encrypts everything in one transaction, so it either all changes or nothing does. */
export async function changePassword(name: string, oldPassword: string, newPassword: string) {
  const oldKey = await derive(oldPassword, await read('meta', (s) => s.get('salt')));
  const check = await read<Box>('meta', (s) => s.get('identity'));
  try { await unsealWith(oldKey, check); } catch { throw new Error('Current password is wrong'); }
  const salt = crypto.getRandomValues(new Uint8Array(16)), nextKey = await derive(newPassword, salt);
  const reseal = async (box: Box) => sealWith(nextKey, await unseal(box));
  let release = () => {};
  writable = new Promise<void>((ok) => (release = ok));
  try {
    const writes: [Store, IDBValidKey, Box | FileRow][] = [];
    for (const store of ['meta', 'rec', 'files'] as const) {
      for (const [k, v] of await entries(store)) {
        if (store === 'meta' && k === 'salt') continue;
        const row = v as Box & FileRow;
        writes.push([store, k, store === 'files' ? { head: await reseal(row.head), body: await reseal(row.body) } : await reseal(row)]);
      }
    }
    const database = current();
    await new Promise<void>((ok, no) => {
      const t = database.transaction(['meta', 'rec', 'files'], 'readwrite');
      for (const [store, k, v] of writes) t.objectStore(store).put(v, k);
      t.objectStore('meta').put(salt, 'salt');
      t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(asError(t.error));
    });
    key = nextKey;
    await startSession(name);
    tabs.postMessage(database.name);
  } finally { release(); }
}
export async function logout() { await endSession(); location.reload(); }

/* Backups stay encrypted: the file is only useful with the account password. */
const pack = (b: Box): PackedBox => ({ iv: b64(b.iv), data: b64(b.data) });
const unpack = (b: PackedBox): Box => ({ iv: unb64(b.iv), data: unb64(b.data).buffer });
interface Backup { app: 'commons'; salt: string; meta: [string, PackedBox][]; rec: [string, PackedBox][]; files: [string, { head: PackedBox; body: PackedBox }][] }
export async function exportBackup() {
  const out: Backup = { app: 'commons', salt: '', meta: [], rec: [], files: [] };
  for (const [k, v] of await entries('meta')) {
    if (k === 'salt') out.salt = b64(v as Uint8Array);
    else out.meta.push([k as string, pack(v as Box)]);
  }
  for (const [k, v] of await entries('rec')) out.rec.push([k as string, pack(v as Box)]);
  for (const [k, v] of await entries('files')) out.files.push([k as string, { head: pack((v as FileRow).head), body: pack((v as FileRow).body) }]);
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
export async function restoreBackup(file: File, name: string) {
  const d = JSON.parse(await file.text()) as Partial<Backup> | null;
  if (d?.app !== 'commons' || !d.salt || !d.meta || !d.rec || !d.files) throw new Error('Not a Dua backup');
  if (taken(name)) throw new Error('Choose a new account name');
  const salt = unb64(d.salt);
  db = await open(dbName(name));
  await write('meta', (s) => s.put(salt, 'salt'));
  for (const [k, v] of d.meta) await write('meta', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.rec) await write('rec', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.files) await write('files', (s) => s.put({ head: unpack(v.head), body: unpack(v.body) }, k));
  db.close(); remember([...accounts(), name]);
}
