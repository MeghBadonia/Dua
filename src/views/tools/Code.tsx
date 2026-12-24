import { useEffect, useRef, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { S, getItem, putItem } from '@/lib/engine';
import type { ItemMap } from '@/lib/items';
import { download, Gone, ItemBar, Shelf, type ToolProps } from './shared';

type Code = ItemMap['code'];
type Part = 'html' | 'css' | 'js';
const START: Omit<Code, 'title'> = {
  html: '<h1>Hello</h1>\n<button id="go">Press me</button>',
  css: 'body {\n  font-family: system-ui;\n  display: grid;\n  place-content: center;\n  min-height: 90vh;\n  text-align: center;\n}',
  js: "let n = 0;\ngo.onclick = () => {\n  n++;\n  go.textContent = `Pressed ${n}`;\n};",
};
const page = (c: Omit<Code, 'title'>) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${c.css.replace(/<\/style/gi, '<\\/style')}</style>${c.html}<script>${c.js.replace(/<\/script/gi, '<\\/script')}</script>`;

/* The page runs in a locked frame: its own origin, no network, and no way to reach Dua's data. It never runs until you press Run. */
function Editor({ s, id }: { s: string; id: string }) {
  const r = getItem(s, 'code', id), [part, setPart] = useState<Part>('html'), [draft, setDraft] = useState<Partial<Record<Part, string>>>({}), [run, setRun] = useState<{ n: number; doc: string } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null), timer = useRef(0), latest = useRef(() => {});
  const save = () => {
    window.clearTimeout(timer.current);
    const now = getItem(s, 'code', id);
    if (!now || !Object.keys(draft).length) return;
    // keep showing what was typed until it is saved, and keep anything typed since
    const sent = draft;
    putItem(s, 'code', { ...now.d.data, ...sent }, id).then((ok) => { if (ok) setDraft((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => sent[k as Part] !== v))); });
  };
  useEffect(() => { latest.current = save; });
  useEffect(() => () => latest.current(), []);
  if (!r) return <Gone tool="code" s={s} />;
  const code = { ...r.d.data, ...draft };
  const change = (v: string) => { setDraft({ ...draft, [part]: v }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => latest.current(), 800); };
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="code" tool="code">
        <Button variant="ghost" size="icon-sm" aria-label="Download as a web page" onClick={() => download(r.d.data.title + '.html', page(code), 'text/html')}><Download /></Button>
        <Button id="code-run" onClick={() => { save(); setRun({ n: (run?.n ?? 0) + 1, doc: page(code) }); }}><Play />Run</Button>
      </ItemBar>
      <div className="grid min-h-0 flex-1 max-lg:grid-rows-2 lg:grid-cols-2">
        <div className="flex min-h-0 flex-col">
          <Tabs value={part} onValueChange={(v) => setPart(v as Part)} className="shrink-0 p-2"><TabsList><TabsTrigger value="html">HTML</TabsTrigger><TabsTrigger value="css">CSS</TabsTrigger><TabsTrigger value="js">JavaScript</TabsTrigger></TabsList></Tabs>
          <textarea id="code-text" aria-label={`${part} code`} spellCheck={false} autoCapitalize="off" value={code[part]} maxLength={20000} onChange={(e) => change(e.target.value)} onBlur={save} className="min-h-0 flex-1 resize-none bg-transparent px-4 pb-4 font-mono text-sm leading-relaxed outline-none"
            onKeyDown={(e) => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const el = e.currentTarget, at = el.selectionStart; change(el.value.slice(0, at) + '  ' + el.value.slice(el.selectionEnd)); requestAnimationFrame(() => el.setSelectionRange(at + 2, at + 2)); } }} />
        </div>
        {run ? <iframe key={run.n} ref={frame} title="Result" src="./run.html" sandbox="allow-scripts" className="size-full border-l bg-white" onLoad={() => frame.current?.contentWindow?.postMessage(run.doc, '*')} /> : <p className="grid place-items-center border-l bg-sidebar p-6 text-center text-muted-foreground">Press Run to see the page here.</p>}
      </div>
    </div>
  );
}
export default function CodeTool({ s }: ToolProps) {
  if (S.tool.item) return <Editor key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="code" tool="code" noun="page" hint="Write a little HTML, CSS and JavaScript and see it run. Pages run in a locked frame with no internet access." blank={(title) => ({ title, ...START })} />;
}
