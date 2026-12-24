import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { S, ME, items, person, putItem } from '@/lib/engine';
import { addDays, dayKey, fromKey, streak } from '@/lib/days';
import type { Item } from '@/lib/types';
import { cn } from '@/lib/utils';
import Person from '@/views/Person';
import { Empty, Page, Remove, type ToolProps } from './shared';

function Row({ r }: { r: Item<'habit'> }) {
  const today = dayKey(), { title, days } = r.d.data, owner = r.id.split('.')[2] ?? '', mine = owner === S.me, n = streak(days), monday = addDays(today, -((fromKey(today).getDay() + 6) % 7) - 7 * 11);
  const flip = (d: string) => putItem(r.s, 'habit', { title, days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort().slice(-1500) }, r.id);
  return (
    <li data-habit className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
      <div className="flex min-w-48 flex-1 items-center gap-3">
        {mine ? <button type="button" data-tick aria-pressed={days.includes(today)} aria-label={`${title}, done today`} onClick={() => flip(today)} className={cn('grid size-11 shrink-0 place-items-center rounded-full border-2 border-primary text-xl font-bold', days.includes(today) ? 'bg-primary text-primary-foreground' : 'text-transparent hover:text-primary/50')}>✓</button> : <Person user={owner} s={r.s} className="!size-11" />}
        <span className="min-w-0"><b className="block truncate text-lg">{title}</b><span className="text-sm text-muted-foreground">{!mine && `${person(owner, r.s).name}, `}{n ? `${n} ${n === 1 ? 'day' : 'days'} in a row` : 'Not started yet'}</span></span>
      </div>
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" aria-label={`${days.length} days done in total`}>
        {Array.from({ length: 84 }, (_, i) => addDays(monday, i)).map((d) => { const on = days.includes(d), cls = cn('size-3 rounded-[2px]', d > today ? 'bg-transparent' : on ? 'bg-primary' : 'bg-secondary'); return mine && d <= today ? <button key={d} type="button" tabIndex={-1} title={fromKey(d).toLocaleDateString()} aria-label={d} onClick={() => flip(d)} className={cls} /> : <span key={d} className={cls} />; })}
      </div>
      <Remove r={r} name={title} />
    </li>
  );
}
export default function Habits({ s }: ToolProps) {
  const [title, setTitle] = useState(''), rows = items(s, 'habit');
  const mine = rows.filter((r) => r.id.startsWith(`i.habit.${S.me}.`)), theirs = rows.filter((r) => !mine.includes(r));
  const add = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { putItem(s, 'habit', { title: title.trim(), days: [] }); setTitle(''); } };
  return (
    <Page>
      <form className="flex gap-2" onSubmit={add}><Input id="habit-new" aria-label="New habit" placeholder="Something to do every day" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} /><Button type="submit"><Plus />Add habit</Button></form>
      {!mine.length && <Empty>{s === ME ? 'Read, walk, practise. Tick it each day and watch the squares fill in.' : 'Habits you add here are visible to the server, so people can cheer you on. Use “Just me” to keep them private.'}</Empty>}
      <ul className="divide-y">{mine.map((r) => <Row key={r.id} r={r} />)}</ul>
      {theirs.length > 0 && <section><h2 className="text-xl font-bold">Everyone else</h2><ul className="divide-y">{theirs.map((r) => <Row key={r.id} r={r} />)}</ul></section>}
    </Page>
  );
}
