/* Local accounts. Everything saved on this device is AES-GCM encrypted with a key made from the password. */
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (buf) => { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
export const uid = () => hex(crypto.getRandomValues(new Uint8Array(10)));

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
export async function codeOf(publicRaw) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', publicRaw));
  return [...h.slice(0, 20)].map((b) => ALPHA[b % ALPHA.length]).join('');
}
export const pretty = (code) => code.match(/.{1,5}/g).join('-');
export const clean = (code) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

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
const slot = (id) => sha(id); // database keys reveal nothing about the content

export const accounts = () => { try { return JSON.parse(localStorage.getItem('duo-accounts')) || []; } catch { return []; } };
const remember = (list) => localStorage.setItem('duo-accounts', JSON.stringify(list));
const dbName = (name) => 'duo-acct-' + name.toLowerCase();

async function derive(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
let identity = null;
async function loadIdentity(saved) {
  const privateKey = await crypto.subtle.importKey('jwk', saved.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const publicRaw = unb64(saved.publicKey);
  identity = { privateKey, publicKey: saved.publicKey, code: await codeOf(publicRaw) };
  return identity;
}
export async function createAccount(name, password) {
  if (accounts().some((a) => a.toLowerCase() === name.toLowerCase())) throw new Error('That account already exists on this device');
  db = await open(dbName(name));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(password, salt);
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const saved = { privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey), publicKey: b64(await crypto.subtle.exportKey('raw', pair.publicKey)) };
  const box = await sealJSON(saved);
  await tx('meta', 'readwrite', (s) => s.put(salt, 'salt'));
  await tx('meta', 'readwrite', (s) => s.put(box, 'identity'));
  remember([...accounts(), name]);
  return loadIdentity(saved);
}
export async function login(name, password) {
  db = await open(dbName(name));
  const salt = await tx('meta', 'readonly', (s) => s.get('salt'));
  if (!salt) throw new Error('No data found for this account');
  key = await derive(password, salt);
  let saved;
  try { saved = await openJSON(await tx('meta', 'readonly', (s) => s.get('identity'))); }
  catch { key = null; throw new Error('Wrong password'); }
  return loadIdentity(saved);
}
export async function clearShared() {
  await tx('rec', 'readwrite', (s) => s.clear());
  await tx('files', 'readwrite', (s) => s.clear());
}
export function deleteAccount(name) {
  db.close(); remember(accounts().filter((a) => a !== name));
  return new Promise((ok) => { const r = indexedDB.deleteDatabase(dbName(name)); r.onsuccess = r.onerror = r.onblocked = ok; });
}
export const sign = async (text) => b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, identity.privateKey, enc.encode(text)));
export async function verify(publicKey, signature, text) {
  const k = await crypto.subtle.importKey('raw', unb64(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64(signature), enc.encode(text));
}

export async function metaSet(k, v) { const box = await sealJSON(v); await tx('meta', 'readwrite', (s) => s.put(box, k)); }
export async function metaGet(k) { const box = await tx('meta', 'readonly', (s) => s.get(k)); return box ? openJSON(box) : undefined; }
export async function saveRecord(rec) { const [k, box] = [await slot(rec.id), await sealJSON(rec)]; await tx('rec', 'readwrite', (s) => s.put(box, k)); }
export async function allRecords() { return Promise.all((await tx('rec', 'readonly', (s) => s.getAll())).map(openJSON)); }
export async function putFile({ id, name, mime, blob }) {
  const [k, body, head] = [await slot(id), await seal(await blob.arrayBuffer()), await sealJSON({ id, name, mime })];
  await tx('files', 'readwrite', (s) => s.put({ head, body }, k));
}
export async function hasFile(id) { const k = await slot(id); return (await tx('files', 'readonly', (s) => s.count(k))) > 0; }
export async function getFile(id) {
  const k = await slot(id), row = await tx('files', 'readonly', (s) => s.get(k));
  if (!row) return null;
  const head = await openJSON(row.head);
  return { ...head, blob: new Blob([await unseal(row.body)], { type: head.mime }) };
}

/* Backups stay encrypted: the file is only useful with the account password. */
const pack = (b) => ({ iv: b64(b.iv), data: b64(b.data) });
const unpack = (b) => ({ iv: unb64(b.iv), data: unb64(b.data) });
export async function exportBackup() {
  const dump = async (store) => {
    const [keys, vals] = [await tx(store, 'readonly', (s) => s.getAllKeys()), await tx(store, 'readonly', (s) => s.getAll())];
    return keys.map((k, i) => [k, vals[i]]);
  };
  const out = { app: 'duo', v: 2, salt: null, meta: [], rec: [], files: [] };
  for (const [k, v] of await dump('meta')) k === 'salt' ? (out.salt = b64(v)) : out.meta.push([k, pack(v)]);
  for (const [k, v] of await dump('rec')) out.rec.push([k, pack(v)]);
  for (const [k, v] of await dump('files')) out.files.push([k, { head: pack(v.head), body: pack(v.body) }]);
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}
export async function restoreBackup(file, name) {
  const d = JSON.parse(await file.text());
  if (d.app !== 'duo' || d.v !== 2) throw new Error('Not a Duo backup');
  if (accounts().some((a) => a.toLowerCase() === name.toLowerCase())) throw new Error('Choose a new account name');
  db = await open(dbName(name));
  await tx('meta', 'readwrite', (s) => s.put(unb64(d.salt), 'salt'));
  for (const [k, v] of d.meta) await tx('meta', 'readwrite', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.rec) await tx('rec', 'readwrite', (s) => s.put(unpack(v), k));
  for (const [k, v] of d.files) await tx('files', 'readwrite', (s) => s.put({ head: unpack(v.head), body: unpack(v.body) }, k));
  db.close(); remember([...accounts(), name]);
}
