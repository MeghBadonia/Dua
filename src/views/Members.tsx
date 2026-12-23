import { BadgeCheck, Shield, ShieldCheck, Crown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { S, members, person, presence, rank, cfg, rolesOf, nameColor } from '@/lib/engine';
import Person from '@/views/Person';
import UserMenu from '@/views/UserMenu';

function Member({ user, s }: { user: string; s: string }) {
  const them = rank(s, user), p = person(user, s), tag = cfg(s).tag;
  return (
    <UserMenu user={user} s={s}>
      <Button variant="ghost" data-member className="h-auto w-full justify-start gap-2 px-2 py-1.5">
        <Person user={user} s={s} status />
        <span className={presence(user, s) === 'offline' ? 'truncate opacity-50' : 'truncate'} style={{ color: nameColor(s, user) }}>{p.name}</span>
        {tag && <span className="rounded border px-1 text-[10px] text-muted-foreground">{tag.slice(0, 4)}</span>}
        {S.verified[user] && <BadgeCheck className="text-emerald-500" />}
        {them === 3 ? <Crown className="text-amber-400" /> : them === 2 ? <ShieldCheck className="text-sky-400" /> : them === 1 ? <Shield className="text-emerald-400" /> : null}
      </Button>
    </UserMenu>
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
