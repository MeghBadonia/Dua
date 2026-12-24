import { useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Field from '@/views/Field';
import Person from '@/views/Person';
import { cn } from '@/lib/utils';
import { ME, items, person, putItem, spacePeople } from '@/lib/engine';
import { dayKey, dayLabel } from '@/lib/days';
import type { Column } from '@/lib/items';
import type { Item } from '@/lib/types';
import { Remove, type ToolProps } from './shared';

const COLUMNS: [Column, string, string][] = [['todo', 'To do', 'Nothing to do yet.'], ['doing', 'Doing', 'Drag a task here when you start it.'], ['done', 'Done', 'Finished tasks land here.']];
type Task = Item<'task'>;

function Edit({ t, onClose }: { t: Task; onClose: () => void }) {
  const [f, setF] = useState(t.d.data);
  const save = (e: FormEvent) => { e.preventDefault(); if (f.title.trim()) { putItem(t.s, 'task', { ...f, title: f.title.trim() }, t.id); onClose(); } };
  return (
    <form className="space-y-3" onSubmit={save}>
      <Field label="Task"><Input id="task-edit" maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Due"><Input id="task-due" type="date" value={f.due ?? ''} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
        <Field label="Column"><NativeSelect className="w-full" value={f.col} onChange={(e) => setF({ ...f, col: e.target.value as Column })}>{COLUMNS.map(([k, l]) => <NativeSelectOption key={k} value={k}>{l}</NativeSelectOption>)}</NativeSelect></Field>
      </div>
      {t.s !== ME && <Field label="Who"><NativeSelect className="w-full" value={f.who ?? ''} onChange={(e) => setF({ ...f, who: e.target.value })}><NativeSelectOption value="">Anyone</NativeSelectOption>{spacePeople(t.s).map((u) => <NativeSelectOption key={u} value={u}>{person(u, t.s).name}</NativeSelectOption>)}</NativeSelect></Field>}
      <Field label="Notes"><Textarea maxLength={4000} rows={4} value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      <div className="flex justify-between"><Remove r={t} name={t.d.data.title} after={onClose} /><Button type="submit" className="ml-auto">Save task</Button></div>
    </form>
  );
}
export default function Tasks({ s }: ToolProps) {
  const [title, setTitle] = useState(''), [open, setOpen] = useState(''), [over, setOver] = useState('');
  const all = items(s, 'task').sort((a, b) => a.d.data.ord - b.d.data.ord), editing = all.find((t) => t.id === open);
  const add = (e: FormEvent) => { e.preventDefault(); const t = title.trim(); if (t) { putItem(s, 'task', { title: t, col: 'todo', ord: Date.now() }); setTitle(''); } };
  const move = (id: string, col: Column, before?: Task) => {
    const t = all.find((x) => x.id === id);
    if (!t || t === before) return;
    const column = all.filter((x) => x.d.data.col === col && x.id !== id), i = before ? column.indexOf(before) : -1;
    const next = i >= 0 ? column[i]?.d.data.ord ?? 0 : 0, prev = i > 0 ? column[i - 1]?.d.data.ord ?? 0 : next - 1000;
    putItem(s, 'task', { ...t.d.data, col, ord: before ? (prev + next) / 2 : Date.now() }, id);
  };
  return (
    <div className="flex h-full flex-col">
      <form className="flex shrink-0 gap-2 p-4 md:px-6" onSubmit={add}>
        <Input id="task-new" aria-label="New task" className="max-w-xl" placeholder="What needs doing?" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit"><Plus />Add task</Button>
      </form>
      <div className="grid min-h-0 flex-1 gap-4 overflow-auto px-4 pb-4 md:grid-cols-3 md:px-6">
        {COLUMNS.map(([col, label, empty], ci) => {
          const rows = all.filter((t) => t.d.data.col === col);
          return (
            <section key={col} data-column={col} aria-label={label} className={cn('min-h-32 rounded-md bg-sidebar p-2', over === col && 'ring-2 ring-primary')}
              onDragOver={(e) => { e.preventDefault(); if (over !== col) setOver(col); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(''); }}
              onDrop={(e) => { e.preventDefault(); setOver(''); move(e.dataTransfer.getData('text/plain'), col); }}>
              <h2 className="flex justify-between px-2 py-1.5 font-bold">{label}<span className="font-normal text-muted-foreground">{rows.length}</span></h2>
              {!rows.length && <p className="px-2 py-3 text-sm text-muted-foreground">{empty}</p>}
              <ul className="space-y-1.5">
                {rows.map((t) => {
                  const d = t.d.data, late = !!d.due && d.due < dayKey() && col !== 'done';
                  return (
                    <li key={t.id} data-task draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(''); move(e.dataTransfer.getData('text/plain'), col, t); }}
                      className="group flex items-start gap-1 rounded border bg-card p-2">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(t.id)}>
                        <span className={cn('block break-words', col === 'done' && 'text-muted-foreground line-through')}>{d.title}</span>
                        {d.due && <span className={cn('text-xs', late ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{late ? 'Late, due ' : 'Due '}{dayLabel(d.due).toLowerCase()}</span>}
                      </button>
                      {d.who && <Person user={d.who} s={t.s} className="!size-6" />}
                      <span className="flex">
                        {ci > 0 && <Button variant="ghost" size="icon-xs" aria-label={`Move “${d.title}” to ${COLUMNS[ci - 1]?.[1]}`} onClick={() => move(t.id, COLUMNS[ci - 1]?.[0] ?? 'todo')}><ChevronLeft /></Button>}
                        {ci < 2 && <Button variant="ghost" size="icon-xs" aria-label={`Move “${d.title}” to ${COLUMNS[ci + 1]?.[1]}`} onClick={() => move(t.id, COLUMNS[ci + 1]?.[0] ?? 'done')}><ChevronRight /></Button>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <Dialog open={!!editing} onOpenChange={(o) => !o && setOpen('')}><DialogContent aria-describedby={undefined}><DialogHeader><DialogTitle>Edit task</DialogTitle></DialogHeader>{editing && <Edit key={editing.id} t={editing} onClose={() => setOpen('')} />}</DialogContent></Dialog>
    </div>
  );
}
