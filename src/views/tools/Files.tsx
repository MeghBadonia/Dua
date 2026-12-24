import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { S, ME, isBlocked, isDM, open, person, safeMime, sharedFiles, spaceName, dmPeer } from '@/lib/engine';
import { Attachment } from '@/views/Chat';
import { Empty, Page, type ToolProps } from './shared';

const size = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
export default function Files({ s }: ToolProps) {
  const [kind, setKind] = useState('all'), [q, setQ] = useState(''), [used, setUsed] = useState(0), [count, setCount] = useState(30), rev = S.filesRev;
  useEffect(() => { navigator.storage?.estimate?.().then((e) => setUsed(e.usage ?? 0)).catch(() => {}); }, [rev]);
  const type = (m: string) => { const t = safeMime(m); return t.startsWith('image/') ? 'image' : t.startsWith('video/') || t.startsWith('audio/') ? 'media' : 'other'; };
  // "Just me" shows everything, including direct messages
  const rows = sharedFiles().filter((f) => (s === ME || f.s === s) && !isBlocked(f.by) && (kind === 'all' || type(f.file.mime) === kind) && f.file.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page wide>
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={kind} onValueChange={setKind}><TabsList><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="image">Pictures</TabsTrigger><TabsTrigger value="media">Video and sound</TabsTrigger><TabsTrigger value="other">Other</TabsTrigger></TabsList></Tabs>
        <Input aria-label="Search files" placeholder="Search by name" className="max-w-xs" value={q} onChange={(e) => setQ(e.target.value)} />
        {used > 0 && <span className="text-sm text-muted-foreground">Dua uses {size(used)} on this device</span>}
      </div>
      {!rows.length && <Empty>{q || kind !== 'all' ? 'No files match.' : 'Files and pictures sent in chat or the feed are collected here. To free up space, delete the message a file came with.'}</Empty>}
      <ul className="columns-1 gap-5 sm:columns-2 xl:columns-3">{rows.slice(0, count).map((f) => (
        <li key={f.s + f.file.id + f.t} data-file className="mb-5 break-inside-avoid space-y-1.5">
          <Attachment file={f.file} s={f.s} />
          <div className="flex items-center gap-1 text-xs text-muted-foreground"><span className="min-w-0 flex-1 truncate">{f.file.name}, {person(f.by, isDM(f.s) ? undefined : f.s).name}, {isDM(f.s) ? person(dmPeer(f.s)).name : spaceName(f.s)}{f.file.size ? `, ${size(f.file.size)}` : ''}</span>{f.c && <Button variant="ghost" size="icon-xs" aria-label="Go to the conversation" onClick={() => open(f.s, f.c)}><MessageSquare /></Button>}</div>
        </li>
      ))}</ul>
      {rows.length > count && <Button variant="secondary" onClick={() => setCount(count + 30)}>Show more</Button>}
    </Page>
  );
}
