import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import { S, all, get, put, remove, nameOf, today } from '@/lib/store';
import { FEELS, sendFeel } from '@/lib/media';

const QUESTIONS = ['What made you smile today?', 'What is your favourite memory of us this month?', 'Where should our next trip be?', 'What song reminds you of me?', 'What is one thing you need from me this week?', 'What did you dream of being as a child?', 'Describe our perfect lazy Sunday.', 'What are you proud of me for?', 'What food could we cook together?', 'What tradition should we start?'];
const daysTo = (d) => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
export const Page = ({ children }) => <div className="h-full overflow-auto p-3"><div className="mx-auto grid max-w-5xl items-start gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))]">{children}</div></div>;
const Box = ({ title, children }) => <Card className="space-y-2"><CardTitle>{title}</CardTitle>{children}</Card>;
const Item = ({ r, children }) => <div className="flex items-center gap-2 border-b py-1 text-sm">{children}<Button size="sm" variant="ghost" aria-label="Delete" onClick={() => confirm('Delete for both of you?') && remove(r.id)}>✕</Button></div>;

// small form: optional date field + one text field
function Add({ id, placeholder, button, date, long, onAdd }) {
  const [text, setText] = useState(''), [when, setWhen] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (date && !when) return toast('Pick a date');
    onAdd(text.trim(), when); setText('');
  };
  const Field = long ? Textarea : Input;
  return <form onSubmit={submit} className="flex flex-wrap gap-2"><Field id={id} className="flex-1 basis-40" maxLength={long ? 4000 : 500} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />{date && <Input type="date" className="w-auto" value={when} onChange={(e) => setWhen(e.target.value)} />}<Button type="submit" id={id + '-go'} variant="secondary">{button}</Button></form>;
}
export default function Us() {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  const c = get('couple')?.d || {}, setCouple = (patch) => put('couple', { ...get('couple')?.d, ...patch }, 'couple');
  let anniv = '';
  if (c.since) {
    const s = new Date(c.since + 'T00:00'), now = new Date(today() + 'T00:00'), next = new Date(now.getFullYear(), s.getMonth(), s.getDate());
    if (next < now) next.setFullYear(next.getFullYear() + 1);
    const n = Math.round((next - now) / 864e5);
    anniv = n ? `Anniversary in ${n} days` : 'Happy anniversary! 🎉';
  }
  const ms = c.nextAt ? new Date(c.nextAt) - Date.now() : null;
  const left = ms == null ? '–' : ms <= 0 ? 'It’s time 💕' : ms > 864e5 ? `${Math.floor(ms / 864e5)}d ${Math.floor(ms / 36e5) % 24}h` : `${Math.floor(ms / 36e5)}h ${Math.floor(ms / 6e4) % 60}m`;
  const q = QUESTIONS[Math.floor(Date.parse(today()) / 864e5) % QUESTIONS.length];
  const mine = get(`ans-${today()}-${S.me}`), theirs = get(`ans-${today()}-${S.partner}`);
  return (
    <Page>
      <Box title="Days together">
        <div id="days" className="text-4xl font-bold text-primary">{c.since ? Math.max(0, -daysTo(c.since)) : '–'}</div>
        <p className="text-sm text-muted-foreground">{anniv}</p>
        <Input id="since" type="date" value={c.since || ''} onChange={(e) => setCouple({ since: e.target.value })} />
      </Box>
      <Box title="Next date">
        <div className="text-4xl font-bold text-primary">{left}</div>
        <p className="text-sm">{c.nextWhat}</p>
        <Input placeholder="Movie night" defaultValue={c.nextWhat} onBlur={(e) => e.target.value !== (c.nextWhat || '') && setCouple({ nextWhat: e.target.value })} />
        <Input type="datetime-local" value={c.nextAt || ''} onChange={(e) => setCouple({ nextAt: e.target.value })} />
      </Box>
      <Box title="Send a feeling"><div className="flex flex-wrap gap-2">{Object.entries(FEELS).map(([e, t]) => <Button key={e} size="icon" variant="secondary" title={t} onClick={() => sendFeel(e)}>{e}</Button>)}</div></Box>
      <Box title="Today’s mood">
        <div className="flex flex-wrap gap-2">{['🥰', '😊', '😌', '😴', '😔', '😤', '🤒', '🤩'].map((m) => <Button key={m} size="icon" variant="secondary" onClick={() => put('mood', { m, t: Date.now() }, `mood-${S.me}-${today()}`)}>{m}</Button>)}</div>
        {[S.me, S.partner].map((w) => <p key={w} className="text-sm">{nameOf(w)}: {get(`mood-${w}-${today()}`)?.d.m || 'not set'}</p>)}
      </Box>
      <Box title="Daily question">
        <p className="text-sm">{q}</p>
        <Add id="dqin" placeholder="Your answer" button="Answer" onAdd={(a) => put('answer', { a, t: Date.now() }, `ans-${today()}-${S.me}`)} />
        <div id="dqout" className="text-sm">
          {mine ? <><p>You: {mine.d.a}</p><p>{theirs ? `${nameOf(S.partner)}: ${theirs.d.a}` : `Waiting for ${nameOf(S.partner)}…`}</p></>
            : <p className="text-muted-foreground">{theirs ? `${nameOf(S.partner)} answered. Answer to reveal it.` : 'Answers show once you both reply.'}</p>}
        </div>
      </Box>
      <Box title="Love notes">
        <Add id="notein" placeholder="Leave a little note" button="Pin" onAdd={(text) => put('note', { text, t: Date.now() })} />
        {all('note').reverse().map((r) => <Item key={r.id} r={r}><span className="flex-1">{r.d.text} — {nameOf(r.by)}</span></Item>)}
      </Box>
      <Box title="Bucket list">
        <Add id="todoin" placeholder="See the northern lights" button="Add" onAdd={(text) => put('todo', { text, done: false, t: Date.now() })} />
        <div id="todos">{all('todo').map((r) => <Item key={r.id} r={r}><input type="checkbox" checked={!!r.d.done} onChange={() => put('todo', { ...r.d, done: !r.d.done }, r.id)} /><span className={r.d.done ? 'flex-1 line-through opacity-60' : 'flex-1'}>{r.d.text}</span></Item>)}</div>
      </Box>
      <Box title="Our calendar">
        <Add id="evin" date placeholder="Birthday, trip…" button="Add" onAdd={(text, date) => put('event', { text, date, t: Date.now() })} />
        {all('event').sort((a, b) => a.d.date.localeCompare(b.d.date)).map((r) => { const n = daysTo(r.d.date); return <Item key={r.id} r={r}><span className="flex-1">{r.d.date} · {r.d.text} ({n === 0 ? 'today' : n > 0 ? `in ${n} days` : `${-n} days ago`})</span></Item>; })}
      </Box>
      <Box title="Time capsule">
        <Add id="capin" long date placeholder="A letter that opens later" button="Seal" onAdd={(text, open) => put('capsule', { text, open, t: Date.now() })} />
        {all('capsule').map((r) => <Item key={r.id} r={r}><span className="flex-1">{daysTo(r.d.open) > 0 ? `🔒 From ${nameOf(r.by)}, opens ${r.d.open}` : `💌 ${nameOf(r.by)}: ${r.d.text}`}</span></Item>)}
      </Box>
    </Page>
  );
}
