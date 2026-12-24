import { useState, type FormEvent } from 'react';
import { Heart, ImagePlus, MessageCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { S, ME, dropItem, getItem, isBlocked, items, person, putItem, saveFile } from '@/lib/engine';
import type { Item } from '@/lib/types';
import { cn } from '@/lib/utils';
import Person from '@/views/Person';
import { Attachment, rich } from '@/views/Chat';
import { Empty, Page, Remove, type ToolProps } from './shared';

const when = (t: number) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function Post({ r }: { r: Item<'post'> }) {
  const { s } = r, [open, setOpen] = useState(false), [text, setText] = useState('');
  const likes = items(s, 'like').filter((x) => x.d.data.post === r.id), likeId = `i.like.${S.me}.${r.id}`, mine = getItem(s, 'like', likeId), who = r.id.split('.')[2] ?? '';
  const replies = items(s, 'reply').filter((x) => x.d.data.post === r.id && !isBlocked(x.by));
  const send = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { putItem(s, 'reply', { post: r.id, text: text.trim() }); setText(''); } };
  return (
    <article data-post className="space-y-3 border-t pt-5">
      <header className="flex items-center gap-3"><Person user={who} s={s} /><div className="min-w-0 flex-1"><b className="block truncate">{person(who, s).name}</b><span className="text-xs text-muted-foreground">{when(r.d.t)}</span></div><Remove r={r} name="this post" /></header>
      {r.d.data.text && <div className="max-w-[70ch] text-lg leading-relaxed break-words whitespace-pre-wrap">{rich(r.d.data.text, s)}</div>}
      {r.d.file && <Attachment file={r.d.file} s={s} />}
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" aria-pressed={!!mine} title={likes.map((x) => person(x.by, s).name).join(', ')} onClick={() => (mine ? dropItem(mine) : putItem(s, 'like', { post: r.id }, likeId))}><Heart className={cn(mine && 'fill-current text-primary')} />{likes.length || 'Like'}</Button>
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}><MessageCircle />{replies.length || 'Reply'}</Button>
      </div>
      {open && (
        <div className="space-y-3 border-l-4 pl-4">
          {replies.map((x) => <div key={x.id} className="flex items-start gap-2 text-sm"><Person user={x.by} s={s} className="!size-6" /><div className="min-w-0 flex-1 break-words"><b>{person(x.by, s).name}</b> {rich(x.d.data.text, s)}</div><Remove r={x} name="this reply" /></div>)}
          <form className="flex gap-2" onSubmit={send}><Input aria-label="Reply" placeholder="Write a reply" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" variant="secondary">Reply</Button></form>
        </div>
      )}
    </article>
  );
}
export default function Feed({ s }: ToolProps) {
  const [text, setText] = useState(''), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false);
  const posts = items(s, 'post').filter((r) => !isBlocked(r.id.split('.')[2] ?? '')).reverse();
  const post = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    try {
      const saved = file ? await saveFile(file) : undefined;
      if (saved === null) return;
      if (await putItem(s, 'post', { text: text.trim() }, undefined, saved)) { setText(''); setFile(null); }
    } finally { setBusy(false); }
  };
  return (
    <Page>
      <form className="space-y-2" onSubmit={post}>
        <Textarea id="post-text" aria-label="New post" rows={3} maxLength={4000} placeholder={s === ME ? 'Dear diary…' : 'What do you want to tell everyone?'} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" asChild><label className="cursor-pointer"><ImagePlus />Add a photo or file<input type="file" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} /></label></Button>
          {file && <span className="flex min-w-0 items-center gap-1 text-sm"><span className="truncate">{file.name}</span><Button type="button" variant="ghost" size="icon-xs" aria-label="Remove file" onClick={() => setFile(null)}><X /></Button></span>}
          <Button type="submit" id="post-send" className="ml-auto" disabled={busy}>Post</Button>
        </div>
      </form>
      {!posts.length && <Empty>{s === ME ? 'Posts here are a private journal. Choose a server at the top to post to the people in it.' : 'No posts yet. Unlike chat, posts stay put, with likes and replies.'}</Empty>}
      {posts.map((r) => <Post key={r.id} r={r} />)}
    </Page>
  );
}
