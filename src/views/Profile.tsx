import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MessageSquare, UserPlus, UserCheck, Ban, BadgeCheck, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { S, person, open, dmId, bump, friendState, setFriend, isBlocked, toggleBlock, toggleVerified, safetyCode, pref, hexColor } from '@/lib/engine';
import Person from '@/views/Person';

let shown: { user: string; s?: string } | null = null, refresh = () => {};
export const openProfile = (user: string | null, s?: string) => { shown = user ? { user, s } : null; refresh(); };

function Body({ user, s }: { user: string; s?: string }) {
  const p = person(user, s), me = user === S.me, state = me ? 'none' : friendState(user);
  const [code, setCode] = useState('');
  useEffect(() => { if (!me) safetyCode(user).then(setCode); }, [user, me]);
  const friendLabel = { friend: 'Remove friend', incoming: 'Accept friend request', outgoing: 'Cancel request', none: 'Add friend' }[state];
  return (
    <div>
      <div className="h-20 rounded-t-lg" style={{ background: hexColor(p.banner) ?? 'var(--muted)' }} />
      <div className="space-y-3 px-5 pb-5">
        <Person user={user} s={s} status={!me} className="-mt-9 !size-18 border-4 border-background" />
        <div>
          <DialogTitle className="flex items-center gap-1.5">{p.name}{S.verified[user] && <BadgeCheck className="size-4 text-emerald-500" />}</DialogTitle>
          {p.pronouns && <div className="text-xs text-muted-foreground">{p.pronouns}</div>}
          {p.note && <div className="mt-1 text-sm">{p.note}</div>}
        </div>
        {p.about && <p className="whitespace-pre-wrap break-words rounded-lg border p-3 text-sm">{p.about}</p>}
        {!me && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { open(dmId(user), 'dm'); openProfile(null); }}><MessageSquare />Message</Button>
              <Button size="sm" variant="secondary" id="friend" onClick={() => setFriend(user, state === 'none' || state === 'incoming')}>{state === 'friend' ? <UserCheck /> : <UserPlus />}{friendLabel}</Button>
              <Button size="sm" variant="ghost" onClick={() => toggleBlock(user)}><Ban />{isBlocked(user) ? 'Unblock' : 'Block'}</Button>
            </div>
            <label className="block text-xs text-muted-foreground">Their volume in calls
              <input type="range" min="0" max="100" className="w-full accent-primary" value={S.volumes[user] ?? 100} onChange={(e) => { S.volumes[user] = +e.target.value; bump(); }} />
            </label>
            <div className="space-y-1.5 rounded-lg border p-3">
              <Label><ShieldCheck className="size-4" />Safety code</Label>
              <p id="safety-code" className="font-mono text-sm tracking-wider">{code}</p>
              <p className="text-xs text-muted-foreground">Ask them to open your profile and read their code to you, by phone or in person. If both match, this account is really theirs.</p>
              <Button size="xs" variant="outline" id="verify" onClick={() => toggleVerified(user)}>{S.verified[user] ? 'Remove verification' : 'Codes match, mark verified'}</Button>
            </div>
          </>
        )}
        {!pref('streamer') && <Button size="xs" variant="ghost" onClick={() => navigator.clipboard.writeText(user).then(() => toast('User ID copied'))}>Copy user ID</Button>}
      </div>
    </div>
  );
}
export function ProfileDialog() {
  const [, tick] = useState(0);
  refresh = () => tick((n) => n + 1);
  return (
    <Dialog open={!!shown} onOpenChange={(o) => !o && openProfile(null)}>
      <DialogContent className="max-h-[90dvh] gap-0 overflow-auto p-0 sm:max-w-sm" aria-describedby={undefined}>{shown && <Body key={shown.user} {...shown} />}</DialogContent>
    </Dialog>
  );
}
