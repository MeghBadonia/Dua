/* People joined directly to each other: every pair has its own line and there is no centre. */
export default function Mesh({ names, className }: { names: string[]; className?: string }) {
  const at = names.map((_, i) => {
    const a = (i / names.length) * Math.PI * 2 - Math.PI / 2 + (names.length === 2 ? Math.PI / 2 : 0);
    return [200 + 150 * Math.cos(a), 160 + 115 * Math.sin(a)] as const;
  });
  return (
    <svg viewBox="0 0 400 320" className={className} role="img" aria-label={`${names.length} devices linked directly to each other`}>
      {at.flatMap(([x, y], i) => at.slice(i + 1).map(([x2, y2], j) => <line key={i + '-' + j} className="mesh-line" x1={x} y1={y} x2={x2} y2={y2} pathLength="1" />))}
      {at.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="24" className="fill-background stroke-primary" strokeWidth="2" />
          <text x={x} y={y} dy="0.35em" textAnchor="middle" className="fill-foreground font-display text-[15px] font-semibold">{names[i]?.slice(0, 2)}</text>
        </g>
      ))}
    </svg>
  );
}
