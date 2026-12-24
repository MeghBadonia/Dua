import { qrPath } from '@/lib/qr';
export default function QR({ text, label, id, className }: { text: string; label: string; id?: string; className?: string }) {
  const q = qrPath(text);
  if (!q) return <p className="text-sm text-muted-foreground">That is too long for a QR code.</p>;
  return <svg id={id} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${q.size} ${q.size}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}><rect width="100%" height="100%" fill="#fff" /><path d={q.d} fill="#000" /></svg>;
}
