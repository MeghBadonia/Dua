import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import * as Y from 'yjs';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, getItem, items, person, putItem } from '@/lib/engine';
import { b64, unb64 } from '@/lib/vault';
import { cn } from '@/lib/utils';
import { rich } from '@/views/Chat';
import { download, Gone, ItemBar, Shelf, type ToolProps } from './shared';

/* Reads headings, lists, checkboxes, quotes, rules and code blocks; Chat's formatter does the words inside. */
export function Markdown({ text, s, onToggle }: { text: string; s: string; onToggle?: (line: number) => void }) {
  const lines = text.split('\n'), out: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i] ?? '', check = /^\s*[-*] \[([ xX])\] (.*)/.exec(l), bullet = /^(\s*)([-*]|\d+\.) (.*)/.exec(l), head = /^(#{1,3}) (.*)/.exec(l);
    if (l.startsWith('```')) {
      const end = lines.findIndex((x, j) => j > i && x.startsWith('```')), stop = end < 0 ? lines.length : end;
      out.push(<pre key={i} className="overflow-x-auto rounded bg-muted p-3 font-mono text-sm">{lines.slice(i + 1, stop).join('\n')}</pre>); i = stop;
    } else if (head) { const H = (['h2', 'h3', 'h4'] as const)[(head[1]?.length ?? 1) - 1] ?? 'h4'; out.push(<H key={i} className={cn('pt-3 font-display font-bold', H === 'h2' ? 'text-2xl' : H === 'h3' ? 'text-xl' : 'text-lg')}>{rich(head[2] ?? '', s)}</H>); }
    else if (check) out.push(<label key={i} className="flex items-start gap-2"><input type="checkbox" className="mt-1.5 accent-primary" checked={check[1] !== ' '} disabled={!onToggle} onChange={() => onToggle?.(i)} /><span className={cn(check[1] !== ' ' && 'text-muted-foreground line-through')}>{rich(check[2] ?? '', s)}</span></label>);
    else if (bullet) out.push(<div key={i} className="flex gap-2" style={{ paddingLeft: (bullet[1]?.length ?? 0) * 8 }}><span className="min-w-4 text-right text-primary">{bullet[2] === '-' || bullet[2] === '*' ? '•' : bullet[2]}</span><span>{rich(bullet[3] ?? '', s)}</span></div>);
    else if (/^(---|\*\*\*)$/.test(l.trim())) out.push(<hr key={i} />);
    else out.push(<p key={i} className="min-h-4 whitespace-pre-wrap">{rich(l, s)}</p>);
  }
  return <div className="max-w-[70ch] space-y-1.5 leading-relaxed break-words">{out}</div>;
}

/* Everyone saves their own copy of the shared document state. Merging the copies always gives the same text,
   so two people can type at once, or offline, and nothing is lost. */
function Editor({ s, id }: { s: string; id: string }) {
  const [doc] = useState(() => new Y.Doc()), [text, setText] = useState(''), [reading, setReading] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null), applied = useRef(new Map<string, number>()), dirty = useRef(false), timer = useRef(0), caret = useRef<[number, number] | null>(null);
  const states = items(s, 'docstate').filter((r) => r.d.data.doc === id);
  const save = () => {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    dirty.current = false;
    putItem(s, 'docstate', { doc: id, u: b64(Y.encodeStateAsUpdate(doc)) }, `i.docstate.${S.me}.${id}`);
  };
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => { const flush = () => latest.current(); addEventListener('pagehide', flush); return () => { removeEventListener('pagehide', flush); flush(); }; }, []);
  useEffect(() => {
    const fresh = states.filter((r) => applied.current.get(r.by) !== r.u);
    if (!fresh.length) return;
    const y = doc.getText('t'), el = area.current;
    const spots = el && document.activeElement === el ? ([el.selectionStart, el.selectionEnd] as const).map((n) => Y.createRelativePositionFromTypeIndex(y, n)) : null;
    for (const r of fresh) { applied.current.set(r.by, r.u); try { Y.applyUpdate(doc, unb64(r.d.data.u)); } catch { /* a damaged copy is skipped */ } }
    const next = y.toJSON();
    if (next === text) return;
    if (spots) { const [a, b] = spots.map((p) => Y.createAbsolutePositionFromRelativePosition(p, doc)?.index ?? 0); caret.current = [a ?? 0, b ?? 0]; }
    setText(next);
  }, [states, doc, text]);
  useLayoutEffect(() => { if (caret.current) { area.current?.setSelectionRange(...caret.current); caret.current = null; } }, [text]);
  const change = (next: string) => {
    const y = doc.getText('t'), old = y.toJSON();
    let a = 0, b = 0;
    while (a < old.length && a < next.length && old[a] === next[a]) a++;
    while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
    doc.transact(() => { if (old.length - a - b) y.delete(a, old.length - a - b); if (next.length - a - b) y.insert(a, next.slice(a, next.length - b)); });
    setText(next); dirty.current = true;
    window.clearTimeout(timer.current); timer.current = window.setTimeout(save, 350);
  };
  const toggle = (line: number) => change(text.split('\n').map((l, i) => (i === line ? l.replace(/\[([ xX])\]/, (_, x: string) => (x === ' ' ? '[x]' : '[ ]')) : l)).join('\n'));
  const r = getItem(s, 'doc', id);
  if (!r) return <Gone tool="docs" s={s} />;
  const writers = states.map((x) => person(x.by, s).name), words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="doc" tool="docs">
        <span className="text-xs text-muted-foreground max-sm:hidden">{words} {words === 1 ? 'word' : 'words'}{writers.length > 1 && `, by ${writers.join(', ')}`}</span>
        <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setReading(!reading)}>{reading ? 'Write' : 'Read'}</Button>
        <Button variant="ghost" size="icon-sm" aria-label="Download as Markdown" onClick={() => download(r.d.data.title + '.md', text, 'text/markdown')}><Download /></Button>
      </ItemBar>
      <div className="grid min-h-0 flex-1 lg:grid-cols-2">
        <textarea id="doc-text" ref={area} aria-label="Document text" value={text} maxLength={40000} onChange={(e) => change(e.target.value)} onBlur={save} placeholder={'# A heading\n\nWrite here. Use **bold**, - lists and - [ ] checkboxes.'} className={cn('resize-none bg-transparent p-4 leading-relaxed outline-none md:p-6', reading && 'max-lg:hidden')} />
        <div id="doc-read" className={cn('overflow-auto border-l bg-sidebar p-4 md:p-6', !reading && 'max-lg:hidden')}><Markdown text={text} s={s} onToggle={toggle} /></div>
      </div>
    </div>
  );
}
export default function Docs({ s }: ToolProps) {
  if (S.tool.item) return <Editor key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="doc" tool="docs" noun="doc" hint="Notes, plans, minutes, recipes. In a server, everyone can type in the same doc at once." blank={(title) => ({ title })} />;
}
