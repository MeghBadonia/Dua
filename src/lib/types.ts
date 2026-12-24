/* The shapes that travel between devices. records.ts checks incoming data against these at runtime. */
import type { App, ItemMap } from './items';
export type Permission = 'files' | 'sounds' | 'expressions' | 'events';
export type ExpressionType = 'emoji' | 'sticker' | 'sound';
export type ChannelKind = 'text' | 'voice';
export type RoleName = 'member' | 'mod' | 'admin';
export type Presence = 'online' | 'idle' | 'dnd' | 'invisible' | 'offline';

export interface FileMeta { id: string; name: string; mime: string; size?: number }
export interface Poll { q: string; options: string[] }

export interface ServerData {
  name?: string; about?: string; tag?: string; accent?: string; banner?: string; icon?: string; bannerImage?: string; wallpaper?: string;
  welcome?: boolean; welcomeText?: string; rules?: string; words?: string[]; maxMentions?: number; perms?: Partial<Record<Permission, boolean>>;
}
export interface MemberData { name: string; joined?: number; about?: string; avatar?: string; pronouns?: string; note?: string; banner?: string }
export interface MediaData { name: string; file: FileMeta; emoji?: string; t?: number }

export interface DataMap {
  server: ServerData;
  crole: { name: string; color?: string; hoist?: boolean; t?: number };
  role: { user: string; role?: RoleName; tags?: string[] };
  ban: { user: string };
  member: MemberData;
  channel: { name: string; kind: ChannelKind; t?: number; cat?: string; icon?: string; topic?: string; readOnly?: boolean; slow?: number; limit?: number };
  emoji: MediaData;
  sticker: MediaData;
  sound: MediaData;
  event: { name: string; at: number; about?: string; t?: number };
  rsvp: { event: string };
  msg: { c: string; t: number; text?: string; reply?: string; file?: FileMeta; sticker?: string; poll?: Poll; edited?: boolean };
  pin: { msg: string; c?: string; t?: number };
  react: { msg: string; e: string; t?: number };
  friend: { t?: number };
  item: { app: string; t: number; data: object; file?: FileMeta };
}
export type RecType = keyof DataMap;

export interface PublicKey { x: string; y: string }
export interface UnsignedRec<T extends RecType> { s: string; id: string; type: T; d: DataMap[T]; del: boolean; by: string; u: number }
export interface Rec<T extends RecType> extends UnsignedRec<T> {
  pub: PublicKey;
  sig: string;
  author?: string; // who first created it; kept on this device only
  seen?: number; // when this device first learned of it; kept on this device only
}
export type AnyRec = { [T in RecType]: Rec<T> }[RecType];

export type Item<A extends App> = Omit<Rec<'item'>, 'd'> & { d: { app: A; t: number; data: ItemMap[A]; file?: FileMeta } };

export interface Server { s: string; k: string; o: string; n: string; nick?: string }
export type Status = Exclude<Presence, 'offline'>; // what you can choose for yourself
export interface Profile { name?: string; about?: string; avatar?: string; pronouns?: string; note?: string; banner?: string; presence?: Status }
export interface VoiceState { s: string; c: string; mic: boolean; cam: boolean; screen: boolean; deaf: boolean; hand: boolean }
