import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { S, dropItem, items, mayDrop, openTool, person, putItem } from '@/lib/engine';
import { confirmAction } from '@/views/Dialogs';
import type { App, ItemMap } from '@/lib/items';
import type { Item } from '@/lib/types';

export interface ToolProps { s: string }
export type Titled = { [A in App]: ItemMap[A] extends { title: string } ? A : never }[App];
export const by = (r: { s: string; id: string }) => person(r.id.split('.')[2] ?? '', r.s).name;
export const Page = ({ children, wide }: { children: ReactNode; wide?: boolean }) => <div className="h-full overflow-auto"><div className={wide ? 'space-y-5 p-4 md:p-6' : 'mx-auto max-w-3xl space-y-5 p-4 md:p-8'}>{children}</div></div>;
export const Empty = ({ children }: { children: ReactNode }) => <p className="max-w-prose border-l-4 border-primary py-1 pl-3 text-muted-foreground">{children}</p>;

/* The first page of tools that hold several things: make a new one, or open one. */
export function Shelf<A extends Titled>({ s, app, tool, noun, hint, blank, extra }: { s: string; app: A; tool: string; noun: string; hint: string; blank: (title: string) => ItemMap[A]; extra?: ReactNode }) {
  const [title, setTitle] = useState('');
  const rows = [...items(s, app)].reverse();
  const create = async (e: FormEvent) => {
    e.preventDefault();
    const id = await putItem(s, app, blank(title.trim() || `Untitled ${noun}`));
    if (id) { setTitle(''); openTool(tool, s, id); }
  };
  return (
    <Page>
      <form className="flex gap-2" onSubmit={create}>
        <Input id="new-title" aria-label={`Name of the new ${noun}`} placeholder={`Name a new ${noun}`} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" id="new-item"><Plus />Create {noun}</Button>
      </form>
      {extra}
      {!rows.length && <Empty>{hint}</Empty>}
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2">
            <button type="button" data-item className="min-w-0 flex-1 rounded-md px-2 py-3 text-left hover:bg-muted" onClick={() => openTool(tool, s, r.id)}>
              <span className="block truncate font-medium">{(r.d.data).title}</span>
              <span className="text-xs text-muted-foreground">{by(r)}, {new Date(r.d.t).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>
            </button>
            <Remove r={r} name={(r.d.data).title} />
          </li>
        ))}
      </ul>
    </Page>
  );
}
export function Remove({ r, name, after }: { r: Item<App>; name: string; after?: () => void }) {
  if (!mayDrop(r)) return null;
  return <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} onClick={() => confirmAction(`Delete “${name}”?`, r.s === 'me' ? 'It is removed from this device.' : 'It is removed for everyone in this server.', async () => { await dropItem(r); after?.(); })}><Trash2 /></Button>;
}
export function ItemBar<A extends Titled>({ r, app, tool, children }: { r: Item<A>; app: A; tool: string; children?: ReactNode }) {
  const title = (r.d.data).title;
  const save = (v: string) => { const t = v.trim(); if (t && t !== title) putItem(r.s, app, { ...r.d.data, title: t }, r.id); };
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2">
      <Button variant="ghost" size="icon-sm" aria-label="Back to the list" onClick={() => openTool(tool, r.s)}><ArrowLeft /></Button>
      <input key={title} aria-label="Title" defaultValue={title} maxLength={100} className="min-w-24 flex-1 rounded bg-transparent px-1 font-display text-lg font-bold outline-none focus-visible:ring-2 focus-visible:ring-ring" onBlur={(e) => save(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      {children}
      <Remove r={r} name={title} after={() => { if (S.tool.item === r.id) openTool(tool, r.s); }} />
    </div>
  );
}
export const Gone = ({ tool, s }: { tool: string; s: string }) => <Page><Empty>This was deleted, or hasn’t arrived on this device yet.</Empty><Button variant="secondary" onClick={() => openTool(tool, s)}>Back to the list</Button></Page>;
export function download(name: string, content: BlobPart, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'dua' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
