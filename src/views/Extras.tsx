import type { FileMeta } from '@/lib/types';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Volume2, Sticker, BarChart3, Bookmark, Trash2, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import * as vault from '@/lib/vault';
import { BUILTIN } from '@/lib/sounds';
import { S, get, list, put, open, rank, person, expressions, fireSound, fileURL, pref, setPrefs, sendMessage, can, saveLocal } from '@/lib/engine';

export function MediaImage({ file, s, className, alt }: { file?: FileMeta; s: string; className?: string; alt?: string }) {
  const [url, setUrl] = useState<string | null>(null), rev = S.filesRev; // rev changes when a file arrives
  useEffect(() => { let live = true; if (file) fileURL(file, s).then((u) => live && setUrl(u)); return () => { live = false; }; }, [file, s, rev]);
  return url ? <img src={url} alt={alt} title={alt} className={className} /> : <span className="text-xs text-muted-foreground">{alt}</span>;
}

export function Soundboard() {
  const s = S.voice?.s;
  if (!s) return null;
  const custom = expressions(s, 'sound');
  const pad = (id: string, emoji: string, name: string) => (
    <div key={id} className="relative">
      <Button variant="secondary" data-sound={id} className="h-20 w-full flex-col gap-1 px-1 whitespace-normal" onClick={() => fireSound(id)}><span className="text-2xl leading-none">{emoji}</span><span className="line-clamp-2 text-xs leading-tight">{name}</span></Button>
      <button type="button" title="Play this when I join voice" aria-label={`Use ${name} as my entrance sound`} aria-pressed={pref('entrance') === id} className={pref('entrance') === id ? 'absolute right-1 top-0.5 text-primary' : 'absolute right-1 top-0.5 text-muted-foreground/40'} onClick={() => setPrefs({ entrance: pref('entrance') === id ? '' : id })}>★</button>
    </div>
  );
  return (
    <Popover>
      <PopoverTrigger asChild><Button id="v-board" size="icon" variant="secondary" aria-label="Soundboard" title="Soundboard"><Volume2 /></Button></PopoverTrigger>
      <PopoverContent side="top" className="w-80 space-y-2">
        {!can(s, 'sounds') ? <p className="text-sm text-muted-foreground">The soundboard is turned off for members here.</p> : (
          <>
            <div className="grid max-h-72 grid-cols-3 gap-1.5 overflow-auto">
              {custom.map((x) => pad(x.id, x.d.emoji || '🔊', x.d.name))}
              {Object.entries(BUILTIN).map(([id, b]) => pad(id, b.emoji, b.name))}
            </div>
            <label className="block text-xs text-muted-foreground">Soundboard volume<input type="range" min="0" max="100" className="w-full accent-primary" value={pref('boardVolume')} onChange={(e) => setPrefs({ boardVolume: +e.target.value })} /></label>
            <p className="text-xs text-muted-foreground">★ picks your entrance sound. Add your own in Server settings.</p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function StickerButton({ s, c }: { s: string; c: string }) {
  const [shown, setShown] = useState(false);
  const stickers = expressions(s, 'sticker');
  return (
    <Popover open={shown} onOpenChange={setShown}>
      <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Stickers"><Sticker /></Button></PopoverTrigger>
      <PopoverContent align="end" className="grid max-h-72 w-72 grid-cols-3 gap-1 overflow-auto p-2">
        {!stickers.length && <p className="col-span-3 text-sm text-muted-foreground">No stickers yet. Add some in Server settings.</p>}
        {stickers.map((k) => <Button key={k.id} variant="ghost" data-sticker={k.d.name} className="h-24 p-1" onClick={() => { sendMessage(s, c, '', { sticker: k.id }); setShown(false); }}><MediaImage file={k.d.file} s={s} alt={k.d.name} className="max-h-full" /></Button>)}
      </PopoverContent>
    </Popover>
  );
}

export function PollButton({ s, c }: { s: string; c: string }) {
  const [shown, setShown] = useState(false), [q, setQ] = useState(''), [options, setOptions] = useState(['', '']);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = options.map((o) => o.trim()).filter(Boolean);
    if (!q.trim() || filled.length < 2) { toast.error('Add a question and at least two options'); return; }
    sendMessage(s, c, '', { poll: { q: q.trim(), options: filled } });
    setShown(false); setQ(''); setOptions(['', '']);
  };
  return (
    <Dialog open={shown} onOpenChange={setShown}>
      <DialogTrigger asChild><Button id="poll" variant="ghost" size="icon-sm" aria-label="Create poll"><BarChart3 /></Button></DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Create a poll</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={submit}>
          <Input id="poll-q" placeholder="Question" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} />
          {options.map((o, i) => <Input key={i} data-option placeholder={`Option ${i + 1}`} maxLength={80} value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />)}
          <div className="flex justify-between">
            <Button type="button" variant="ghost" size="sm" disabled={options.length >= 8} onClick={() => setOptions([...options, ''])}><Plus />Add option</Button>
            <Button type="submit" id="poll-send">Post poll</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Events({ s }: { s: string }) {
  const [f, setF] = useState({ name: '', at: '', about: '' });
  const events = list(s, 'event').sort((a, b) => a.d.at - b.d.at);
  const create = (e: FormEvent) => {
    e.preventDefault();
    const at = new Date(f.at).getTime();
    if (!f.name.trim() || !at) { toast.error('Give the event a name and time'); return; }
    put(s, 'event', { name: f.name.trim(), about: f.about, at, t: Date.now() }, 'v.' + vault.uid(6));
    setF({ name: '', at: '', about: '' });
  };
  return (
    <div className="space-y-3">
      {!events.length && <p className="text-sm text-muted-foreground">No events planned.</p>}
      {events.map((v) => {
        const going = list(s, 'rsvp').filter((r) => r.d.event === v.id), mine = `y.${S.me}.${v.id}`;
        return (
          <div key={v.id} data-event className="space-y-1 rounded-lg border p-3 text-sm">
            <div className="flex items-start justify-between gap-2"><b>{v.d.name}</b>{(rank(s, S.me) >= 1 || v.author === S.me) && <Button size="icon-xs" variant="ghost" aria-label="Delete event" onClick={() => put(s, 'event', v.d, v.id, true)}><Trash2 /></Button>}</div>
            <div className="text-muted-foreground">{new Date(v.d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</div>
            {v.d.about && <p>{v.d.about}</p>}
            <div className="flex gap-2">
              <Button size="xs" variant={get(s, 'rsvp', mine) ? 'default' : 'secondary'} onClick={() => put(s, 'rsvp', { event: v.id }, mine, !!get(s, 'rsvp', mine))}>Interested ({going.length})</Button>
              {v.d.at > Date.now() && <Button size="xs" variant="ghost" onClick={() => { saveLocal('reminders', [...S.reminders, { at: v.d.at, text: v.d.name }]); toast('You will be reminded while Dua is open'); }}>Remind me</Button>}
            </div>
          </div>
        );
      })}
      {can(s, 'events') && (
        <form className="space-y-2 border-t pt-3" onSubmit={create}>
          <Label>New event</Label>
          <Input id="event-name" placeholder="Name" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <Input id="event-at" type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} />
          <Textarea placeholder="Details" maxLength={300} value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} />
          <Button type="submit" id="event-create" size="sm">Create event</Button>
        </form>
      )}
    </div>
  );
}

export function Saved({ onOpen }: { onOpen: () => void }) {
  const items = S.saved.flatMap((x) => { const m = get(x.s, 'msg', x.id); return m ? [{ ...x, m }] : []; });
  return (
    <div className="space-y-2 overflow-auto px-4 pb-4">
      {!items.length && <p className="text-sm text-muted-foreground">Right-click a message and choose Save to keep it here. Only you can see this list.</p>}
      {items.map(({ s, id, m }) => (
        <div key={s + id} className="flex gap-2 rounded-lg border p-3 text-sm">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { open(s, m.d.c); onOpen(); }}>
            <div className="flex items-center gap-1 font-medium"><Bookmark className="size-3" />{person(m.by, s).name}</div>
            <div className="break-words">{m.d.text || m.d.file?.name || m.d.poll?.q || 'Sticker'}</div>
          </button>
          <Button size="icon-xs" variant="ghost" aria-label="Remove" onClick={() => saveLocal('saved', S.saved.filter((x) => x.s !== s || x.id !== id))}><X /></Button>
        </div>
      ))}
    </div>
  );
}
