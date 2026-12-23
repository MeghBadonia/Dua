import type { RoleName } from '@/lib/types';
import { toast } from 'sonner';
import { MessageSquare, UserRound, BadgeCheck, Shield, ShieldCheck, Crown, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { S, members, person, presence, rank, put, open, dmId, pref, cfg, rolesOf, nameColor, setRole, voiceMembers, list, moderateVoice, saveLocal } from '@/lib/engine';
import { openProfile } from '@/views/Profile';
import Person from '@/views/Person';
import { confirmAction } from '@/views/Dialogs';

function Member({ user, s }: { user: string; s: string }) {
  const me = rank(s, S.me), them = rank(s, user), p = person(user, s), owner = me === 3;
  const role = (r: RoleName) => setRole(s, user, { role: r }).then(() => toast('Role updated'));
  const voices = list(s, 'channel').filter((c) => c.d.kind === 'voice'), inVoice = voices.some((c) => voiceMembers(s, c.id).some((v) => v.user === user));
  const tag = cfg(s).tag;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" data-member className="h-auto w-full justify-start gap-2 px-2 py-1.5">
          <Person user={user} s={s} status />
          <span className={presence(user, s) === 'offline' ? 'truncate opacity-50' : 'truncate'} style={{ color: nameColor(s, user) }}>{p.name}</span>
          {tag && <span className="rounded border px-1 text-[10px] text-muted-foreground">{tag.slice(0, 4)}</span>}
          {S.verified[user] && <BadgeCheck className="text-emerald-500" />}
          {them === 3 ? <Crown className="text-amber-400" /> : them === 2 ? <ShieldCheck className="text-sky-400" /> : them === 1 ? <Shield className="text-emerald-400" /> : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" side="left" align="start">
        <DropdownMenuLabel>{p.name}<div className="text-xs font-normal text-muted-foreground">{p.note || p.about || 'No bio'}</div>{!pref('streamer') && <div className="font-mono text-[10px] font-normal text-muted-foreground">{user}</div>}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openProfile(user, s)}><UserRound />View profile</DropdownMenuItem>
        {user !== S.me && <DropdownMenuItem onClick={() => open(dmId(user))}><MessageSquare />Message</DropdownMenuItem>}
        {owner && user !== S.me && <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => role('admin')}><ShieldCheck />Make admin</DropdownMenuItem>
          <DropdownMenuItem onClick={() => role('mod')}><Shield />Make moderator</DropdownMenuItem>
          <DropdownMenuItem onClick={() => role('member')}>Remove role</DropdownMenuItem>
        </>}
        {user !== S.me && <DropdownMenuItem onClick={() => { const note = prompt('Private note, only you can see it', S.notes[user] || ''); if (note !== null) saveLocal('notes', { ...S.notes, [user]: note.slice(0, 300) }); }}>{S.notes[user] ? 'Edit note: ' + S.notes[user].slice(0, 24) : 'Add private note'}</DropdownMenuItem>}
        {me >= 1 && me > them && inVoice && <>
          <DropdownMenuSeparator />
          {voices.map((c) => <DropdownMenuItem key={c.id} onClick={() => moderateVoice(s, user, c.id)}>Move to {c.d.name}</DropdownMenuItem>)}
          <DropdownMenuItem onClick={() => moderateVoice(s, user, null)}>Disconnect from voice</DropdownMenuItem>
        </>}
        {me >= 2 && me > them && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={() => confirmAction(`Ban ${p.name}?`, 'Honest members will stop talking to this account. They still keep what they already received.', () => put(s, 'ban', { user }, 'ban.' + user))}><UserX />Ban</DropdownMenuItem></>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function Members({ s }: { s: string }) {
  const all = members(s).sort((a, b) => rank(s, b) - rank(s, a) || person(a, s).name.localeCompare(person(b, s).name));
  const online = all.filter((u) => presence(u, s) !== 'offline'), offline = all.filter((u) => presence(u, s) === 'offline');
  const hoisted = new Map<string, string[]>();
  const rest = online.filter((u) => {
    const r = rolesOf(s, u).find((x) => x.d.hoist);
    if (r) hoisted.set(r.d.name, [...(hoisted.get(r.d.name) || []), u]);
    return !r;
  });
  const groups: [string, string[]][] = [...hoisted, ['Online', rest], ['Offline', offline]];
  return groups.map(([label, group]) => group.length > 0 && (
    <div key={label} className="mb-3"><div className="px-2 py-1 text-sm text-muted-foreground">{label}, {group.length}</div>{group.map((u) => <Member key={u} user={u} s={s} />)}</div>
  ));
}
