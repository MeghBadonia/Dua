/* Local accounts. Everything saved on this device is AES-GCM encrypted with a key made from the password. */
import { createUserIdentity, exportUserIdentity, importUserIdentity } from 'trystero';

const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (data) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
export const uid = (n = 10) => hex(crypto.getRandomValues(new Uint8Array(n)));

let db, key;
const open = (name) => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('rec'); r.result.createObjectStore('files'); r.result.createObjectStore('meta'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = (store, mode, fn) => new Promise((ok, no) => {
  const t = db.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
});
async function seal(bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes) };
}
const unseal = (box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data);
const sealJSON = (v) => seal(enc.encode(JSON.stringify(v)));
const openJSON = async (box) => JSON.parse(dec.decode(await unseal(box)));

export const accounts = () => { try { return JSON.parse(localStorage.getItem('commons-accounts')) || []; } catch { return []; } };
const remember = (list) => localStorage.setItem('commons-accounts', JSON.stringify(list));
const dbName = (name) => 'commons-' + name.toLowerCase();
// "session" is reserved: its database name is the one that keeps you signed in
const taken = (name) => name.toLowerCase() === 'session' || accounts().some((a) => a.toLowerCase() === name.toLowerCase());
let writable = Promise.resolve(); // held while the password changes, so nothing is saved with the old key
const tabs = new BroadcastChannel('dua-tabs');
tabs.onmessage = ({ data }) => data === db?.name && location.reload(); // another tab changed this account's key

async function derive(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* Staying signed in: the browser keeps the unlock key, never the password. The key can be used but not read out. */
async function session(mode, fn) {
  const store = await open('commons-session');
  return new Promise((ok, no) => {
    const t = store.transaction('meta', mode), r = fn(t.objectStore('meta'));
    t.oncomplete = () => { store.close(); ok(r.result); }; t.onerror = t.onabort = () => { store.close(); no(t.error); };
  });
}
const startSession = (name) => session('readwrite', (s) => s.put({ name, key }, 'current'));
const endSession = () => session('readwrite', (s) => s.delete('current'));
export async function resume() {
  const saved = await session('readonly', (s) => s.get('current'));
  if (!saved || !accounts().includes(saved.name)) return null;
  db = await open(dbName(saved.name));
  key = saved.key;
  try {
    const { userKey } = await openJSON(await tx('meta', 'readonly', (s) => s.get('identity')));
    return { name: saved.name, identity: await importUserIdentity(userKey) };
  } catch { key = null; await endSession(); return null; }
}

export async function createAccount(name, password) {
  if (taken(name)) throw new Error('That name is not available on this device');
  db = await open(dbName(name));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(password, salt);
  const identity = await createUserIdentity();
  const box = await sealJSON({ userKey: exportUserIdentity(identity) });
  await tx('meta', 'readwrite', (s) => s.put(salt, 'salt'));
  await tx('meta', 'readwrite', (s) => s.put(box, 'identity'));
  remember([...accounts(), name]);
  await startSession(name);
  return identity;
}
export async function login(name, password) {
  db = await open(dbName(name));
  const salt = await tx('meta', 'readonly', (s) => s.get('salt'));
  if (!salt) throw new Error('No data found for this account');
  key = await derive(password, salt);
  let saved;
  try { saved = await openJSON(await tx('meta', 'readonly', (s) => s.get('identity'))); }
  catch { key = null; throw new Error('Wrong password'); }
  await startSession(name);
  return importUserIdentity(saved.userKey);
}
export async function deleteAccount(name) {
  await endSession();
  db.close(); remember(accounts().filter((a) => a !== name));
  return new Promise((ok) => { const r = indexedDB.deleteDatabase(dbName(name)); r.onsuccess = r.onerror = r.onblocked = ok; });
}
export async function metaSet(k, v) { await writable; const box = await sealJSON(v); await tx('meta', 'readwrite', (s) => s.put(box, k)); }
// a damaged entry is skipped rather than stopping the app from opening
export async function metaGet(k) { const box = await tx('meta', 'readonly', (s) => s.get(k)); return box ? openJSON(box).catch(() => undefined) : undefined; }
export async function saveRecord(k, rec) { await writable; const [slot, box] = [await sha(k), await sealJSON(rec)]; await tx('rec', 'readwrite', (s) => s.put(box, slot)); }
export async function deleteRecord(k) { const slot = await sha(k); await tx('rec', 'readwrite', (s) => s.delete(slot)); }
export async function allRecords() {
  const rows = await Promise.allSettled((await tx('rec', 'readonly', (s) => s.getAll())).map(openJSON));
  return rows.filter((r) => r.status === 'fulfilled').map((r) => r.value);
}
export async function putFile({ id, name, mime, blob }) {
  await writable;
  const [slot, body, head] = [await sha(id), await seal(await blob.arrayBuffer()), await sealJSON({ id, name, mime })];
  await tx('files', 'readwrite', (s) => s.put({ head, body }, slot));
}
export async function getFile(id) {
  const slot = await sha(id), row = await tx('files', 'readonly', (s) => s.get(slot));
  if (!row) return null;
  const head = await openJSON(row.head);
  return { ...head, blob: new Blob([await unseal(row.body)], { type: head.mime }) };
}

/* Re-encrypts everything in one transaction, so it either all changes or nothing does. */
export async function changePassword(name, oldPassword, newPassword) {
  const oldKey = await derive(oldPassword, await tx('meta', 'readonly', (s) => s.get('salt')));
  const check = await tx('meta', 'readonly', (s) => s.get('identity'));
  try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv: check.iv }, oldKey, check.data); } catch { throw new Error('Current password is wrong'); }
  const salt = crypto.getRandomValues(new Uint8Array(16)), nextKey = await derive(newPassword, salt);
  const reseal = async (box) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, nextKey, await unseal(box)) }; };
  let release;
  writable = new Promise((ok) => (release = ok));
  try {
    const writes = [];
    for (const store of ['meta', 'rec', 'files']) {
      const [keys, vals] = [await tx(store, 'readonly', (s) => s.getAllKeys()), await tx(store, 'readonly', (s) => s.getAll())];
      for (let i = 0; i < keys.length; i++) {
        if (store === 'meta' && keys[i] === 'salt') continue;
        writes.push([store, keys[i], store === 'files' ? { head: await reseal(vals[i].head), body: await reseal(vals[i].body) } : await reseal(vals[i])]);
      }
    }
    await new Promise((ok, no) => {
      const t = db.transaction(['meta', 'rec', 'files'], 'readwrite');
      for (const [store, k, v] of writes) t.objectStore(store).put(v, k);
      t.objectStore('meta').put(salt, 'salt');
      t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error);
    });
    key = nextKey;
    await startSession(name);
    tabs.postMessage(db.name);
  } finally { release(); }
}
export async function logout() { await endSession(); location.reload(); }

/* Backups stay encrypted: the file is only useful with the account password. */
const pack = (b) => ({ iv: b64(b.iv), data: b64(b.data) });
const unpack = (b) => ({ iv: unb64(b.iv), data: unb64(b.data) });
export async function exportBackup() {
  const dump = async (store) => {
    const [keys, vals] = [await tx(store, 'readonly', (s) => s.getAllKeys()), await tx(store, 'readonly', (s) => s.getAll())];
    return keys.map((k, i) => [k, vals[i]]);
  };
  const out = { app: 'commons', salt: null, meta: [], rec: [], files: [] };
  for (const [k, v] of await dump('meta')) k === 'salt' ? (out.salt = b64(v)) : out.meta.push([k, pack(v)]);
  for (const [k, v] of await dump('rec')) out.rec.push([k, pack(v)]);
  for (const [k, v] of await dump('files')) out.files.push([k, { head: pack(v.head), body: pack(v.body) }]);
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
export async function restoreBackup(file, name) {
  const d = JSON.parse(await file.text());
  if (d.app !== 'commons') throw new Error('Not a Dua backup');
  if (taken(name)) throw new Error('Choose a new account name');
  db = await open(dbName(name));
  await tx('meta', 'readwrite', (s) => s.put(unb64(d.salt), 'salt'));
  for (const [k, v] of d.meta) await tx('meta', 'readwrite', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.rec) await tx('rec', 'readwrite', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.files) await tx('files', 'readwrite', (s) => s.put({ head: unpack(v.head), body: unpack(v.body) }, k));
  db.close(); remember([...accounts(), name]);
}
