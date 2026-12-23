import type { Presence } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage, AvatarBadge } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { person, presence } from '@/lib/engine';

const COLORS: Record<Presence, string> = { online: 'bg-emerald-500', idle: 'bg-amber-400', dnd: 'bg-red-500', offline: 'bg-neutral-500', invisible: 'bg-neutral-500' };
export default function Person({ user, s, status, className }: { user: string; s?: string; status?: boolean; className?: string }) {
  const p = person(user, s);
  return (
    <Avatar className={className}>
      {p.avatar?.startsWith('data:image/') && <AvatarImage src={p.avatar} alt="" />}
      <AvatarFallback>{(p.name || '?').slice(0, 2).toUpperCase()}</AvatarFallback>
      {status && <AvatarBadge className={cn(COLORS[presence(user, s)])} />}
    </Avatar>
  );
}
