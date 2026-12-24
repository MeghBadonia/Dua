import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, ME, getItem, items, openTool, person, putItem } from '@/lib/engine';
import { computerMove, DUELS, position, type Position } from '@/lib/games';
import type { Duel, Solo } from '@/lib/items';
import { cn } from '@/lib/utils';
import { SOLOS } from './Solo';
import { Gone, Page, Remove, type ToolProps } from './shared';

const PIECE: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_NAME: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
const square = (i: number) => String.fromCharCode(97 + (i % 8)) + (8 - Math.floor(i / 8));

function Board({ kind, p, seat, onMove, last }: { kind: Duel; p: Position; seat: number; onMove: (m: string) => void; last?: string }) {
  const [from, setFrom] = useState<string | null>(null), mine = p.winner === null && p.turn === seat;
  const order = p.cells.map((_, i) => i);
  if (kind === 'chess' && seat === 1) order.reverse();
  const click = (i: number) => {
    if (!mine) return;
    if (kind === 'chess') {
      const at = square(i), choices = from ? p.legal.filter((m) => m.startsWith(from + at)) : [];
      if (choices.length) { onMove(choices.find((m) => m.endsWith('q')) ?? choices[0] ?? ''); setFrom(null); return; }
      setFrom(p.legal.some((m) => m.startsWith(at)) && at !== from ? at : null);
      return;
    }
    const m = kind === 'four' ? String(i % 7) : String(i);
    if (p.legal.includes(m)) onMove(m);
  };
  return (
    <div id="game-board" className={cn('grid w-full overflow-hidden rounded-[3px]', kind === 'three' ? 'max-w-72' : 'max-w-xl')} style={{ gridTemplateColumns: `repeat(${p.cols}, 1fr)` }}>
      {order.map((i) => {
        const c = p.cells[i] ?? '', x = i % p.cols, y = Math.floor(i / p.cols), dark = (x + y) % 2 === 1, at = square(i);
        if (kind === 'chess') {
          const target = !!from && p.legal.some((m) => m.startsWith(from + at));
          return (
            <button key={i} type="button" data-square={at} aria-label={at + (c ? `, ${c.startsWith('w') ? 'white' : 'black'} ${PIECE_NAME[c[1] ?? '']}` : '')} onClick={() => click(i)} style={{ background: from === at ? '#f6b02c' : last?.slice(0, 4).includes(at) ? (dark ? '#d18a45' : '#f7d58a') : dark ? '#b8583a' : '#ffedcb' }} className="relative grid aspect-square place-items-center text-[clamp(1.4rem,7vw,2.9rem)] leading-none select-none">
              {c && <span style={{ color: c.startsWith('w') ? '#fffdf5' : '#1d2350', WebkitTextStroke: c.startsWith('w') ? '1.5px #1d2350' : undefined, paintOrder: 'stroke fill' }}>{PIECE[c[1] ?? '']}&#xFE0E;</span>}
              {target && <span className={cn('absolute rounded-full', c ? 'inset-1 border-4 border-[#0b6f6c]' : 'size-1/4 bg-[#0b6f6c]')} />}
            </button>
          );
        }
        const legal = mine && p.legal.includes(kind === 'four' ? String(x) : String(i));
        return (
          <button key={i} type="button" data-square={i} aria-label={`Column ${x + 1}, row ${y + 1}${c ? `, ${c === '0' ? 'yellow' : 'pink'}` : ''}`} onClick={() => click(i)} className="grid aspect-square place-items-center p-[9%]" style={{ background: kind === 'four' ? '#2a62b8' : kind === 'reversi' ? (dark ? '#1f6f4a' : '#247c54') : dark ? '#3d2a63' : '#4a3478' }}>
            <span className={cn('grid size-full place-items-center rounded-full', !c && kind === 'four' && 'bg-sidebar', !c && legal && kind !== 'four' && 'ring-2 ring-[#ffedcb]/50 ring-inset')} style={c ? { background: c === '0' ? '#f6b02c' : '#e8577f', boxShadow: `inset 0 0 0 4px ${c === '0' ? '#d18f12' : '#c42a63'}` } : undefined} />
          </button>
        );
      })}
    </div>
  );
}
const sides = (kind: Duel) => (kind === 'chess' ? ['White', 'Black'] : ['Yellow', 'Pink']);
function Status({ kind, p, seat, names }: { kind: Duel; p: Position; seat: number; names: [string, string] }) {
  const text = p.winner === 'draw' ? 'It’s a draw.' : p.winner !== null ? (p.winner === seat ? 'You won.' : `${names[p.winner]} won.`) : p.turn === seat ? 'Your move.' : `${names[p.turn]} to move.`;
  return <div aria-live="polite" id="game-status"><p className="text-2xl font-display font-bold">{text}</p><p className="text-sm text-muted-foreground">{names.map((n, i) => `${sides(kind)[i]}: ${n}`).join(', ')}{kind === 'reversi' && `. ${p.cells.filter((c) => c === '0').length} to ${p.cells.filter((c) => c === '1').length}`}</p></div>;
}
function Shared({ s, id }: { s: string; id: string }) {
  const r = getItem(s, 'game', id);
  if (!r) return <Gone tool="games" s={s} />;
  const { kind, players, moves } = r.d.data, p = position(kind, moves), seat = players.indexOf(S.me);
  const names: [string, string] = [person(players[0] ?? '', s).name, players[1] ? person(players[1], s).name : 'nobody yet'];
  const save = (next: { players?: string[]; moves?: string[] }) => putItem(s, 'game', { kind, players, moves, ...next }, id);
  return (
    <Page>
      <div className="flex items-center gap-2"><Button variant="ghost" size="icon-sm" aria-label="Back to games" onClick={() => openTool('games', s)}><ArrowLeft /></Button><h1 className="flex-1 text-xl font-bold">{DUELS[kind].name}</h1><Remove r={r} name="this game" after={() => openTool('games', s)} /></div>
      {players.length < 2 ? <div className="space-y-2"><p className="text-2xl font-display font-bold">Waiting for someone to join.</p>{seat < 0 ? <Button id="game-join" onClick={() => save({ players: [...players, S.me] })}>Play {names[0]}</Button> : <p className="text-muted-foreground">Anyone in this server can take the other side.</p>}</div> : <Status kind={kind} p={p} seat={seat} names={names} />}
      <Board kind={kind} p={p} seat={players.length < 2 ? -1 : seat} last={moves.at(-1)} onMove={(m) => save({ moves: [...moves, m] })} />
      <div className="flex gap-2">
        {p.winner === null && p.turn === seat && p.passed && <Button onClick={() => save({ moves: [...moves, 'pass'] })}>Pass, you have no move</Button>}
        {p.winner === null && p.turn === seat && players.length > 1 && <Button variant="secondary" onClick={() => save({ moves: [...moves, 'resign'] })}>Resign</Button>}
      </div>
    </Page>
  );
}
function Computer({ s, kind }: { s: string; kind: Duel }) {
  const [moves, setMoves] = useState<string[]>([]), p = useMemo(() => position(kind, moves), [kind, moves]);
  useEffect(() => {
    if (p.winner !== null || p.turn !== 1) return;
    const t = window.setTimeout(() => { const m = computerMove(kind, moves); if (m) setMoves([...moves, m]); }, 350);
    return () => window.clearTimeout(t);
  }, [kind, moves, p]);
  return (
    <Page>
      <div className="flex items-center gap-2"><Button variant="ghost" size="icon-sm" aria-label="Back to games" onClick={() => openTool('games', s)}><ArrowLeft /></Button><h1 className="text-xl font-bold">{DUELS[kind].name}</h1></div>
      <Status kind={kind} p={p} seat={0} names={['You', 'Computer']} />
      <Board kind={kind} p={p} seat={0} last={moves.at(-1)} onMove={(m) => setMoves([...moves, m])} />
      <div className="flex gap-2">
        {p.turn === 0 && p.passed && <Button onClick={() => setMoves([...moves, 'pass'])}>Pass, you have no move</Button>}
        <Button variant="secondary" onClick={() => setMoves([])}>New game</Button>
        <Button variant="ghost" disabled={moves.length < 2 || p.turn !== 0} onClick={() => setMoves(moves.slice(0, -2))}>Take back</Button>
      </div>
    </Page>
  );
}
export default function Games({ s }: ToolProps) {
  const open = S.tool.item;
  if (open.startsWith('solo:')) { const k = open.slice(5) as Solo, Play = SOLOS[k].play; return <Page><div className="flex items-center gap-2"><Button variant="ghost" size="icon-sm" aria-label="Back to games" onClick={() => openTool('games', s)}><ArrowLeft /></Button><h1 className="text-xl font-bold">{SOLOS[k].name}</h1></div><Play s={s} /></Page>; }
  if (open.startsWith('cpu:')) return <Computer key={open} s={s} kind={open.slice(4) as Duel} />;
  if (open) return <Shared key={open} s={s} id={open} />;
  const games = items(s, 'game').reverse();
  const start = async (kind: Duel) => { const id = await putItem(s, 'game', { kind, players: [S.me], moves: [] }); if (id) openTool('games', s, id); };
  return (
    <Page>
      <section className="space-y-1">
        <h1 className="text-2xl font-extrabold">Two players</h1>
        <ul className="divide-y">{(Object.keys(DUELS) as Duel[]).map((k) => (
          <li key={k} className="flex flex-wrap items-center gap-2 py-3"><span className="min-w-48 flex-1"><b className="block">{DUELS[k].name}</b><span className="text-sm text-muted-foreground">{DUELS[k].about}</span></span>
            {s !== ME && <Button data-start={k} onClick={() => start(k)}>Play a friend</Button>}<Button data-cpu={k} variant="secondary" onClick={() => openTool('games', s, 'cpu:' + k)}>Play the computer</Button></li>
        ))}</ul>
        {s === ME && <p className="text-sm text-muted-foreground">Choose a server at the top to play against someone in it.</p>}
      </section>
      {games.length > 0 && <section className="space-y-1"><h2 className="text-xl font-bold">In this server</h2><ul>{games.map((g) => {
        const { kind, players, moves } = g.d.data, p = position(kind, moves), seat = players.indexOf(S.me);
        return <li key={g.id}><button type="button" data-game className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted" onClick={() => openTool('games', s, g.id)}><span><b>{DUELS[kind].name}</b><span className="block text-sm text-muted-foreground">{players.map((u) => person(u, s).name).join(' against ')}</span></span><span className={cn('text-sm', p.winner === null && players.length > 1 && p.turn === seat ? 'font-bold text-primary' : 'text-muted-foreground')}>{players.length < 2 ? 'Open to join' : p.winner !== null ? 'Finished' : p.turn === seat ? 'Your move' : 'Being played'}</span></button></li>;
      })}</ul></section>}
      <section className="space-y-1">
        <h2 className="text-2xl font-extrabold">On your own</h2>
        <ul className="divide-y">{(Object.keys(SOLOS) as Solo[]).map((k) => {
          const top = items(s, 'score').filter((x) => x.d.data.kind === k).sort((a, b) => b.d.data.n - a.d.data.n)[0];
          return <li key={k} className="flex flex-wrap items-center gap-2 py-3"><span className="min-w-48 flex-1"><b className="block">{SOLOS[k].name}</b><span className="text-sm text-muted-foreground">{SOLOS[k].about}{top && `. Best: ${top.d.data.n} by ${top.by === S.me ? 'you' : person(top.by, s).name}`}</span></span><Button data-solo={k} variant="secondary" onClick={() => openTool('games', s, 'solo:' + k)}>Play</Button></li>;
        })}</ul>
      </section>
    </Page>
  );
}
