/* Everything the tools save is an "item": a signed record with an app name and a checked payload. */
import { arr, between, colour, day, num, obj, oneOf, optional, str, type Check } from './checks';

export type Column = 'todo' | 'doing' | 'done';
export type Duel = 'chess' | 'four' | 'reversi' | 'three';
export type Solo = 'merge' | 'mines' | 'snake';
export interface ItemMap {
  doc: { title: string };
  docstate: { doc: string; u: string };
  sheet: { title: string };
  cell: { sheet: string; v: string };
  task: { title: string; col: Column; ord: number; due?: string; who?: string; notes?: string };
  board: { title: string };
  stroke: { board: string; c: string; w: number; p: number[] };
  expense: { title: string; amt: number; cur: string; paid: string; among: string[]; settle?: string };
  post: { text: string };
  reply: { post: string; text: string };
  like: { post: string };
  game: { kind: Duel; players: string[]; moves: string[] };
  score: { kind: Solo; n: number };
  beat: { title: string; bpm: number; rows: string[] };
  code: { title: string; html: string; css: string; js: string };
  deck: { title: string };
  card: { deck: string; q: string; a: string };
  review: { card: string; due: string; box: number };
  habit: { title: string; days: string[] };
  entry: { title: string; day: string; time?: string; note?: string };
  focus: { min: number; day: string };
}
export type App = keyof ItemMap;

const id = str(200), title = str(120), user = str(40);
const SHAPES: { [A in App]: Record<keyof ItemMap[A], Check> } = {
  doc: { title },
  docstate: { doc: id, u: (v) => str(90000)(v) && /^[A-Za-z0-9+/]*=*$/.test(v) },
  sheet: { title },
  cell: { sheet: id, v: str(500) },
  task: { title: str(200), col: oneOf('todo', 'doing', 'done'), ord: num, due: optional(day), who: optional(user), notes: optional(str(4000)) },
  board: { title },
  stroke: { board: id, c: colour, w: between(1, 80), p: arr(num, 1200) },
  expense: { title, amt: (v) => Number.isSafeInteger(v) && (v as number) > 0, cur: (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v), paid: user, among: (v) => arr(user, 100)(v) && (v as string[]).length > 0, settle: optional(user) },
  post: { text: str(5000) },
  reply: { post: id, text: str(2000) },
  like: { post: id },
  game: { kind: oneOf('chess', 'four', 'reversi', 'three'), players: arr(user, 2), moves: arr(str(12), 1000) },
  score: { kind: oneOf('merge', 'mines', 'snake'), n: num },
  beat: { title, bpm: between(40, 240), rows: (v) => arr((r) => typeof r === 'string' && /^[01]{16}$/.test(r), 8)(v) && (v as string[]).length === 8 },
  code: { title, html: str(30000), css: str(20000), js: str(30000) },
  deck: { title },
  card: { deck: id, q: str(1000), a: str(2000) },
  review: { card: id, due: day, box: between(0, 10) },
  habit: { title, days: arr(day, 2000) },
  entry: { title: str(200), day, time: optional((v) => v === '' || (typeof v === 'string' && /^\d\d:\d\d$/.test(v))), note: optional(str(1000)) },
  focus: { min: between(1, 600), day },
};
export const isApp = (v: unknown): v is App => typeof v === 'string' && Object.hasOwn(SHAPES, v);
export function validItem(app: unknown, data: unknown, del: boolean) {
  if (!isApp(app) || !obj(data)) return false;
  return del || Object.entries(SHAPES[app] as Record<string, Check>).every(([k, check]) => check(data[k]));
}

/* The creator's ID is part of the item's ID, so every device agrees on who owns it. */
export const creatorOf = (itemId: string) => itemId.split('.')[2] ?? '';
const ANYONE_EDITS = new Set<App>(['doc', 'sheet', 'cell', 'task', 'board', 'beat', 'code', 'deck', 'card']);
const ANYONE_REMOVES = new Set<App>(['cell', 'stroke', 'task', 'card']);

interface Draft { id: string; by: string; del: boolean; d: { app: string; data: object } }
export function itemAllowed(r: Draft, old: Draft | undefined, rank: (user: string) => number): boolean {
  const { app } = r.d;
  if (!isApp(app) || !r.id.startsWith(`i.${app}.`)) return false;
  if (old && old.d.app !== app) return false;
  const mine = app === 'cell' ? true : creatorOf(r.id) === r.by;
  if (r.del) return mine || ANYONE_REMOVES.has(app) || (rank(r.by) >= 1 && rank(r.by) > rank(creatorOf(r.id)));
  if (app === 'game') return gameAllowed(r, old);
  return mine || ANYONE_EDITS.has(app);
}
/* Players add moves to the end, in turn. The one empty seat can be taken by anyone. */
function gameAllowed(r: Draft, old: Draft | undefined) {
  const next = r.d.data as ItemMap['game'], creator = creatorOf(r.id);
  if (next.players[0] !== creator || !next.players.includes(r.by) || next.players[0] === next.players[1]) return false;
  if (!old) return true;
  if (old.del) return false;
  const was = old.d.data as ItemMap['game'];
  if (next.kind !== was.kind || was.players.some((p, i) => next.players[i] !== p)) return false;
  if (next.moves.length < was.moves.length || was.moves.some((m, i) => next.moves[i] !== m)) return false;
  return next.moves.length !== was.moves.length + 1 || next.players[was.moves.length % 2] === r.by;
}
