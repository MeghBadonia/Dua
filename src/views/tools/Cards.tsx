import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/views/Field';
import { S, ME, getItem, items, putItem } from '@/lib/engine';
import { addDays, dayKey, dayLabel } from '@/lib/days';
import type { Item } from '@/lib/types';
import { Empty, Gone, ItemBar, Remove, Shelf, type ToolProps } from './shared';

const GAPS = [0, 1, 2, 4, 8, 16, 32, 64, 120, 200, 365]; // days until a card comes back, after each right answer
const reviewId = (card: string) => `i.review.${S.me}.${card}`;
function Deck({ s, id }: { s: string; id: string }) {
  const [f, setF] = useState({ q: '', a: '' }), [bulk, setBulk] = useState<string | null>(null), [queue, setQueue] = useState<Item<'card'>[] | null>(null), [shown, setShown] = useState(false);
  const r = getItem(s, 'deck', id);
  if (!r) return <Gone tool="cards" s={s} />;
  const today = dayKey(), cards = items(s, 'card').filter((c) => c.d.data.deck === id), info = (c: string) => getItem(ME, 'review', reviewId(c))?.d.data;
  const due = cards.filter((c) => (info(c.id)?.due ?? today) <= today), next = cards.map((c) => info(c.id)?.due).filter((d) => !!d).sort()[0];
  const add = (e: FormEvent) => { e.preventDefault(); if (f.q.trim() && f.a.trim()) { putItem(s, 'card', { deck: id, q: f.q.trim(), a: f.a.trim() }); setF({ q: '', a: '' }); document.getElementById('card-q')?.focus(); } };
  const addMany = async () => {
    const rows = (bulk ?? '').split('\n').map((l) => l.split(/\t| = | - /)).filter((x) => x.length > 1 && x[0]?.trim());
    if (!rows.length) { toast.error('Put one card on each line, like: water = पानी'); return; }
    for (const [q = '', ...a] of rows.slice(0, 300)) await putItem(s, 'card', { deck: id, q: q.trim().slice(0, 1000), a: a.join(' ').trim().slice(0, 2000) });
    setBulk(null); toast(`${Math.min(300, rows.length)} cards added`);
  };
  const card = queue?.[0];
  const answer = (right: boolean) => {
    if (!queue || !card) return;
    const box = right ? Math.min(GAPS.length - 1, (info(card.id)?.box ?? 0) + 1) : 0;
    putItem(ME, 'review', { card: card.id, box, due: addDays(today, GAPS[box] ?? 1) }, reviewId(card.id));
    setShown(false); setQueue(right ? queue.slice(1) : [...queue.slice(1), card]);
  };
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="deck" tool="cards" />
      <div className="mx-auto min-h-0 w-full max-w-3xl flex-1 space-y-6 overflow-auto p-4 md:p-8">
        {card ? (
          <div className="space-y-4">
            <p className="text-muted-foreground">{queue?.length} to go</p>
            <button type="button" id="card-flip" onClick={() => setShown(true)} className="block min-h-64 w-full rounded-[3px] bg-[#ffedcb] p-8 text-center text-[#27306b]"><span className="block font-display text-3xl font-bold break-words whitespace-pre-wrap">{card.d.data.q}</span>{shown ? <span className="mt-6 block border-t-2 border-[#27306b]/30 pt-6 text-xl break-words whitespace-pre-wrap">{card.d.data.a}</span> : <span className="mt-8 block">Tap to see the answer</span>}</button>
            {shown && <div className="flex gap-2"><Button id="card-wrong" variant="secondary" className="h-12 flex-1" onClick={() => answer(false)}>Didn’t know it</Button><Button id="card-right" className="h-12 flex-1" onClick={() => answer(true)}>Knew it</Button></div>}
            <Button variant="ghost" onClick={() => setQueue(null)}>Stop here</Button>
          </div>
        ) : (
          <>
            {cards.length > 0 && <div className="flex flex-wrap items-center gap-4"><Button id="cards-start" size="lg" disabled={!due.length} onClick={() => { setShown(false); setQueue([...due].sort(() => Math.random() - 0.5)); }}>Study {due.length} {due.length === 1 ? 'card' : 'cards'}</Button><p className="text-muted-foreground">{due.length ? 'Cards you know come back later and later.' : `All done. More on ${next ? dayLabel(next).toLowerCase() : 'another day'}.`}</p></div>}
            <form className="space-y-3" onSubmit={add}>
              <div className="grid gap-3 sm:grid-cols-2"><Field label="Front"><Input id="card-q" maxLength={1000} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></Field><Field label="Back"><Input id="card-a" maxLength={2000} value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></Field></div>
              <div className="flex gap-2"><Button type="submit">Add card</Button><Button type="button" variant="ghost" onClick={() => setBulk(bulk === null ? '' : null)}>Add many at once</Button></div>
            </form>
            {bulk !== null && <div className="space-y-2"><Textarea aria-label="Cards, one per line" rows={6} placeholder={'water = पानी\nsky = आकाश'} value={bulk} onChange={(e) => setBulk(e.target.value)} /><Button variant="secondary" onClick={addMany}>Add these cards</Button></div>}
            {!cards.length && <Empty>Add a question and its answer. Everyone in the server studies the same deck, and your progress stays private.</Empty>}
            <ul className="divide-y">{cards.map((c) => <li key={c.id} className="flex items-center gap-3 py-2"><span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-2"><b className="break-words">{c.d.data.q}</b><span className="break-words text-muted-foreground">{c.d.data.a}</span></span><Remove r={c} name={c.d.data.q} /></li>)}</ul>
          </>
        )}
      </div>
    </div>
  );
}
export default function Cards({ s }: ToolProps) {
  if (S.tool.item) return <Deck key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="deck" tool="cards" noun="deck" hint="Words, dates, formulas. Study a little each day and Dua brings back each card just before you’d forget it." blank={(title) => ({ title })} />;
}
