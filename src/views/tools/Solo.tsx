import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, getItem, putItem } from '@/lib/engine';
import type { Solo } from '@/lib/items';
import { cn } from '@/lib/utils';

type Props = { s: string };
function record(s: string, kind: Solo, n: number) {
  const id = `i.score.${S.me}.${kind}`;
  if (n > (getItem(s, 'score', id)?.d.data.n ?? 0)) putItem(s, 'score', { kind, n }, id);
}
const best = (s: string, kind: Solo) => getItem(s, 'score', `i.score.${S.me}.${kind}`)?.d.data.n ?? 0;
type Dir = 'left' | 'right' | 'up' | 'down';
const KEYS: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' };
/* Arrow keys, WASD and swipes. */
function useDirection(run: (d: Dir) => void) {
  const latest = useRef(run), start = useRef<[number, number] | null>(null);
  useEffect(() => { latest.current = run; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const d = KEYS[e.key]; if (!d || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [role=dialog], [role=menu]'))) return; e.preventDefault(); latest.current(d); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return {
    onPointerDown: (e: React.PointerEvent) => { start.current = [e.clientX, e.clientY]; },
    onPointerUp: (e: React.PointerEvent) => { if (!start.current) return; const x = e.clientX - start.current[0], y = e.clientY - start.current[1]; start.current = null; if (Math.max(Math.abs(x), Math.abs(y)) > 24) latest.current(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'); },
  };
}
const pick = <V,>(a: V[]) => a[Math.floor(Math.random() * a.length)];
const Score = ({ n, top, unit = 'points' }: { n: number; top: number; unit?: string }) => <p className="text-lg"><b className="font-display text-3xl">{n}</b> {unit}<span className="ml-3 text-muted-foreground">Your best: {Math.max(n, top)}</span></p>;

const TILE = ['transparent', '#fff0cf', '#ffd98a', '#f6b02c', '#e8842a', '#d9651b', '#c93a25', '#c42a63', '#6b3594', '#2a62b8', '#0b6f6c', '#1f6f4a'];
const spawn = (b: number[]) => { const at = pick(b.flatMap((v, i) => (v ? [] : [i]))); return at === undefined ? b : b.map((v, i) => (i === at ? (Math.random() < 0.9 ? 1 : 2) : v)); };
export function slide(b: number[], dir: Dir) {
  const next = Array.from({ length: 16 }, () => 0);
  let gained = 0;
  for (let l = 0; l < 4; l++) {
    const at = [0, 1, 2, 3].map((k) => (dir === 'left' ? l * 4 + k : dir === 'right' ? l * 4 + 3 - k : dir === 'up' ? k * 4 + l : (3 - k) * 4 + l)), row = at.map((i) => b[i] ?? 0).filter(Boolean), out: number[] = [];
    for (let i = 0; i < row.length; i++) { const v = row[i] ?? 0; if (v === row[i + 1]) { out.push(v + 1); gained += 2 ** (v + 1); i++; } else out.push(v); }
    out.forEach((v, k) => { next[at[k] ?? 0] = v; });
  }
  return { next, gained, moved: next.some((v, i) => v !== b[i]) };
}
function Merge({ s }: Props) {
  const fresh = () => ({ b: spawn(spawn(Array.from({ length: 16 }, () => 0))), n: 0 }), [g, setG] = useState(fresh);
  const over = (['left', 'right', 'up', 'down'] as const).every((d) => !slide(g.b, d).moved);
  const bind = useDirection((d) => { const r = slide(g.b, d); if (r.moved) setG({ b: spawn(r.next), n: g.n + r.gained }); });
  useEffect(() => { if (over) record(s, 'merge', g.n); }, [over, g.n, s]);
  useEffect(() => () => { if (g.n) record(s, 'merge', g.n); }, [g.n, s]);
  return (
    <div className="space-y-4">
      <Score n={g.n} top={best(s, 'merge')} />
      <div {...bind} className="grid max-w-96 touch-none grid-cols-4 gap-2 rounded-[3px] bg-sidebar p-2">{g.b.map((v, i) => <div key={i} data-tile={v} className="grid aspect-square place-items-center rounded-[3px] font-display text-2xl font-extrabold sm:text-3xl" style={{ background: v ? TILE[v] ?? '#000' : 'var(--muted)', color: v < 5 ? '#27306b' : '#ffedcb' }}>{v ? 2 ** v : ''}</div>)}</div>
      <p className="text-muted-foreground">{over ? 'No moves left.' : 'Use the arrow keys or swipe. Matching tiles join up.'}</p>
      <Button variant={over ? 'default' : 'secondary'} onClick={() => setG(fresh())}>New game</Button>
    </div>
  );
}

const MW = 10, MINES = 15, around = (i: number) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [i % MW + dx, Math.floor(i / MW) + dy] as const)).filter(([x, y]) => x >= 0 && y >= 0 && x < MW && y < MW && y * MW + x !== i).map(([x, y]) => y * MW + x);
function Mines({ s }: Props) {
  const [mines, setMines] = useState<Set<number> | null>(null), [open, setOpen] = useState(new Set<number>()), [flags, setFlags] = useState(new Set<number>()), [flagging, setFlagging] = useState(false), [began, setBegan] = useState(0), [score, setScore] = useState(0);
  const lost = !!mines && [...open].some((i) => mines.has(i)), won = open.size === MW * MW - MINES && !lost;
  const flag = (i: number) => { if (open.has(i) || lost || won) return; const f = new Set(flags); if (!f.delete(i)) f.add(i); setFlags(f); };
  const dig = (i: number) => {
    if (lost || won || flags.has(i) || open.has(i)) return;
    let m = mines;
    if (!m) { const safe = new Set([i, ...around(i)]); m = new Set(); while (m.size < MINES) { const x = Math.floor(Math.random() * MW * MW); if (!safe.has(x)) m.add(x); } setMines(m); setBegan(Date.now()); }
    const next = new Set(open), todo = [i];
    for (let at = todo.pop(); at !== undefined; at = todo.pop()) { if (next.has(at) || flags.has(at)) continue; next.add(at); if (!m.has(at) && !around(at).some((x) => m.has(x))) todo.push(...around(at)); }
    setOpen(next);
    if (!m.has(i) && next.size === MW * MW - MINES) { const n = Math.max(1, 1000 - Math.floor((Date.now() - began) / 1000)); setScore(n); record(s, 'mines', n); }
  };
  const again = () => { setMines(null); setOpen(new Set()); setFlags(new Set()); setScore(0); };
  return (
    <div className="space-y-4">
      <p className="text-lg" aria-live="polite">{lost ? 'You hit a mine.' : won ? `Cleared. ${score} points.` : `${MINES - flags.size} mines left`}<span className="ml-3 text-muted-foreground">Your best: {best(s, 'mines')}</span></p>
      <div className="grid max-w-md gap-1" style={{ gridTemplateColumns: `repeat(${MW}, 1fr)` }}>{Array.from({ length: MW * MW }, (_, i) => {
        const n = mines ? around(i).filter((x) => mines.has(x)).length : 0, boom = (open.has(i) || lost) && mines?.has(i);
        return <button key={i} type="button" data-mine={i} aria-label={`Row ${Math.floor(i / MW) + 1}, column ${(i % MW) + 1}${flags.has(i) ? ', flagged' : open.has(i) ? `, ${n} nearby` : ''}`} onClick={() => (flagging ? flag(i) : dig(i))} onContextMenu={(e) => { e.preventDefault(); flag(i); }} className={cn('grid aspect-square place-items-center rounded-[3px] text-sm font-bold', open.has(i) ? 'bg-sidebar' : 'bg-secondary hover:brightness-125')} style={{ color: ['', '#7fb6ff', '#6fcf97', '#ff8f7a', '#d59bff', '#f6b02c', '#5fd3cf', '#fff', '#fff'][n], ...(boom && { background: '#c93a25' }) }}>{boom ? '●' : flags.has(i) ? <Flag className="size-3.5 text-primary" /> : open.has(i) && n ? n : ''}</button>;
      })}</div>
      <div className="flex gap-2"><Button variant={flagging ? 'default' : 'secondary'} aria-pressed={flagging} onClick={() => setFlagging(!flagging)}><Flag />Flag</Button><Button variant="secondary" onClick={again}>New game</Button></div>
      <p className="text-muted-foreground">Tap to dig. Turn on Flag, or right-click, to mark a mine. Faster is worth more.</p>
    </div>
  );
}

const N = 17;
function Snake({ s }: Props) {
  interface Game { body: number[]; dir: Dir; queue: Dir[]; food: number; state: 'ready' | 'going' | 'over' }
  const fresh = (): Game => ({ body: [144, 143, 142], dir: 'right', queue: [], food: 151, state: 'ready' });
  const [g, setG] = useState(fresh), points = g.body.length - 3;
  const bind = useDirection((d) => setG((x) => (x.state === 'over' ? x : { ...x, state: 'going', queue: [...x.queue, d].slice(-2) })));
  useEffect(() => {
    if (g.state !== 'going') return;
    const step = () => setG((x) => {
      const flip: Record<Dir, Dir> = { left: 'right', right: 'left', up: 'down', down: 'up' }, [want, ...queue] = x.queue, dir = want && want !== flip[x.dir] ? want : x.dir;
      const head = x.body[0] ?? 0, hx = (head % N) + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0), hy = Math.floor(head / N) + (dir === 'up' ? -1 : dir === 'down' ? 1 : 0), at = hy * N + hx, eats = at === x.food;
      const body = [at, ...(eats ? x.body : x.body.slice(0, -1))];
      if (hx < 0 || hy < 0 || hx >= N || hy >= N || body.indexOf(at, 1) > 0) return { ...x, state: 'over' };
      return { body, dir, queue, state: 'going', food: eats ? pick(Array.from({ length: N * N }, (_, i) => i).filter((i) => !body.includes(i))) ?? 0 : x.food };
    });
    const t = window.setInterval(step, Math.max(65, 140 - points * 3));
    return () => window.clearInterval(t);
  }, [g.state, points]);
  useEffect(() => { if (g.state === 'over' && points) record(s, 'snake', points); }, [g.state, points, s]);
  return (
    <div className="space-y-4">
      <Score n={points} top={best(s, 'snake')} unit="eaten" />
      <div {...bind} className="grid max-w-md touch-none overflow-hidden rounded-[3px] bg-sidebar" style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}>{Array.from({ length: N * N }, (_, i) => <div key={i} className="aspect-square p-px"><div className={cn('size-full', i === g.food ? 'rounded-full bg-[#e8577f]' : g.body[0] === i ? 'rounded-[3px] bg-[#ffd15c]' : g.body.includes(i) && 'rounded-[2px] bg-[#f6b02c]')} /></div>)}</div>
      <p className="text-muted-foreground" aria-live="polite">{g.state === 'over' ? 'Game over.' : 'Use the arrow keys or swipe to start turning.'}</p>
      <Button variant={g.state === 'over' ? 'default' : 'secondary'} onClick={() => setG({ ...fresh(), state: 'going' })}>{g.state === 'ready' ? 'Start' : 'New game'}</Button>
    </div>
  );
}
export const SOLOS: Record<Solo, { name: string; about: string; play: ComponentType<Props> }> = {
  merge: { name: 'Merge', about: 'Slide tiles, double the numbers', play: Merge },
  mines: { name: 'Mines', about: 'Clear the field without a bang', play: Mines },
  snake: { name: 'Snake', about: 'Eat, grow, don’t bite yourself', play: Snake },
};
