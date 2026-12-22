/* App state + the synced "records". Newest write wins; deletes leave tombstones. */
import { useSyncExternalStore } from 'react';
import * as vault from './vault';

export const S = { me: '', partner: '', account: '', status: 'offline', safety: '', typing: false, ring: false, caption: '', theirCall: {}, filesRev: 0 };
export const R = new Map();
let version = 0, pending = false;
const listeners = new Set();
export function bump() {
  if (pending) return;
  pending = true;
  setTimeout(() => { pending = false; version++; listeners.forEach((f) => f()); }, 20);
}
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
export const set = (patch) => { Object.assign(S, patch); bump(); };

const TYPES = ['msg', 'channel', 'react', 'profile', 'couple', 'mood', 'answer', 'note', 'todo', 'event', 'capsule', 'ttt', 'tot', 'stroke', 'read'];
export const all = (type) => [...R.values()].filter((r) => r.type === type && !r.del).sort((a, b) => (a.d.t || 0) - (b.d.t || 0));
export const get = (id) => { const r = R.get(id); return r && !r.del ? r : null; };
export const profile = (who) => get('profile-' + who)?.d || {};
export const nameOf = (who) => profile(who).name || (who === S.me ? S.account : 'Partner');

export const hooks = { send: () => {} };
const save = (rec) => { R.set(rec.id, rec); vault.saveRecord(rec).catch(() => {}); bump(); };
export function put(type, d, id = vault.uid(), del = false) {
  const rec = { id, type, d, del, by: S.me, u: Math.max(Date.now(), (R.get(id)?.u || 0) + 1) };
  save(rec); hooks.send({ t: 'rec', rec });
  return rec;
}
export const remove = (id) => { const r = R.get(id); if (r) put(r.type, {}, id, true); };
export function merge(r) {
  const valid = r && typeof r.id === 'string' && r.id.length < 200 && TYPES.includes(r.type) && Number.isFinite(r.u) && (r.by === S.me || r.by === S.partner) && r.d && typeof r.d === 'object' && JSON.stringify(r).length < 200000;
  if (!valid) return false;
  const old = R.get(r.id);
  if (old && (old.u > r.u || (old.u === r.u && old.by >= r.by))) return false;
  save(r); return !old;
}
export async function loadRecords() {
  R.clear();
  for (const r of await vault.allRecords()) R.set(r.id, r);
  for (const [id, name, t] of [['ch-general', 'general', 1], ['ch-love', 'sweet-talk', 2], ['ch-memories', 'memories', 3]])
    if (!R.has(id)) save({ id, type: 'channel', d: { name, t }, u: 1, by: S.me, del: false });
  bump();
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
