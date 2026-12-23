import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SmilePlus, Reply, Pencil, Trash2, Pin, Paperclip, Send, Mic, X, FileIcon, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { S, get, list, put, rank, isDM, dmPeer, person, members, markRead, mentions, typing, typers, sendMessage, fileURL, safeMime, pref, isBlocked } from '@/lib/engine';
import { openProfile } from '@/views/Profile';
import Person from '@/views/Person';
import { confirmAction, openDialog } from '@/views/Dialogs';

const QUICK = ['👍', '❤️', '😂', '🎉', '👀', '🔥'];
const EMOJI = '😀 😂 🙂 😉 😊 😍 😎 🤔 😐 🙄 😴 😢 😭 😡 🤯 🥳 👍 👎 👏 🙌 🙏 💪 👀 🔥 ✨ 🎉 ❤️ 💯 ✅ ❌ 🚀 🐛 ☕ 🍕'.split(' ');

function Spoiler({ children }) {
  const [shown, setShown] = useState(false);
  return shown || pref('spoilers') ? <span className="rounded bg-muted px-1">{children}</span> : <button type="button" data-spoiler className="rounded bg-muted-foreground/60 px-1 text-transparent select-none" aria-label="Show spoiler" onClick={() => setShown(true)}>{children}</button>;
}
const SMILES = { ':)': '🙂', ':-)': '🙂', ':(': '🙁', ':D': '😄', ';)': '😉', ':P': '😛', '<3': '❤️', ':O': '😮' };
const emojify = (t) => (pref('emoticons') && !t.includes('`') ? t.replace(/(^|\s)(:-\)|:\)|:\(|:D|;\)|:P|<3|:O)(?=\s|$)/g, (_, a, e) => a + SMILES[e]) : t);

function rich(text) {
  return text.split(/(```[\s\S]+?```|`[^`\n]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|~~[^~]+~~|\|\|[^|]+\|\||https?:\/\/\S+|@[\p{L}\p{N}_]+)/gu).filter(Boolean).map((t, i) => {
    if (t.startsWith('```') && t.endsWith('```') && t.length > 6) return <pre key={i} className="my-1 overflow-x-auto rounded-md border bg-muted p-2 font-mono text-xs">{t.slice(3, -3).trim()}</pre>;
    if (/^`.+`$/.test(t)) return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{t.slice(1, -1)}</code>;
    if (/^\*\*.+\*\*$/.test(t)) return <b key={i}>{t.slice(2, -2)}</b>;
    if (/^\*.+\*$/.test(t)) return <i key={i}>{t.slice(1, -1)}</i>;
    if (/^~~.+~~$/.test(t)) return <s key={i}>{t.slice(2, -2)}</s>;
    if (/^https?:\/\//.test(t)) return <a key={i} className="text-sky-400 underline" href={t} target="_blank" rel="noopener noreferrer">{t}</a>;
    if (/^\|\|.+\|\|$/.test(t)) return <Spoiler key={i}>{t.slice(2, -2)}</Spoiler>;
    if (t.startsWith('@')) return <span key={i} className="rounded bg-sky-500/20 px-0.5 text-sky-300">{t}</span>;
    return t;
  });
}

function Attachment({ file, s }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; fileURL(file, s).then((u) => live && setUrl(u)); return () => { live = false; }; }, [file.id, S.filesRev]);
  if (!pref('media')) return <Badge variant="outline">{file.name} (media hidden in settings)</Badge>;
  if (!url) return <Badge variant="outline">Waiting for a peer to send {file.name}</Badge>;
  const m = safeMime(file.mime);
  if (m.startsWith('image/')) return <a href={url} download={file.name}><img data-pic src={url} alt={file.name} className="max-h-72 max-w-full rounded-lg border sm:max-w-sm" /></a>;
  if (m.startsWith('video/')) return <video src={url} controls playsInline className="max-h-72 max-w-full rounded-lg" />;
  if (m.startsWith('audio/')) return <audio src={url} controls className="max-w-full" />;
  return <Button variant="outline" asChild><a href={url} download={file.name}><FileIcon />{file.name}</a></Button>;
}

const reactionsOf = (s, msg) => {
  const out = {};
  for (const r of list(s, 'react')) if (r.d.msg === msg) (out[r.d.e] ||= []).push(r.by);
  return out;
};
const toggleReact = (s, msg, e) => { const id = `x.${S.me}.${msg}.${e}`; put(s, 'react', { msg, e, t: Date.now() }, id, !!get(s, id)); };

function Message({ m, s, grouped, onReply, onEdit }) {
  const d = m.d, mine = m.by === S.me, mod = !isDM(s) && rank(s, S.me) >= 1;
  const quoted = d.reply && get(s, d.reply);
  const pinned = !!get(s, 'p.' + m.id);
  const pin = () => put(s, 'pin', { msg: m.id, c: d.c, t: Date.now() }, 'p.' + m.id, pinned);
  const remove = () => confirmAction('Delete message?', 'It is removed for everyone who syncs with you.', () => put(s, 'msg', { c: d.c, t: d.t }, m.id, true));
  const canDelete = mine || (mod && rank(s, S.me) > rank(s, m.by));
  const Act = ({ label, icon: Icon, onClick }) => <Button variant="ghost" size="icon-xs" aria-label={label} title={label} onClick={onClick}><Icon /></Button>;
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div data-msg className={cn('group relative flex gap-3 px-4 py-0.5 hover:bg-muted/40', !grouped && (pref('compact') ? 'mt-1' : 'mt-3'), mentions(m) && 'border-l-2 border-amber-400 bg-amber-400/5')}>
          {pref('compact') ? null : grouped ? <div className="w-8 shrink-0" /> : <button type="button" aria-label="View profile" className="h-8 shrink-0" onClick={() => openProfile(m.by, s)}><Person user={m.by} s={s} /></button>}
          <div className="min-w-0 flex-1 text-sm">
            {!grouped && <div className="flex items-baseline gap-2"><span className="font-semibold">{person(m.by, s).name}</span><span className="text-xs text-muted-foreground">{new Date(d.t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span></div>}
            {d.reply && <div className="truncate border-l-2 pl-2 text-xs text-muted-foreground">{quoted ? `${person(quoted.by, s).name}: ${quoted.d.text || quoted.d.file?.name}` : 'Original message removed'}</div>}
            {d.text && <div className="whitespace-pre-wrap break-words">{rich(d.text)}{d.edited && <span className="ml-1 text-[10px] text-muted-foreground">(edited)</span>}{pinned && <Pin className="ml-1 inline size-3 text-muted-foreground" />}</div>}
            {d.file && <div className="mt-1"><Attachment file={d.file} s={s} /></div>}
            {pref('reactions') && <div className="flex flex-wrap gap-1">{Object.entries(reactionsOf(s, m.id)).map(([e, who]) => <Button key={e} size="xs" variant={who.includes(S.me) ? 'secondary' : 'outline'} className="mt-1 rounded-full" title={who.map((u) => person(u, s).name).join(', ')} onClick={() => toggleReact(s, m.id, e)}>{e} {who.length}</Button>)}</div>}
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
        {mine && <ContextMenuItem onClick={() => onEdit(m)}><Pencil />Edit</ContextMenuItem>}
        {(mod || isDM(s)) && <ContextMenuItem onClick={pin}><Pin />{pinned ? 'Unpin' : 'Pin'}</ContextMenuItem>}
        {d.text && <ContextMenuItem onClick={() => navigator.clipboard.writeText(d.text).then(() => toast('Copied'))}>Copy text</ContextMenuItem>}
        {canDelete && <ContextMenuItem variant="destructive" onClick={remove}><Trash2 />Delete</ContextMenuItem>}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function PinList({ s, c }) {
  const pins = list(s, 'pin').map((p) => get(s, p.d.msg)).filter((m) => m && (isDM(s) || m.d.c === c));
  return (
    <div className="space-y-2 overflow-auto px-4 pb-4">
      {!pins.length && <p className="text-sm text-muted-foreground">No pinned messages here.</p>}
      {pins.map((m) => <div key={m.id} className="rounded-lg border p-3 text-sm"><div className="font-medium">{person(m.by, s).name}</div><div className="break-words">{m.d.text || m.d.file?.name}</div></div>)}
    </div>
  );
}

const drafts = new Map();
export default function Chat({ s, c }) {
  const key = s + '|' + c;
  const [text, setText] = useState(drafts.get(key) || ''), [reply, setReply] = useState(null), [editing, setEditing] = useState(null), [rec, setRec] = useState(null);
  const box = useRef(null), file = useRef(null), input = useRef(null), atEnd = useRef(true), lastTyping = useRef(0);
  const msgs = list(s, 'msg').filter((m) => (isDM(s) || m.d.c === c) && !isBlocked(m.by));
  const change = (t) => { setText(t); drafts.set(key, t); };
  const stick = () => { if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight; };
  useEffect(() => { stick(); markRead(s, c); });
  const who = typers(s, c);
  const query = /@([\p{L}\p{N}_]*)$/u.exec(text)?.[1];
  const suggestions = query == null || isDM(s) ? [] : members(s).filter((u) => u !== S.me && person(u, s).name.toLowerCase().startsWith(query.toLowerCase())).slice(0, 5);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    if (editing) { const m = get(s, editing); if (m) put(s, 'msg', { ...m.d, text: emojify(t), edited: true }, editing); }
    else sendMessage(s, c, emojify(t), { reply });
    change(''); setReply(null); setEditing(null); atEnd.current = true;
  };
  const upload = (files) => [...files].forEach((f) => sendMessage(s, c, '', { file: f }));
  const voice = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [], r = new MediaRecorder(stream);
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); sendMessage(s, c, '', { file: new File(parts, 'voice-message.webm', { type: r.mimeType }) }); };
      r.start(); setRec(r); toast('Recording. Press the mic again to send.');
    } catch { toast.error('Microphone not available'); }
  };
  const replying = reply && get(s, reply);
  const name = isDM(s) ? '@' + person(dmPeer(s)).name : '#' + (get(s, c)?.d.name || '');
  return (
    <div className="flex h-full min-h-0 flex-col" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files); }}>
      <div id="msgs" ref={box} className="min-h-0 flex-1 overflow-auto py-3" onScroll={(e) => { const b = e.currentTarget; atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} onLoadCapture={stick}>
        {!msgs.length && (
          <div className="space-y-2 px-4 py-6">
            <h2 className="text-3xl font-semibold">{name}</h2>
            <p className="text-sm text-muted-foreground">{isDM(s) ? 'Only the two of you can read this. Say hello.' : 'No messages yet. Say hello, or invite someone to talk to.'}</p>
            {!isDM(s) && <Button size="sm" variant="secondary" onClick={() => openDialog('invite', s)}><UserPlus />Invite people</Button>}
          </div>
        )}
        {msgs.map((m, i) => <Message key={m.id} m={m} s={s} grouped={i > 0 && msgs[i - 1].by === m.by && m.d.t - msgs[i - 1].d.t < 300000 && !m.d.reply}
          onReply={(x) => { setReply(x.id); input.current.focus(); }} onEdit={(x) => { setEditing(x.id); change(x.d.text || ''); input.current.focus(); }} />)}
      </div>
      <div className="px-4 pb-3">
        {suggestions.length > 0 && <div className="mb-1 flex flex-wrap gap-1">{suggestions.map((u) => <Button key={u} size="xs" variant="secondary" onClick={() => { change(text.replace(/@[\p{L}\p{N}_]*$/u, '@' + person(u, s).name + ' ')); input.current.focus(); }}>@{person(u, s).name}</Button>)}</div>}
        {(replying || editing) && <div className="flex items-center gap-2 text-xs text-muted-foreground">{editing ? 'Editing message' : `Replying to ${person(replying.by, s).name}`}<Button variant="ghost" size="icon-xs" aria-label="Cancel" onClick={() => { setReply(null); setEditing(null); change(''); }}><X /></Button></div>}
        <div className="flex items-end gap-1 rounded-xl border bg-card p-1.5">
          <Button variant="ghost" size="icon-sm" aria-label="Attach file" onClick={() => file.current.click()}><Paperclip /></Button>
          <Textarea id="text" ref={input} rows={1} maxLength={4000} placeholder={`Message ${name}`} value={text} className="max-h-40 min-h-8 resize-none border-0 bg-transparent py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
            onChange={(e) => { change(e.target.value); if (Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); typing(s, c); } }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } if (e.key === 'Escape') { setReply(null); setEditing(null); } }}
            onPaste={(e) => upload(e.clipboardData.files)} />
          <Popover>
            <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Emoji"><SmilePlus /></Button></PopoverTrigger>
            <PopoverContent align="end" className="flex w-72 flex-wrap gap-0.5 p-2">{EMOJI.map((e) => <Button key={e} variant="ghost" size="icon-sm" onClick={() => change(text + e)}>{e}</Button>)}</PopoverContent>
          </Popover>
          <Button id="voice-msg" variant={rec ? 'destructive' : 'ghost'} size="icon-sm" aria-label="Voice message" onClick={voice}><Mic /></Button>
          {pref('sendButton') && <Button size="icon-sm" aria-label="Send" onClick={submit}><Send /></Button>}
          <input id="file" ref={file} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </div>
        <div className="h-4 text-xs text-muted-foreground">{who.length > 0 && `${who.join(', ')} ${who.length > 1 ? 'are' : 'is'} typing…`}</div>
      </div>
    </div>
  );
}
