import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Download, Eraser, Pencil, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, dropItem, getItem, items, putItem } from '@/lib/engine';
import type { ItemMap } from '@/lib/items';
import { cn } from '@/lib/utils';
import { Gone, ItemBar, Shelf, type ToolProps } from './shared';

const W = 1600, H = 1000, PAPER = '#fbf3df';
const INKS = ['#27306b', '#c93a25', '#f6b02c', '#1f6f4a', '#2a62b8', '#c42a63', '#6b3594', '#000000'], WIDTHS = [4, 10, 24];
type Stroke = ItemMap['stroke'];
function paint(ctx: CanvasRenderingContext2D, { c, w, p }: Pick<Stroke, 'c' | 'w' | 'p'>) {
  const [x = 0, y = 0] = p;
  ctx.strokeStyle = ctx.fillStyle = c || '#000000'; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  if (p.length < 4) { ctx.arc(x, y, w / 2, 0, 7); ctx.fill(); return; }
  ctx.moveTo(x, y);
  for (let i = 2; i < p.length - 2; i += 2) { const a = p[i] ?? 0, b = p[i + 1] ?? 0; ctx.quadraticCurveTo(a, b, (a + (p[i + 2] ?? a)) / 2, (b + (p[i + 3] ?? b)) / 2); }
  ctx.lineTo(p.at(-2) ?? x, p.at(-1) ?? y); ctx.stroke();
}
const near = (s: Stroke, x: number, y: number) => {
  for (let i = 0; i < s.p.length; i += 2) {
    const ax = s.p[i] ?? 0, ay = s.p[i + 1] ?? 0, bx = s.p[i + 2] ?? ax, by = s.p[i + 3] ?? ay, len = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = len ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len)) : 0;
    if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < s.w / 2 + 12) return true;
  }
  return false;
};
function Board({ s, id }: { s: string; id: string }) {
  const [ink, setInk] = useState('#27306b'), [w, setW] = useState(10), [erasing, setErasing] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), live = useRef<number[] | null>(null), waiting = useRef<Pick<Stroke, 'c' | 'w' | 'p'>[]>([]), gone = useRef(new Set<string>());
  const strokes = items(s, 'stroke').filter((x) => x.d.data.board === id), mine = strokes.filter((x) => x.by === S.me);
  const stamp = strokes.map((x) => x.id).join();
  const draw = useCallback(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    for (const x of items(s, 'stroke')) if (x.d.data.board === id && !gone.current.has(x.id)) paint(ctx, x.d.data);
    for (const x of waiting.current) paint(ctx, x);
    if (live.current) paint(ctx, { c: ink, w, p: live.current });
  }, [s, id, ink, w]);
  useEffect(draw, [draw, stamp]);
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const b = e.currentTarget.getBoundingClientRect(); return [Math.round(((e.clientX - b.left) / b.width) * W), Math.round(((e.clientY - b.top) / b.height) * H)] as const; };
  const erase = (x: number, y: number) => { for (const k of strokes) if (!gone.current.has(k.id) && near(k.d.data, x, y)) { gone.current.add(k.id); dropItem(k); draw(); } };
  const finish = async () => {
    const p = live.current;
    live.current = null;
    if (!p) return;
    const stroke = { c: ink, w, p };
    waiting.current.push(stroke);
    await putItem(s, 'stroke', { board: id, ...stroke });
    waiting.current = waiting.current.filter((x) => x !== stroke); draw();
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = spot(e); if (erasing) erase(x, y); else { live.current = [x, y]; draw(); } };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!e.buttons) return;
    const [x, y] = spot(e), p = live.current;
    if (erasing) { erase(x, y); return; }
    if (!p || Math.hypot(x - (p.at(-2) ?? 0), y - (p.at(-1) ?? 0)) < 4) return;
    p.push(x, y); draw();
    if (p.length >= 1190) { finish(); live.current = [x, y]; } // long lines are saved in pieces
  };
  const r = getItem(s, 'board', id);
  if (!r) return <Gone tool="draw" s={s} />;
  return (
    <div className="flex h-full flex-col">
      <ItemBar r={r} app="board" tool="draw"><Button variant="ghost" size="icon-sm" aria-label="Save as a picture" onClick={() => { const a = Object.assign(document.createElement('a'), { href: canvas.current?.toDataURL('image/png') ?? '', download: 'drawing.png' }); a.click(); }}><Download /></Button></ItemBar>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b px-3 py-2">
        <div className="flex gap-1">{INKS.map((c) => <button key={c} type="button" aria-label={`Ink ${c}`} aria-pressed={!erasing && ink === c} onClick={() => { setInk(c); setErasing(false); }} className={cn('size-7 rounded-[3px] border', !erasing && ink === c && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')} style={{ background: c }} />)}</div>
        <div className="flex gap-1">{WIDTHS.map((n, i) => <Button key={n} size="icon-sm" variant={w === n ? 'secondary' : 'ghost'} aria-label={['Thin', 'Medium', 'Thick'][i]} onClick={() => setW(n)}><span className="rounded-full bg-current" style={{ width: 4 + i * 5, height: 4 + i * 5 }} /></Button>)}</div>
        <Button size="sm" variant={erasing ? 'ghost' : 'secondary'} onClick={() => setErasing(false)}><Pencil />Draw</Button>
        <Button size="sm" variant={erasing ? 'secondary' : 'ghost'} onClick={() => setErasing(true)}><Eraser />Erase</Button>
        <Button size="sm" variant="ghost" disabled={!mine.length} onClick={() => { const last = mine.at(-1); if (last) { gone.current.add(last.id); dropItem(last); } }}><Undo2 />Undo</Button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-sidebar p-3">
        <canvas id="board" ref={canvas} width={W} height={H} aria-label={`Drawing with ${strokes.length} lines`} className="max-h-full max-w-full touch-none cursor-crosshair rounded-[3px]" onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} />
      </div>
    </div>
  );
}
export default function Draw({ s }: ToolProps) {
  if (S.tool.item) return <Board key={S.tool.item} s={s} id={S.tool.item} />;
  return <Shelf s={s} app="board" tool="draw" noun="board" hint="A sheet of paper for sketches, maps and silly faces. In a server, everyone draws on the same one." blank={(title) => ({ title })} />;
}
