/* Signed records and the permission rules every peer enforces for itself. No server decides anything. */
const enc = new TextEncoder();
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

// same derivation Trystero uses for userId, so a record's author matches the connected peer
async function userIdOf(jwk) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`trystero:uid:v1:${jwk.x}.${jwk.y}`)));
  let n = digest.reduce((a, b) => (a << 8n) | BigInt(b), 0n) % 62n ** 22n, out = '';
  for (let i = 0; i < 22; i++) { out = ALPHABET[Number(n % 62n)] + out; n /= 62n; }
  return out;
}
const body = (r) => enc.encode(JSON.stringify([r.s, r.id, r.type, r.u, r.by, r.del, r.d]));
export async function signRecord(rec, identity) {
  const sig = await identity.sign(body(rec));
  return { ...rec, pub: { x: identity.signPubJwk.x, y: identity.signPubJwk.y }, sig: btoa(String.fromCharCode(...sig)) };
}
export async function authentic(r) {
  try {
    if ((await userIdOf(r.pub)) !== r.by) return false;
    const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: r.pub.x, y: r.pub.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, Uint8Array.from(atob(r.sig), (c) => c.charCodeAt(0)), body(r));
  } catch { return false; }
}
/* A signature proves who wrote a record, not that it is safe to draw. Check the type of every field the app reads. */
const str = (max) => (v) => typeof v === 'string' && v.length <= max;
const num = Number.isFinite, bool = (v) => typeof v === 'boolean';
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (item, max) => (v) => Array.isArray(v) && v.length <= max && v.every(item);
const colour = (v) => v === '' || /^#[0-9a-f]{6}$/i.test(v);
const picture = (v) => v === '' || /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*=*$/.test(v);
const oneOf = (...list) => (v) => list.includes(v);
const FIELDS = {
  name: str(100), about: str(1000), tag: str(8), note: str(200), pronouns: str(40), topic: str(300), cat: str(60), text: str(20000), c: str(200),
  reply: str(200), sticker: str(200), msg: str(200), event: str(200), user: str(40), rules: str(2000), welcomeText: str(300),
  e: (v) => str(40)(v) && v !== '__proto__', emoji: str(16), color: str(20), accent: colour, banner: colour, avatar: picture, bannerImage: picture, wallpaper: picture,
  icon: (v) => str(16)(v) || picture(v),
  t: num, at: num, joined: num, slow: num, limit: num, maxMentions: num,
  hoist: bool, readOnly: bool, welcome: bool, edited: bool,
  kind: oneOf('text', 'voice'), role: oneOf('member', 'mod', 'admin'), tags: arr(str(100), 100), words: arr(str(200), 100),
  perms: (v) => obj(v) && Object.values(v).every(bool),
  file: (v) => obj(v) && /^[0-9a-f]{64}$/.test(v.id) && str(200)(v.name) && str(200)(v.mime),
  poll: (v) => obj(v) && str(300)(v.q) && arr(str(200), 10)(v.options),
};
const REQUIRED = { role: ['user'], ban: ['user'], channel: ['name', 'kind'], member: ['name'], msg: ['c', 't'], crole: ['name'], emoji: ['name', 'file'], sticker: ['name', 'file'], sound: ['name', 'file'], event: ['name', 'at'], rsvp: ['event'], react: ['msg', 'e'], pin: ['msg'] };
export const wellFormed = (r) => obj(r?.d) && typeof r.s === 'string' && typeof r.id === 'string' && typeof r.by === 'string'
  && Object.entries(r.d).every(([k, v]) => !Object.hasOwn(FIELDS, k) || v === undefined || FIELDS[k](v))
  && (REQUIRED[r.type] || []).every((k) => r.d[k] !== undefined)
  && !(r.type === 'msg' && r.d.t > r.u + 300000); // a message can't be dated into the future
export const shaped = (r) => wellFormed(r) && r.id.length < 200 && typeof r.del === 'boolean'
  && Number.isFinite(r.u) && r.u < Date.now() + 300000 && JSON.stringify(r).length < (r.type === 'server' ? 400000 : 100000); // the server record carries its pictures

/* rank: owner 3, admin 2, moderator 1, member 0 */
const MEDIA = { emoji: 'e.', sticker: 'k.', sound: 'n.' };
export function allowed(r, old, { owner, rank, bannedAt, config, channel }) {
  const by = rank(r.by), mine = (prefix) => r.id.startsWith(prefix + r.by + '.');
  if (r.by !== owner && bannedAt(r.by) && r.u > bannedAt(r.by)) return false;
  if (old && old.type !== r.type) return false;
  if (old?.del && old.by !== r.by && rank(old.by) >= by) return false; // a removal can't be undone from below
  switch (r.type) {
    case 'server': return r.id === 'meta' && r.by === owner;
    case 'role': return r.by === owner && r.id === 'role.' + r.d.user;
    case 'ban': return by >= 2 && r.id === 'ban.' + r.d.user && by > rank(r.d.user);
    case 'channel': return by >= 2 && r.id.startsWith('c.');
    case 'member': return r.id === 'member.' + r.by;
    case 'msg': {
      if (r.del && !!old && by >= 1 && by > rank(old.author)) return true;
      if (!mine('m.')) return false;
      const ch = channel?.(r.d.c), perms = config?.d.perms;
      if (!r.del && by < 1 && ch?.d.readOnly && r.u > ch.u) return false; // announcement channel
      if (!r.del && by < 1 && r.d.file && perms?.files === false && r.u > config.u) return false;
      return true;
    }
    case 'crole': return by >= 2 && r.id.startsWith('r.');
    case 'emoji': case 'sticker': case 'sound': case 'event': {
      if (!r.id.startsWith(r.type === 'event' ? 'v.' : MEDIA[r.type])) return false;
      if (by >= 1) return true;
      return !!config?.d.perms?.[r.type === 'event' ? 'events' : 'expressions'] && (!old || old.author === r.by);
    }
    case 'rsvp': return mine('y.');
    case 'react': return mine('x.');
    case 'pin': return by >= 1 && r.id.startsWith('p.');
    default: return false;
  }
}
/* direct messages: only the two people named in the space id */
export const dmAllowed = (r) => r.s.split(':').slice(1).includes(r.by) && ['msg', 'react', 'pin', 'friend'].includes(r.type)
  && (r.type === 'friend' ? r.id === 'f.' + r.by : r.type === 'pin' ? r.id.startsWith('p.') : r.id.startsWith((r.type === 'msg' ? 'm.' : 'x.') + r.by + '.'));
export const ORDER = ['server', 'crole', 'role', 'ban', 'member', 'channel', 'emoji', 'sticker', 'sound', 'event', 'rsvp', 'msg', 'pin', 'react', 'friend'];
