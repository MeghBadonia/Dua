import { toast } from 'sonner';
import { Hash, Volume2, Plus, ChevronDown, UserPlus, Settings, LogOut, Trash2, MessageSquare, Mic, MicOff, PhoneOff } from 'lucide-react';
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuAction, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubItem, useSidebar } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { S, list, unread, mentions, isDM, dms, dmPeer, person, rank, put, open, serverOf, leaveServer, voiceMembers, joinVoice, leaveVoice, toggleVoice, saveProfile, get } from '@/lib/engine';
import Person from '@/views/Person';
import { openDialog, confirmAction } from '@/views/Dialogs';

function RailButton({ label, active, dot, children, ...props }) {
  return (
    <div className="relative flex justify-center">
      <span className={cn('absolute left-0 top-1/2 w-1 -translate-y-1/2 rounded-r bg-foreground transition-all', active ? 'h-7' : dot ? 'h-2' : 'h-0')} />
      <Tooltip>
        <TooltipTrigger asChild><Button variant={active ? 'default' : 'secondary'} size="icon-lg" aria-label={label} className="rounded-xl text-xs font-semibold" {...props}>{children}</Button></TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    </div>
  );
}

export default function AppSidebar({ channel }) {
  const { setOpenMobile } = useSidebar();
  const { s } = S.view, dm = isDM(s), server = serverOf(s);
  const go = (space, c) => { open(space, c); setOpenMobile(false); };
  const hasUnread = (sid) => list(sid, 'channel').some((c) => unread(sid, c.id).length);
  const channels = server ? list(s, 'channel') : [];
  const admin = server && rank(s, S.me) >= 2;
  return (
    <Sidebar>
      <div className="flex h-full min-h-0">
        <nav className="flex w-16 shrink-0 flex-col gap-2 overflow-auto border-r py-3">
          <RailButton label="Direct messages" active={dm} dot={dms().some((d) => unread(d, 'dm').length)} onClick={() => open(dms()[0] || 'dm:', 'dm')}><MessageSquare /></RailButton>
          <Separator className="mx-auto !w-8" />
          {S.servers.map((x) => <RailButton key={x.s} label={x.n} active={x.s === s} dot={hasUnread(x.s)} onClick={() => open(x.s, '')}>{x.n.slice(0, 2).toUpperCase()}</RailButton>)}
          <RailButton label="Add a server" id="add" onClick={() => openDialog('add')}><Plus /></RailButton>
        </nav>
        <div className="flex min-w-0 flex-1 flex-col">
          <SidebarHeader className="h-12 justify-center border-b">
            {server ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button id="server-menu" variant="ghost" className="w-full justify-between px-2 font-semibold"><span className="truncate">{server.n}</span><ChevronDown /></Button></DropdownMenuTrigger>
                <DropdownMenuContent className="w-52">
                  <DropdownMenuItem onClick={() => openDialog('invite', s)}><UserPlus />Invite people</DropdownMenuItem>
                  {admin && <DropdownMenuItem onClick={() => openDialog('channel', s)}><Plus />Create channel</DropdownMenuItem>}
                  {rank(s, S.me) === 3 && <DropdownMenuItem onClick={() => openDialog('server', s)}><Settings />Rename server</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => confirmAction(`Leave ${server.n}?`, 'Its messages are deleted from this device.', () => leaveServer(s))}><LogOut />Leave server</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : <span className="px-2 font-semibold">{dm ? 'Direct messages' : 'Commons'}</span>}
          </SidebarHeader>
          <SidebarContent>
            {server && [['text', 'Text channels'], ['voice', 'Voice channels']].map(([kind, label]) => (
              <SidebarGroup key={kind}>
                <SidebarGroupLabel>{label}</SidebarGroupLabel>
                {admin && <SidebarGroupAction aria-label={'Add ' + kind + ' channel'} onClick={() => openDialog('channel', s, kind)}><Plus /></SidebarGroupAction>}
                <SidebarGroupContent><SidebarMenu>
                  {channels.filter((c) => c.d.kind === kind).map((c) => {
                    const fresh = kind === 'text' ? unread(s, c.id) : [], pings = fresh.filter(mentions).length;
                    return (
                      <SidebarMenuItem key={c.id}>
                        <SidebarMenuButton data-channel={c.d.name} isActive={channel === c.id} className={cn(fresh.length && 'font-semibold text-foreground')} onClick={() => { go(s, c.id); if (kind === 'voice') joinVoice(s, c.id); }}>
                          {kind === 'voice' ? <Volume2 /> : <Hash />}<span>{c.d.name}</span>
                        </SidebarMenuButton>
                        {pings > 0 ? <SidebarMenuBadge className="bg-destructive text-white">{pings}</SidebarMenuBadge> : fresh.length > 0 ? <SidebarMenuBadge>{fresh.length}</SidebarMenuBadge> : null}
                        {admin && !fresh.length && <SidebarMenuAction showOnHover aria-label="Delete channel" onClick={() => confirmAction(`Delete ${c.d.name}?`, 'The channel disappears for everyone.', () => put(s, 'channel', c.d, c.id, true))}><Trash2 /></SidebarMenuAction>}
                        {kind === 'voice' && <SidebarMenuSub>{voiceMembers(s, c.id).map((p) => <SidebarMenuSubItem key={p.user} className="flex items-center gap-2 py-0.5 text-xs"><Person user={p.user} s={s} className="!size-5" /><span className="truncate">{person(p.user, s).name}</span>{!p.mic && <MicOff className="size-3" />}</SidebarMenuSubItem>)}</SidebarMenuSub>}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu></SidebarGroupContent>
              </SidebarGroup>
            ))}
            {dm && (
              <SidebarGroup><SidebarGroupContent><SidebarMenu>
                {!dms().length && <p className="px-2 text-xs text-muted-foreground">No conversations yet. Click a member in a server to message them.</p>}
                {dms().map((d) => (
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
                <button className="min-w-0 flex-1 text-left" onClick={() => go(S.voice.s, S.voice.c)}><div className="font-medium text-emerald-400">Voice connected</div><div className="truncate text-muted-foreground">{get(S.voice.s, S.voice.c)?.d.name} · {serverOf(S.voice.s)?.n}</div></button>
                <Button size="icon-sm" variant="ghost" aria-label="Disconnect" onClick={leaveVoice}><PhoneOff /></Button>
              </div>
            )}
            <div className="flex items-center gap-1">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button id="me" variant="ghost" className="h-auto min-w-0 flex-1 justify-start gap-2 px-1.5 py-1">
                    <Person user={S.me} status />
                    <span className="min-w-0 text-left"><span className="block truncate text-sm">{person(S.me).name}</span><span className="block text-xs font-normal text-muted-foreground">{{ online: 'Online', idle: 'Idle', dnd: 'Do not disturb' }[S.profile.presence || 'online']}</span></span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="start" className="w-52">
                  {[['online', 'Online'], ['idle', 'Idle'], ['dnd', 'Do not disturb']].map(([v, l]) => <DropdownMenuItem key={v} onClick={() => saveProfile({ presence: v })}>{l}</DropdownMenuItem>)}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigator.clipboard.writeText(S.me).then(() => toast('User ID copied'))}>Copy my user ID</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => location.reload()}><LogOut />Log out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {S.voice && <Button size="icon-sm" variant="ghost" aria-label="Toggle mute" onClick={() => toggleVoice('mic')}>{S.voice.mic ? <Mic /> : <MicOff />}</Button>}
              <Button id="settings" size="icon-sm" variant="ghost" aria-label="Settings" onClick={() => openDialog('settings')}><Settings /></Button>
            </div>
          </SidebarFooter>
        </div>
      </div>
    </Sidebar>
  );
}
