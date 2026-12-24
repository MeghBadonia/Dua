import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import Field from '@/views/Field';
import Person from '@/views/Person';
import { S, ME, items, person, putItem, spacePeople } from '@/lib/engine';
import { balances, money, settleUp, toMinor } from '@/lib/money';
import { cn } from '@/lib/utils';
import { confirmAction } from '@/views/Dialogs';
import { Empty, Page, Remove, type ToolProps } from './shared';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'BDT', 'CAD', 'JPY', 'NPR', 'PKR', 'SGD'];
export default function Split({ s }: ToolProps) {
  const people = spacePeople(s), rows = items(s, 'expense'), name = (u: string) => (u === S.me ? 'You' : person(u, s).name);
  const [f, setF] = useState({ title: '', amt: '', cur: rows.at(-1)?.d.data.cur ?? 'INR', paid: S.me }), [out, setOut] = useState<string[]>([]);
  const among = people.filter((u) => !out.includes(u)), currencies = [...new Set(rows.map((r) => r.d.data.cur))];
  const add = (e: FormEvent) => {
    e.preventDefault();
    const amt = toMinor(f.amt, f.cur);
    if (!f.title.trim() || !(amt > 0)) { toast.error('Say what it was for and how much it cost'); return; }
    if (!among.length) { toast.error('Choose at least one person to split it with'); return; }
    putItem(s, 'expense', { title: f.title.trim(), amt, cur: f.cur, paid: f.paid, among }); setF({ ...f, title: '', amt: '' });
  };
  return (
    <Page>
      <form className="space-y-3" onSubmit={add}>
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem_6rem]">
          <Field label={s === ME ? 'What did you spend on?' : 'What was it for?'}><Input id="cost-title" maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="Amount"><Input id="cost-amt" type="number" inputMode="decimal" min="0" step="any" value={f.amt} onChange={(e) => setF({ ...f, amt: e.target.value })} /></Field>
          <Field label="Currency"><NativeSelect className="w-full" value={f.cur} onChange={(e) => setF({ ...f, cur: e.target.value })}>{CURRENCIES.map((c) => <NativeSelectOption key={c} value={c}>{c}</NativeSelectOption>)}</NativeSelect></Field>
        </div>
        {s !== ME && (
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <Field label="Who paid?"><NativeSelect className="w-full" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })}>{people.map((u) => <NativeSelectOption key={u} value={u}>{name(u)}</NativeSelectOption>)}</NativeSelect></Field>
            <fieldset><legend className="mb-1.5 text-sm font-medium">Split equally between</legend><div className="flex flex-wrap gap-1.5">{people.map((u) => <Button key={u} type="button" size="sm" variant={out.includes(u) ? 'outline' : 'secondary'} aria-pressed={!out.includes(u)} className={cn(out.includes(u) && 'opacity-60')} onClick={() => setOut(out.includes(u) ? out.filter((x) => x !== u) : [...out, u])}><Person user={u} s={s} className="!size-5" />{name(u)}</Button>)}</div></fieldset>
          </div>
        )}
        <Button type="submit" id="cost-add">Add expense</Button>
      </form>
      {!rows.length && <Empty>{s === ME ? 'Track what you spend here. Choose a server at the top to split costs with the people in it.' : 'Trips, rent, dinner. Add what each person paid and Dua works out the fewest payments to settle up.'}</Empty>}
      {currencies.map((cur) => {
        const here = rows.map((r) => r.d.data).filter((d) => d.cur === cur), pays = settleUp(balances(here)), spent = here.filter((d) => !d.settle).reduce((n, d) => n + d.amt, 0);
        return (
          <section key={cur} className="space-y-2">
            <h2 className="flex items-baseline justify-between gap-3 text-xl font-bold">{s === ME ? 'Spent so far' : 'To settle up'}<span className="text-base font-normal text-muted-foreground tabular-nums">{money(spent, cur)}{s !== ME && ' spent in total'}</span></h2>
            {s !== ME && !pays.length && <p className="text-muted-foreground">Everyone is even.</p>}
            {pays.map((p) => (
              <div key={p.from + p.to} data-payment className="flex flex-wrap items-center gap-2 rounded bg-sidebar px-3 py-2">
                <Person user={p.from} s={s} className="!size-6" /><span className="min-w-0 flex-1"><b>{name(p.from)}</b> {p.from === S.me ? 'pay' : 'pays'} <b>{p.to === S.me ? 'you' : name(p.to)}</b></span><b className="tabular-nums">{money(p.amt, cur)}</b>
                {(p.from === S.me || p.to === S.me) && <Button size="sm" variant="secondary" onClick={() => confirmAction('Mark as paid?', `This records that ${money(p.amt, cur)} changed hands. Dua doesn’t move any money.`, () => putItem(s, 'expense', { title: 'Payment', amt: p.amt, cur, paid: p.from, among: [p.to], settle: p.to }))}>Mark as paid</Button>}
              </div>
            ))}
          </section>
        );
      })}
      {rows.length > 0 && <ul className="divide-y">{[...rows].reverse().map((r) => { const d = r.d.data; return (
        <li key={r.id} data-expense className="flex items-center gap-3 py-2">
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{d.settle ? `${name(d.paid)} paid ${d.settle === S.me ? 'you' : name(d.settle)}` : d.title}</span><span className="text-xs text-muted-foreground">{new Date(r.d.t).toLocaleDateString([], { day: 'numeric', month: 'short' })}{!d.settle && s !== ME && `, ${name(d.paid)} paid for ${d.among.length}`}</span></span>
          <span className="tabular-nums">{money(d.amt, d.cur)}</span><Remove r={r} name={d.title} />
        </li>); })}</ul>}
    </Page>
  );
}
