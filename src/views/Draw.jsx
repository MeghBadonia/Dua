import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { all, put, remove, today } from '@/lib/store';
import { sendBlob } from '@/lib/media';

function paint(g, s) {
  g.strokeStyle = s.c; g.lineWidth = s.w; g.lineCap = g.lineJoin = 'round';
  g.beginPath(); s.p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (s.p.length === 1) g.lineTo(s.p[0][0] + 0.1, s.p[0][1]);
  g.stroke();
}
export default function Draw() {
  const ref = useRef(null), stroke = useRef(null);
  const [color, setColor] = useState('#e11d63'), [size, setSize] = useState(5), [eraser, setEraser] = useState(false);
  const redraw = () => {
    const c = ref.current, g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    for (const r of all('stroke')) if (Array.isArray(r.d.p)) paint(g, r.d);
    if (stroke.current) paint(g, stroke.current);
  };
  useEffect(redraw);
  const point = (e) => { const r = ref.current.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 1280 / r.width), Math.round((e.clientY - r.top) * 800 / r.height)]; };
  const end = () => { if (stroke.current) { put('stroke', stroke.current); stroke.current = null; } };
  return (
    <div className="h-full overflow-auto p-3"><div className="mx-auto max-w-5xl space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Pen colour" />
        <input type="range" min="2" max="30" value={size} onChange={(e) => setSize(+e.target.value)} aria-label="Pen size" />
        <Button variant={eraser ? 'default' : 'secondary'} onClick={() => setEraser(!eraser)}>Eraser</Button>
        <Button variant="secondary" onClick={() => ref.current.toBlob((b) => { sendBlob(b, `doodle-${today()}.png`, 'ch-memories'); toast('Saved to memories'); })}>Save</Button>
        <Button variant="destructive" onClick={() => confirm('Clear for both of you?') && all('stroke').forEach((r) => remove(r.id))}>Clear</Button>
      </div>
      <canvas id="board" ref={ref} width="1280" height="800" className="aspect-[16/10] w-full touch-none cursor-crosshair rounded-lg bg-white"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); stroke.current = { c: eraser ? '#ffffff' : color, w: size * (eraser ? 4 : 1), p: [point(e)], t: Date.now() }; redraw(); }}
        onPointerMove={(e) => {
          const s = stroke.current;
          if (!s) return;
          s.p.push(point(e)); redraw();
          if (s.p.length >= 300) { put('stroke', s); stroke.current = { ...s, p: [s.p.at(-1)], t: Date.now() }; }
        }}
        onPointerUp={end} onPointerCancel={end} />
    </div></div>
  );
}
