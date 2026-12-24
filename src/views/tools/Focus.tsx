import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ME, items } from '@/lib/engine';
import { addDays, dayKey, fromKey } from '@/lib/days';
import { secondsLeft, setLength, setSound, setVolume, startPause, timer, type Sound } from '@/lib/timer';
import { Page } from './shared';

const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const SOUNDS: [Sound, string][] = [['rain', 'Rain'], ['waves', 'Waves'], ['hum', 'Low hum']];
export default function Focus() {
  const left = secondsLeft(), part = 1 - left / (timer.min * 60), done = items(ME, 'focus'), week = Array.from({ length: 7 }, (_, i) => addDays(dayKey(), i - 6));
  const on = (d: string) => done.filter((x) => x.d.data.day === d).reduce((n, x) => n + x.d.data.min, 0), top = Math.max(60, ...week.map(on));
  return (
    <Page>
      <section className="space-y-5">
        <p className="text-muted-foreground">{timer.rest ? 'Break' : 'Focus'}</p>
        <div id="clock" role="timer" className="font-display text-[clamp(5rem,20vw,10rem)] leading-none font-extrabold tabular-nums">{clock(left)}</div>
        <div className="h-3 overflow-hidden rounded-[3px] bg-secondary"><div className="h-full bg-primary" style={{ width: `${part * 100}%` }} /></div>
        <div className="flex flex-wrap gap-2">
          <Button id="focus-go" size="lg" onClick={startPause}>{timer.ends ? <Pause /> : <Play />}{timer.ends ? 'Pause' : 'Start'}</Button>
          <Button size="lg" variant="ghost" onClick={() => setLength(timer.min, timer.rest)}><RotateCcw />Reset</Button>
          <span className="flex-1" />
          {([[15, false], [25, false], [50, false], [5, true]] as const).map(([m, rest]) => <Button key={m} size="lg" variant={timer.min === m ? 'secondary' : 'ghost'} aria-pressed={timer.min === m} onClick={() => setLength(m, rest)}>{rest ? `${m} min break` : `${m} min`}</Button>)}
        </div>
      </section>
      <section className="space-y-3 border-t pt-5">
        <h2 className="text-xl font-bold">Background sound</h2>
        <div className="flex flex-wrap items-center gap-2">{SOUNDS.map(([k, l]) => <Button key={k} variant={timer.sound === k ? 'default' : 'secondary'} aria-pressed={timer.sound === k} onClick={() => setSound(timer.sound === k ? null : k)}>{l}</Button>)}<label className="ml-2 flex items-center gap-2 text-sm">Volume<input type="range" min="0" max="100" value={timer.volume} className="accent-primary" onChange={(e) => setVolume(+e.target.value)} /></label></div>
        <p className="text-sm text-muted-foreground">The timer and sound keep going while you use other tools.</p>
      </section>
      <section className="space-y-3 border-t pt-5">
        <h2 className="text-xl font-bold">{on(dayKey())} minutes today</h2>
        <div className="flex h-36 max-w-lg items-end gap-3">{week.map((d) => <div key={d} className="flex h-full flex-1 flex-col justify-end gap-1 text-center text-xs text-muted-foreground"><span>{on(d) || ''}</span><div className="rounded-[2px] bg-primary" style={{ height: `${Math.max(1, (on(d) / top) * 75)}%` }} />{fromKey(d).toLocaleDateString([], { weekday: 'short' })}</div>)}</div>
      </section>
    </Page>
  );
}
