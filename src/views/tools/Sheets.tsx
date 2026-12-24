import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import FileButton from '@/views/FileButton';
import { S, dropItem, getItem, items, putItem } from '@/lib/engine';
import { colName, fromCSV, FUNCTION_NAMES, pretty, sheetValues, toCSV } from '@/lib/formula';
import { cn } from '@/lib/utils';
import { download, Gone, ItemBar, Shelf, type ToolProps } from './shared';

const COLS = 14, MIN_ROWS = 40;
const cellId = (sheet: string, name: string) => `i.cell.${sheet}.${name}`;

function Grid({ s, id }: { s: string; id: string }) {
  const [at, setAt] = useState({ c: 0, r: 1 }), [draft, setDraft] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const cells = items(s, 'cell').filter((x) => x.d.data.sheet === id);
  const stamp = cells.map((x) => x.u).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- stamp changes exactly when a cell does
  const raw = useMemo(() => new Map(cells.map((x) => [x.id.slice(cellId(id, '').length), x.d.data.v])), [stamp, id]);
  const value = useMemo(() => sheetValues(raw), [raw]);
  const r = getItem(s, 'sheet', id);
  if (!r) return <Gone tool="sheets" s={s} />;
  const rows = Math.min(400, Math.max(MIN_ROWS, ...[...raw.keys()].map((k) => Number(k.slice(1)) + 5 || 0)));
  const name = colName(at.c) + at.r, current = raw.get(name) ?? '';
  const write = async (cell: string, v: string) => {
    if (v === (raw.get(cell) ?? '')) return;
    const old = getItem(s, 'cell', cellId(id, cell));
    if (!v) { if (old) await dropItem(old); } else await putItem(s, 'cell', { sheet: id, v }, cellId(id, cell));
  };
  const go = (c: number, row: number) => {
    const next = { c: Math.min(COLS - 1, Math.max(0, c)), r: Math.min(rows, Math.max(1, row)) };
    setAt(next); setDraft(null);
    const el = box.current?.querySelector<HTMLElement>(`[data-cell="${colName(next.c)}${next.r}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); box.current?.focus();
  };
  const commit = (c: number, row: number) => { if (draft !== null) write(name, draft); go(c, row); };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (draft !== null) {
      if (e.key === 'Enter') { e.preventDefault(); commit(at.c, at.r + 1); }
      else if (e.key === 'Tab') { e.preventDefault(); commit(at.c + (e.shiftKey ? -1 : 1), at.r); }
      else if (e.key === 'Escape') go(at.c, at.r);
      return;
    }
    const step = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key];
    if (step) { e.preventDefault(); go(at.c + step[0], at.r + step[1]); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); setDraft(current); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); write(name, ''); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setDraft(e.key); }
  };
  const bring = async (list: string[][], c0: number, r0: number) => {
    const wanted = list.flatMap((row, y) => row.map((v, x) => [c0 + x, r0 + y, v.slice(0, 500)] as const)).filter(([c, y, v]) => v && c < COLS && y <= 400);
    if (wanted.length > 2000) { toast.error('That is too big. Bring in up to 2,000 cells at a time.'); return; }
    setBusy(true);
    for (const [c, y, v] of wanted) await write(colName(c) + y, v);
    setBusy(false); toast(`${wanted.length} cells added`);
  };
  const csv = () => {
    const last = Math.max(1, ...[...raw.keys()].map((k) => Number(k.slice(1))));
    download(r.d.data.title + '.csv', toCSV(Array.from({ length: last }, (_, y) => Array.from({ length: COLS }, (_, x) => pretty(value(colName(x) + (y + 1)))))), 'text/csv');
  };
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="sheet" tool="sheets">
        <FileButton id="csv" accept=".csv,text/csv" onChange={async (f) => bring(fromCSV(await f.text()), 0, 1)}>{busy ? 'Adding…' : 'Import CSV'}</FileButton>
        <Button variant="secondary" onClick={csv}><Download />Export CSV</Button>
      </ItemBar>
      <div className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5">
        <b className="w-10 text-center">{name}</b>
        <Input id="formula" aria-label={`Contents of ${name}`} value={draft ?? current} maxLength={500} placeholder={`A number, words, or =SUM(A1:A5)`} title={`Functions: ${FUNCTION_NAMES.join(', ')}`} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} onBlur={(e) => { if (draft !== null && !box.current?.contains(e.relatedTarget)) { write(name, draft); setDraft(null); } }} />
      </div>
      <div ref={box} id="grid" role="grid" aria-label={r.d.data.title} tabIndex={0} className="min-h-0 flex-1 overflow-auto outline-none" onKeyDown={(e) => { if (e.target === e.currentTarget) keys(e); }}
        onPaste={(e) => { if (draft !== null) return; const t = e.clipboardData.getData('text/plain'); if (!t) return; e.preventDefault(); bring(t.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((l) => l.split('\t')), at.c, at.r); }}
        onCopy={(e) => { if (draft === null) { e.preventDefault(); e.clipboardData.setData('text/plain', pretty(value(name))); } }}>
        <table className="border-separate border-spacing-0 text-sm tabular-nums">
          <thead><tr><th className="sticky top-0 left-0 z-20 w-10 min-w-10 border-r border-b bg-sidebar" />{Array.from({ length: COLS }, (_, c) => <th key={c} className={cn('sticky top-0 z-10 w-28 min-w-28 border-r border-b bg-sidebar py-1 font-medium', c === at.c && 'text-primary')}>{colName(c)}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: rows }, (_, i) => i + 1).map((row) => (
              <tr key={row}>
                <th className={cn('sticky left-0 z-10 border-r border-b bg-sidebar font-normal text-muted-foreground', row === at.r && 'text-primary')}>{row}</th>
                {Array.from({ length: COLS }, (_, c) => {
                  const cell = colName(c) + row, on = c === at.c && row === at.r;
                  if (on && draft !== null) return <td key={c} className="border-r border-b p-0"><input autoFocus data-editing value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} onBlur={(e) => { if (e.relatedTarget !== box.current && draft !== null) { write(name, draft); setDraft(null); } }} className="h-7 w-28 bg-background px-1.5 outline-2 -outline-offset-2 outline-primary" /></td>;
                  const v = raw.has(cell) ? value(cell) : '';
                  return <td key={c} data-cell={cell} role="gridcell" aria-selected={on} title={raw.get(cell)?.startsWith('=') ? raw.get(cell) : undefined} onMouseDown={(e) => { e.preventDefault(); commit(c, row); }} onDoubleClick={() => setDraft(raw.get(cell) ?? '')} className={cn('h-7 max-w-28 cursor-cell truncate border-r border-b px-1.5', typeof v === 'number' && 'text-right', String(v).startsWith('#') && 'text-destructive', on && 'outline-2 -outline-offset-2 outline-primary')}>{pretty(v)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export default function Sheets({ s }: ToolProps) {
  if (S.tool.item) return <Grid key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="sheet" tool="sheets" noun="sheet" hint="Budgets, scores, stock lists. Cells update live for everyone, and formulas like =SUM(A1:A5) work." blank={(title) => ({ title })} />;
}
