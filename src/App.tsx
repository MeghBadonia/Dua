import { useEffect, useRef, useState } from 'react';
import { Hash, Volume2, Pin, Users, Search, Plus, AtSign, ShieldCheck, Bookmark } from 'lucide-react';
import { Saved } from '@/views/Extras';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { useIsMobile } from '@/hooks/use-mobile';
import * as engine from '@/lib/engine';
import * as vault from '@/lib/vault';
import { S, useStore, get, list, isDM, dmPeer, person, open } from '@/lib/engine';
import Auth from '@/views/Auth';
import type { UserIdentity } from 'trystero';
import AppSidebar from '@/views/AppSidebar';
import Chat, { PinList } from '@/views/Chat';
import Members from '@/views/Members';
import Voice from '@/views/Voice';
import Friends from '@/views/Friends';
import Mesh from '@/views/Mesh';
import { openProfile, ProfileDialog } from '@/views/Profile';
import { Dialogs, openDialog } from '@/views/Dialogs';

function Speaker({ stream, muted, volume }: { stream: MediaStream; muted?: boolean; volume: number }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => { const el = ref.current; if (!el) return; el.volume = Math.min(1, volume); if ('setSinkId' in el) el.setSinkId(S.devices.spk || '').catch(() => {}); });
  useEffect(() => {
    if (!ref.current) return;
    ref.current.srcObject = stream;
    ref.current.play().catch(() => document.addEventListener('click', () => ref.current?.play().catch(() => {}), { once: true }));
  }, [stream]);
  return <audio ref={ref} autoPlay muted={muted} />;
}

function SearchPalette({ open: shown, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [q, setQ] = useState('');
  const go = (s: string, c: string) => { open(s, c); onOpenChange(false); };
  const spaces = [...S.servers.map((x) => x.s), ...engine.dms()];
  const messages = shown && q.length > 1 ? spaces.flatMap((s) => list(s, 'msg')).filter((m) => (m.d.text || m.d.file?.name || '').toLowerCase().includes(q.toLowerCase())).slice(-20).reverse() : [];
  return (
    <CommandDialog open={shown} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Jump to a channel or search messages…" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>Nothing found.</CommandEmpty>
        {S.servers.map((x) => (
          <CommandGroup key={x.s} heading={x.n}>
            {list(x.s, 'channel').map((c) => <CommandItem key={c.id} value={`${x.n} ${c.d.name} ${x.s}${c.id}`} onSelect={() => go(x.s, c.id)}>{c.d.kind === 'voice' ? <Volume2 /> : <Hash />}{c.d.name}</CommandItem>)}
          </CommandGroup>
        ))}
        {messages.length > 0 && (
          <CommandGroup heading="Messages">
            {messages.map((m) => <CommandItem key={m.s + m.id} value={`${q} ${m.id}`} onSelect={() => go(m.s, m.d.c)}><span className="text-muted-foreground">{person(m.by, m.s).name}:</span><span className="truncate">{m.d.text || m.d.file?.name}</span></CommandItem>)}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}

function Workspace() {
  const mobile = useIsMobile();
  const [members, setMembers] = useState(true), [sheet, setSheet] = useState(false), [search, setSearch] = useState(false), [pins, setPins] = useState(false), [saved, setSaved] = useState(false);
  const { s, c } = S.view;
  const dm = isDM(s), home = s === 'home', inServer = !!s && !dm && !home;
  const badge = engine.pref('badge') ? engine.pings() : 0;
  useEffect(() => { document.title = badge ? `(${badge}) Dua` : 'Dua'; }, [badge]);
  const channel = inServer ? get(s, 'channel', c) || list(s, 'channel').find((x) => x.d.kind === 'text') : null;
  const theme = inServer && engine.pref('serverThemes') ? engine.hexColor(engine.cfg(s).accent) : undefined;
  useEffect(() => {
    const style = document.documentElement.style;
    if (!theme) return;
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(theme.slice(i, i + 2), 16));
    style.setProperty('--primary', theme);
    style.setProperty('--primary-foreground', 0.299 * r + 0.587 * g + 0.114 * b > 140 ? '#151515' : '#ffffff');
    return () => { style.removeProperty('--primary'); style.removeProperty('--primary-foreground'); };
  }, [theme]);
  const channelId = dm ? (dmPeer(s) ? 'dm' : undefined) : channel?.id;
  const voice = channel?.d.kind === 'voice';
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setSearch((v) => !v); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const title = home ? 'Friends' : dm ? (dmPeer(s) ? person(dmPeer(s)).name : 'Direct messages') : channel?.d.name;
  return (
    <SidebarProvider style={{ '--sidebar-width': '19.5rem' }} className="h-dvh min-h-0">
      <AppSidebar channel={channelId} />
      <SidebarInset className="h-dvh min-w-0 overflow-hidden">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
          <SidebarTrigger />
          <Separator orientation="vertical" className="!h-5" />
          {!s ? null : home ? <Users className="size-4 text-muted-foreground" /> : dm ? <AtSign className="size-4 text-muted-foreground" /> : voice ? <Volume2 className="size-4 text-muted-foreground" /> : <Hash className="size-4 text-muted-foreground" />}
          <strong id="title" className="truncate">{title || 'Dua'}</strong>
          {dm && dmPeer(s) && <Button variant="ghost" size="icon-sm" aria-label="Verify identity" onClick={() => openProfile(dmPeer(s))}><ShieldCheck className={S.verified[dmPeer(s)] ? 'text-emerald-500' : 'text-muted-foreground'} /></Button>}
          {inServer && <span id="online" className="shrink-0 text-xs text-muted-foreground">{engine.onlineCount(s) + 1} online</span>}
          <span className="flex-1" />
          <Button variant="ghost" size="icon-sm" aria-label="Saved messages" onClick={() => setSaved(true)}><Bookmark /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Search" onClick={() => setSearch(true)}><Search /></Button>
          {channelId && <Button variant="ghost" size="icon-sm" aria-label="Pinned messages" onClick={() => setPins(true)}><Pin /></Button>}
          {inServer && <Button variant="ghost" size="icon-sm" aria-label="Members" onClick={() => (mobile ? setSheet(true) : setMembers(!members))}><Users /></Button>}
        </header>
        <div className="flex min-h-0 flex-1">
          <div className="min-w-0 flex-1">
            {!s ? (
              <div className="flex h-full flex-col items-center justify-center gap-4 overflow-auto p-6 text-center">
                <Mesh names={[person(S.me).name, '+', '+']} className="w-64 max-w-full" />
                <h1 className="text-3xl font-semibold">Start with your people</h1>
                <p className="max-w-sm text-muted-foreground">Make a server and send the invite link, or paste a link a friend sent you.</p>
                <Button id="start" size="lg" onClick={() => openDialog('add')}><Plus />Create or join a server</Button>
              </div>
            ) : home ? <Friends /> : voice && channel ? <Voice s={s} c={channel.id} /> : channelId ? <Chat key={s + channelId} s={s} c={channelId} /> : dm ? <p className="p-6 text-muted-foreground">Pick a member in a server to start a direct message.</p> : <p className="p-6 text-muted-foreground">Waiting for another member to come online and share this server’s channels…</p>}
          </div>
          {inServer && members && !mobile && <aside className="w-60 shrink-0 overflow-auto border-l bg-sidebar p-2"><Members s={s} /></aside>}
        </div>
      </SidebarInset>
      <Sheet open={sheet} onOpenChange={setSheet}><SheetContent className="w-72"><SheetHeader><SheetTitle>Members</SheetTitle></SheetHeader><div className="overflow-auto px-2">{inServer && <Members s={s} />}</div></SheetContent></Sheet>
      <Sheet open={pins} onOpenChange={setPins}><SheetContent><SheetHeader><SheetTitle>Pinned messages</SheetTitle></SheetHeader>{channelId && <PinList s={s} c={channelId} />}</SheetContent></Sheet>
      <Sheet open={saved} onOpenChange={setSaved}><SheetContent><SheetHeader><SheetTitle>Saved messages</SheetTitle></SheetHeader><Saved onOpen={() => setSaved(false)} /></SheetContent></Sheet>
      <SearchPalette open={search} onOpenChange={setSearch} />
      {engine.remoteAudio().map((a) => <Speaker key={a.key} stream={a.stream} muted={S.voice?.deaf} volume={a.volume} />)}
      <Dialogs />
      <ProfileDialog />
    </SidebarProvider>
  );
}

export default function App() {
  useStore();
  const [ready, setReady] = useState(false), [checking, setChecking] = useState(true);
  const enter = async (identity: UserIdentity, account: string) => { await engine.start(identity, account); setReady(true); };
  useEffect(() => {
    vault.resume().then((x) => x && enter(x.identity, x.name)).catch((e) => console.error(e)).finally(() => setChecking(false));
  }, []);
  if (checking) return null;
  return (
    <TooltipProvider>
      {ready ? <Workspace /> : <Auth onDone={enter} />}
      <Toaster position="top-center" />
    </TooltipProvider>
  );
}
