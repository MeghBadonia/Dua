import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Pin, Trash2, Paperclip, Mic, Smile, Send, Reply, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { S, all, get, put, remove, nameOf, profile } from '@/lib/store';
import * as net from '@/lib/net';
import { sendBlob, fileURL, safeMime } from '@/lib/media';
import { TRUTH, DARE, pick } from '@/views/Play';

const EMOJI = '😀 😂 🥰 😍 😘 😊 😉 😎 🥺 😢 😭 😡 😴 🤔 🙄 🤗 🤭 😏 🤩 🥳 ❤️ 💗 💕 💔 💋 🫶 👍 👎 👏 🙏 🔥 ✨ 🎉 🌹 🍫 🍕 ☕ 🌙 🐻 🐱'.split(' ');
const STYLES = [[/^\*\*(.+)\*\*$/, 'b'], [/^\*(.+)\*$/, 'i'], [/^~~(.+)~~$/, 's'], [/^`(.+)`$/, 'code']];
function rich(text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|\|\|[^|]+\|\||`[^`]+`|https?:\/\/\S+)/g).filter(Boolean).map((part, i) => {
    for (const [re, Tag] of STYLES) { const m = re.exec(part); if (m) return <Tag key={i}>{m[1]}</Tag>; }
    if (/^\|\|.+\|\|$/.test(part)) return <span key={i} className="spoil" onClick={(e) => e.target.classList.toggle('show')}>{part.slice(2, -2)}</span>;
    if (/^https?:\/\//.test(part)) return <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>;
    return part;
  });
}
export const Avatar = ({ who }) => {
  const pic = profile(who).avatar;
  return pic?.startsWith('data:image/') ? <img src={pic} alt="" className="size-9 shrink-0 rounded-full object-cover" />
    : <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{nameOf(who)[0]?.toUpperCase()}</span>;
};
function Attachment({ file }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; fileURL(file.id).then((u) => live && setUrl(u)); return () => { live = false; }; }, [file.id, S.filesRev]);
  if (!url) return <span className="text-xs text-muted-foreground">⏳ {file.name}</span>;
  const m = safeMime(file.mime);
  if (m.startsWith('image/')) return <a href={url} download={file.name}><img src={url} alt={file.name} data-pic className="max-h-72 max-w-full rounded-lg sm:max-w-80" /></a>;
  if (m.startsWith('video/')) return <video src={url} controls playsInline className="max-h-72 max-w-full rounded-lg" />;
  if (m.startsWith('audio/')) return <audio src={url} controls className="max-w-full" />;
  return <a href={url} download={file.name}>📄 {file.name}</a>;
}
function Message({ m, onReply, onEdit }) {
  const [sel, setSel] = useState(false);
  const d = m.d, quoted = d.reply && get(d.reply), counts = {};
  for (const r of all('react')) if (r.d.msg === m.id) (counts[r.d.e] ||= []).push(r.by);
  const react = (e) => { const id = `r-${m.id}-${S.me}-${e}`; get(id) ? remove(id) : put('react', { msg: m.id, e, t: Date.now() }, id); };
  const seen = m.by === S.me && (get('read-' + S.partner)?.d[d.ch] || 0) >= d.t;
  return (
    <div className="group relative flex gap-2 rounded-lg p-1.5 hover:bg-card" onClick={() => setSel(!sel)}>
      <Avatar who={m.by} />
      <div className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm">
        <div><b>{nameOf(m.by)}</b> <span className="text-xs text-muted-foreground">{new Date(d.t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}{d.edited && ' (edited)'}{d.pin && ' 📌'}{seen && ' ✓✓ seen'}</span></div>
        {quoted && <div className="border-l-2 border-primary pl-2 text-xs text-muted-foreground">{nameOf(quoted.by)}: {(quoted.d.text || quoted.d.file?.name || '').slice(0, 80)}</div>}
        {d.text && <div>{rich(d.text)}</div>}
        {d.file && <Attachment file={d.file} />}
        <div className="flex flex-wrap gap-1">{Object.entries(counts).map(([e, who]) => <button key={e} onClick={(ev) => { ev.stopPropagation(); react(e); }} className={cn('rounded-full border px-2 text-xs', who.includes(S.me) && 'border-primary bg-muted')}>{e} {who.length}</button>)}</div>
      </div>
      <div onClick={(e) => e.stopPropagation()} className={cn('absolute -top-3 right-2 z-10 items-center rounded-md border bg-card group-hover:flex', sel ? 'flex' : 'hidden')}>
        {['❤️', '😂', '🥺', '👍'].map((e) => <button key={e} className="px-1.5 py-1" onClick={() => react(e)}>{e}</button>)}
        <Button size="icon" variant="ghost" title="Reply" onClick={() => onReply(m)}><Reply /></Button>
        <Button size="icon" variant="ghost" title="Pin" onClick={() => put('msg', { ...d, pin: !d.pin }, m.id)}><Pin /></Button>
        {m.by === S.me && d.text && <Button size="icon" variant="ghost" title="Edit" onClick={() => onEdit(m)}><Pencil /></Button>}
        {m.by === S.me && <Button size="icon" variant="ghost" title="Delete" onClick={() => confirm('Delete this for both of you?') && remove(m.id)}><Trash2 /></Button>}
      </div>
    </div>
  );
}

let lastChannel = 'ch-general';
export default function Chat({ compact }) {
  const [chosen, setChan] = useState(lastChannel);
  const [text, setText] = useState(''), [reply, setReply] = useState(null), [editing, setEditing] = useState(null), [search, setSearch] = useState(''), [pins, setPins] = useState(false), [emoji, setEmoji] = useState(false), [rec, setRec] = useState(null);
  const box = useRef(null), file = useRef(null), atEnd = useRef(true), lastTyping = useRef(0);
  const channel = get(chosen) ? chosen : 'ch-general';
  lastChannel = channel;
  const msgs = all('msg'), mine = get('read-' + S.me)?.d || {};
  const list = msgs.filter((m) => m.d.ch === channel && (!pins || m.d.pin) && (!search || (m.d.text || m.d.file?.name || '').toLowerCase().includes(search.toLowerCase())));
  useEffect(() => { if (atEnd.current) box.current.scrollTop = box.current.scrollHeight; });
  useEffect(() => {
    if (document.hidden) return;
    const last = Math.max(0, ...list.filter((m) => m.by !== S.me).map((m) => m.d.t));
    if (last > (mine[channel] || 0)) put('read', { ...mine, [channel]: last }, 'read-' + S.me);
  });
  const post = () => {
    let t = text.trim();
    if (!t) return;
    if (editing) { const m = get(editing); if (m) put('msg', { ...m.d, text: t, edited: true }, editing); setEditing(null); }
    else {
      const cmd = { '/roll': () => `🎲 rolled **${1 + Math.floor(Math.random() * 6)}**`, '/flip': () => `🪙 ${pick(['Heads', 'Tails'])}`, '/love': () => `💘 Love meter: **${90 + Math.floor(Math.random() * 11)}%**`, '/truth': () => '🤔 Truth: ' + pick(TRUTH), '/dare': () => '😈 Dare: ' + pick(DARE) }[t];
      put('msg', { ch: channel, t: Date.now(), text: cmd ? cmd() : t, reply });
    }
    setText(''); setReply(null); atEnd.current = true;
  };
  const files = (l) => [...l].forEach((f) => sendBlob(f, f.name || 'pasted.png', channel));
  const voice = async () => {
    if (rec) return rec.stop();
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [], r = new MediaRecorder(s);
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => { s.getTracks().forEach((t) => t.stop()); setRec(null); sendBlob(new Blob(parts, { type: r.mimeType }), 'voice-message.webm', channel); };
      r.start(); setRec(r); toast('Recording… tap the mic again to send');
    } catch { toast.error('Microphone not available'); }
  };
  const replying = reply && get(reply);
  return (
    <div className="flex h-full min-h-0">
      {!compact && (
        <aside className="w-24 shrink-0 space-y-1 overflow-auto border-r bg-card p-1 sm:w-48 sm:p-2">
          {all('channel').map((c) => {
            const n = msgs.filter((m) => m.by !== S.me && m.d.ch === c.id && m.d.t > (mine[c.id] || 0)).length;
            return <Button key={c.id} variant={c.id === channel ? 'secondary' : 'ghost'} className="w-full justify-between px-2" onClick={() => { atEnd.current = true; setChan(c.id); }}><span className="truncate"># {c.d.name}</span>{n > 0 && c.id !== channel && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{n}</span>}</Button>;
          })}
          <Button variant="ghost" className="w-full" onClick={() => { const n = prompt('Channel name')?.trim().slice(0, 24); if (n) setChan(put('channel', { name: n, t: Date.now() }).id); }}><Plus />channel</Button>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); files(e.dataTransfer.files); }}>
        <div className="flex items-center gap-2 border-b p-2">
          <strong className="max-w-40 shrink-0 truncate"># {get(channel)?.d.name}</strong>
          <Input placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Button size="icon" variant={pins ? 'default' : 'ghost'} title="Pinned" onClick={() => setPins(!pins)}><Pin /></Button>
          {!['ch-general', 'ch-love', 'ch-memories'].includes(channel) && <Button size="icon" variant="ghost" title="Delete channel" onClick={() => confirm('Delete this channel for both of you?') && remove(channel)}><Trash2 /></Button>}
        </div>
        <div id="msgs" ref={box} className="min-h-0 flex-1 overflow-auto p-3" onScroll={(e) => { const b = e.currentTarget; atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; }} onLoadCapture={() => { if (atEnd.current) box.current.scrollTop = box.current.scrollHeight; }}>
          {list.map((m) => <Message key={m.id} m={m} onReply={(x) => setReply(x.id)} onEdit={(x) => { setEditing(x.id); setText(x.d.text); }} />)}
          {!list.length && <p className="text-sm text-muted-foreground">Nothing here yet. Say hi 💌</p>}
        </div>
        <div className="h-5 px-3 text-xs text-muted-foreground">{S.typing && `${nameOf(S.partner)} is typing…`}</div>
        <div className="border-t p-2">
          {(replying || editing) && <button className="mb-1 text-xs text-muted-foreground" onClick={() => { setReply(null); setEditing(null); setText(''); }}>{editing ? 'Editing' : `Replying to ${nameOf(replying.by)}`} (cancel ✕)</button>}
          {emoji && <div className="flex flex-wrap">{EMOJI.map((e) => <button key={e} className="p-1 text-xl" onClick={() => setText(text + e)}>{e}</button>)}</div>}
          <div className="flex items-end gap-1">
            <Button size="icon" variant="ghost" title="Send file" onClick={() => file.current.click()}><Paperclip /></Button>
            <Button size="icon" variant={rec ? 'default' : 'ghost'} id="voice" title="Voice message" onClick={voice}><Mic /></Button>
            <Button size="icon" variant="ghost" title="Emoji" onClick={() => setEmoji(!emoji)}><Smile /></Button>
            <Textarea id="text" rows={1} maxLength={4000} placeholder="Message…" className="resize-none" value={text}
              onChange={(e) => { setText(e.target.value); if (Date.now() - lastTyping.current > 1500) { lastTyping.current = Date.now(); net.send({ t: 'typing' }); } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); post(); } }}
              onPaste={(e) => files(e.clipboardData.files)} />
            <Button size="icon" title="Send" onClick={post}><Send /></Button>
            <input id="file" ref={file} type="file" multiple hidden onChange={(e) => { files(e.target.files); e.target.value = ''; }} />
          </div>
        </div>
      </div>
    </div>
  );
}
