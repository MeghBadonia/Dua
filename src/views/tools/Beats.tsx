import { useEffect, useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, getItem, pref, putItem } from '@/lib/engine';
import { cn } from '@/lib/utils';
import { Gone, ItemBar, Shelf, type ToolProps } from './shared';

const TRACKS: [string, string][] = [['Kick', '#f6b02c'], ['Snare', '#f6b02c'], ['Hat', '#f6b02c'], ['Clap', '#f6b02c'], ['High', '#e8577f'], ['Mid', '#e8577f'], ['Low', '#5fd3cf'], ['Bass', '#5fd3cf']];
const START = ['1000100010001000', '0000100000001000', '1010101010101010', '0000000000000010', '0000000000100000', '0010000000000100', '0000001000000000', '1001000010010000'];
const EMPTY = '0'.repeat(16), PITCH: Record<number, number> = { 4: 587.33, 5: 440, 6: 293.66, 7: 73.42 };

function hit(ctx: AudioContext, out: AudioNode, track: number, t: number) {
  const g = ctx.createGain(); g.connect(out);
  const osc = (type: OscillatorType, from: number, to: number, len: number, vol: number) => {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g); o.start(t); o.stop(t + len);
  };
  const noise = (len: number, vol: number, freq: number, type: BiquadFilterType) => {
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    f.type = type; f.frequency.value = freq; src.buffer = b;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(f).connect(g); src.start(t);
  };
  if (track === 0) osc('sine', 150, 45, 0.35, 0.9);
  else if (track === 1) noise(0.18, 0.5, 1800, 'bandpass');
  else if (track === 2) noise(0.05, 0.25, 7000, 'highpass');
  else if (track === 3) noise(0.12, 0.5, 1100, 'bandpass');
  else { const f = PITCH[track] ?? 440; osc(track === 7 ? 'sawtooth' : 'triangle', f, f, track === 7 ? 0.28 : 0.4, track === 7 ? 0.22 : 0.3); }
}
function Machine({ s, id }: { s: string; id: string }) {
  const r = getItem(s, 'beat', id), data = r?.d.data, [playing, setPlaying] = useState(false), [step, setStep] = useState(-1);
  const live = useRef(data);
  useEffect(() => { live.current = data; });
  useEffect(() => {
    if (!playing) return;
    const ctx = new AudioContext(), out = ctx.createGain(), timers = new Set<number>();
    out.gain.value = pref('mute') ? 0 : 0.7 * (pref('outputVolume') / 100); out.connect(ctx.destination); ctx.resume();
    let at = ctx.currentTime + 0.06, i = 0;
    // notes are booked a little ahead, so a busy page doesn't make the beat stumble
    const book = () => {
      while (at < ctx.currentTime + 0.15) {
        const d = live.current, now = i;
        if (d) TRACKS.forEach((_, k) => { if (d.rows[k]?.[now] === '1') hit(ctx, out, k, at); });
        const t = window.setTimeout(() => { timers.delete(t); setStep(now); }, Math.max(0, (at - ctx.currentTime) * 1000)); timers.add(t);
        at += 15 / (d?.bpm ?? 100); i = (i + 1) % 16;
      }
    };
    book();
    const loop = window.setInterval(book, 25);
    return () => { window.clearInterval(loop); timers.forEach((t) => window.clearTimeout(t)); ctx.close(); setStep(-1); };
  }, [playing]);
  if (!r || !data) return <Gone tool="beats" s={s} />;
  const save = (patch: Partial<typeof data>) => putItem(s, 'beat', { ...data, ...patch }, id);
  const flip = (k: number, i: number) => save({ rows: data.rows.map((row, j) => (j === k ? row.slice(0, i) + (row[i] === '1' ? '0' : '1') + row.slice(i + 1) : row)) });
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="beat" tool="beats" />
      <div className="min-h-0 flex-1 space-y-5 overflow-auto p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Button id="beat-play" size="lg" onClick={() => setPlaying(!playing)}>{playing ? <Square /> : <Play />}{playing ? 'Stop' : 'Play'}</Button>
          <label className="flex items-center gap-3">Speed<input type="range" min="60" max="180" className="accent-primary" key={data.bpm} defaultValue={data.bpm} onPointerUp={(e) => save({ bpm: +e.currentTarget.value })} onKeyUp={(e) => save({ bpm: +e.currentTarget.value })} /><span className="tabular-nums">{data.bpm} beats a minute</span></label>
          <Button variant="secondary" onClick={() => save({ rows: TRACKS.map(() => Array.from({ length: 16 }, (_, i) => (Math.random() < (i % 4 ? 0.14 : 0.34) ? '1' : '0')).join('')) })}>Surprise me</Button>
          <Button variant="ghost" onClick={() => save({ rows: TRACKS.map(() => EMPTY) })}>Clear</Button>
        </div>
        <div className="overflow-x-auto pb-2"><div className="min-w-[46rem] space-y-1.5">{TRACKS.map(([name, ink], k) => (
          <div key={name} className="flex items-center gap-1.5"><span className="w-14 shrink-0 text-sm">{name}</span>{Array.from({ length: 16 }, (_, i) => {
            const on = data.rows[k]?.[i] === '1';
            return <button key={i} type="button" data-step={`${k}-${i}`} aria-label={`${name}, step ${i + 1}`} aria-pressed={on} onClick={() => flip(k, i)} className={cn('h-10 flex-1 rounded-[3px]', i % 4 === 0 && i > 0 && 'ml-2', !on && (step === i ? 'bg-muted-foreground/60' : 'bg-secondary hover:bg-accent'))} style={on ? { background: ink, filter: step === i ? 'brightness(1.35)' : undefined } : undefined} />;
          })}</div>
        ))}</div></div>
      </div>
    </div>
  );
}
export default function Beats({ s }: ToolProps) {
  if (S.tool.item) return <Machine key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="beat" tool="beats" noun="beat" hint="Sixteen steps, eight sounds. In a server, everyone can change the beat while it plays." blank={(title) => ({ title, bpm: 104, rows: START })} />;
}
