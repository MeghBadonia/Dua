/* The one menu for a person, used wherever a name, avatar or voice tile appears. Opens on left or right click. */
import { useState, type ReactElement, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AtSign, Ban, Copy, HeadphoneOff, Headphones, MessageSquare, MicOff, NotebookPen, PhoneOff, Shield, ShieldCheck, UserCheck, UserPlus, UserRound, UserX, Video, VideoOff, ArrowRightLeft } from 'lucide-react';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { S, bump, dmId, friendState, isBlocked, list, moderateVoice, muteTheirMic, open, person, pref, put, rank, saveLocal, setFriend, setRole, toggleBlock, toggleVoice, voiceMembers } from '@/lib/engine';
import type { RoleName } from '@/lib/types';
import { openProfile } from '@/views/Profile';
import { confirmAction } from '@/views/Dialogs';
import { composer } from '@/views/composer';

function Items({ user, s, extra }: { user: string; s?: string; extra?: ReactNode }) {
  const p = person(user, s), self = user === S.me;
  const me = s ? rank(s, S.me) : 0, them = s ? rank(s, user) : 0, above = !self && me > them;
  const voices = s ? list(s, 'channel').filter((c) => c.d.kind === 'voice') : [];
  const theirs = voices.flatMap((c) => voiceMembers(s as string, c.id)).find((v) => v.user === user);
  const inCall = !!theirs && !!S.voice && S.voice.s === s && S.voice.c === theirs.c;
  const role = (r: RoleName) => s && setRole(s, user, { role: r }).then(() => toast('Role updated'));
  const friend = self ? 'none' : friendState(user);
  const local = (map: Record<string, boolean>) => { map[user] = !map[user]; bump(); };
  return (
    <>
      <DropdownMenuLabel>{p.name}<div className="text-xs font-normal text-muted-foreground">{p.note || p.about || 'No bio'}</div></DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => openProfile(user, s)}><UserRound />View profile</DropdownMenuItem>
      {!self && <DropdownMenuItem onClick={() => open(dmId(user))}><MessageSquare />Message</DropdownMenuItem>}
      {s && composer.insert && <DropdownMenuItem onClick={() => composer.insert?.('@' + p.name + ' ')}><AtSign />Mention</DropdownMenuItem>}
      {extra}
      {self && S.voice && <>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={!S.voice.mic} onCheckedChange={() => toggleVoice('mic')}>Mute</DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={S.voice.deaf} onCheckedChange={() => toggleVoice('deaf')}>Deafen</DropdownMenuCheckboxItem>
      </>}
      {!self && inCall && <>
        <DropdownMenuSeparator />
        <div className="px-2 py-1 text-xs">User volume {S.volumes[user] ?? 100}%
          <input type="range" min="0" max="100" aria-label="User volume" className="w-full accent-primary" value={S.volumes[user] ?? 100} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => { S.volumes[user] = +e.target.value; bump(); }} />
        </div>
        <DropdownMenuItem onClick={() => local(S.localMute)}>{S.localMute[user] ? <Headphones /> : <HeadphoneOff />}{S.localMute[user] ? 'Unmute for me' : 'Mute for me'}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => local(S.hiddenVideo)}>{S.hiddenVideo[user] ? <Video /> : <VideoOff />}{S.hiddenVideo[user] ? 'Show their video' : 'Hide their video'}</DropdownMenuItem>
      </>}
      {s && theirs && above && me >= 1 && <>
        <DropdownMenuSeparator />
        {theirs.mic && <DropdownMenuItem onClick={() => muteTheirMic(s, user)}><MicOff />Turn off their mic</DropdownMenuItem>}
        {voices.filter((c) => c.id !== theirs.c).map((c) => <DropdownMenuItem key={c.id} onClick={() => moderateVoice(s, user, c.id)}><ArrowRightLeft />Move to {c.d.name}</DropdownMenuItem>)}
        <DropdownMenuItem variant="destructive" onClick={() => moderateVoice(s, user, null)}><PhoneOff />Disconnect from voice</DropdownMenuItem>
      </>}
      {s && !self && me === 3 && <>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => role('admin')}><ShieldCheck />Make admin</DropdownMenuItem>
        <DropdownMenuItem onClick={() => role('mod')}><Shield />Make moderator</DropdownMenuItem>
        <DropdownMenuItem onClick={() => role('member')}><UserRound />Remove role</DropdownMenuItem>
      </>}
      <DropdownMenuSeparator />
      {!self && <>
        <DropdownMenuItem onClick={() => setFriend(user, friend === 'none' || friend === 'incoming')}>{friend === 'friend' ? <UserCheck /> : <UserPlus />}{{ friend: 'Remove friend', incoming: 'Accept friend request', outgoing: 'Cancel friend request', none: 'Add friend' }[friend]}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => { const note = prompt('Private note, only you can see it', S.notes[user] || ''); if (note !== null) saveLocal('notes', { ...S.notes, [user]: note.slice(0, 300) }); }}><NotebookPen />{S.notes[user] ? 'Edit note' : 'Add private note'}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => toggleBlock(user)}><Ban />{isBlocked(user) ? 'Unblock' : 'Block'}</DropdownMenuItem>
      </>}
      {!pref('streamer') && <DropdownMenuItem onClick={() => navigator.clipboard.writeText(user).then(() => toast('User ID copied'))}><Copy />Copy user ID</DropdownMenuItem>}
      {s && above && me >= 2 && <DropdownMenuItem variant="destructive" onClick={() => confirmAction(`Ban ${p.name}?`, 'Honest members will stop talking to this account. They still keep what they already received.', () => put(s, 'ban', { user }, 'ban.' + user))}><UserX />Ban</DropdownMenuItem>}
    </>
  );
}

export default function UserMenu({ user, s, extra, children }: { user: string; s?: string; extra?: ReactNode; children: ReactElement }) {
  const [shown, setShown] = useState(false);
  return (
    <DropdownMenu open={shown} onOpenChange={setShown}>
      <DropdownMenuTrigger asChild onContextMenu={(e) => { e.preventDefault(); setShown(true); }}>{children}</DropdownMenuTrigger>
      <DropdownMenuContent className="w-60" side="right" align="start" collisionPadding={8}>{shown && <Items user={user} s={s} extra={extra} />}</DropdownMenuContent>
    </DropdownMenu>
  );
}
