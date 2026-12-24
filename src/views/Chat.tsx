import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import type { FileMeta, Rec, ServerData } from '@/lib/types';
import { toast } from 'sonner';
import { SmilePlus, Reply, Pencil, Trash2, Pin, Paperclip, Send, Mic, X, FileIcon, UserPlus, Bookmark, Clock, Forward, Hand, SquareCheck, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger, ContextMenuSub, ContextMenuSubTrigger, ContextMenuSubContent } from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { S, get, list, put, rank, isDM, dmPeer, person, members, markRead, mentions, typing, typers, sendMessage, fileURL, safeMime, pref, isBlocked, cfg, can, findEmoji, expressions, automodded, saveLocal, putItem } from '@/lib/engine';
import { command, COMMANDS } from '@/lib/commands';
import { MediaImage, StickerButton, PollButton } from '@/views/Extras';
import Person from '@/views/Person';
import UserMenu from '@/views/UserMenu';
import { composer } from '@/views/composer';
import { confirmAction, openDialog } from '@/views/Dialogs';

const QUICK = ['👍', '❤️', '😂', '🎉', '👀', '🔥'];
const EMOJI = '😀 😂 🙂 😉 😊 😍 😎 🤔 😐 🙄 😴 😢 😭 😡 🤯 🥳 👍 👎 👏 🙌 🙏 💪 👀 🔥 ✨ 🎉 ❤️ 💯 ✅ ❌ 🚀 🐛 ☕ 🍕'.split(' ');

function Spoiler({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return shown || pref('spoilers') ? <span className="rounded bg-muted px-1">{children}</span> : <button type="button" data-spoiler className="rounded bg-muted-foreground/60 px-1 text-transparent select-none" aria-label="Show spoiler" onClick={() => setShown(true)}>{children}</button>;
}
const SMILES: Record<string, string> = { ':)': '🙂', ':-)': '🙂', ':(': '🙁', ':D': '😄', ';)': '😉', ':P': '😛', '<3': '❤️', ':O': '😮' };
const emojify = (t: string) => (pref('emoticons') && !t.includes('`') ? t.replace(/(^|\s)(:-\)|:\)|:\(|:D|;\)|:P|<3|:O)(?=\s|$)/g, (_, a: string, e: string) => a + SMILES[e]) : t);

export function rich(text: string, s: string) {
  return text.split(/(```[\s\S]+?```|`[^`\n]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|~~[^~]+~~|\|\|[^|]+\|\||https?:\/\/\S+|@[\p{L}\p{N}_]+|:[a-zA-Z0-9_]{1,32}:|^> .*(?:\n|$)|^#{1,3} .*(?:\n|$))/gmu).filter(Boolean).map((t, i) => {
    if (t.startsWith('```') && t.endsWith('```') && t.length > 6) return <pre key={i} className="my-1 overflow-x-auto rounded-md border bg-muted p-2 font-mono text-xs">{t.slice(3, -3).trim()}</pre>;
    if (/^`.+`$/.test(t)) return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{t.slice(1, -1)}</code>;
    if (/^\*\*.+\*\*$/.test(t)) return <b key={i}>{t.slice(2, -2)}</b>;
    if (/^\*.+\*$/.test(t)) return <i key={i}>{t.slice(1, -1)}</i>;
    if (/^~~.+~~$/.test(t)) return <s key={i}>{t.slice(2, -2)}</s>;
    if (/^https?:\/\//.test(t)) return <a key={i} className="text-sky-400 underline" href={t} target="_blank" rel="noopener noreferrer">{t}</a>;
    if (/^\|\|.+\|\|$/.test(t)) return <Spoiler key={i}>{t.slice(2, -2)}</Spoiler>;
    if (/^:\w+:$/.test(t)) { const e = findEmoji(s, t.slice(1, -1)); return e ? <MediaImage key={i} file={e.d.file} s={s} alt={t} className="inline size-6 object-contain align-text-bottom" /> : t; }
    if (t.startsWith('> ')) return <span key={i} className="block border-l-4 pl-2 text-muted-foreground">{t.slice(2).trimEnd()}</span>;
    if (/^#{1,3} /.test(t)) return <span key={i} className={cn('block font-display font-bold', ['text-2xl', 'text-xl', 'text-lg'][t.indexOf(' ') - 1])}>{t.slice(t.indexOf(' ') + 1).trimEnd()}</span>;
    if (t.startsWith('@')) return <span key={i} className="rounded bg-sky-500/20 px-0.5 text-sky-300">{t}</span>;
    return t;
  });
}

export function Attachment({ file, s }: { file: FileMeta; s: string }) {
  const [url, setUrl] = useState<string | null>(null), rev = S.filesRev; // rev changes when a file arrives
  useEffect(() => { let live = true; fileURL(file, s).then((u) => live && setUrl(u)); return () => { live = false; }; }, [file, s, rev]);
  if (!pref('media')) return <Badge variant="outline">{file.name} (media hidden in settings)</Badge>;
  if (!url) return <Badge variant="outline">Waiting for a peer to send {file.name}</Badge>;
  const m = safeMime(file.mime);
  if (m.startsWith('image/')) return <a href={url} download={file.name}><img data-pic src={url} alt={file.name} className="max-h-72 max-w-full rounded-lg border sm:max-w-sm" /></a>;
  if (m.startsWith('video/')) return <video src={url} controls playsInline className="max-h-72 max-w-full rounded-lg" />;
  if (m.startsWith('audio/')) return <audio src={url} controls className="max-w-full" />;
  return <Button variant="outline" asChild><a href={url} download={file.name}><FileIcon />{file.name}</a></Button>;
}

const dayName = (t: number) => {
  const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === new Date(now.getTime() - 86400000).toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
};
const clock = (t: number) => new Date(t).toLocaleTimeString([], { timeStyle: 'short' });
const reactionsOf = (s: string, msg: string) => {
  const out: Record<string, string[]> = Object.create(null) as Record<string, string[]>;
  for (const r of list(s, 'react')) if (r.d.msg === msg && !r.d.e.startsWith('poll:')) (out[r.d.e] ||= []).push(r.by);
  return out;
};
const toggleReact = (s: string, msg: string, e: string) => { const id = `x.${S.me}.${msg}.${e}`; return put(s, 'react', { msg, e, t: Date.now() }, id, !!get(s, 'react', id)); };

function Poll({ m, s }: { m: Rec<'msg'>; s: string }) {
  const votes = list(s, 'react').filter((r) => r.d.msg === m.id && r.d.e.startsWith('poll:'));
  const options = m.d.poll?.options ?? [], count = (i: number) => votes.filter((v) => v.d.e === 'poll:' + i).length;
  const total = options.reduce((n, _, i) => n + count(i), 0);
  const vote = async (i: number) => {
    for (const v of votes.filter((x) => x.by === S.me && x.d.e !== 'poll:' + i)) await put(s, 'react', v.d, v.id, true);
    await toggleReact(s, m.id, 'poll:' + i);
  };
  return (
    <div data-poll className="my-1 max-w-sm space-y-1 rounded-lg border p-3">
      <b className="block">{m.d.poll?.q}</b>
      {options.map((o, i) => {
        const mine = !!get(s, 'react', `x.${S.me}.${m.id}.poll:${i}`);
        return (
          <button key={i} type="button" onClick={() => vote(i)} className={cn('relative block w-full overflow-hidden rounded-md border px-2 py-1 text-left', mine && 'border-primary')}>
            <span className="absolute inset-y-0 left-0 bg-primary/20" style={{ width: total ? (count(i) / total) * 100 + '%' : 0 }} />
            <span className="relative flex justify-between gap-2"><span>{o}</span><span>{count(i)}</span></span>
          </button>
        );
      })}
      <span className="text-xs text-muted-foreground">{total} {total === 1 ? 'vote' : 'votes'}</span>
    </div>
  );
}
const remindIn = (m: Rec<'msg'>, s: string, minutes: number) => {
  saveLocal('reminders', [...S.reminders, { at: Date.now() + minutes * 60000, text: `${person(m.by, s).name}: ${(m.d.text || 'a message').slice(0, 80)}` }]);
  toast('Reminder set. It shows while Dua is open.');
};

type Handler = (m: Rec<'msg'>) => void;
const Act = ({ label, icon: Icon, onClick }: { label: string; icon: LucideIcon; onClick: () => void }) => <Button variant="ghost" size="icon-xs" aria-label={label} title={label} onClick={onClick}><Icon /></Button>;
function Message({ m, s, grouped, onReply, onEdit }: { m: Rec<'msg'>; s: string; grouped: boolean; onReply: Handler; onEdit: Handler }) {
  const d = m.d, mine = m.by === S.me, mod = !isDM(s) && rank(s, S.me) >= 1;
  const quoted = d.reply ? get(s, 'msg', d.reply) : null;
  const pinned = !!get(s, 'pin', 'p.' + m.id);
  const pin = () => put(s, 'pin', { msg: m.id, c: d.c, t: Date.now() }, 'p.' + m.id, pinned);
  const remove = () => confirmAction('Delete message?', 'It is removed for everyone who syncs with you.', () => put(s, 'msg', { c: d.c, t: d.t }, m.id, true));
  const canDelete = mine || (mod && rank(s, S.me) > rank(s, m.by));
  const saved = S.saved.some((x) => x.s === s && x.id === m.id);
  const keep = () => saveLocal('saved', saved ? S.saved.filter((x) => x.s !== s || x.id !== m.id) : [...S.saved, { s, id: m.id }]);
  const sticker = d.sticker ? get(s, 'sticker', d.sticker) : null;
  const [revealed, setRevealed] = useState(false);
  const hidden = automodded(s, m) && !revealed;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div data-msg className={cn('group relative flex gap-3 px-4 py-0.5 hover:bg-muted/40', !grouped && (pref('compact') ? 'mt-1' : 'mt-3'), mentions(m) && 'border-l-2 border-amber-400 bg-amber-400/5')}>
          {pref('compact') ? null : grouped ? <div className="w-8 shrink-0" /> : <UserMenu user={m.by} s={isDM(s) ? undefined : s}><button type="button" aria-label="User menu" className="h-8 shrink-0"><Person user={m.by} s={s} /></button></UserMenu>}
          <div className="min-w-0 flex-1 text-sm">
            {!grouped && <div className="flex items-baseline gap-2"><UserMenu user={m.by} s={isDM(s) ? undefined : s}><button type="button" data-author className="font-semibold hover:underline">{person(m.by, s).name}</button></UserMenu><span className="text-xs text-muted-foreground">{clock(d.t)}</span></div>}
            {d.reply && <div className="truncate border-l-2 pl-2 text-xs text-muted-foreground">{quoted ? `${person(quoted.by, s).name}: ${quoted.d.text || quoted.d.file?.name}` : 'Original message removed'}</div>}
            {hidden && <button type="button" data-automod className="text-xs italic text-muted-foreground" onClick={() => setRevealed(mine || mod)}>Hidden by AutoMod{(mine || mod) && ', tap to show'}</button>}
            {d.poll && !hidden && <Poll m={m} s={s} />}
            {sticker && <div data-sent-sticker><MediaImage file={sticker.d.file} s={s} alt={sticker.d.name} className="size-40 object-contain" /></div>}
            {d.text && !hidden && <div className="whitespace-pre-wrap break-words">{rich(d.text, s)}{d.edited && <span className="ml-1 text-[10px] text-muted-foreground">(edited)</span>}{pinned && <Pin className="ml-1 inline size-3 text-muted-foreground" />}</div>}
            {d.file && !hidden && <div className="mt-1"><Attachment file={d.file} s={s} /></div>}
            {pref('reactions') && <div className="flex flex-wrap gap-1">{Object.entries(reactionsOf(s, m.id)).map(([e, who]) => <Button key={e} size="xs" variant={who.includes(S.me) ? 'secondary' : 'outline'} className="mt-1 rounded-full" title={who.map((u) => person(u, s).name).join(', ')} onClick={() => toggleReact(s, m.id, e)}>{/^:\w+:$/.test(e) && findEmoji(s, e.slice(1, -1)) ? <MediaImage file={findEmoji(s, e.slice(1, -1))?.d.file} s={s} alt={e} className="size-4" /> : e} {who.length}</Button>)}</div>}
          </div>
          <div className="absolute -top-3 right-4 z-10 hidden rounded-md border bg-popover p-0.5 group-hover:flex group-focus-within:flex">
            {QUICK.slice(0, 3).map((e) => <Button key={e} variant="ghost" size="icon-xs" onClick={() => toggleReact(s, m.id, e)}>{e}</Button>)}
            <Act label="Reply" icon={Reply} onClick={() => onReply(m)} />
            {mine && <Act label="Edit" icon={Pencil} onClick={() => onEdit(m)} />}
            {(mod || isDM(s)) && <Act label="Pin" icon={Pin} onClick={pin} />}
            {canDelete && <Act label="Delete" icon={Trash2} onClick={remove} />}
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <div className="flex">{QUICK.map((e) => <ContextMenuItem key={e} onClick={() => toggleReact(s, m.id, e)}>{e}</ContextMenuItem>)}</div>
        <ContextMenuSeparator />
        <ContextMenuItem onClick={() => onReply(m)}><Reply />Reply</ContextMenuItem>
        {expressions(s, 'emoji').length > 0 && <ContextMenuSub><ContextMenuSubTrigger>React with server emoji</ContextMenuSubTrigger><ContextMenuSubContent className="max-h-64 overflow-auto">{expressions(s, 'emoji').map((e) => <ContextMenuItem key={e.id} onClick={() => toggleReact(s, m.id, `:${e.d.name}:`)}><MediaImage file={e.d.file} s={s} alt={e.d.name} className="size-5" />{e.d.name}</ContextMenuItem>)}</ContextMenuSubContent></ContextMenuSub>}
        <ContextMenuItem onClick={keep}><Bookmark />{saved ? 'Unsave' : 'Save'}</ContextMenuItem>
        <ContextMenuSub><ContextMenuSubTrigger><Clock />Remind me</ContextMenuSubTrigger><ContextMenuSubContent>{([[10, 'In 10 minutes'], [60, 'In 1 hour'], [1440, 'Tomorrow']] as const).map(([n, l]) => <ContextMenuItem key={n} onClick={() => remindIn(m, s, n)}>{l}</ContextMenuItem>)}</ContextMenuSubContent></ContextMenuSub>
        {d.text && !isDM(s) && <ContextMenuSub><ContextMenuSubTrigger><Forward />Forward to</ContextMenuSubTrigger><ContextMenuSubContent className="max-h-64 overflow-auto">{list(s, 'channel').filter((x) => x.d.kind === 'text' && x.id !== d.c).map((x) => <ContextMenuItem key={x.id} onClick={() => sendMessage(s, x.id, `> ${(d.text ?? '').replace(/\n/g, '\n> ')}\nForwarded from ${person(m.by, s).name}`)}>{x.d.name}</ContextMenuItem>)}</ContextMenuSubContent></ContextMenuSub>}
        {d.text && <ContextMenuItem onClick={() => putItem(isDM(s) ? 'me' : s, 'task', { title: (d.text ?? '').slice(0, 200), col: 'todo', ord: Date.now() }).then((id) => id && toast('Added to Tasks'))}><SquareCheck />Make a task</ContextMenuItem>}
        {mine && <ContextMenuItem onClick={() => onEdit(m)}><Pencil />Edit</ContextMenuItem>}
        {(mod || isDM(s)) && <ContextMenuItem onClick={pin}><Pin />{pinned ? 'Unpin' : 'Pin'}</ContextMenuItem>}
        {d.text && <ContextMenuItem onClick={() => navigator.clipboard.writeText(d.text ?? '').then(() => toast('Copied'))}>Copy text</ContextMenuItem>}
        {canDelete && <ContextMenuItem variant="destructive" onClick={remove}><Trash2 />Delete</ContextMenuItem>}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function PinList({ s, c }: { s: string; c: string }) {
  const pins = list(s, 'pin').flatMap((p) => { const m = get(s, 'msg', p.d.msg); return m && (isDM(s) || m.d.c === c) ? [m] : []; });
  return (
    <div className="space-y-2 overflow-auto px-4 pb-4">
      {!pins.length && <p className="text-sm text-muted-foreground">No pinned messages here.</p>}
      {pins.map((m) => <div key={m.id} className="rounded-lg border p-3 text-sm"><div className="font-medium">{person(m.by, s).name}</div><div className="break-words">{m.d.text || m.d.file?.name}</div></div>)}
    </div>
  );
}

const drafts = new Map<string, string>();
export default function Chat({ s, c }: { s: string; c: string }) {
  const key = s + '|' + c;
  const [text, setText] = useState(drafts.get(key) || ''), [reply, setReply] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null), [rec, setRec] = useState<MediaRecorder | null>(null);
  const box = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), input = useRef<HTMLTextAreaElement>(null), atEnd = useRef(true), lastTyping = useRef(0);
  const channel = isDM(s) ? null : get(s, 'channel', c), server: ServerData = isDM(s) ? {} : cfg(s), staff = !isDM(s) && rank(s, S.me) >= 1;
  const mayPost = !channel?.d.readOnly || staff;
  const mustAccept = !!server.rules && !staff && S.accepted[s] !== server.rules;
  const mayFile = isDM(s) || can(s, 'files');
  const msgs = list(s, 'msg').filter((m) => (isDM(s) || m.d.c === c) && !isBlocked(m.by));
  const change = (t: string) => { setText(t); drafts.set(key, t); };
  const stick = () => { if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight; };
  useEffect(() => { stick(); markRead(s, c); });
  useEffect(() => {
    composer.insert = (t) => { change((drafts.get(key) || '') + t); setTimeout(() => input.current?.focus(), 50); };
    return () => { delete composer.insert; };
  });
  const who = typers(s, c);
  const query = /@([\p{L}\p{N}_]*)$/u.exec(text)?.[1];
  const suggestions = query == null || isDM(s) ? [] : members(s).filter((u) => u !== S.me && person(u, s).name.toLowerCase().startsWith(query.toLowerCase())).slice(0, 5);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    const last = msgs.filter((m) => m.by === S.me).at(-1), slow = channel?.d.slow ?? 0;
    if (!editing && !staff && slow > 0 && last && Date.now() - last.d.t < slow * 1000) { toast(`Slow mode: wait ${Math.ceil(slow - (Date.now() - last.d.t) / 1000)} seconds`); return; }
    if (editing) { const m = get(s, 'msg', editing); if (m) put(s, 'msg', { ...m.d, text: emojify(t), edited: true }, editing); }
    else {
      const out = command(t, isDM(s) ? 'me' : s);
      if (out === null) { toast.error('There’s no command like that. Type / to see them.'); return; }
      if (out) sendMessage(s, c, emojify(out), { reply });
    }
    change(''); setReply(null); setEditing(null); atEnd.current = true;
  };
  const upload = (files: FileList | null) => { if (files && mayFile && mayPost && !mustAccept) [...files].forEach((f) => sendMessage(s, c, '', { file: f })); };
  // leaving the chat while recording switches the mic off and throws the recording away
  const recording = useRef<MediaRecorder | null>(null), here = useRef(true), asking = useRef(false);
  useEffect(() => { here.current = true; return () => { here.current = false; if (recording.current?.state === 'recording') recording.current.stop(); }; }, []);
  const voice = async () => {
    if (rec) { rec.stop(); return; }
    if (asking.current) return;
    asking.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts: Blob[] = [];
      if (!here.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const r = new MediaRecorder(stream);
      recording.current = r;
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); recording.current = null; if (!here.current) return; setRec(null); sendMessage(s, c, '', { file: new File(parts, 'voice-message.webm', { type: r.mimeType }) }); };
      r.start(); setRec(r); toast('Recording. Press the mic again to send.');
    } catch { toast.error('Microphone not available'); } finally { asking.current = false; }
  };
  const replying = reply ? get(s, 'msg', reply) : null;
  const name = isDM(s) ? '@' + person(dmPeer(s)).name : '#' + (channel?.d.name || '');
  return (
    <div className="flex h-full min-h-0 flex-col" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}>
      {channel?.d.topic && <div id="topic" className="shrink-0 truncate border-b px-4 py-1.5 text-xs text-muted-foreground">{channel.d.topic}</div>}
      <div id="msgs" ref={box} className="min-h-0 flex-1 overflow-auto bg-cover bg-center py-3" style={server.wallpaper?.startsWith('data:image/') && pref('serverThemes') ? { backgroundImage: `linear-gradient(color-mix(in oklab, var(--background) 82%, transparent), color-mix(in oklab, var(--background) 82%, transparent)), url("${server.wallpaper}")` } : undefined} onScroll={(e) => { const b = e.currentTarget; atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} onLoadCapture={stick}>
        <div className="flex min-h-full flex-col justify-end">
        {!msgs.length && (
          <div className="space-y-2 px-4 py-6">
            <h2 className="text-3xl font-semibold">{name}</h2>
            <p className="text-sm text-muted-foreground">{isDM(s) ? 'Only the two of you can read this. Say hello.' : 'No messages yet. Say hello, or invite someone to talk to.'}</p>
            {!isDM(s) && <Button size="sm" variant="secondary" onClick={() => openDialog('invite', s)}><UserPlus />Invite people</Button>}
          </div>
        )}
        {server.welcome && c === 'c.general' && list(s, 'member').filter((r) => r.d.joined).sort((a, b) => (a.d.joined ?? 0) - (b.d.joined ?? 0)).map((r) => <div key={r.id} data-joined className="px-4 py-0.5 text-xs text-muted-foreground"><b className="text-foreground">{person(r.by, s).name}</b> {server.welcomeText || 'joined the server. Say hello!'}</div>)}
        {msgs.map((m, i) => {
          const prev = msgs[i - 1], newDay = !prev || new Date(prev.d.t).toDateString() !== new Date(m.d.t).toDateString();
          return (
            <Fragment key={m.id}>
              {newDay && <div className="mt-3 flex items-center gap-3 px-4 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />{dayName(m.d.t)}<span className="h-px flex-1 bg-border" /></div>}
              <Message m={m} s={s} grouped={!newDay && !!prev && prev.by === m.by && m.d.t - prev.d.t < 300000 && !m.d.reply}
                onReply={(x) => { setReply(x.id); input.current?.focus(); }} onEdit={(x) => { setEditing(x.id); change(x.d.text || ''); input.current?.focus(); }} />
            </Fragment>
          );
        })}
        </div>
      </div>
      <div className="px-4 pb-3">
        {suggestions.length > 0 && <div className="mb-1 flex flex-wrap gap-1">{suggestions.map((u) => <Button key={u} size="xs" variant="secondary" onClick={() => { change(text.replace(/@[\p{L}\p{N}_]*$/u, '@' + person(u, s).name + ' ')); input.current?.focus(); }}>@{person(u, s).name}</Button>)}</div>}
        {/^\/\w*$/.test(text) && !editing && <div id="commands" className="mb-1 overflow-hidden rounded-md border bg-popover p-1">{COMMANDS.filter((x) => x.name.startsWith(text.slice(1))).map((x) => <button key={x.name} type="button" className="flex w-full gap-3 rounded px-2 py-1 text-left text-sm hover:bg-muted" onClick={() => { change(`/${x.name} `); input.current?.focus(); }}><b className="w-16">/{x.name}</b><span className="text-muted-foreground">{x.does}</span></button>)}</div>}
        {(replying || editing) && <div className="flex items-center gap-2 text-xs text-muted-foreground">{editing ? 'Editing message' : `Replying to ${replying ? person(replying.by, s).name : 'a removed message'}`}<Button variant="ghost" size="icon-xs" aria-label="Cancel" onClick={() => { setReply(null); if (editing) { setEditing(null); change(''); } }}><X /></Button></div>}
        {mustAccept ? (
          <div className="space-y-2 rounded-xl border bg-card p-3 text-sm"><b>Server rules</b><p className="max-h-32 overflow-auto whitespace-pre-wrap">{server.rules}</p><Button size="sm" id="accept-rules" onClick={() => saveLocal('accepted', { ...S.accepted, [s]: server.rules ?? '' })}><Hand />I agree</Button></div>
        ) : !mayPost ? <div id="readonly" className="rounded-xl border bg-card p-3 text-sm text-muted-foreground">Only moderators can post in this channel.</div> : <div className="flex flex-wrap items-end gap-1 rounded-xl border bg-card p-1.5 sm:flex-nowrap">
          {mayFile && <Button variant="ghost" size="icon-sm" aria-label="Attach file" onClick={() => file.current?.click()}><Paperclip /></Button>}
          <PollButton s={s} c={c} />
          <Textarea id="text" ref={input} rows={1} maxLength={4000} placeholder={`Message ${name}`} value={text} className="order-first max-h-40 min-h-8 basis-full resize-none sm:order-none sm:basis-0 sm:flex-1 border-0 bg-transparent py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
            onChange={(e) => { change(e.target.value); if (Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); typing(s, c); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } if (e.key === 'Escape') { setReply(null); setEditing(null); } }}
            onPaste={(e) => upload(e.clipboardData.files)} />
          <Popover>
            <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" className="ml-auto sm:ml-0" aria-label="Emoji"><SmilePlus /></Button></PopoverTrigger>
            <PopoverContent align="end" className="flex max-h-72 w-72 flex-wrap gap-0.5 overflow-auto p-2">{expressions(s, 'emoji').map((e) => <Button key={e.id} variant="ghost" size="icon-sm" data-emoji={e.d.name} onClick={() => change(text + `:${e.d.name}:`)}><MediaImage file={e.d.file} s={s} alt={e.d.name} className="size-5" /></Button>)}{EMOJI.map((e) => <Button key={e} variant="ghost" size="icon-sm" onClick={() => change(text + e)}>{e}</Button>)}</PopoverContent>
          </Popover>
          {!isDM(s) && <StickerButton s={s} c={c} />}
          <Button id="voice-msg" variant={rec ? 'destructive' : 'ghost'} size="icon-sm" aria-label="Voice message" onClick={voice}><Mic /></Button>
          {pref('sendButton') && <Button size="icon-sm" aria-label="Send" onClick={submit}><Send /></Button>}
          <input id="file" ref={file} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </div>}
        <div className="h-4 text-xs text-muted-foreground">{who.length > 0 && `${who.join(', ')} ${who.length > 1 ? 'are' : 'is'} typing…`}</div>
      </div>
    </div>
  );
}
