import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import { S, get, put, nameOf } from '@/lib/store';
import * as net from '@/lib/net';
import { SOUNDS, sound, watch } from '@/lib/media';
import { Page } from '@/views/Us';

export const TRUTH = ['What was your first impression of me?', 'What small thing I do makes you happiest?', 'What are you secretly worried about lately?', 'Which memory of us do you replay most?', 'What is something you want to try together?', 'When did you know you liked me?', 'What should I do more often?'];
export const DARE = ['Do your best impression of me.', 'Send me the last photo you took.', 'Sing me one line of any song.', 'Say three things you love about me without pausing.', 'Make your silliest face for 10 seconds.', 'Show me something near you that reminds you of us.', 'Talk in a movie-trailer voice for one minute.'];
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
const THISTHAT = [['Beach 🏖️', 'Mountains ⛰️'], ['Night owl 🌙', 'Early bird 🌅'], ['Sweet 🍰', 'Spicy 🌶️'], ['Movie at home 🛋️', 'Cinema 🎬'], ['Call 📞', 'Text 💬'], ['Dogs 🐶', 'Cats 🐱'], ['Surprise 🎁', 'Plan it together 🗓️'], ['Road trip 🚗', 'Flight ✈️']];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function TicTacToe() {
  const g = get('ttt')?.d || { b: Array(9).fill(''), turn: [S.me, S.partner].sort()[0] };
  const won = LINES.map((l) => l.every((i) => g.b[i] && g.b[i] === g.b[l[0]]) && g.b[l[0]]).find(Boolean);
  const mark = (w) => (w === [S.me, S.partner].sort()[0] ? '❤️' : '⭐');
  return (
    <Card className="space-y-2">
      <CardTitle>Tic-tac-toe</CardTitle>
      <p className="text-sm">{won ? `${nameOf(won)} wins ${mark(won)}` : g.b.every(Boolean) ? 'Draw' : `${g.turn === S.me ? 'Your' : nameOf(g.turn) + '’s'} turn (you are ${mark(S.me)})`}</p>
      <div className="grid w-fit grid-cols-3 gap-1.5">{g.b.map((v, i) => <Button key={i} data-cell={i} variant="secondary" className="size-20 text-3xl" onClick={() => { if (v || won || g.turn !== S.me) return; const b = [...g.b]; b[i] = S.me; put('ttt', { b, turn: S.partner }, 'ttt'); }}>{v && mark(v)}</Button>)}</div>
      <Button variant="outline" onClick={() => put('ttt', { b: Array(9).fill(''), turn: S.me }, 'ttt')}>New game</Button>
    </Card>
  );
}
function ThisOrThat() {
  const n = get('tot')?.d.n || 0, pair = THISTHAT[n % THISTHAT.length], mine = get(`tot-${n}-${S.me}`)?.d.c, theirs = get(`tot-${n}-${S.partner}`)?.d.c;
  return (
    <Card className="space-y-2">
      <CardTitle>This or that</CardTitle>
      <div className="flex flex-wrap gap-2">{pair.map((p, i) => <Button key={p} variant={mine === i ? 'default' : 'secondary'} onClick={() => put('tot', { c: i }, `tot-${n}-${S.me}`)}>{p}</Button>)}</div>
      <p className="text-sm text-muted-foreground">{mine == null ? (theirs == null ? '' : `${nameOf(S.partner)} has picked.`) : theirs == null ? 'Waiting for their pick…' : mine === theirs ? 'You match! 💞' : `${nameOf(S.partner)} picked ${pair[theirs]}`}</p>
      <Button variant="outline" onClick={() => put('tot', { n: n + 1 }, 'tot')}>Next question</Button>
    </Card>
  );
}
function WatchTogether() {
  const ref = useRef(null), quiet = useRef(0);
  const [src, setSrc] = useState('');
  useEffect(() => {
    watch.handler = (m) => {
      const v = ref.current;
      if (!v.src) return toast(`${nameOf(S.partner)} is watching. Open the same file.`);
      quiet.current = Date.now() + 700;
      if (Math.abs(v.currentTime - m.at) > 0.6) v.currentTime = m.at;
      m.paused ? v.pause() : v.play().catch(() => toast('Press play once to allow playback'));
    };
    return () => { watch.handler = null; };
  }, []);
  const sync = () => { if (Date.now() > quiet.current) net.send({ t: 'watch', at: ref.current.currentTime, paused: ref.current.paused }); };
  return (
    <Card className="col-span-full space-y-2">
      <CardTitle>Watch together</CardTitle>
      <p className="text-sm text-muted-foreground">Each of you opens the same video file. Play, pause and seek stay in sync.</p>
      <Input type="file" accept="video/*,audio/*" onChange={(e) => e.target.files[0] && setSrc(URL.createObjectURL(e.target.files[0]))} />
      <video ref={ref} src={src || undefined} controls playsInline className="max-h-[60vh] w-full rounded-lg bg-black" onPlay={sync} onPause={sync} onSeeked={sync} />
    </Card>
  );
}
export default function Play() {
  const [td, setTd] = useState('');
  const draw = (kind) => { const text = `${nameOf(S.me)} drew ${kind}: ${pick(kind === 'truth' ? TRUTH : DARE)}`; setTd(text); net.send({ t: 'td', text }); };
  return (
    <Page>
      <TicTacToe />
      <Card className="space-y-2"><CardTitle>Truth or dare</CardTitle><div className="flex gap-2"><Button variant="secondary" onClick={() => draw('truth')}>Truth</Button><Button variant="secondary" onClick={() => draw('dare')}>Dare</Button></div><p className="text-sm">{td}</p></Card>
      <ThisOrThat />
      <Card><CardTitle>Soundboard</CardTitle><div className="flex flex-wrap gap-2">{Object.keys(SOUNDS).map((n) => <Button key={n} variant="secondary" onClick={() => sound(n)}>{n}</Button>)}</div></Card>
      <WatchTogether />
    </Page>
  );
}
