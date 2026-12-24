import type { ReactNode } from 'react';
import { Search, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, ME, dmPeer, dms, everywhere, get, isBlocked, items, list, mentions, open, openTool, person, serverOf, spaceName, spaces, unread } from '@/lib/engine';
import { addDays, dayKey, dayLabel, fromKey } from '@/lib/days';
import { position } from '@/lib/games';
import { MatchLabel, Stamp, TOOL_IDS, type ToolId } from '@/views/tools/labels';
import { openDialog } from '@/views/Dialogs';

interface Row { key: string; tool?: ToolId; title: string; sub: string; go: () => void }
/* What needs you, gathered from every server and your private space. */
export function agenda(): Row[] {
  const today = dayKey(), week = addDays(today, 7), out: (Row & { order: number })[] = [];
  for (const d of dms()) {
    const n = isBlocked(dmPeer(d)) ? 0 : unread(d, 'dm').length;
    if (n) out.push({ key: d, order: 0, title: person(dmPeer(d)).name, sub: `${n} new ${n === 1 ? 'message' : 'messages'}`, go: () => open(d, 'dm') });
  }
  for (const x of S.servers) for (const c of list(x.s, 'channel')) {
    const n = unread(x.s, c.id).filter(mentions).length;
    if (n) out.push({ key: x.s + c.id, order: 0, title: `You were mentioned in #${c.d.name}`, sub: x.n, go: () => open(x.s, c.id) });
  }
  for (const g of everywhere('game')) {
    const { kind, players, moves } = g.d.data, seat = players.indexOf(S.me);
    if (seat < 0 || players.length < 2) continue;
    const p = position(kind, moves);
    if (p.winner === null && p.turn === seat) out.push({ key: g.id, order: 1, tool: 'games', title: 'Your move', sub: `Against ${person(players[1 - seat] ?? '', g.s).name}`, go: () => openTool('games', g.s, g.id) });
  }
  for (const t of everywhere('task')) {
    const d = t.d.data;
    if (d.col === 'done' || !d.due || d.due > week || (d.who && d.who !== S.me)) continue;
    out.push({ key: t.s + t.id, order: 2 + fromKey(d.due).getTime() / 1e13, tool: 'tasks', title: d.title, sub: d.due < today ? `Was due ${dayLabel(d.due).toLowerCase()}` : `Due ${dayLabel(d.due).toLowerCase()}`, go: () => openTool('tasks', t.s) });
  }
  for (const e of everywhere('entry')) {
    const d = e.d.data;
    if (d.day >= today && d.day <= week) out.push({ key: e.s + e.id, order: 2 + fromKey(d.day, d.time).getTime() / 1e13, tool: 'calendar', title: d.title, sub: dayLabel(d.day) + (d.time ? `, ${d.time}` : ''), go: () => openTool('calendar', e.s) });
  }
  for (const x of S.servers) for (const v of list(x.s, 'event')) if (v.d.at > Date.now() - 3600000 && v.d.at < Date.now() + 7 * 86400000) out.push({ key: x.s + v.id, order: 2 + v.d.at / 1e13, tool: 'calendar', title: v.d.name, sub: `${new Date(v.d.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}, ${x.n}`, go: () => openDialog('events', x.s) });
  const reviewed = new Map(items(ME, 'review').map((r) => [r.d.data.card, r.d.data.due]));
  for (const s of spaces()) {
    const due = items(s, 'card').filter((c) => { const at = reviewed.get(c.id); return at !== undefined && at <= today && !!get(s, 'item', c.d.data.deck); }).length;
    if (due) out.push({ key: 'cards' + s, order: 4, tool: 'cards', title: `${due} ${due === 1 ? 'card' : 'cards'} to review`, sub: spaceName(s), go: () => openTool('cards', s) });
    const left = items(s, 'habit').filter((h) => h.id.startsWith(`i.habit.${S.me}.`) && !h.d.data.days.includes(today)).length;
    if (left) out.push({ key: 'habit' + s, order: 5, tool: 'habits', title: `${left} ${left === 1 ? 'habit' : 'habits'} left today`, sub: spaceName(s), go: () => openTool('habits', s) });
  }
  return out.sort((a, b) => a.order - b.order);
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="space-y-2"><h2 className="text-lg font-bold">{title}</h2>{children}</section>;

export default function Hub({ onSearch }: { onSearch: () => void }) {
  const rows = agenda(), now = new Date();
  return (
    <div id="hub" className="h-full overflow-auto">
      <div className="grid gap-x-8 gap-y-6 p-4 md:p-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:grid-rows-[auto_1fr]">
          <div className="flex flex-wrap content-start items-end max-xl:-order-2 justify-between gap-3">
            <h1 className="text-3xl leading-none font-extrabold md:text-4xl">{now.toLocaleDateString([], { weekday: 'long' })}<span className="block">{now.toLocaleDateString([], { day: 'numeric', month: 'long' })}</span></h1>
            <Button id="hub-search" variant="secondary" className="h-11 w-full justify-start gap-3 px-4 font-normal text-muted-foreground sm:w-80" onClick={onSearch}><Search />Find, open or calculate<kbd className="ml-auto rounded border px-1.5 text-xs max-md:hidden">Ctrl K</kbd></Button>
          </div>
          <div className="grid content-start grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {TOOL_IDS.map((id) => <MatchLabel key={id} id={id} onClick={() => openTool(id)} />)}
          </div>
        <div className="space-y-8 max-xl:-order-1 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <Section title="Needs you">
            {!rows.length && <p className="text-muted-foreground">Nothing is waiting. Due tasks, plans, mentions and your turn in a game show up here.</p>}
            <ul className="-mx-2">{rows.slice(0, 12).map((r) => (
              <li key={r.key}><button type="button" data-agenda onClick={r.go} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted">
                {r.tool ? <Stamp id={r.tool} className="size-9" /> : <span className="grid size-9 place-items-center rounded-[3px] bg-primary text-primary-foreground"><Users className="size-4" /></span>}
                <span className="min-w-0"><span className="block truncate font-medium">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{r.sub}</span></span>
              </button></li>
            ))}</ul>
          </Section>
          <div className={S.servers.length ? 'max-xl:hidden' : ''}>
            <Section title="Servers">
              <p className="text-sm text-muted-foreground">{S.servers.length ? 'Pick a server inside any tool to share it with the people there.' : 'Every tool works on your own. Make a server to use them with other people.'}</p>
              {S.servers.map((x) => <button key={x.s} type="button" onClick={() => open(x.s, '')} className="block w-full truncate rounded-md py-1 text-left font-medium hover:underline">{serverOf(x.s)?.n}</button>)}
              <Button id="start" onClick={() => openDialog('add')}>Create or join a server</Button>
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
