/* Each tool is a printed matchbox label: one flat ink, one paper colour and a picture built from plain shapes. */
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ToolId = 'tasks' | 'docs' | 'sheets' | 'calendar' | 'draw' | 'split' | 'feed' | 'games' | 'beats' | 'code' | 'cards' | 'habits' | 'focus' | 'files' | 'toolbox';
interface Label { name: string; does: string; ink: string; paper: string; second: string; art: ReactNode }
const P = 'var(--paper)', S = 'var(--second)', I = 'var(--ink)';
export const LABELS: Record<ToolId, Label> = {
  tasks: { name: 'Tasks', does: 'Plan and get it done', ink: '#c93a25', paper: '#ffedcb', second: '#f6b02c', art: <><rect x="12" y="12" width="40" height="40" fill={P} /><path d="M20 33l9 9 26-30" fill="none" stroke={S} strokeWidth="9" /><path d="M20 33l9 9 26-30" fill="none" stroke={I} strokeWidth="3" /></> },
  docs: { name: 'Docs', does: 'Write together, live', ink: '#f3e4c3', paper: '#27306b', second: '#c93a25', art: <><path d="M14 8h26l10 10v38H14z" fill={P} /><path d="M40 8v10h10z" fill={S} /><path d="M21 27h22M21 35h22M21 43h13" stroke={I} strokeWidth="3.5" /></> },
  sheets: { name: 'Sheets', does: 'Tables that calculate', ink: '#1f6f4a', paper: '#ffedcb', second: '#f6b02c', art: <><rect x="10" y="12" width="44" height="40" fill={P} /><rect x="10" y="12" width="44" height="10" fill={S} /><rect x="25" y="32" width="14" height="10" fill={S} /><path d="M10 22h44M10 32h44M10 42h44M25 12v40M39 12v40" stroke={I} strokeWidth="2.5" /></> },
  calendar: { name: 'Calendar', does: 'Everything with a date', ink: '#2a62b8', paper: '#ffedcb', second: '#f6b02c', art: <><circle cx="32" cy="34" r="13" fill={S} />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M32 9l3.4 9h-6.8z" fill={P} transform={`rotate(${i * 30} 32 34)`} />)}</> },
  draw: { name: 'Draw', does: 'One board, many pens', ink: '#f6b02c', paper: '#27306b', second: '#c93a25', art: <><path d="M10 50C16 26 28 60 34 38S46 20 54 26" fill="none" stroke={S} strokeWidth="5" /><path d="M36 30L50 8l9 6-14 22-11 6z" fill={P} /></> },
  split: { name: 'Split', does: 'Shared costs, settled', ink: '#0b6f6c', paper: '#ffedcb', second: '#f6b02c', art: <><path d="M29 12a21 21 0 000 42z" fill={S} /><path d="M36 9a21 21 0 010 42z" fill={P} /></> },
  feed: { name: 'Feed', does: 'Posts and photos', ink: '#c42a63', paper: '#ffedcb', second: '#f6b02c', art: <><path d="M10 25h13l24-14v40L23 39H10z" fill={P} /><path d="M15 39h9l4 15h-9z" fill={S} /><path d="M52 24a9 9 0 010 15" fill="none" stroke={S} strokeWidth="4.5" /></> },
  games: { name: 'Games', does: 'Chess and six more', ink: '#f29ab0', paper: '#27306b', second: '#c93a25', art: <><path d="M18 54h28l-3-8H21zM22 44c0-12 7-13 6-21l-9 6-5-6 9-13 9-3c12 5 15 21 10 37z" fill={P} /><circle cx="28" cy="16" r="2.4" fill={I} /><rect x="16" y="54" width="32" height="4" fill={S} /></> },
  beats: { name: 'Beats', does: 'A shared drum machine', ink: '#6b3594', paper: '#ffedcb', second: '#f6b02c', art: <><path d="M14 22v22c0 5 8 9 18 9s18-4 18-9V22z" fill={P} /><ellipse cx="32" cy="22" rx="18" ry="8" fill={S} /><path d="M14 32l9 17M23 29l9 24M41 29l-9 24M50 32l-9 17" stroke={I} strokeWidth="2.5" /><path d="M36 20L54 7" stroke={P} strokeWidth="4" /></> },
  code: { name: 'Code', does: 'Build a small web page', ink: '#ffedcb', paper: '#0b6f6c', second: '#c42a63', art: <><path d="M24 16L9 32l15 16M40 16l15 16-15 16" fill="none" stroke={P} strokeWidth="6.5" /><path d="M36 13L28 51" stroke={S} strokeWidth="5" /></> },
  cards: { name: 'Study', does: 'Remember for longer', ink: '#2f7d46', paper: '#ffedcb', second: '#f6b02c', art: <><rect x="12" y="16" width="30" height="38" fill={S} transform="rotate(-10 27 35)" /><rect x="23" y="11" width="30" height="38" fill={P} transform="rotate(7 38 30)" /><path d="M38 20l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill={I} /></> },
  habits: { name: 'Habits', does: 'Keep a run going', ink: '#b54c0c', paper: '#ffedcb', second: '#ffd15c', art: <><path d="M33 7c3 12 17 17 17 32a18 18 0 01-36 0c0-9 7-12 9-20 5 2 6 6 6 9 5-6 6-13 4-21z" fill={P} /><path d="M32 33c2 6 8 8 8 14a8 8 0 01-16 0c0-6 6-8 8-14z" fill={S} /></> },
  focus: { name: 'Focus', does: 'A timer with rain', ink: '#2b6694', paper: '#ffedcb', second: '#27306b', art: <><path d="M7 34a25 25 0 0150 0z" fill={P} /><path d="M24 34c0-13 3-20 8-25 5 5 8 12 8 25z" fill={S} /><path d="M32 34v16a6 6 0 01-12 0" fill="none" stroke={P} strokeWidth="4" /></> },
  files: { name: 'Files', does: 'All that was shared', ink: '#8a4b2a', paper: '#ffedcb', second: '#f6b02c', art: <><path d="M9 16h18l5 7h23v31H9z" fill={S} /><path d="M9 29h46v25H9z" fill={P} /><path d="M26 41h12" stroke={I} strokeWidth="4" /></> },
  toolbox: { name: 'Toolbox', does: 'QR, units, pictures', ink: '#a3264f', paper: '#ffedcb', second: '#f6b02c', art: <><path d="M22 22v-9h20v9" fill="none" stroke={P} strokeWidth="5" /><rect x="8" y="22" width="48" height="30" fill={P} /><path d="M8 33h48" stroke={I} strokeWidth="3" /><rect x="27" y="29" width="10" height="9" fill={S} /></> },
};
export const TOOL_IDS = Object.keys(LABELS) as ToolId[];
export const isTool = (id: string): id is ToolId => Object.hasOwn(LABELS, id);

export function Stamp({ id, className }: { id: ToolId; className?: string }) {
  const l = LABELS[id];
  return <svg viewBox="0 0 64 64" aria-hidden className={cn('shrink-0 rounded-[3px]', className)} style={{ background: l.ink, '--ink': l.ink, '--paper': l.paper, '--second': l.second }}>{l.art}</svg>;
}
export function MatchLabel({ id, note, onClick }: { id: ToolId; note?: string; onClick: () => void }) {
  const l = LABELS[id];
  return (
    <button type="button" data-tool={id} onClick={onClick} className="match-label" style={{ '--ink': l.ink, '--paper': l.paper, '--second': l.second }}>
      <svg viewBox="0 0 64 64" aria-hidden className="mx-auto my-auto h-16 w-16 sm:h-20 sm:w-20">{l.art}</svg>
      <span className="block font-display text-xl leading-tight font-extrabold">{l.name}</span>
      <span className="block text-[13px] leading-snug">{note || l.does}</span>
    </button>
  );
}
