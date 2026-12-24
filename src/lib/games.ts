/* Rules for the two-player games. The board is always rebuilt from the list of moves, so an illegal move is simply ignored. */
import { Chess } from 'chess.js';
import type { Duel } from './items';

export interface Position { cells: string[]; cols: number; legal: string[]; turn: 0 | 1; winner: 0 | 1 | 'draw' | null; passed?: boolean }
export const DUELS: Record<Duel, { name: string; about: string }> = {
  chess: { name: 'Chess', about: 'The full game, with castling and promotion' },
  four: { name: 'Four in a row', about: 'Drop discs, line up four' },
  reversi: { name: 'Reversi', about: 'Trap discs to flip them' },
  three: { name: 'Three in a row', about: 'Over in a minute' },
};
type Board = Exclude<Duel, 'chess'>;
const SIZE: Record<Board, [cols: number, rows: number]> = { four: [7, 6], reversi: [8, 8], three: [3, 3] };
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]] as const;
const LINES = DIRS.slice(0, 4);

function flips(cells: string[], at: number, me: string) {
  if (cells[at]) return [];
  const out: number[] = [], x0 = at % 8, y0 = Math.floor(at / 8);
  for (const [dx, dy] of DIRS) {
    const run: number[] = [];
    let x = x0 + dx, y = y0 + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8 && cells[y * 8 + x] && cells[y * 8 + x] !== me) { run.push(y * 8 + x); x += dx; y += dy; }
    if (run.length && x >= 0 && x < 8 && y >= 0 && y < 8 && cells[y * 8 + x] === me) out.push(...run);
  }
  return out;
}
function line(cells: string[], cols: number, rows: number, need: number) {
  for (let i = 0; i < cells.length; i++) if (cells[i]) for (const [dx, dy] of LINES) {
    const x = i % cols, y = Math.floor(i / cols), endX = x + dx * (need - 1), endY = y + dy * (need - 1);
    if (endX >= cols || endY >= rows || endY < 0) continue;
    let n = 1;
    while (n < need && cells[(y + dy * n) * cols + x + dx * n] === cells[i]) n++;
    if (n === need) return cells[i];
  }
  return '';
}
function legalMoves(kind: Board, cells: string[], me: string) {
  if (kind === 'four') return Array.from({ length: 7 }, (_, c) => c).filter((c) => !cells[c]).map(String);
  return cells.flatMap((c, i) => (c ? [] : kind === 'three' || flips(cells, i, me).length ? [String(i)] : []));
}
function drop(kind: Board, cells: string[], move: number, me: string) {
  const next = [...cells];
  if (kind === 'four') { for (let r = 5; r >= 0; r--) if (!next[r * 7 + move]) { next[r * 7 + move] = me; break; } }
  else { if (kind === 'reversi') for (const i of flips(cells, move, me)) next[i] = me; next[move] = me; }
  return next;
}
function boardStatus(kind: Board, cells: string[], turn: 0 | 1): Position {
  const [cols, rows] = SIZE[kind], legal = legalMoves(kind, cells, String(turn)), base = { cells, cols, turn, legal, winner: null };
  if (kind !== 'reversi') {
    const w = line(cells, cols, rows, kind === 'four' ? 4 : 3);
    if (w) return { ...base, legal: [], winner: w === '0' ? 0 : 1 };
    return legal.length ? base : { ...base, winner: 'draw' };
  }
  if (legal.length) return base;
  // a player with no move passes; the pass is a move too, so turns always alternate
  if (legalMoves(kind, cells, String(1 - turn)).length) return { ...base, legal: ['pass'], passed: true };
  const a = cells.filter((c) => c === '0').length, b = cells.filter((c) => c === '1').length;
  return { ...base, winner: a === b ? 'draw' : a > b ? 0 : 1 };
}
const step = (kind: Board, p: Position, m: string) => boardStatus(kind, m === 'pass' ? p.cells : drop(kind, p.cells, Number(m), String(p.turn)), p.turn === 0 ? 1 : 0);
function boardPosition(kind: Board, moves: string[]): Position {
  const [cols, rows] = SIZE[kind], cells: string[] = Array.from({ length: cols * rows }, () => '');
  if (kind === 'reversi') { cells[27] = cells[36] = '1'; cells[28] = cells[35] = '0'; }
  let now = boardStatus(kind, cells, 0);
  for (const m of moves) {
    if (m === 'resign') return { ...now, legal: [], winner: now.turn === 0 ? 1 : 0 };
    if (!now.legal.includes(m)) break;
    now = step(kind, now, m);
  }
  return now;
}
const chessPosition = (g: Chess): Position => ({
  cells: g.board().flat().map((p) => (p ? p.color + p.type : '')), cols: 8, turn: g.turn() === 'w' ? 0 : 1,
  legal: g.isGameOver() ? [] : g.moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? '')),
  winner: g.isCheckmate() ? (g.turn() === 'w' ? 1 : 0) : g.isGameOver() ? 'draw' : null,
});
const playChess = (moves: string[]) => {
  const g = new Chess();
  for (const m of moves) {
    if (m === 'resign') return { g, resigned: true };
    try { g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }); } catch { break; }
  }
  return { g, resigned: false };
};
export function position(kind: Duel, moves: string[]): Position {
  if (kind !== 'chess') return boardPosition(kind, moves);
  const { g, resigned } = playChess(moves), p = chessPosition(g);
  return resigned ? { ...p, legal: [], winner: p.turn === 0 ? 1 : 0 } : p;
}

/* ---- the computer player: looks a few moves ahead ---- */
const WORTH: Record<string, number> = { p: 100, n: 310, b: 325, r: 500, q: 900, k: 0 };
function chessMove(moves: string[]) {
  const { g } = playChess(moves), me = g.turn();
  const judge = () => {
    if (g.isCheckmate()) return -99999;
    let total = 0;
    g.board().forEach((row, y) => row.forEach((p, x) => { if (p) total += ((WORTH[p.type] ?? 0) + (p.type === 'k' ? 0 : 12 - 3 * (Math.abs(3.5 - x) + Math.abs(3.5 - y)))) * (p.color === g.turn() ? 1 : -1); }));
    return total;
  };
  const look = (depth: number, a: number, b: number): number => {
    if (depth === 0 || g.isGameOver()) return g.isDraw() ? 0 : judge();
    for (const m of g.moves({ verbose: true }).sort((x, y) => Number(!!y.captured) - Number(!!x.captured))) {
      g.move(m); const v = -look(depth - 1, -b, -a); g.undo();
      if (v >= b) return b;
      if (v > a) a = v;
    }
    return a;
  };
  let best = '', top = -Infinity;
  for (const m of g.moves({ verbose: true })) {
    g.move(m); const v = -look(1, -Infinity, -top) + Math.random() * 8; g.undo();
    if (v > top) { top = v; best = m.from + m.to + (m.promotion ?? ''); }
  }
  return g.turn() === me ? best : '';
}
export function computerMove(kind: Duel, moves: string[]): string {
  if (kind === 'chess') return chessMove(moves);
  const now = position(kind, moves), me = now.turn;
  const judge = (p: Position): number => {
    if (p.winner === 'draw') return 0;
    if (p.winner !== null) return p.winner === me ? 10000 : -10000;
    if (kind === 'reversi') return p.cells.reduce((n, c, i) => n + (c === '' ? 0 : (c === String(me) ? 1 : -1) * ([0, 7, 56, 63].includes(i) ? 40 : i % 8 === 0 || i % 8 === 7 || i < 8 || i > 55 ? 5 : 1)), 0);
    return p.cells.reduce((n, c, i) => n + (c === '' ? 0 : (c === String(me) ? 1 : -1) * (3 - Math.abs(3 - (i % 7)))), 0);
  };
  const look = (p: Position, depth: number, a: number, b: number): number => {
    if (!depth || p.winner !== null) return judge(p) * (depth + 1);
    const mine = p.turn === me;
    for (const m of p.legal) {
      const v = look(step(kind, p, m), depth - 1, a, b);
      if (mine) a = Math.max(a, v); else b = Math.min(b, v);
      if (a >= b) break;
    }
    return mine ? a : b;
  };
  const depth = kind === 'three' ? 8 : kind === 'four' ? 5 : 2;
  const ranked = now.legal.map((m) => ({ m, v: look(step(kind, now, m), depth, -Infinity, Infinity) + Math.random() * 0.5 })).sort((a, b) => b.v - a.v);
  return ranked[0]?.m ?? '';
}
