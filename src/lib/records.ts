/* Signed records and the permission rules every peer enforces for itself. No server decides anything. */
import type { UserIdentity } from 'trystero';
import { arr, bool, colour, num, obj, oneOf, str, type Check } from './checks';
import { itemAllowed, validItem } from './items';
import type { AnyRec, DataMap, PublicKey, Rec, RecType, UnsignedRec } from './types';

const enc = new TextEncoder();
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// same derivation Trystero uses for userId, so a record's author matches the connected peer
async function userIdOf(jwk: PublicKey) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`trystero:uid:v1:${jwk.x}.${jwk.y}`)));
  let n = digest.reduce((a, b) => (a << 8n) | BigInt(b), 0n) % 62n ** 22n, out = '';
  for (let i = 0; i < 22; i++) { out = ALPHABET[Number(n % 62n)] + out; n /= 62n; }
  return out;
}
const body = (r: UnsignedRec<RecType>) => enc.encode(JSON.stringify([r.s, r.id, r.type, r.u, r.by, r.del, r.d]));
export async function signRecord<T extends RecType>(rec: UnsignedRec<T>, identity: UserIdentity): Promise<Rec<T>> {
  const sig = await identity.sign(body(rec));
  const { x = '', y = '' } = identity.signPubJwk;
  return { ...rec, pub: { x, y }, sig: btoa(String.fromCharCode(...sig)) };
}
export async function authentic(r: AnyRec) {
  try {
    if ((await userIdOf(r.pub)) !== r.by) return false;
    const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: r.pub.x, y: r.pub.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, Uint8Array.from(atob(r.sig), (c) => c.charCodeAt(0)), body(r));
  } catch { return false; }
}
/* A signature proves who wrote a record, not that it is safe to draw. Check the type of every field the app reads. */
const picture: Check = (v) => v === '' || (typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*=*$/.test(v));
const FIELDS: Record<string, Check> = {
  name: str(100), about: str(1000), tag: str(8), note: str(200), pronouns: str(40), topic: str(300), cat: str(60), text: str(20000), c: str(200),
  reply: str(200), sticker: str(200), msg: str(200), event: str(200), user: str(40), rules: str(2000), welcomeText: str(300),
  e: (v) => str(40)(v) && v !== '__proto__', emoji: str(16), color: str(20), accent: colour, banner: colour, avatar: picture, bannerImage: picture, wallpaper: picture,
  icon: (v) => str(16)(v) || picture(v),
  t: num, at: num, joined: num, slow: num, limit: num, maxMentions: num,
  hoist: bool, readOnly: bool, welcome: bool, edited: bool,
  kind: oneOf('text', 'voice'), role: oneOf('member', 'mod', 'admin'), tags: arr(str(100), 100), words: arr(str(200), 100),
  perms: (v) => obj(v) && Object.values(v).every(bool),
  file: (v) => obj(v) && typeof v.id === 'string' && /^[0-9a-f]{64}$/.test(v.id) && str(200)(v.name) && str(200)(v.mime),
  poll: (v) => obj(v) && str(300)(v.q) && arr(str(200), 10)(v.options),
};
const REQUIRED: { [T in RecType]: (keyof DataMap[T] & string)[] } = {
  server: [], friend: [], role: ['user'], ban: ['user'], channel: ['name', 'kind'], member: ['name'], msg: ['c', 't'], crole: ['name'],
  emoji: ['name', 'file'], sticker: ['name', 'file'], sound: ['name', 'file'], event: ['name', 'at'], rsvp: ['event'], react: ['msg', 'e'], pin: ['msg'], item: ['app', 't', 'data'],
};
export function wellFormed(r: unknown): r is AnyRec {
  if (!obj(r) || !obj(r.d) || !obj(r.pub)) return false;
  const { s, id, type, by, del, u, sig, d } = r;
  if (typeof s !== 'string' || typeof id !== 'string' || typeof by !== 'string' || typeof sig !== 'string' || typeof del !== 'boolean') return false;
  if (typeof u !== 'number' || !Number.isFinite(u) || typeof type !== 'string' || !Object.hasOwn(REQUIRED, type)) return false;
  return Object.entries(d).every(([k, v]) => v === undefined || !Object.hasOwn(FIELDS, k) || FIELDS[k]?.(v) === true)
    && REQUIRED[type as RecType].every((k) => d[k] !== undefined)
    && (type !== 'item' || (validItem(d.app, d.data, del) && id.startsWith(`i.${String(d.app)}.`)))
    && !(type === 'msg' && Number(d.t) > u + 300000); // a message can't be dated into the future
}
export const shaped = (r: unknown): r is AnyRec => wellFormed(r) && r.id.length < 200
  && r.u < Date.now() + 300000 && JSON.stringify(r).length < (r.type === 'server' ? 400000 : 100000); // the server record carries its pictures

/* rank: owner 3, admin 2, moderator 1, member 0 */
const MEDIA = { emoji: 'e.', sticker: 'k.', sound: 'n.' } as const;
export interface Context {
  owner: string | undefined;
  rank: (user: string) => number;
  ban: (user: string) => Rec<'ban'> | null;
  config: Rec<'server'> | null;
  channel: (id: string) => Rec<'channel'> | null;
  late: (rule: { seen?: number }) => boolean;
}
/* The author sets a record's time, so a modified client could claim it was written before a ban or a rule.
   Once this device has known the rule for a while, anything new that it forbids is refused whatever time it claims. */
export const GRACE = 10 * 60 * 1000;
export const isLate = (rule: { seen?: number }, now = Date.now()) => now - (rule.seen ?? 0) > GRACE;
export function allowed(r: AnyRec, old: AnyRec | undefined, { owner, rank, ban, config, channel, late }: Context): boolean {
  const by = rank(r.by), mine = (prefix: string) => r.id.startsWith(prefix + r.by + '.');
  const banned = ban(r.by);
  if (r.by !== owner && banned && (r.u > banned.u || late(banned))) return false;
  if (old && old.type !== r.type) return false;
  if (old?.del && old.by !== r.by && rank(old.by) >= by) return false; // a removal can't be undone from below
  const author = old?.author ?? '';
  switch (r.type) {
    case 'server': return r.id === 'meta' && r.by === owner;
    case 'role': return r.by === owner && r.id === 'role.' + r.d.user;
    case 'ban': return by >= 2 && r.id === 'ban.' + r.d.user && by > rank(r.d.user);
    case 'channel': return by >= 2 && r.id.startsWith('c.');
    case 'member': return r.id === 'member.' + r.by;
    case 'msg': {
      if (r.del && !!old && by >= 1 && by > rank(author)) return true;
      if (!mine('m.')) return false;
      const ch = channel(r.d.c), perms = config?.d.perms;
      if (!r.del && by < 1 && ch?.d.readOnly && (r.u > ch.u || late(ch))) return false; // announcement channel
      if (!r.del && by < 1 && r.d.file && config && perms?.files === false && (r.u > config.u || late(config))) return false;
      return true;
    }
    case 'crole': return by >= 2 && r.id.startsWith('r.');
    case 'emoji': case 'sticker': case 'sound': case 'event': {
      if (!r.id.startsWith(r.type === 'event' ? 'v.' : MEDIA[r.type])) return false;
      if (by >= 1) return true;
      return !!config?.d.perms?.[r.type === 'event' ? 'events' : 'expressions'] && (!old || author === r.by);
    }
    case 'rsvp': return mine('y.');
    case 'react': return mine('x.');
    case 'pin': return by >= 1 && r.id.startsWith('p.');
    case 'item': return itemAllowed(r, old?.type === 'item' ? old : undefined, rank);
    default: return false;
  }
}
/* direct messages: only the two people named in the space id */
export const dmAllowed = (r: AnyRec) => r.s.split(':').slice(1).includes(r.by) && ['msg', 'react', 'pin', 'friend'].includes(r.type)
  && (r.type === 'friend' ? r.id === 'f.' + r.by : r.type === 'pin' ? r.id.startsWith('p.') : r.id.startsWith((r.type === 'msg' ? 'm.' : 'x.') + r.by + '.'));
export const ORDER: RecType[] = ['server', 'crole', 'role', 'ban', 'member', 'channel', 'emoji', 'sticker', 'sound', 'event', 'rsvp', 'msg', 'pin', 'react', 'friend', 'item'];
