import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { S, everywhere, list, openTool, putItem, spaceName } from '@/lib/engine';
import { addDays, dayKey, dayLabel, fromKey } from '@/lib/days';
import type { App } from '@/lib/items';
import type { Item } from '@/lib/types';
import { cn } from '@/lib/utils';
import { openDialog } from '@/views/Dialogs';
import { LABELS } from './labels';
import { download, Remove, type ToolProps } from './shared';

interface Mark { key: string; day: string; time: string; title: string; s: string; note?: string; ink: string; r?: Item<App>; go?: () => void }
function marks(): Mark[] {
  return [
    ...everywhere('entry').map((r) => ({ key: r.s + r.id, day: r.d.data.day, time: r.d.data.time ?? '', title: r.d.data.title, note: r.d.data.note, s: r.s, ink: LABELS.calendar.ink, r: r })),
    ...everywhere('task').filter((r) => r.d.data.due && r.d.data.col !== 'done').map((r) => ({ key: r.s + r.id, day: r.d.data.due ?? '', time: '', title: r.d.data.title, s: r.s, ink: LABELS.tasks.ink, go: () => openTool('tasks', r.s) })),
    ...S.servers.flatMap((x) => list(x.s, 'event').map((v) => ({ key: x.s + v.id, day: dayKey(v.d.at), time: new Date(v.d.at).toTimeString().slice(0, 5), title: v.d.name, note: v.d.about, s: x.s, ink: LABELS.feed.ink, go: () => openDialog('events', x.s) }))),
  ].sort((a, b) => a.time.localeCompare(b.time));
}
const ics = (all: Mark[]) => {
  const esc = (t: string) => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '');
  const body = all.flatMap((m) => ['BEGIN:VEVENT', `UID:${m.key.replace(/[^\w.-]/g, '')}@dua`, `DTSTAMP:${utc(new Date())}`, m.time ? `DTSTART:${utc(fromKey(m.day, m.time))}` : `DTSTART;VALUE=DATE:${m.day.replace(/-/g, '')}`, `SUMMARY:${esc(m.title)}`, ...(m.note ? [`DESCRIPTION:${esc(m.note)}`] : []), 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dua//Calendar//EN', ...body, 'END:VCALENDAR'].join('\r\n');
};
export default function Calendar({ s }: ToolProps) {
  const today = dayKey(), [month, setMonth] = useState(today.slice(0, 7)), [day, setDay] = useState(today), [f, setF] = useState({ title: '', time: '' });
  const first = fromKey(month + '-01'), start = addDays(month + '-01', -((first.getDay() + 6) % 7)), all = marks();
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)), chosen = all.filter((m) => m.day === day);
  const turn = (n: number) => setMonth(dayKey(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7));
  const add = (e: FormEvent) => { e.preventDefault(); if (f.title.trim()) { putItem(s, 'entry', { title: f.title.trim(), day, time: f.time }); setF({ title: '', time: '' }); } };
  return (
    <div className="grid h-full overflow-auto lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="p-4 md:p-6">
        <div className="mb-3 flex items-center gap-1">
          <h1 className="mr-auto text-2xl font-extrabold">{first.toLocaleDateString([], { month: 'long', year: 'numeric' })}</h1>
          <Button variant="secondary" size="sm" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }}>Today</Button>
          <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => turn(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => turn(1)}><ChevronRight /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Export for another calendar app" title="Export for another calendar app" onClick={() => (all.length ? download('dua-calendar.ics', ics(all), 'text/calendar') : toast('Add something to the calendar first'))}><Download /></Button>
        </div>
        <div className="grid grid-cols-7 text-xs text-muted-foreground">{days.slice(0, 7).map((d) => <span key={d} className="px-1.5 pb-1">{fromKey(d).toLocaleDateString([], { weekday: 'short' })}</span>)}</div>
        <div className="grid grid-cols-7 border-t border-l">
          {days.map((d) => {
            const here = all.filter((m) => m.day === d);
            return (
              <button key={d} type="button" data-day={d} aria-pressed={d === day} aria-label={`${fromKey(d).toLocaleDateString([], { day: 'numeric', month: 'long' })}, ${here.length} planned`} onClick={() => setDay(d)} className={cn('flex min-h-16 flex-col gap-0.5 overflow-hidden border-r border-b p-1 text-left align-top hover:bg-muted md:min-h-24', !d.startsWith(month) && 'text-muted-foreground/60', d === day && 'bg-muted ring-2 ring-primary ring-inset')}>
                <span className={cn('grid size-6 place-items-center text-sm', d === today && 'rounded-full bg-primary font-bold text-primary-foreground')}>{fromKey(d).getDate()}</span>
                {here.slice(0, 3).map((m) => <span key={m.key} className="block w-full truncate rounded-[2px] px-1 text-[11px] leading-4 text-[#ffedcb] max-md:h-1.5 max-md:text-transparent" style={{ background: m.ink }}>{m.title}</span>)}
                {here.length > 3 && <span className="text-[11px] text-muted-foreground max-md:hidden">{here.length - 3} more</span>}
              </button>
            );
          })}
        </div>
      </div>
      <aside className="space-y-4 p-4 md:p-6 lg:border-l">
        <h2 className="text-xl font-bold">{dayLabel(day)}</h2>
        <form className="space-y-2" onSubmit={add}>
          <Input id="entry-title" aria-label="What’s happening" placeholder="What’s happening?" maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          <div className="flex gap-2"><Input aria-label="Time (optional)" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /><Button type="submit">Add</Button></div>
          <p className="text-xs text-muted-foreground">Saved to {spaceName(s)}. The calendar shows every space together, with due tasks and server events.</p>
        </form>
        {!chosen.length && <p className="text-muted-foreground">Nothing planned.</p>}
        <ul className="space-y-1">{chosen.map((m) => (
          <li key={m.key} data-entry className="flex items-start gap-2 border-l-4 py-1 pl-2" style={{ borderColor: m.ink }}>
            <button type="button" disabled={!m.go} onClick={m.go} className="min-w-0 flex-1 text-left"><span className="block break-words">{m.title}</span><span className="text-xs text-muted-foreground">{[m.time, spaceName(m.s)].filter(Boolean).join(', ')}</span></button>
            {m.r && <Remove r={m.r} name={m.title} />}
          </li>
        ))}</ul>
      </aside>
    </div>
  );
}
