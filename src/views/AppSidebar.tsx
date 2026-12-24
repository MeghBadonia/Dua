import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Hash, Volume2, Plus, ChevronDown, UserPlus, Settings, LogOut, Trash2, MessageSquare, Mic, MicOff, PhoneOff, Headphones, HeadphoneOff, ChevronUp, Users, BellOff, Bell, CheckCheck, CalendarDays, Pencil, LayoutGrid } from 'lucide-react';
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubItem, useSidebar } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/components/ui/dropdown-menu';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import * as vault from '@/lib/vault';
import { S, list, unread, mentions, isDM, dms, dmPeer, person, rank, put, open, serverOf, leaveServer, voiceMembers, joinVoice, leaveVoice, toggleVoice, saveProfile, get, setDevices, setPrefs, pref, friendsAndRequests, markServerRead, cfg, hexColor, openTool } from '@/lib/engine';
import { LABELS, Stamp, TOOL_IDS } from '@/views/tools/labels';
import { openProfile } from '@/views/Profile';
import type { ChannelKind, Rec, ServerData, Status } from '@/lib/types';
import Person from '@/views/Person';
import UserMenu from '@/views/UserMenu';
import { openDialog, confirmAction } from '@/views/Dialogs';

function RailButton({ label, active, dot, children, ...props }: { label: string; active?: boolean; dot?: boolean; children: ReactNode; id?: string; onClick: () => void }) {
  return (
    <div className="relative flex justify-center">
      <span className={cn('absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r bg-primary transition-all', active ? 'h-7' : dot ? 'h-2' : 'h-0')} />
      <Tooltip>
        <TooltipTrigger asChild><Button variant={active ? 'default' : 'secondary'} size="icon-lg" aria-label={label} className="rounded-xl text-xs font-semibold" {...props}>{children}</Button></TooltipTrigger>
        <TooltipContent side="right" className="max-md:hidden">{label}</TooltipContent>
      </Tooltip>
    </div>
  );
}

const STATUS: Record<Status, string> = { online: 'Online', idle: 'Idle', dnd: 'Do not disturb', invisible: 'Invisible' };

function AudioMenu({ input = false }: { input?: boolean }) {
  const [devices, setList] = useState<MediaDeviceInfo[]>([]);
  const key = input ? 'mic' : 'spk', off = input ? !(S.voice ? S.voice.mic && !S.voice.deaf : S.pre.mic && !S.pre.deaf) : (S.voice || S.pre).deaf;
  const Icon = input ? (off ? MicOff : Mic) : off ? HeadphoneOff : Headphones;
  return (
    <div className="flex">
      <Button id={input ? 'me-mic' : 'me-deaf'} size="icon-sm" variant="ghost" aria-label={input ? 'Toggle mute' : 'Toggle deafen'} className={cn(off && 'text-destructive')} onClick={() => toggleVoice(input ? 'mic' : 'deaf')}><Icon /></Button>
      <DropdownMenu onOpenChange={(o) => { if (o) navigator.mediaDevices?.enumerateDevices().then(setList); }}>
        <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" className="w-4 max-md:hidden" aria-label={input ? 'Input options' : 'Output options'}><ChevronUp className="size-3" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="w-60">
          <DropdownMenuLabel>{input ? 'Input device' : 'Output device'}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={S.devices[key] || ''} onValueChange={(v) => setDevices({ [key]: v })}>
            <DropdownMenuRadioItem value="">Default</DropdownMenuRadioItem>
            {devices.filter((d) => d.kind === (input ? 'audioinput' : 'audiooutput') && d.deviceId && d.deviceId !== 'default').map((d, i) => <DropdownMenuRadioItem key={d.deviceId} value={d.deviceId}>{d.label || `Device ${i + 1}`}</DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
          {!input && <div className="px-2 py-1 text-xs">Output volume<input type="range" min="0" max="100" className="w-full accent-primary" value={pref('outputVolume')} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => setPrefs({ outputVolume: +e.target.value })} /></div>}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openDialog('settings', null, 'voice')}><Settings />Voice settings</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default function AppSidebar({ channel }: { channel?: string }) {
  const { setOpenMobile } = useSidebar();
  const { s } = S.view, home = s === 'home', dm = isDM(s) || home, app = s === 'app', hub = s === 'hub' || !s, server = serverOf(s);
  const requests = friendsAndRequests().filter((x) => x.state === 'incoming').length;
  const go = (space: string, c?: string) => { open(space, c); setOpenMobile(false); };
  const channels = () => (server ? list(s, 'channel') : []);
  const quiet = (sid: string, id: string) => pref('mutedChannels').includes(sid + '|' + id);
  const hasUnread = (sid: string) => list(sid, 'channel').some((c) => !quiet(sid, c.id) && unread(sid, c.id).length);
  const toggleQuiet = (id: string) => setPrefs({ mutedChannels: quiet(s, id) ? pref('mutedChannels').filter((k) => k !== s + '|' + id) : [...pref('mutedChannels'), s + '|' + id] });
  const look: ServerData = server ? cfg(s) : {};
  const events = server ? list(s, 'event').filter((v) => v.d.at > Date.now() - 3600000).length : 0;
  const groups: { label: string; kind: ChannelKind; items: Rec<'channel'>[] }[] = [];
  for (const c of [...channels()].sort((a, b) => (a.d.t ?? 0) - (b.d.t ?? 0))) {
    const label = c.d.cat || (c.d.kind === 'voice' ? 'Voice channels' : 'Text channels');
    let g = groups.find((x) => x.label === label);
    if (!g) groups.push((g = { label, kind: c.d.kind, items: [] }));
    g.items.push(c);
  }
  groups.sort((a, b) => Number(a.kind === 'voice') - Number(b.kind === 'voice'));
  const admin = server && rank(s, S.me) >= 2;
  return (
    <Sidebar>
      <div className="flex h-full min-h-0">
        <nav className="flex w-16 shrink-0 flex-col gap-2 overflow-auto border-r py-3">
          <RailButton label="Home" id="hub-button" active={hub || app} onClick={() => go('hub')}><LayoutGrid /></RailButton>
          <RailButton label="Direct messages" active={dm} dot={requests > 0 || dms().some((d) => unread(d, 'dm').length)} onClick={() => open('home')}><MessageSquare /></RailButton>
          <Separator className="mx-auto !w-8" />
          {S.servers.map((x) => {
            const muted = pref('mutedServers').includes(x.s);
            return (
              <ContextMenu key={x.s}>
                <ContextMenuTrigger asChild><div><RailButton label={x.n} active={x.s === s} dot={!muted && hasUnread(x.s)} onClick={() => open(x.s, '')}>{cfg(x.s).icon?.startsWith('data:image/') ? <img src={cfg(x.s).icon} alt="" className="size-full rounded-xl object-cover" /> : x.n.slice(0, 2).toUpperCase()}</RailButton></div></ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => markServerRead(x.s)}><CheckCheck />Mark as read</ContextMenuItem>
                  <ContextMenuItem onClick={() => openDialog('invite', x.s)}><UserPlus />Invite people</ContextMenuItem>
                  <ContextMenuItem onClick={() => setPrefs({ mutedServers: muted ? pref('mutedServers').filter((v) => v !== x.s) : [...pref('mutedServers'), x.s] })}><BellOff />{muted ? 'Unmute server' : 'Mute server'}</ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            );
          })}
          <RailButton label="Add a server" id="add" onClick={() => openDialog('add')}><Plus /></RailButton>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          {(look.bannerImage?.startsWith('data:image/') || hexColor(look.banner)) && <div id="server-banner" className="h-20 shrink-0 bg-cover bg-center" style={{ backgroundColor: hexColor(look.banner), backgroundImage: look.bannerImage?.startsWith('data:image/') ? `url("${look.bannerImage}")` : undefined }} />}
          <SidebarHeader className="h-12 justify-center border-b">
            {server ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button id="server-menu" variant="ghost" className="w-full justify-between px-2 font-semibold"><span className="truncate">{server.n}</span><ChevronDown /></Button></DropdownMenuTrigger>
                <DropdownMenuContent className="w-52">
                  <DropdownMenuItem onClick={() => openDialog('invite', s)}><UserPlus />Invite people</DropdownMenuItem>
                  {admin && <DropdownMenuItem onClick={() => openDialog('channel', s)}><Plus />Create channel</DropdownMenuItem>}
                  <DropdownMenuItem onClick={() => openDialog('server', s)}><Settings />Server settings</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openDialog('events', s)}><CalendarDays />Events</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => confirmAction(`Leave ${server.n}?`, 'Its messages are deleted from this device.', () => leaveServer(s))}><LogOut />Leave server</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : <span className="px-2 font-semibold">{dm ? 'Messages' : 'Tools'}</span>}
          </SidebarHeader>
          <SidebarContent>
            {(hub || app) && <SidebarGroup><SidebarGroupContent><SidebarMenu>{TOOL_IDS.map((id) => <SidebarMenuItem key={id}><SidebarMenuButton isActive={app && S.view.c === id} onClick={() => { openTool(id); setOpenMobile(false); }}><Stamp id={id} className="!size-6" /><span>{LABELS[id].name}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroupContent></SidebarGroup>}
            {events > 0 && <SidebarGroup className="pb-0"><SidebarMenu><SidebarMenuItem><SidebarMenuButton id="events" onClick={() => openDialog('events', s)}><CalendarDays /><span>Events</span></SidebarMenuButton><SidebarMenuBadge>{events}</SidebarMenuBadge></SidebarMenuItem></SidebarMenu></SidebarGroup>}
            {server && groups.map(({ label, kind, items }) => (
              <SidebarGroup key={label}>
                <SidebarGroupLabel>{label}</SidebarGroupLabel>
                {admin && <SidebarGroupAction aria-label={'Add ' + kind + ' channel'} onClick={() => openDialog('channel', s, kind)}><Plus /></SidebarGroupAction>}
                <SidebarGroupContent><SidebarMenu>
                  {items.map((c) => {
                    const kind = c.d.kind, muted = quiet(s, c.id), fresh = kind === 'text' && !muted ? unread(s, c.id) : [], pings = fresh.filter(mentions).length;
                    return (
                      <SidebarMenuItem key={c.id}>
                        <ContextMenu>
                        <ContextMenuTrigger asChild>
                        <SidebarMenuButton data-channel={c.d.name} isActive={channel === c.id} className={cn(fresh.length && 'font-semibold text-foreground', muted && 'opacity-50')} onClick={(e) => {
                          const here = S.voice?.s === s && S.voice.c === c.id;
                          if (here && channel === c.id) { const box = e.currentTarget.getBoundingClientRect(); e.currentTarget.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: e.clientX || box.right, clientY: e.clientY || box.bottom })); return; }
                          go(s, c.id); if (kind === 'voice' && !here) joinVoice(s, c.id);
                        }}>
                          {c.d.icon ? <span className="w-4 text-center">{c.d.icon}</span> : kind === 'voice' ? <Volume2 /> : <Hash />}<span>{c.d.name}</span>
                        </SidebarMenuButton>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                          {S.voice?.s === s && S.voice.c === c.id && <ContextMenuItem onClick={leaveVoice}><PhoneOff />Leave voice</ContextMenuItem>}
                          {kind === 'voice' && <ContextMenuItem onClick={() => openDialog('invite', s)}><UserPlus />Invite people</ContextMenuItem>}
                          <ContextMenuItem onClick={() => toggleQuiet(c.id)}>{muted ? <Bell /> : <BellOff />}{muted ? 'Unmute channel' : 'Mute channel'}</ContextMenuItem>
                          {admin && <ContextMenuItem onClick={() => openDialog('editChannel', s, c.id)}><Pencil />Edit channel</ContextMenuItem>}
                          {admin && <ContextMenuItem variant="destructive" onClick={() => confirmAction(`Delete ${c.d.name}?`, 'The channel disappears for everyone.', () => put(s, 'channel', c.d, c.id, true))}><Trash2 />Delete channel</ContextMenuItem>}
                        </ContextMenuContent>
                        </ContextMenu>
                        {pings > 0 ? <SidebarMenuBadge className="bg-destructive text-white">{pings}</SidebarMenuBadge> : fresh.length > 0 ? <SidebarMenuBadge>{fresh.length}</SidebarMenuBadge> : null}
                        {kind === 'voice' && <SidebarMenuSub>{voiceMembers(s, c.id).map((p) => (
                          <SidebarMenuSubItem key={p.user}>
                            <UserMenu user={p.user} s={s}>
                              <button type="button" data-voice-user className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-xs hover:bg-sidebar-accent">
                                <Person user={p.user} s={s} className="!size-5" /><span className="truncate">{person(p.user, s).name}</span>{!p.mic && <MicOff className="size-3 shrink-0" />}{p.deaf && <HeadphoneOff className="size-3 shrink-0" />}
                              </button>
                            </UserMenu>
                          </SidebarMenuSubItem>
                        ))}</SidebarMenuSub>}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu></SidebarGroupContent>
              </SidebarGroup>
            ))}
            {server && <SidebarGroup><SidebarGroupLabel>Tools in this server</SidebarGroupLabel><SidebarGroupContent><div className="grid grid-cols-5 gap-1.5 px-2">{TOOL_IDS.filter((id) => id !== 'focus' && id !== 'toolbox').map((id) => <Tooltip key={id}><TooltipTrigger asChild><button type="button" data-server-tool={id} aria-label={LABELS[id].name} className="rounded-[3px]" onClick={() => { openTool(id, s); setOpenMobile(false); }}><Stamp id={id} className="size-full" /></button></TooltipTrigger><TooltipContent>{LABELS[id].name}</TooltipContent></Tooltip>)}</div></SidebarGroupContent></SidebarGroup>}
            {dm && (
              <SidebarGroup><SidebarGroupContent><SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton id="friends" isActive={home} onClick={() => go('home')}><Users /><span>Friends</span></SidebarMenuButton>
                  {requests > 0 && <SidebarMenuBadge className="bg-destructive text-white">{requests}</SidebarMenuBadge>}
                </SidebarMenuItem>
                <SidebarGroupLabel>Direct messages</SidebarGroupLabel>
                {!dms().length && <p className="px-2 text-xs text-muted-foreground">No conversations yet. Click a member in a server to message them.</p>}
                {dms().filter((d) => !S.blocked.includes(dmPeer(d))).map((d) => (
                  <SidebarMenuItem key={d}>
                    <SidebarMenuButton isActive={d === s} onClick={() => go(d, 'dm')}><Person user={dmPeer(d)} status className="!size-6" /><span>{person(dmPeer(d)).name}</span></SidebarMenuButton>
                    {unread(d, 'dm').length > 0 && <SidebarMenuBadge>{unread(d, 'dm').length}</SidebarMenuBadge>}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu></SidebarGroupContent></SidebarGroup>
            )}
          </SidebarContent>
          <SidebarFooter className="border-t">
            {S.voice && (
              <div className="flex items-center gap-1 rounded-md border p-1.5 text-xs">
                <button className="min-w-0 flex-1 text-left" onClick={() => S.voice && go(S.voice.s, S.voice.c)}><div className="font-medium text-emerald-400">Voice connected</div><div className="truncate text-muted-foreground">{get(S.voice.s, 'channel', S.voice.c)?.d.name} · {serverOf(S.voice.s)?.n}</div></button>
                <Button size="icon-sm" variant="ghost" aria-label="Disconnect" onClick={leaveVoice}><PhoneOff /></Button>
              </div>
            )}
            <div className="flex items-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button id="me" variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 px-1.5 py-1">
                    <Person user={S.me} status />
                    <span className="min-w-0 text-left"><span className="block truncate text-sm">{person(S.me).name}</span><span className="block truncate text-xs font-normal text-muted-foreground">{S.profile.note || STATUS[S.profile.presence || 'online']}</span></span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-64">
                  <div className="h-12 rounded-t-sm" style={{ background: S.profile.banner || 'var(--muted)' }} />
                  <DropdownMenuLabel>{person(S.me).name}<div className="text-xs font-normal text-muted-foreground">{[S.account !== person(S.me).name && S.account, S.profile.pronouns].filter(Boolean).join(', ')}</div>{S.profile.note && <div className="mt-1 text-xs font-normal">{S.profile.note}</div>}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => openDialog('settings', null, 'profile')}>Edit profile</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openProfile(S.me)}>View profile</DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>{STATUS[S.profile.presence || 'online']}</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>{Object.entries(STATUS).map(([v, l]) => <DropdownMenuItem key={v} onClick={() => saveProfile({ presence: v as Status })}>{l}</DropdownMenuItem>)}</DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  {!pref('streamer') && <DropdownMenuItem onClick={() => navigator.clipboard.writeText(S.me).then(() => toast('User ID copied'))}>Copy my user ID</DropdownMenuItem>}
                  <DropdownMenuItem onClick={vault.logout}><LogOut />Log out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <AudioMenu input />
              <AudioMenu />
              <Button id="settings" size="icon-sm" variant="ghost" aria-label="Settings" onClick={() => openDialog('settings')}><Settings /></Button>
            </div>
          </SidebarFooter>
        </div>
      </div>
    </Sidebar>
  );
}
