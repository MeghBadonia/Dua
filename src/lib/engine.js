/* The decentralised core: one peer-to-peer mesh per server, gossip sync of signed records, voice and files. */
import { joinRoom } from 'trystero';
import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import * as vault from './vault';
import { BUILTIN, playBuiltin } from './sounds';
import { signRecord, authentic, shaped, allowed, dmAllowed, wellFormed, ORDER } from './records';

const APP_ID = 'commons-p2p-v1';
const MAXFILE = 25 * 1024 * 1024;
export const S = { me: '', account: '', profile: {}, servers: [], view: { s: '', c: '' }, voice: null, typing: {}, read: {}, filesRev: 0, devices: {}, pre: { mic: true, deaf: false }, prefs: {}, blocked: [], verified: {}, volumes: {}, saved: [], notes: {}, accepted: {}, reminders: [] };
const DEFAULTS = { theme: 'graphite', accent: 'marigold', compact: false, media: true, reactions: true, spoilers: false, emoticons: true, sendButton: true, desktop: true, soundMessage: true, soundVoice: true, mute: false, badge: true, friendsOnly: false, streamer: false, echo: true, noise: true, gain: true, outputVolume: 100, mutedServers: [], mutedChannels: [], boardVolume: 60, entrance: '', serverThemes: true };
const R = new Map(); // "space|id" -> record
const rooms = new Map(); // server id -> { room, msg, file, peers: Map(userId -> {peerIds:Set, voice, status}) }
const remote = new Map(); // peerId -> { user, mic, cam, screen: MediaStream }
let identity = null, queue = Promise.resolve();

/* ---- react binding ---- */
let version = 0, pending = false;
const listeners = new Set();
export function bump() {
  if (pending) return;
  pending = true;
  setTimeout(() => { pending = false; version++; listeners.forEach((f) => f()); }, 25);
}
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => version);
export const set = (patch) => { Object.assign(S, patch); bump(); };

/* ---- queries ---- */
export const isDM = (s) => s.startsWith('dm:');
export const dmId = (other) => 'dm:' + [S.me, other].sort().join(':');
export const dmPeer = (s) => s.split(':').slice(1).find((u) => u !== S.me);
export const get = (s, id) => { const r = R.get(s + '|' + id); return r && !r.del ? r : null; };
export const list = (s, type) => [...R.values()].filter((r) => r.s === s && r.type === type && !r.del).sort((a, b) => (a.d.t || 0) - (b.d.t || 0));
export const serverOf = (s) => S.servers.find((x) => x.s === s);
export function rank(s, user) {
  if (serverOf(s)?.o === user) return 3;
  const role = get(s, 'role.' + user)?.d.role;
  return role === 'admin' ? 2 : role === 'mod' ? 1 : 0;
}
export const banned = (s, user) => !!get(s, 'ban.' + user);
export function person(user, s) {
  if (user === S.me) return { ...S.profile, name: (s && serverOf(s)?.nick) || S.profile.name || S.account };
  const spaces = s && !isDM(s) ? [s] : S.servers.map((x) => x.s);
  for (const sp of spaces) { const m = get(sp, 'member.' + user); if (m) return m.d; }
  return { name: user.slice(0, 6) };
}
export const members = (s) => list(s, 'member').map((r) => r.by).filter((u) => !banned(s, u));
export const presence = (user, s) => {
  if (user === S.me) return S.profile.presence || 'online';
  for (const [sid, r] of rooms) if ((!s || isDM(s) || sid === s) && r.peers.has(user)) return r.peers.get(user).status || 'online';
  return 'offline';
};
export const onlineCount = (s) => rooms.get(s)?.peers.size || 0;
export const dms = () => [...new Set([...R.values()].filter((r) => isDM(r.s) && r.type === 'msg' && !r.del).map((r) => r.s).concat(isDM(S.view.s) ? [S.view.s] : []))].filter((s) => s.split(':').includes(S.me));
export const unread = (s, c) => list(s, 'msg').filter((m) => (isDM(s) || m.d.c === c) && m.by !== S.me && m.d.t > (S.read[s + '|' + c] || 0));
export const mentions = (m) => !!m.d.text && m.d.text.toLowerCase().includes('@' + (S.profile.name || S.account).toLowerCase());
export function markRead(s, c) {
  const last = Math.max(0, ...unread(s, c).map((m) => m.d.t));
  if (!last || document.hidden) return;
  S.read = { ...S.read, [s + '|' + c]: last };
  vault.metaSet('read', S.read); bump();
}

/* ---- preferences, safety and friends ---- */
export const pref = (k) => S.prefs[k] ?? DEFAULTS[k];
function applyTheme() {
  const root = document.documentElement;
  const theme = pref('theme') === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'graphite') : pref('theme');
  root.dataset.theme = theme; root.dataset.accent = pref('accent');
  root.classList.toggle('dark', theme !== 'light');
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
export function setPrefs(patch) { S.prefs = { ...S.prefs, ...patch }; applyTheme(); bump(); return vault.metaSet('prefs', S.prefs); }
export const isBlocked = (user) => S.blocked.includes(user);
export function toggleBlock(user) { S.blocked = isBlocked(user) ? S.blocked.filter((u) => u !== user) : [...S.blocked, user]; bump(); return vault.metaSet('blocked', S.blocked); }
export function toggleVerified(user) { S.verified = { ...S.verified, [user]: !S.verified[user] }; bump(); return vault.metaSet('verified', S.verified); }
export async function safetyCode(other) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('commons-safety:' + [S.me, other].sort().join(':'))));
  return Array.from({ length: 6 }, (_, i) => String(((bytes[i * 4] << 16) | (bytes[i * 4 + 1] << 8) | bytes[i * 4 + 2]) % 100000).padStart(5, '0')).join(' ');
}
export const everyone = () => [...new Set(S.servers.flatMap((x) => members(x.s)))].filter((u) => u !== S.me);
export function friendState(user) {
  const mine = R.get(dmId(user) + '|f.' + S.me), theirs = R.get(dmId(user) + '|f.' + user);
  const on = (r) => r && !r.del, newerNo = (no, yes) => no?.del && no.u > yes.u;
  if (on(mine) && on(theirs)) return 'friend';
  if (on(theirs) && !newerNo(mine, theirs)) return 'incoming';
  if (on(mine) && !newerNo(theirs, mine)) return 'outgoing';
  return 'none';
}
export const setFriend = (user, yes) => put(dmId(user), 'friend', { t: Date.now() }, 'f.' + S.me, !yes);
export const friendsAndRequests = () => everyone().concat([...R.values()].filter((r) => r.type === 'friend').map((r) => r.by)).filter((u, i, a) => u !== S.me && a.indexOf(u) === i && !isBlocked(u)).map((user) => ({ user, state: friendState(user) })).filter((x) => x.state !== 'none');
export const activeVoice = () => S.servers.flatMap((x) => list(x.s, 'channel').filter((c) => c.d.kind === 'voice').flatMap((c) => voiceMembers(x.s, c.id).filter((p) => p.user !== S.me).map((p) => ({ user: p.user, s: x.s, c: c.id }))));
export const pings = () => (S.account ? [...S.servers.map((x) => x.s), ...dms()].reduce((n, s) => n + (isDM(s) ? unread(s, 'dm').length : pref('mutedServers').includes(s) ? 0 : list(s, 'channel').reduce((m, c) => m + unread(s, c.id).filter(mentions).length, 0)), 0) : 0);
export function markServerRead(s) { const read = { ...S.read }; for (const c of list(s, 'channel')) read[s + '|' + c.id] = Date.now(); S.read = read; vault.metaSet('read', read); bump(); }

/* ---- server customisation ---- */
export const cfg = (s) => get(s, 'meta')?.d || {};
export const hexColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
export const can = (s, what) => rank(s, S.me) >= 1 || (what === 'files' || what === 'sounds' ? cfg(s).perms?.[what] !== false : !!cfg(s).perms?.[what]);
export const saveServer = (s, patch) => put(s, 'server', { ...cfg(s), name: cfg(s).name || serverOf(s)?.n, ...patch }, 'meta');
export const customRoles = (s) => list(s, 'crole');
export const rolesOf = (s, user) => (get(s, 'role.' + user)?.d.tags || []).map((id) => get(s, id)).filter(Boolean);
export const nameColor = (s, user) => hexColor(rolesOf(s, user)[0]?.d.color);
export const setRole = (s, user, patch) => put(s, 'role', { role: 'member', tags: [], ...get(s, 'role.' + user)?.d, ...patch, user }, 'role.' + user);
export const expressions = (s, type) => (s && !isDM(s) ? list(s, type) : []);
export const findEmoji = (s, name) => expressions(s, 'emoji').find((e) => e.d.name === name);
export const automodded = (s, m) => {
  if (isDM(s) || rank(s, m.by) > 0) return false;
  const { words = [], maxMentions = 0 } = cfg(s), text = (m.d.text || '').toLowerCase();
  return words.some((w) => w && text.includes(String(w).toLowerCase())) || (maxMentions > 0 && (text.match(/@/g) || []).length > maxMentions);
};
export async function addMedia(s, type, name, blob, extra = {}) {
  const id = await vault.sha(await blob.arrayBuffer()), meta = { id, name: name.slice(0, 40), mime: blob.type, size: blob.size };
  await vault.putFile({ ...meta, blob });
  return put(s, type, { name: name.slice(0, 32), t: Date.now(), file: meta, ...extra }, { emoji: 'e.', sticker: 'k.', sound: 'n.' }[type] + vault.uid(6));
}
export async function saveLocal(key, value) { S[key] = value; bump(); await vault.metaSet(key, value); }

/* soundboard: only a sound's id travels; everyone in the voice channel plays their own copy */
export async function playSound(s, id) {
  if (Object.hasOwn(BUILTIN, id)) return playBuiltin(id, pref('mute') ? 0 : pref('boardVolume') / 100);
  const sound = get(s, id);
  if (!sound || sound.type !== 'sound' || pref('mute')) return;
  const url = await fileURL(sound.d.file, s);
  if (!url) return;
  const a = new Audio(url);
  a.volume = pref('boardVolume') / 100;
  setTimeout(() => a.pause(), 8000);
  a.play().catch(() => {});
}
export function fireSound(id) {
  const v = S.voice;
  if (!v || v.deaf || !can(v.s, 'sounds')) return;
  playSound(v.s, id);
  broadcast(v.s, { t: 'sound', c: v.c, id });
}
export function moderateVoice(s, user, channel) {
  const ids = peerIdsOf(s, user);
  if (ids.length) rooms.get(s).msg.send({ t: 'move', c: channel }, { target: ids });
}

/* ---- writing and merging records ---- */
const context = (s) => ({ owner: serverOf(s)?.o, rank: (u) => rank(s, u), bannedAt: (u) => get(s, 'ban.' + u)?.u, config: get(s, 'meta'), channel: (id) => get(s, id) });
function store(rec) {
  R.set(rec.s + '|' + rec.id, rec);
  vault.saveRecord(rec.s + '|' + rec.id, rec).catch(() => toast.error('Could not save: storage may be full'));
  bump();
}
// run one at a time so permission checks always see the latest roles
const serial = (fn) => (queue = queue.then(fn).catch((e) => console.error(e)));
export function put(s, type, d, id, del = false) {
  return serial(async () => {
    const old = R.get(s + '|' + id);
    const author = old?.author || old?.by || S.me;
    const rec = await signRecord({ s, id, type, d, del, by: S.me, u: Math.max(Date.now(), (old?.u || 0) + 1) }, identity);
    const ok = isDM(s) ? dmAllowed(rec) : allowed(rec, old && { ...old, author }, context(s));
    if (!ok) return toast.error('You don’t have permission to do that');
    if (!shaped(rec)) return toast.error('That is too large to share. Try a shorter text or a smaller picture.');
    store({ ...rec, author });
    if (type === 'server') updateServer(s, { n: d.name });
    broadcast(s, { t: 'rec', rec });
    if (type === 'ban' && !del) cutOff(s, d.user);
    return rec;
  });
}
function merge(rec) {
  return serial(async () => {
    if (!shaped(rec)) return false;
    const k = rec.s + '|' + rec.id, old = R.get(k);
    if (old && (old.u > rec.u || (old.u === rec.u && old.by >= rec.by))) return false;
    if (!(await authentic(rec))) return false;
    const author = old?.author || old?.by || rec.by;
    if (!(isDM(rec.s) ? dmAllowed(rec) && rec.s.split(':').includes(S.me) : allowed(rec, old && { ...old, author }, context(rec.s)))) return false;
    store({ ...rec, author });
    if (rec.type === 'sound' && !rec.del && rec.d.file) fileURL(rec.d.file, rec.s); // fetch now so it plays on the first press
    if (rec.type === 'server' && !rec.del) updateServer(rec.s, { n: rec.d.name });
    if (rec.type === 'ban' && !rec.del) cutOff(rec.s, rec.d.user);
    if (rec.type === 'ban' && !rec.del && rec.d.user === S.me) { toast.error(`You were removed from ${serverOf(rec.s)?.n}`); setTimeout(() => leaveServer(rec.s), 0); }
    return !old;
  });
}
// stop sending anything, including live audio and video, to a banned account
function cutOff(s, user) {
  const r = rooms.get(s), p = r?.peers.get(user);
  if (!p) return;
  for (const id of p.peerIds) {
    for (const stream of sentStreams.get(id)?.keys() || []) r.room.removeStream(stream, { target: id });
    sentStreams.delete(id); remote.delete(id); r.sent.delete(id);
  }
  r.peers.delete(user);
}
const wire = ({ author, ...rec }) => rec;
// only the fields we expect, so a peer can't overwrite who they are
const cleanVoice = (v, s) => (v && v.s === s && typeof v.c === 'string' ? { s, c: v.c, mic: !!v.mic, cam: !!v.cam, screen: !!v.screen, deaf: !!v.deaf, hand: !!v.hand } : null);

/* ---- networking ---- */
const peerIdsOf = (s, user) => [...(rooms.get(s)?.peers.get(user)?.peerIds || [])];
function broadcast(s, data) {
  if (isDM(s)) { const other = dmPeer(s); for (const [sid, r] of rooms) { const ids = peerIdsOf(sid, other); if (ids.length) { r.msg.send(data, { target: ids }); return; } } return; }
  const r = rooms.get(s);
  if (!r) return;
  const ids = [...r.peers.values()].flatMap((p) => [...p.peerIds]);
  if (ids.length) r.msg.send(data, { target: ids });
}
const spacesWith = (sid, user) => [sid, dmId(user)];
const haveList = (sid, user) => [...R.values()].filter((r) => spacesWith(sid, user).includes(r.s)).map((r) => [r.s, r.id, r.u]);
const hello = () => ({ t: 'hello', status: S.profile.presence === 'invisible' ? 'offline' : S.profile.presence || 'online' });
const voiceState = () => ({ t: 'voice', v: S.voice && { s: S.voice.s, c: S.voice.c, mic: S.voice.mic && !S.voice.deaf, cam: !!S.voice.camStream, screen: !!S.voice.screenStream, deaf: S.voice.deaf, hand: S.voice.hand } });

async function join(server) {
  const { s, k } = server;
  if (rooms.has(s)) return;
  const turn = await vault.metaGet('turn');
  const relays = window.COMMONS_RELAYS; // test hook: use your own Nostr relays
  const room = joinRoom({ appId: APP_ID, password: k, identity, ...(relays && { relayConfig: { urls: relays } }), ...(turn?.urls && { turnConfig: [turn] }) }, s);
  const msg = room.makeAction('m'), file = room.makeAction('f');
  const r = { room, msg, file, peers: new Map(), sent: new Map() };
  rooms.set(s, r);
  const isBanned = (user) => banned(s, user);
  room.onPeerJoin(({ peerId, userId }) => {
    if (isBanned(userId) || userId === S.me) return;
    const p = r.peers.get(userId) || { peerIds: new Set() };
    p.peerIds.add(peerId); r.peers.set(userId, p);
    msg.send(hello(), { target: peerId });
    msg.send({ t: 'have', items: haveList(s, userId) }, { target: peerId });
    msg.send(voiceState(), { target: peerId });
    bump();
  });
  room.onPeerLeave(({ peerId, userId }) => {
    const p = r.peers.get(userId);
    p?.peerIds.delete(peerId);
    if (p && !p.peerIds.size) r.peers.delete(userId);
    remote.delete(peerId); r.sent.delete(peerId); sentStreams.delete(peerId); bump();
  });
  room.onPeerStream((stream, { peerId, userId, metadata }) => {
    if (isBanned(userId)) return;
    const entry = remote.get(peerId) || { user: userId };
    entry[['mic', 'cam', 'screen'].includes(metadata?.kind) ? metadata.kind : 'cam'] = stream;
    remote.set(peerId, entry); bump();
  });
  msg.onMessage(async (data, { peerId, userId }) => {
    if (isBanned(userId) || !data || typeof data !== 'object') return;
    const p = r.peers.get(userId);
    if (data.t === 'hello' && p) { p.status = ['online', 'idle', 'dnd', 'offline'].includes(data.status) ? data.status : 'online'; bump(); }
    else if (data.t === 'have') {
      const theirs = new Map((data.items || []).map(([sp, id, u]) => [sp + '|' + id, u]));
      const missing = [...R.values()].filter((x) => spacesWith(s, userId).includes(x.s) && !(theirs.get(x.s + '|' + x.id) >= x.u)).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
      for (let i = 0; i < missing.length; i += 50) await msg.send({ t: 'batch', recs: missing.slice(i, i + 50).map(wire) }, { target: peerId });
    } else if (data.t === 'batch' || data.t === 'rec') {
      for (const rec of data.recs || [data.rec]) {
        if (!spacesWith(s, userId).includes(rec?.s)) continue; // a peer may only write to spaces we share
        if (isDM(rec.s) && rec.by !== S.me && (isBlocked(userId) || (pref('friendsOnly') && rec.type !== 'friend' && friendState(userId) !== 'friend'))) continue;
        if ((await merge(rec)) && data.t === 'rec' && rec.type === 'msg') notify(rec);
      }
    } else if (data.t === 'typing' && !isBlocked(userId) && spacesWith(s, userId).includes(data.s)) {
      const key = data.s + '|' + data.c;
      S.typing[key] = { ...S.typing[key], [userId]: Date.now() }; bump(); setTimeout(bump, 3200);
    } else if (data.t === 'voice' && p) {
      const before = p.voice;
      p.voice = cleanVoice(data.v, s);
      if (S.voice?.s === s && p.voice?.c === S.voice.c && before?.c !== S.voice.c) pref('soundVoice') && blip(660);
      syncMedia(); bump();
    } else if (data.t === 'sound' && p && S.voice?.s === s && p.voice?.c === S.voice.c && data.c === S.voice.c) {
      const now = Date.now();
      if (!isBlocked(userId) && !S.voice.deaf && (rank(s, userId) >= 1 || cfg(s).perms?.sounds !== false) && now - (p.lastSound || 0) > 900) { p.lastSound = now; playSound(s, String(data.id)); }
    } else if (data.t === 'move' && S.voice?.s === s && rank(s, userId) >= 1 && rank(s, userId) > rank(s, S.me)) {
      if (data.c && get(s, data.c)?.d.kind === 'voice') { joinVoice(s, data.c); toast('A moderator moved you'); } else { leaveVoice(); toast('A moderator disconnected you from voice'); }
    } else if (data.t === 'want') sendFile(s, peerId, userId, String(data.id));
  });
  file.onMessage(async (buf, { userId, metadata }) => {
    const id = metadata?.id;
    if (isBanned(userId) || !wanted.has(id) || buf.byteLength > MAXFILE || (await vault.sha(buf)) !== id) return;
    await vault.putFile({ id, name: String(metadata.name).slice(0, 120), mime: String(metadata.mime), blob: new Blob([buf]) });
    wanted.delete(id); set({ filesRev: S.filesRev + 1 });
  });
}
function notify(m) {
  if (m.by === S.me || Date.now() - m.d.t > 60000 || S.profile.presence === 'dnd' || pref('streamer') || isBlocked(m.by) || pref('mutedServers').includes(m.s)) return;
  const here = S.view.s === m.s && (isDM(m.s) || S.view.c === m.d.c) && !document.hidden;
  if (here || !(isDM(m.s) || mentions(m))) return;
  const title = `${person(m.by, m.s).name}: ${(m.d.text || m.d.file?.name || '').slice(0, 80)}`;
  toast(title); if (pref('soundMessage')) blip(880);
  if (pref('desktop') && document.hidden && window.Notification?.permission === 'granted') { try { new Notification('Dua', { body: title }); } catch { /* unsupported */ } }
}
let actx;
export function blip(f) {
  if (pref('mute') || pref('streamer')) return;
  actx ||= new AudioContext(); actx.resume();
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.frequency.value = f; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.21);
}
export function typing(s, c) { broadcast(s, { t: 'typing', s, c }); }
export const typers = (s, c) => Object.entries(S.typing[s + '|' + c] || {}).filter(([u, at]) => u !== S.me && Date.now() - at < 3000).map(([u]) => person(u, s).name);

/* ---- servers ---- */
const saveServers = () => vault.metaSet('servers', S.servers);
function updateServer(s, patch) {
  const x = serverOf(s);
  if (x && Object.entries(patch).some(([k, v]) => x[k] !== v)) { S.servers = S.servers.map((y) => (y.s === s ? { ...y, ...patch } : y)); saveServers(); bump(); }
}
const memberData = (s) => ({ joined: get(s, 'member.' + S.me)?.d.joined || Date.now(), name: serverOf(s)?.nick || S.profile.name || S.account, about: S.profile.about || '', avatar: S.profile.avatar || '', pronouns: S.profile.pronouns || '', note: S.profile.note || '', banner: S.profile.banner || '' });
export async function createServer(name, template) {
  const server = { s: vault.uid(12), k: vault.uid(24), o: S.me, n: name };
  S.servers = [...S.servers, server]; await saveServers(); await join(server);
  const look = template ? cfg(template) : {};
  await put(server.s, 'server', { ...look, name }, 'meta');
  await put(server.s, 'member', memberData(server.s), 'member.' + S.me);
  const channels = template ? list(template, 'channel') : [];
  for (const c of channels) await put(server.s, 'channel', c.d, c.id);
  if (!channels.length) {
    await put(server.s, 'channel', { name: 'general', kind: 'text', t: 1 }, 'c.general');
    await put(server.s, 'channel', { name: 'Lounge', kind: 'voice', t: 2 }, 'c.lounge');
  }
  if (template) for (const r of list(template, 'crole')) await put(server.s, 'crole', r.d, r.id);
  open(server.s, 'c.general');
}
const toUrlSafe = (s) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function inviteCode(s) {
  const { k, o, n } = serverOf(s);
  return toUrlSafe(vault.b64(new TextEncoder().encode(JSON.stringify({ s, k, o, n }))));
}
export const inviteLink = (s) => `${location.origin}${location.pathname}#invite=${inviteCode(s)}`;
function parseInvite(text) {
  try {
    const code = text.trim().split('#invite=').pop().replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(new TextDecoder().decode(vault.unb64(code)));
    const ok = /^[0-9a-f]{24}$/.test(d.s) && /^[0-9a-f]{48}$/.test(d.k) && /^[0-9A-Za-z]{22}$/.test(d.o);
    return ok ? { s: d.s, k: d.k, o: d.o, n: String(d.n).slice(0, 40) } : null;
  } catch { return null; }
}
export async function joinServer(text) {
  const server = parseInvite(text);
  if (!server) throw new Error('That invite is not valid');
  if (!serverOf(server.s)) {
    S.servers = [...S.servers, server]; await saveServers(); await join(server);
    await put(server.s, 'member', memberData(server.s), 'member.' + S.me);
  }
  open(server.s, 'c.general');
}
export async function leaveServer(s) {
  if (S.voice?.s === s) leaveVoice();
  const r = rooms.get(s);
  rooms.delete(s); r?.room.leave();
  S.servers = S.servers.filter((x) => x.s !== s); await saveServers();
  for (const [k, x] of R) if (x.s === s) { R.delete(k); vault.deleteRecord(k); }
  open(S.servers[0]?.s || '', 'c.general');
}
export const open = (s, c = '') => set({ view: { s, c } });

export async function saveNick(s, nick) {
  S.servers = S.servers.map((x) => (x.s === s ? { ...x, nick } : x)); await saveServers();
  await put(s, 'member', memberData(s), 'member.' + S.me);
}
export async function saveProfile(patch) {
  S.profile = { ...S.profile, ...patch }; await vault.metaSet('profile', S.profile);
  for (const x of S.servers) await put(x.s, 'member', memberData(x.s), 'member.' + S.me);
  for (const r of rooms.values()) r.msg.send(hello());
  bump();
}
export async function start(id, account) {
  identity = id;
  Object.assign(S, { me: id.userId, account, profile: (await vault.metaGet('profile')) || { name: account }, servers: (await vault.metaGet('servers')) || [], read: (await vault.metaGet('read')) || {}, devices: (await vault.metaGet('devices')) || {}, prefs: (await vault.metaGet('prefs')) || {}, blocked: (await vault.metaGet('blocked')) || [], verified: (await vault.metaGet('verified')) || {}, saved: (await vault.metaGet('saved')) || [], notes: (await vault.metaGet('notes')) || {}, accepted: (await vault.metaGet('accepted')) || {}, reminders: (await vault.metaGet('reminders')) || [] });
  setInterval(remind, 15000);
  applyTheme();
  for (const r of await vault.allRecords()) if (wellFormed(r)) R.set(r.s + '|' + r.id, r);
  await Promise.all(S.servers.map(join));
  S.view = { s: S.servers[0]?.s || '', c: 'c.general' };
  bump();
}

function remind() {
  const due = S.reminders.filter((r) => r.at <= Date.now());
  if (!due.length) return;
  for (const r of due) toast('Reminder: ' + r.text, { duration: 20000 });
  saveLocal('reminders', S.reminders.filter((r) => r.at > Date.now()));
}

/* ---- files ---- */
const wanted = new Set(), urls = new Map();
export const safeMime = (m) => (/^(image\/(png|jpe?g|gif|webp|avif)|video\/(mp4|webm|ogg)|audio\/)/.test(m || '') ? m : 'application/octet-stream');
export async function fileURL(file, s) {
  if (urls.has(file.id)) return urls.get(file.id);
  const f = await vault.getFile(file.id);
  if (!f) { wanted.add(file.id); broadcast(s, { t: 'want', id: file.id }); return null; }
  if (!urls.has(file.id)) urls.set(file.id, URL.createObjectURL(new Blob([f.blob], { type: safeMime(f.mime) })));
  return urls.get(file.id);
}
async function sendFile(sid, peerId, user, id) {
  const referenced = [...R.values()].some((x) => spacesWith(sid, user).includes(x.s) && !x.del && x.d.file?.id === id);
  const r = rooms.get(sid);
  if (!referenced || r.sent.get(peerId)?.has(id)) return;
  const f = await vault.getFile(id);
  if (!f) return;
  r.sent.set(peerId, (r.sent.get(peerId) || new Set()).add(id));
  await r.file.send(await f.blob.arrayBuffer(), { target: peerId, metadata: { id, name: f.name, mime: f.mime } });
  r.sent.get(peerId)?.delete(id);
}
export async function sendMessage(s, c, text, { reply, file, sticker, poll } = {}) {
  let meta;
  if (file) {
    if (file.size > MAXFILE) return toast.error('Files up to 25 MB');
    const id = await vault.sha(await file.arrayBuffer());
    meta = { id, name: (file.name || 'pasted.png').slice(0, 120), mime: file.type || 'application/octet-stream', size: file.size };
    await vault.putFile({ ...meta, blob: file });
  }
  await put(s, 'msg', { c, t: Date.now(), text, ...(reply && { reply }), ...(meta && { file: meta }), ...(sticker && { sticker }), ...(poll && { poll }) }, `m.${S.me}.${vault.uid()}`);
}

/* ---- voice and video (mesh: everyone in the channel sends to everyone else) ---- */
const sentStreams = new Map(); // peerId -> Map(stream -> kind)
function syncMedia() {
  const v = S.voice;
  for (const [sid, r] of rooms) {
    for (const p of r.peers.values()) for (const peerId of p.peerIds) {
      const here = v && v.s === sid && p.voice?.c === v.c;
      const want = new Set(here ? [[v.micStream, 'mic'], [v.camStream, 'cam'], [v.screenStream, 'screen']].filter(([x]) => x) : []);
      const have = sentStreams.get(peerId) || new Map();
      for (const [stream] of [...have]) if (![...want].some(([x]) => x === stream)) { r.room.removeStream(stream, { target: peerId }); have.delete(stream); }
      for (const [stream, kind] of want) if (!have.has(stream)) { have.set(stream, kind); r.room.addStream(stream, { target: peerId, metadata: { kind } }); }
      sentStreams.set(peerId, have);
      if (!here) remote.delete(peerId);
    }
  }
}
const publishVoice = () => { for (const r of rooms.values()) r.msg.send(voiceState()); syncMedia(); bump(); };
export const audioOptions = () => ({ echoCancellation: pref('echo'), noiseSuppression: pref('noise'), autoGainControl: pref('gain'), ...(S.devices.mic && { deviceId: { ideal: S.devices.mic } }) });
export async function joinVoice(s, c) {
  if (S.voice?.s === s && S.voice.c === c) return;
  const limit = get(s, c)?.d.limit;
  if (limit > 0 && rank(s, S.me) < 1 && voiceMembers(s, c).length >= limit) return toast.error('That voice channel is full');
  leaveVoice();
  let micStream = null;
  try { micStream = await navigator.mediaDevices.getUserMedia({ audio: audioOptions() }); }
  catch { toast('No microphone access: you joined as a listener'); }
  micStream?.getAudioTracks().forEach((t) => (t.enabled = S.pre.mic && !S.pre.deaf));
  S.voice = { s, c, micStream, mic: !!micStream && S.pre.mic, deaf: S.pre.deaf, hand: false, camStream: null, screenStream: null };
  publishVoice(); pref('soundVoice') && blip(520);
  if (pref('entrance')) setTimeout(() => fireSound(pref('entrance')), 600);
}
export function leaveVoice() {
  const v = S.voice;
  if (!v) return;
  S.voice = null; publishVoice();
  for (const x of [v.micStream, v.camStream, v.screenStream]) x?.getTracks().forEach((t) => t.stop());
  remote.clear();
}
export function toggleVoice(key) {
  const v = S.voice;
  if (!v) {
    if (key === 'mic' || key === 'deaf') set({ pre: { ...S.pre, [key]: !S.pre[key] } });
    return;
  }
  v[key] = !v[key];
  if (key === 'mic' && v.mic) v.deaf = false;
  v.micStream?.getAudioTracks().forEach((t) => (t.enabled = v.mic && !v.deaf));
  if (key !== 'hand') { S.pre = { mic: v.mic, deaf: v.deaf }; pref('soundVoice') && blip((key === 'mic' ? v.mic : !v.deaf) ? 600 : 300); }
  publishVoice();
}
export async function toggleCamera() {
  const v = S.voice;
  if (!v) return;
  if (v.camStream) { v.camStream.getVideoTracks().forEach((t) => t.stop()); v.camStream = null; return publishVoice(); }
  try {
    const cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, ...(S.devices.cam && { deviceId: { ideal: S.devices.cam } }) } });
    v.camStream = cam;
    publishVoice();
  } catch { toast.error('Camera not available'); }
}
export async function toggleScreen() {
  const v = S.voice;
  if (!v) return;
  const stop = () => { v.screenStream?.getTracks().forEach((t) => t.stop()); v.screenStream = null; publishVoice(); };
  if (v.screenStream) return stop();
  try {
    v.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    v.screenStream.getVideoTracks()[0].onended = stop; publishVoice();
  } catch { toast('Screen share was cancelled or is not supported'); }
}
export function voiceMembers(s, c) {
  const out = [];
  if (S.voice?.s === s && S.voice.c === c) out.push({ user: S.me, ...voiceState().v });
  for (const [user, p] of rooms.get(s)?.peers || []) if (p.voice?.c === c) out.push({ user, ...p.voice, streams: [...p.peerIds].map((id) => remote.get(id)).find(Boolean) });
  return out;
}
export const remoteAudio = () => (S.voice ? [...remote.entries()].flatMap(([id, e]) => ['mic', 'screen'].filter((k) => !isBlocked(e.user) && e[k]?.getAudioTracks().length).map((k) => ({ key: id + k, stream: e[k], volume: (pref('outputVolume') / 100) * ((S.volumes[e.user] ?? 100) / 100) }))) : []);
export async function setDevices(patch) { S.devices = { ...S.devices, ...patch }; await vault.metaSet('devices', S.devices); bump(); }
