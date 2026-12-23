/* The decentralised core: one peer-to-peer mesh per server, gossip sync of signed records, voice and files. */
import { joinRoom, type MessageAction, type Room, type UserIdentity } from 'trystero';
import type { AnyRec, DataMap, ExpressionType, FileMeta, MemberData, Permission, Poll, Presence, Profile, Rec, RecType, Server, ServerData, UnsignedRec, VoiceState } from './types';
import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import * as vault from './vault';
import { BUILTIN, playBuiltin } from './sounds';
import { signRecord, authentic, shaped, allowed, dmAllowed, wellFormed, ORDER, type Context } from './records';
type TurnServer = { urls: string; username?: string; credential?: string };

const APP_ID = 'commons-p2p-v1';
const MAXFILE = 25 * 1024 * 1024;
type FlagPref = 'compact' | 'media' | 'reactions' | 'spoilers' | 'emoticons' | 'sendButton' | 'desktop' | 'soundMessage' | 'soundVoice' | 'mute' | 'badge' | 'friendsOnly' | 'streamer' | 'echo' | 'noise' | 'gain' | 'serverThemes';
export type Prefs = Record<FlagPref, boolean> & { theme: string; accent: string; outputVolume: number; boardVolume: number; entrance: string; mutedServers: string[]; mutedChannels: string[] };
export type Devices = Partial<Record<'mic' | 'spk' | 'cam', string>>;
export interface Voice { s: string; c: string; micStream: MediaStream | null; mic: boolean; deaf: boolean; hand: boolean; camStream: MediaStream | null; screenStream: MediaStream | null }
export interface SavedRef { s: string; id: string }
export interface Reminder { at: number; text: string }
interface LocalState { saved: SavedRef[]; notes: Record<string, string>; accepted: Record<string, string>; reminders: Reminder[] }
export interface State extends LocalState {
  me: string; account: string; profile: Profile; servers: Server[]; view: { s: string; c: string }; voice: Voice | null;
  typing: Record<string, Record<string, number>>; read: Record<string, number>; filesRev: number; devices: Devices;
  pre: { mic: boolean; deaf: boolean }; prefs: Partial<Prefs>; blocked: string[]; verified: Record<string, boolean>; volumes: Record<string, number>; localMute: Record<string, boolean>; hiddenVideo: Record<string, boolean>;
}
export const S: State = { me: '', account: '', profile: {}, servers: [], view: { s: '', c: '' }, voice: null, typing: {}, read: {}, filesRev: 0, devices: {}, pre: { mic: true, deaf: false }, prefs: {}, blocked: [], verified: {}, volumes: {}, localMute: {}, hiddenVideo: {}, saved: [], notes: {}, accepted: {}, reminders: [] };
const DEFAULTS: Prefs = { theme: 'graphite', accent: 'marigold', compact: false, media: true, reactions: true, spoilers: false, emoticons: true, sendButton: true, desktop: true, soundMessage: true, soundVoice: true, mute: false, badge: true, friendsOnly: false, streamer: false, echo: true, noise: true, gain: true, outputVolume: 100, mutedServers: [], mutedChannels: [], boardVolume: 60, entrance: '', serverThemes: true };

/* what devices say to each other; everything arriving is treated as untrusted */
type Have = [space: string, id: string, updated: number];
type Message =
  | { t: 'hello'; status: Presence } | { t: 'have'; items: Have[] } | { t: 'batch'; recs: AnyRec[] } | { t: 'rec'; rec: AnyRec }
  | { t: 'typing'; s: string; c: string } | { t: 'voice'; v: VoiceState | null } | { t: 'sound'; c: string; id: string }
  | { t: 'move'; c: string | null } | { t: 'hush' } | { t: 'want'; id: string };
interface Peer { peerIds: Set<string>; voice?: VoiceState | null; status?: Presence; lastSound?: number }
interface Mesh { room: Room; msg: MessageAction; file: MessageAction<ArrayBuffer>; peers: Map<string, Peer>; sent: Map<string, Set<string>> }
type StreamKind = 'mic' | 'cam' | 'screen';
type Remote = { user: string } & Partial<Record<StreamKind, MediaStream>>;

const R = new Map<string, AnyRec>(); // "space|id" -> record
const rooms = new Map<string, Mesh>(); // server id -> mesh
const remote = new Map<string, Remote>(); // peerId -> their streams
let identity: UserIdentity, queue: Promise<unknown> = Promise.resolve();
// optional fields are dropped by JSON, so these are safe to send as they are
const send = (r: Mesh, data: Message, target?: string | string[]) => r.msg.send(data as unknown as Parameters<MessageAction['send']>[0], target ? { target } : undefined);

/* ---- react binding ---- */
let version = 0, pending = false;
const listeners = new Set<() => void>();
export function bump() {
  if (pending) return;
  pending = true;
  setTimeout(() => { pending = false; version++; listeners.forEach((f) => f()); }, 25);
}
export const useStore = () => useSyncExternalStore((f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version);
export const set = (patch: Partial<State>) => { Object.assign(S, patch); bump(); };

/* ---- queries ---- */
export const isDM = (s: string) => s.startsWith('dm:');
export const dmId = (other: string) => 'dm:' + [S.me, other].sort().join(':');
export const dmPeer = (s: string) => s.split(':').slice(1).find((u) => u !== S.me) ?? '';
// asking for a type means an id that points at something else is never mistaken for it
export function get<T extends RecType>(s: string, type: T, id: string): Rec<T> | null {
  const r = R.get(s + '|' + id);
  return r && !r.del && r.type === type ? (r as unknown as Rec<T>) : null;
}
const when = (r: AnyRec) => ('t' in r.d ? r.d.t ?? 0 : 0);
const records = <T extends RecType>(type: T) => [...R.values()].filter((r) => r.type === type) as unknown as Rec<T>[];
export const list = <T extends RecType>(s: string, type: T) => ([...R.values()].filter((r) => r.s === s && r.type === type && !r.del).sort((a, b) => when(a) - when(b))) as unknown as Rec<T>[];
export const serverOf = (s: string) => S.servers.find((x) => x.s === s);
export function rank(s: string, user: string) {
  if (serverOf(s)?.o === user) return 3;
  const role = get(s, 'role', 'role.' + user)?.d.role;
  return role === 'admin' ? 2 : role === 'mod' ? 1 : 0;
}
const banned = (s: string, user: string) => !!get(s, 'ban', 'ban.' + user);
export function person(user: string, s?: string): MemberData {
  if (user === S.me) return { ...S.profile, name: (s && serverOf(s)?.nick) || S.profile.name || S.account };
  const spaces = s && !isDM(s) ? [s] : S.servers.map((x) => x.s);
  for (const sp of spaces) { const m = get(sp, 'member', 'member.' + user); if (m) return m.d; }
  return { name: user.slice(0, 6) };
}
export const members = (s: string) => list(s, 'member').map((r) => r.by).filter((u) => !banned(s, u));
export const presence = (user: string, s?: string): Presence => {
  if (user === S.me) return S.profile.presence || 'online';
  for (const [sid, r] of rooms) {
    const peer = (!s || isDM(s) || sid === s) && r.peers.get(user);
    if (peer) return peer.status || 'online';
  }
  return 'offline';
};
export const onlineCount = (s: string) => rooms.get(s)?.peers.size || 0;
export const dms = () => [...new Set(records('msg').filter((r) => isDM(r.s) && !r.del).map((r) => r.s).concat(isDM(S.view.s) ? [S.view.s] : []))].filter((s) => s.split(':').includes(S.me));
export const unread = (s: string, c: string) => list(s, 'msg').filter((m) => (isDM(s) || m.d.c === c) && m.by !== S.me && m.d.t > (S.read[s + '|' + c] || 0));
export const mentions = (m: Rec<'msg'>) => !!m.d.text && m.d.text.toLowerCase().includes('@' + (S.profile.name || S.account).toLowerCase());
export function markRead(s: string, c: string) {
  const last = Math.max(0, ...unread(s, c).map((m) => m.d.t));
  if (!last || document.hidden) return;
  S.read = { ...S.read, [s + '|' + c]: last };
  vault.metaSet('read', S.read); bump();
}

/* ---- preferences, safety and friends ---- */
export const pref = <K extends keyof Prefs>(k: K): Prefs[K] => S.prefs[k] ?? DEFAULTS[k];
function applyTheme() {
  const root = document.documentElement;
  const theme = pref('theme') === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'graphite') : pref('theme');
  root.dataset.theme = theme; root.dataset.accent = pref('accent');
  root.classList.toggle('dark', theme !== 'light');
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme);
export function setPrefs(patch: Partial<Prefs>) { S.prefs = { ...S.prefs, ...patch }; applyTheme(); bump(); return vault.metaSet('prefs', S.prefs); }
export const isBlocked = (user: string) => S.blocked.includes(user);
export function toggleBlock(user: string) { S.blocked = isBlocked(user) ? S.blocked.filter((u) => u !== user) : [...S.blocked, user]; bump(); return vault.metaSet('blocked', S.blocked); }
export function toggleVerified(user: string) { S.verified = { ...S.verified, [user]: !S.verified[user] }; bump(); return vault.metaSet('verified', S.verified); }
export async function safetyCode(other: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('commons-safety:' + [S.me, other].sort().join(':'))));
  return Array.from({ length: 6 }, (_, i) => String((new DataView(bytes.buffer).getUint32(i * 4) >>> 8) % 100000).padStart(5, '0')).join(' ');
}
export const everyone = () => [...new Set(S.servers.flatMap((x) => members(x.s)))].filter((u) => u !== S.me);
export function friendState(user: string): 'friend' | 'incoming' | 'outgoing' | 'none' {
  const mine = R.get(dmId(user) + '|f.' + S.me), theirs = R.get(dmId(user) + '|f.' + user);
  const on = (r?: AnyRec) => !!r && !r.del, newerNo = (no?: AnyRec, yes?: AnyRec) => !!no?.del && !!yes && no.u > yes.u;
  if (on(mine) && on(theirs)) return 'friend';
  if (on(theirs) && !newerNo(mine, theirs)) return 'incoming';
  if (on(mine) && !newerNo(theirs, mine)) return 'outgoing';
  return 'none';
}
export const setFriend = (user: string, yes: boolean) => put(dmId(user), 'friend', { t: Date.now() }, 'f.' + S.me, !yes);
export const friendsAndRequests = () => everyone().concat(records('friend').map((r) => r.by)).filter((u, i, a) => u !== S.me && a.indexOf(u) === i && !isBlocked(u)).map((user) => ({ user, state: friendState(user) })).filter((x) => x.state !== 'none');
export const activeVoice = () => S.servers.flatMap((x) => list(x.s, 'channel').filter((c) => c.d.kind === 'voice').flatMap((c) => voiceMembers(x.s, c.id).filter((p) => p.user !== S.me).map((p) => ({ user: p.user, s: x.s, c: c.id }))));
export const pings = () => (S.account ? [...S.servers.map((x) => x.s), ...dms()].reduce((n, s) => n + (isDM(s) ? unread(s, 'dm').length : pref('mutedServers').includes(s) ? 0 : list(s, 'channel').reduce((m, c) => m + unread(s, c.id).filter(mentions).length, 0)), 0) : 0);
export function markServerRead(s: string) { const read = { ...S.read }; for (const c of list(s, 'channel')) read[s + '|' + c.id] = Date.now(); S.read = read; vault.metaSet('read', read); bump(); }

/* ---- server customisation ---- */
export const cfg = (s: string): ServerData => get(s, 'server', 'meta')?.d || {};
export const hexColor = (c: string | undefined) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
export const can = (s: string, what: Permission) => rank(s, S.me) >= 1 || (what === 'files' || what === 'sounds' ? cfg(s).perms?.[what] !== false : !!cfg(s).perms?.[what]);
export const saveServer = (s: string, patch: Partial<ServerData>) => put(s, 'server', { ...cfg(s), name: cfg(s).name || serverOf(s)?.n, ...patch }, 'meta');
export const customRoles = (s: string) => list(s, 'crole');
export const rolesOf = (s: string, user: string) => (get(s, 'role', 'role.' + user)?.d.tags || []).map((id) => get(s, 'crole', id)).filter((r) => r !== null);
export const nameColor = (s: string, user: string) => hexColor(rolesOf(s, user)[0]?.d.color);
export const setRole = (s: string, user: string, patch: Partial<DataMap['role']>) => put(s, 'role', { role: 'member', tags: [], ...get(s, 'role', 'role.' + user)?.d, ...patch, user }, 'role.' + user);
export const expressions = (s: string, type: ExpressionType): Rec<ExpressionType>[] => (s && !isDM(s) ? list(s, type) : []);
export const findEmoji = (s: string, name: string) => expressions(s, 'emoji').find((e) => e.d.name === name);
export const automodded = (s: string, m: Rec<'msg'>) => {
  if (isDM(s) || rank(s, m.by) > 0) return false;
  const { words = [], maxMentions = 0 } = cfg(s), text = (m.d.text || '').toLowerCase();
  return words.some((w) => w && text.includes(w.toLowerCase())) || (maxMentions > 0 && (text.match(/@/g) || []).length > maxMentions);
};
export async function addMedia(s: string, type: ExpressionType, name: string, blob: Blob, extra: { emoji?: string } = {}) {
  const id = await vault.sha(await blob.arrayBuffer()), meta = { id, name: name.slice(0, 40), mime: blob.type, size: blob.size };
  await vault.putFile({ ...meta, blob });
  return put(s, type, { name: name.slice(0, 32), t: Date.now(), file: meta, ...extra }, { emoji: 'e.', sticker: 'k.', sound: 'n.' }[type] + vault.uid(6));
}
export async function saveLocal<K extends keyof LocalState>(key: K, value: LocalState[K]) { Object.assign(S, { [key]: value }); bump(); await vault.metaSet(key, value); }

/* soundboard: only a sound's id travels; everyone in the voice channel plays their own copy */
export async function playSound(s: string, id: string) {
  if (Object.hasOwn(BUILTIN, id)) return playBuiltin(id, pref('mute') ? 0 : pref('boardVolume') / 100);
  const sound = get(s, 'sound', id);
  if (!sound || pref('mute')) return;
  const url = await fileURL(sound.d.file, s);
  if (!url) return;
  const a = new Audio(url);
  a.volume = pref('boardVolume') / 100;
  setTimeout(() => a.pause(), 8000);
  a.play().catch(() => {});
}
export function fireSound(id: string) {
  const v = S.voice;
  if (!v || v.deaf || !can(v.s, 'sounds')) return;
  playSound(v.s, id);
  broadcast(v.s, { t: 'sound', c: v.c, id });
}
export function moderateVoice(s: string, user: string, channel: string | null) {
  const ids = peerIdsOf(s, user), mesh = rooms.get(s);
  if (mesh && ids.length) send(mesh, { t: 'move', c: channel }, ids);
}
export function muteTheirMic(s: string, user: string) {
  const ids = peerIdsOf(s, user), mesh = rooms.get(s);
  if (mesh && ids.length) send(mesh, { t: 'hush' }, ids);
}

/* ---- writing and merging records ---- */
const context = (s: string): Context => ({ owner: serverOf(s)?.o, rank: (u) => rank(s, u), bannedAt: (u) => get(s, 'ban', 'ban.' + u)?.u, config: get(s, 'server', 'meta'), channel: (id) => get(s, 'channel', id) });
const permitted = (rec: AnyRec, old: AnyRec | undefined, author: string) => (isDM(rec.s) ? dmAllowed(rec) : allowed(rec, old && { ...old, author }, context(rec.s)));
function store(rec: AnyRec) {
  R.set(rec.s + '|' + rec.id, rec);
  vault.saveRecord(rec.s + '|' + rec.id, rec).catch(() => toast.error('Could not save: storage may be full'));
  bump();
}
// run one at a time so permission checks always see the latest roles
function serial<V>(fn: () => Promise<V>): Promise<V | undefined> {
  const next = queue.then(fn).catch((e: unknown) => { console.error(e); return undefined; });
  queue = next;
  return next;
}
export function put<T extends RecType>(s: string, type: T, d: DataMap[T], id: string, del = false) {
  return serial(async () => {
    const old = R.get(s + '|' + id);
    const author = old?.author || old?.by || S.me;
    const unsigned: UnsignedRec<T> = { s, id, type, d, del, by: S.me, u: Math.max(Date.now(), (old?.u || 0) + 1) };
    const rec = (await signRecord(unsigned, identity)) as unknown as AnyRec;
    if (!permitted(rec, old, author)) { toast.error('You don’t have permission to do that'); return; }
    if (!shaped(rec)) { toast.error('That is too large to share. Try a shorter text or a smaller picture.'); return; }
    store({ ...rec, author });
    if (rec.type === 'server') updateServer(s, { n: rec.d.name });
    broadcast(s, { t: 'rec', rec });
    if (rec.type === 'ban' && !del) cutOff(s, rec.d.user);
    return rec;
  });
}
function merge(rec: unknown) {
  return serial(async () => {
    if (!shaped(rec)) return false;
    const k = rec.s + '|' + rec.id, old = R.get(k);
    if (old && (old.u > rec.u || (old.u === rec.u && old.by >= rec.by))) return false;
    if (!(await authentic(rec))) return false;
    const author = old?.author || old?.by || rec.by;
    if ((isDM(rec.s) && !rec.s.split(':').includes(S.me)) || !permitted(rec, old, author)) return false;
    store({ ...rec, author });
    if (rec.type === 'sound' && !rec.del) fileURL(rec.d.file, rec.s); // fetch now so it plays on the first press
    if (rec.type === 'server' && !rec.del) updateServer(rec.s, { n: rec.d.name });
    if (rec.type === 'ban' && !rec.del) {
      cutOff(rec.s, rec.d.user);
      if (rec.d.user === S.me) { toast.error(`You were removed from ${serverOf(rec.s)?.n}`); setTimeout(() => leaveServer(rec.s), 0); }
    }
    return !old;
  });
}
// stop sending anything, including live audio and video, to a banned account
function cutOff(s: string, user: string) {
  const r = rooms.get(s), p = r?.peers.get(user);
  if (!r || !p) return;
  for (const id of p.peerIds) {
    for (const stream of sentStreams.get(id)?.keys() || []) r.room.removeStream(stream, { target: id });
    sentStreams.delete(id); remote.delete(id); r.sent.delete(id);
  }
  r.peers.delete(user);
}
const wire = (rec: AnyRec): AnyRec => { const copy = { ...rec }; delete copy.author; return copy; };
// only the fields we expect, so a peer can't overwrite who they are
function cleanVoice(v: unknown, s: string): VoiceState | null {
  const x = v as Partial<VoiceState> | null | undefined;
  return x && x.s === s && typeof x.c === 'string' ? { s, c: x.c, mic: !!x.mic, cam: !!x.cam, screen: !!x.screen, deaf: !!x.deaf, hand: !!x.hand } : null;
}

/* ---- networking ---- */
const peerIdsOf = (s: string, user: string) => [...(rooms.get(s)?.peers.get(user)?.peerIds || [])];
function broadcast(s: string, data: Message) {
  if (isDM(s)) { const other = dmPeer(s); for (const [sid, r] of rooms) { const ids = peerIdsOf(sid, other); if (ids.length) { send(r, data, ids); return; } } return; }
  const r = rooms.get(s);
  if (!r) return;
  const ids = [...r.peers.values()].flatMap((p) => [...p.peerIds]);
  if (ids.length) send(r, data, ids);
}
const spacesWith = (sid: string, user: string) => [sid, dmId(user)];
const haveList = (sid: string, user: string): Have[] => [...R.values()].filter((r) => spacesWith(sid, user).includes(r.s)).map((r) => [r.s, r.id, r.u]);
const myStatus = (): Presence => (S.profile.presence === 'invisible' ? 'offline' : S.profile.presence || 'online');
const hello = (): Message => ({ t: 'hello', status: myStatus() });
const myVoice = (): VoiceState | null => S.voice && { s: S.voice.s, c: S.voice.c, mic: S.voice.mic && !S.voice.deaf, cam: !!S.voice.camStream, screen: !!S.voice.screenStream, deaf: S.voice.deaf, hand: S.voice.hand };
const voiceState = (): Message => ({ t: 'voice', v: myVoice() });

// anything a peer sends may be missing or the wrong type
type Incoming = Partial<Record<'t' | 'status' | 'items' | 'recs' | 'rec' | 's' | 'c' | 'v' | 'id', unknown>>;
async function receive(s: string, r: Mesh, data: Incoming, peerId: string, userId: string) {
  const p = r.peers.get(userId), shared = spacesWith(s, userId);
  if (data.t === 'hello' && p) {
    p.status = (['online', 'idle', 'dnd', 'offline'] as const).find((x) => x === data.status) ?? 'online'; bump();
  } else if (data.t === 'have') {
    const items = Array.isArray(data.items) ? (data.items as unknown[]) : [];
    const theirs = new Map(items.filter(Array.isArray).map((x: unknown[]) => [`${String(x[0])}|${String(x[1])}`, Number(x[2])]));
    const missing = [...R.values()].filter((x) => shared.includes(x.s) && !((theirs.get(x.s + '|' + x.id) ?? -1) >= x.u)).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));
    for (let i = 0; i < missing.length; i += 50) await send(r, { t: 'batch', recs: missing.slice(i, i + 50).map(wire) }, peerId);
  } else if (data.t === 'batch' || data.t === 'rec') {
    const incoming = Array.isArray(data.recs) ? (data.recs as unknown[]) : [data.rec];
    for (const rec of incoming) {
      if (!shaped(rec) || !shared.includes(rec.s)) continue; // a peer may only write to spaces we share
      if (isDM(rec.s) && rec.by !== S.me && (isBlocked(userId) || (pref('friendsOnly') && rec.type !== 'friend' && friendState(userId) !== 'friend'))) continue;
      if ((await merge(rec)) && data.t === 'rec' && rec.type === 'msg') notify(rec);
    }
  } else if (data.t === 'typing' && !isBlocked(userId) && typeof data.s === 'string' && typeof data.c === 'string' && shared.includes(data.s)) {
    const key = data.s + '|' + data.c;
    S.typing[key] = { ...S.typing[key], [userId]: Date.now() }; bump(); setTimeout(bump, 3200);
  } else if (data.t === 'voice' && p) {
    const before = p.voice;
    p.voice = cleanVoice(data.v, s);
    if (S.voice?.s === s && p.voice?.c === S.voice.c && before?.c !== S.voice.c && pref('soundVoice')) blip(660);
    syncMedia(); bump();
  } else if (data.t === 'sound' && p && S.voice?.s === s && p.voice?.c === S.voice.c && data.c === S.voice.c) {
    const now = Date.now();
    if (!isBlocked(userId) && !S.voice.deaf && (rank(s, userId) >= 1 || cfg(s).perms?.sounds !== false) && now - (p.lastSound || 0) > 900) { p.lastSound = now; playSound(s, String(data.id)); }
  } else if (data.t === 'move' && S.voice?.s === s && rank(s, userId) >= 1 && rank(s, userId) > rank(s, S.me)) {
    if (typeof data.c === 'string' && get(s, 'channel', data.c)?.d.kind === 'voice') { joinVoice(s, data.c); toast('A moderator moved you'); } else { leaveVoice(); toast('A moderator disconnected you from voice'); }
  } else if (data.t === 'hush' && S.voice?.s === s && S.voice.mic && rank(s, userId) >= 1 && rank(s, userId) > rank(s, S.me)) {
    toggleVoice('mic'); toast('A moderator turned off your mic');
  } else if (data.t === 'want') await sendFile(s, peerId, userId, String(data.id));
}

async function join(server: Server) {
  const { s, k } = server;
  if (rooms.has(s)) return;
  const turn = await vault.metaGet<TurnServer>('turn');
  const relays = window.COMMONS_RELAYS;
  const room = joinRoom({ appId: APP_ID, password: k, identity, ...(relays && { relayConfig: { urls: relays } }), ...(turn?.urls && { turnConfig: [turn] }) }, s);
  const r: Mesh = { room, msg: room.makeAction('m'), file: room.makeAction<ArrayBuffer>('f'), peers: new Map(), sent: new Map() };
  rooms.set(s, r);
  room.onPeerJoin(({ peerId, userId = '' }) => {
    if (!userId || banned(s, userId) || userId === S.me) return;
    const p = r.peers.get(userId) || { peerIds: new Set<string>() };
    p.peerIds.add(peerId); r.peers.set(userId, p);
    send(r, hello(), peerId);
    send(r, { t: 'have', items: haveList(s, userId) }, peerId);
    send(r, voiceState(), peerId);
    bump();
  });
  room.onPeerLeave(({ peerId, userId = '' }) => {
    const p = r.peers.get(userId);
    p?.peerIds.delete(peerId);
    if (p && !p.peerIds.size) r.peers.delete(userId);
    remote.delete(peerId); r.sent.delete(peerId); sentStreams.delete(peerId); bump();
  });
  room.onPeerStream((stream, { peerId, userId = '', metadata }) => {
    if (!userId || banned(s, userId)) return;
    const entry: Remote = remote.get(peerId) || { user: userId };
    const kind = (metadata as { kind?: unknown } | undefined)?.kind;
    entry[kind === 'mic' || kind === 'screen' ? kind : 'cam'] = stream;
    remote.set(peerId, entry); bump();
  });
  r.msg.onMessage(async (data, { peerId, userId = '' }) => {
    if (userId && !banned(s, userId) && data && typeof data === 'object') await receive(s, r, data as Incoming, peerId, userId);
  });
  r.file.onMessage(async (buf, { userId = '', metadata }) => {
    const { id, name, mime } = (metadata ?? {}) as Partial<Record<'id' | 'name' | 'mime', unknown>>;
    if (banned(s, userId) || typeof id !== 'string' || !wanted.has(id) || buf.byteLength > MAXFILE || (await vault.sha(buf)) !== id) return;
    await vault.putFile({ id, name: String(name).slice(0, 120), mime: String(mime), blob: new Blob([buf]) });
    wanted.delete(id); set({ filesRev: S.filesRev + 1 });
  });
}
function notify(m: Rec<'msg'>) {
  if (m.by === S.me || Date.now() - m.d.t > 60000 || S.profile.presence === 'dnd' || pref('streamer') || isBlocked(m.by) || pref('mutedServers').includes(m.s)) return;
  const here = S.view.s === m.s && (isDM(m.s) || S.view.c === m.d.c) && !document.hidden;
  if (here || !(isDM(m.s) || mentions(m))) return;
  const title = `${person(m.by, m.s).name}: ${(m.d.text || m.d.file?.name || '').slice(0, 80)}`;
  toast(title); if (pref('soundMessage')) blip(880);
  if (pref('desktop') && document.hidden && window.Notification?.permission === 'granted') { try { new Notification('Dua', { body: title }); } catch { /* unsupported */ } }
}
let actx: AudioContext | undefined;
export function blip(f: number) {
  if (pref('mute') || pref('streamer')) return;
  actx ||= new AudioContext(); actx.resume();
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.frequency.value = f; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.21);
}
export function typing(s: string, c: string) { broadcast(s, { t: 'typing', s, c }); }
export const typers = (s: string, c: string) => Object.entries(S.typing[s + '|' + c] || {}).filter(([u, at]) => u !== S.me && Date.now() - at < 3000).map(([u]) => person(u, s).name);

/* ---- servers ---- */
const saveServers = () => vault.metaSet('servers', S.servers);
function updateServer(s: string, patch: { n?: string }) {
  const x = serverOf(s), name = patch.n;
  if (x && name && x.n !== name) { S.servers = S.servers.map((y) => (y.s === s ? { ...y, n: name } : y)); saveServers(); bump(); }
}
const memberData = (s: string): MemberData => ({ joined: get(s, 'member', 'member.' + S.me)?.d.joined || Date.now(), name: serverOf(s)?.nick || S.profile.name || S.account, about: S.profile.about || '', avatar: S.profile.avatar || '', pronouns: S.profile.pronouns || '', note: S.profile.note || '', banner: S.profile.banner || '' });
export async function createServer(name: string, template?: string) {
  const server = { s: vault.uid(12), k: vault.uid(24), o: S.me, n: name };
  S.servers = [...S.servers, server]; await saveServers(); await join(server);
  const look: ServerData = template ? cfg(template) : {};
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
const toUrlSafe = (s: string) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function inviteCode(s: string) {
  const { k, o, n } = serverOf(s) ?? {};
  return toUrlSafe(vault.b64(new TextEncoder().encode(JSON.stringify({ s, k, o, n }))));
}
export const inviteLink = (s: string) => `${location.origin}${location.pathname}#invite=${inviteCode(s)}`;
function parseInvite(text: string): Server | null {
  try {
    const code = (text.trim().split('#invite=').pop() ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const d = JSON.parse(new TextDecoder().decode(vault.unb64(code))) as Record<string, unknown>;
    const { s, k, o, n } = d;
    const ok = typeof s === 'string' && /^[0-9a-f]{24}$/.test(s) && typeof k === 'string' && /^[0-9a-f]{48}$/.test(k) && typeof o === 'string' && /^[0-9A-Za-z]{22}$/.test(o);
    return ok ? { s, k, o, n: typeof n === 'string' ? n.slice(0, 40) : 'Server' } : null;
  } catch { return null; }
}
export async function joinServer(text: string) {
  const server = parseInvite(text);
  if (!server) throw new Error('That invite is not valid');
  if (!serverOf(server.s)) {
    S.servers = [...S.servers, server]; await saveServers(); await join(server);
    await put(server.s, 'member', memberData(server.s), 'member.' + S.me);
  }
  open(server.s, 'c.general');
}
export async function leaveServer(s: string) {
  if (S.voice?.s === s) leaveVoice();
  const r = rooms.get(s);
  rooms.delete(s); await r?.room.leave();
  S.servers = S.servers.filter((x) => x.s !== s); await saveServers();
  for (const [k, x] of R) if (x.s === s) { R.delete(k); vault.deleteRecord(k); }
  open(S.servers[0]?.s || '', 'c.general');
}
export const open = (s: string, c = '') => set({ view: { s, c } });

export async function saveNick(s: string, nick: string) {
  S.servers = S.servers.map((x) => (x.s === s ? { ...x, nick } : x)); await saveServers();
  await put(s, 'member', memberData(s), 'member.' + S.me);
}
export async function saveProfile(patch: Partial<Profile>) {
  S.profile = { ...S.profile, ...patch }; await vault.metaSet('profile', S.profile);
  for (const x of S.servers) await put(x.s, 'member', memberData(x.s), 'member.' + S.me);
  for (const r of rooms.values()) send(r, hello());
  bump();
}
export async function start(id: UserIdentity, account: string) {
  identity = id;
  const load = async <V>(key: string, fallback: V) => (await vault.metaGet<V>(key)) ?? fallback;
  Object.assign(S, {
    me: id.userId, account,
    profile: await load<Profile>('profile', { name: account }), servers: await load<Server[]>('servers', []), read: await load('read', {}),
    devices: await load<Devices>('devices', {}), prefs: await load<Partial<Prefs>>('prefs', {}), blocked: await load<string[]>('blocked', []),
    verified: await load('verified', {}), saved: await load<SavedRef[]>('saved', []), notes: await load('notes', {}), accepted: await load('accepted', {}), reminders: await load<Reminder[]>('reminders', []),
  });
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
const wanted = new Set<string>(), urls = new Map<string, string>();
export const safeMime = (m: string | undefined) => (m && /^(image\/(png|jpe?g|gif|webp|avif)|video\/(mp4|webm|ogg)|audio\/)/.test(m) ? m : 'application/octet-stream');
export async function fileURL(file: FileMeta, s: string) {
  const known = urls.get(file.id);
  if (known) return known;
  const f = await vault.getFile(file.id);
  if (!f) { wanted.add(file.id); broadcast(s, { t: 'want', id: file.id }); return null; }
  const url = urls.get(file.id) ?? URL.createObjectURL(new Blob([f.blob], { type: safeMime(f.mime) }));
  urls.set(file.id, url);
  return url;
}
const fileOf = (r: AnyRec) => ('file' in r.d ? r.d.file : undefined);
async function sendFile(sid: string, peerId: string, user: string, id: string) {
  const referenced = [...R.values()].some((x) => spacesWith(sid, user).includes(x.s) && !x.del && fileOf(x)?.id === id);
  const r = rooms.get(sid);
  if (!referenced || !r || r.sent.get(peerId)?.has(id)) return;
  const f = await vault.getFile(id);
  if (!f) return;
  r.sent.set(peerId, (r.sent.get(peerId) || new Set<string>()).add(id));
  await r.file.send(await f.blob.arrayBuffer(), { target: peerId, metadata: { id, name: f.name, mime: f.mime } });
  r.sent.get(peerId)?.delete(id);
}
export async function sendMessage(s: string, c: string, text: string, { reply, file, sticker, poll }: { reply?: string | null; file?: File; sticker?: string; poll?: Poll } = {}) {
  let meta: FileMeta | undefined;
  if (file) {
    if (file.size > MAXFILE) { toast.error('Files up to 25 MB'); return; }
    const id = await vault.sha(await file.arrayBuffer());
    meta = { id, name: (file.name || 'pasted.png').slice(0, 120), mime: file.type || 'application/octet-stream', size: file.size };
    await vault.putFile({ ...meta, blob: file });
  }
  await put(s, 'msg', { c, t: Date.now(), text, ...(reply && { reply }), ...(meta && { file: meta }), ...(sticker && { sticker }), ...(poll && { poll }) }, `m.${S.me}.${vault.uid()}`);
}

/* ---- voice and video (mesh: everyone in the channel sends to everyone else) ---- */
const sentStreams = new Map<string, Map<MediaStream, StreamKind>>(); // peerId -> what we are sending them
function syncMedia() {
  const v = S.voice;
  for (const [sid, r] of rooms) {
    for (const p of r.peers.values()) for (const peerId of p.peerIds) {
      const here = v && v.s === sid && p.voice?.c === v.c;
      const want = new Map<MediaStream, StreamKind>();
      if (here) for (const [stream, kind] of [[v.micStream, 'mic'], [v.camStream, 'cam'], [v.screenStream, 'screen']] as const) if (stream) want.set(stream, kind);
      const have = sentStreams.get(peerId) || new Map<MediaStream, StreamKind>();
      for (const stream of [...have.keys()]) if (!want.has(stream)) { r.room.removeStream(stream, { target: peerId }); have.delete(stream); }
      for (const [stream, kind] of want) if (!have.has(stream)) { have.set(stream, kind); r.room.addStream(stream, { target: peerId, metadata: { kind } }); }
      sentStreams.set(peerId, have);
      if (!here) remote.delete(peerId);
    }
  }
}
const publishVoice = () => { for (const r of rooms.values()) send(r, voiceState()); syncMedia(); bump(); };
export const audioOptions = (): MediaTrackConstraints => ({ echoCancellation: pref('echo'), noiseSuppression: pref('noise'), autoGainControl: pref('gain'), ...(S.devices.mic && { deviceId: { ideal: S.devices.mic } }) });
export async function joinVoice(s: string, c: string) {
  if (S.voice?.s === s && S.voice.c === c) return;
  const limit = get(s, 'channel', c)?.d.limit ?? 0;
  if (limit > 0 && rank(s, S.me) < 1 && voiceMembers(s, c).length >= limit) { toast.error('That voice channel is full'); return; }
  leaveVoice();
  let micStream: MediaStream | null = null;
  try { micStream = await navigator.mediaDevices.getUserMedia({ audio: audioOptions() }); }
  catch { toast('No microphone access: you joined as a listener'); }
  micStream?.getAudioTracks().forEach((t) => (t.enabled = S.pre.mic && !S.pre.deaf));
  S.voice = { s, c, micStream, mic: !!micStream && S.pre.mic, deaf: S.pre.deaf, hand: false, camStream: null, screenStream: null };
  publishVoice();
  if (pref('soundVoice')) blip(520);
  if (pref('entrance')) setTimeout(() => fireSound(pref('entrance')), 600);
}
export function leaveVoice() {
  const v = S.voice;
  if (!v) return;
  S.voice = null; publishVoice();
  for (const x of [v.micStream, v.camStream, v.screenStream]) x?.getTracks().forEach((t) => t.stop());
  remote.clear();
}
export function toggleVoice(key: 'mic' | 'deaf' | 'hand') {
  const v = S.voice;
  if (!v) {
    if (key !== 'hand') set({ pre: { ...S.pre, [key]: !S.pre[key] } });
    return;
  }
  v[key] = !v[key];
  if (key === 'mic' && v.mic) v.deaf = false;
  v.micStream?.getAudioTracks().forEach((t) => (t.enabled = v.mic && !v.deaf));
  if (key !== 'hand') { S.pre = { mic: v.mic, deaf: v.deaf }; if (pref('soundVoice')) blip((key === 'mic' ? v.mic : !v.deaf) ? 600 : 300); }
  publishVoice();
}
export async function toggleCamera() {
  const v = S.voice;
  if (!v) return;
  if (v.camStream) { v.camStream.getVideoTracks().forEach((t) => t.stop()); v.camStream = null; publishVoice(); return; }
  try {
    v.camStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, ...(S.devices.cam && { deviceId: { ideal: S.devices.cam } }) } });
    publishVoice();
  } catch { toast.error('Camera not available'); }
}
export async function toggleScreen() {
  const v = S.voice;
  if (!v) return;
  const stop = () => { v.screenStream?.getTracks().forEach((t) => t.stop()); v.screenStream = null; publishVoice(); };
  if (v.screenStream) { stop(); return; }
  try {
    v.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    const track = v.screenStream.getVideoTracks()[0];
    if (track) track.onended = stop;
    publishVoice();
  } catch { toast('Screen share was cancelled or is not supported'); }
}
export interface VoiceMember extends VoiceState { user: string; streams?: Remote }
export function voiceMembers(s: string, c: string) {
  const out: VoiceMember[] = [], mine = myVoice();
  if (mine && mine.s === s && mine.c === c) out.push({ ...mine, user: S.me });
  for (const [user, p] of rooms.get(s)?.peers || []) if (p.voice?.c === c) out.push({ ...p.voice, user, streams: [...p.peerIds].map((id) => remote.get(id)).find(Boolean) });
  return out;
}
export const remoteAudio = () => (S.voice ? [...remote.entries()].flatMap(([id, e]) => (['mic', 'screen'] as const).flatMap((k) => {
  const stream = e[k];
  return !isBlocked(e.user) && !S.localMute[e.user] && stream?.getAudioTracks().length ? [{ key: id + k, stream, volume: (pref('outputVolume') / 100) * ((S.volumes[e.user] ?? 100) / 100) }] : [];
})) : []);
export async function setDevices(patch: Devices) { S.devices = { ...S.devices, ...patch }; await vault.metaSet('devices', S.devices); bump(); }
