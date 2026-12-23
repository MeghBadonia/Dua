import type { ReactNode } from 'react';
import type { Presence } from '@/lib/types';
import { useState } from 'react';
import { toast } from 'sonner';
import { MessageSquare, Check, X, MoreVertical, Volume2 } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { person, presence, open, dmId, get, serverOf, friendsAndRequests, friendState, setFriend, everyone, activeVoice } from '@/lib/engine';
import Person from '@/views/Person';
import { openProfile } from '@/views/Profile';

const LABEL: Record<Presence, string> = { online: 'Online', idle: 'Idle', dnd: 'Do not disturb', offline: 'Offline', invisible: 'Offline' };

function Row({ user, sub, children }: { user: string; sub: string; children?: ReactNode }) {
  return (
    <div data-friend className="flex items-center gap-3 border-t px-2 py-2 hover:bg-muted/40">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => openProfile(user)}>
        <Person user={user} status />
        <span className="min-w-0"><span className="block truncate text-sm font-medium">{person(user).name}</span><span className="block truncate text-xs text-muted-foreground">{sub}</span></span>
      </button>
      {children}
    </div>
  );
}
type View = 'online' | 'all' | 'pending';
export default function Friends() {
  const [tab, setTab] = useState('online'), [q, setQ] = useState(''), [id, setId] = useState('');
  const all = friendsAndRequests(), friends = all.filter((x) => x.state === 'friend'), pending = all.filter((x) => x.state !== 'friend');
  const incoming = pending.filter((x) => x.state === 'incoming').length;
  const match = (x: { user: string }) => person(x.user).name.toLowerCase().includes(q.toLowerCase());
  const rows = (tab === 'pending' ? pending : tab === 'online' ? friends.filter((x) => presence(x.user) !== 'offline') : friends).filter(match);
  const add = (user: string) => {
    if (!everyone().includes(user)) return toast.error('No one with that ID in your servers. Join a server together first.');
    if (friendState(user) === 'friend') return toast('You are already friends');
    setFriend(user, true); setId(''); toast('Friend request sent');
  };
  const active = activeVoice().filter((x) => friendState(x.user) === 'friend');
  return (
    <div className="flex h-full min-h-0">
      <div className="min-w-0 flex-1 space-y-3 overflow-auto p-4">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="online">Online</TabsTrigger><TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="pending">Pending{incoming > 0 && <Badge variant="destructive">{incoming}</Badge>}</TabsTrigger>
            <TabsTrigger value="add">Add friend</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === 'add' ? (
          <>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(id.trim()); }}>
              <Input id="friend-id" placeholder="Paste a user ID" value={id} onChange={(e) => setId(e.target.value)} />
              <Button type="submit">Send request</Button>
            </form>
            <p className="text-xs text-muted-foreground">You can add people who share a server with you.</p>
            <div>{everyone().filter((u) => friendState(u) === 'none').map((u) => <Row key={u} user={u} sub="In your servers"><Button size="sm" variant="secondary" onClick={() => add(u)}>Add friend</Button></Row>)}</div>
          </>
        ) : (
          <>
            <Input aria-label="Search friends" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="text-sm text-muted-foreground">{rows.length} {{ online: 'online', all: 'friends', pending: 'pending' }[tab as View]}</div>
            <div>
              {rows.map(({ user, state }) => (
                <Row key={user} user={user} sub={state === 'friend' ? person(user).note || LABEL[presence(user)] : state === 'incoming' ? 'Incoming friend request' : 'Request sent'}>
                  {state === 'friend' && <><Button size="icon-sm" variant="ghost" aria-label="Message" onClick={() => open(dmId(user), 'dm')}><MessageSquare /></Button><Button size="icon-sm" variant="ghost" aria-label="More" onClick={() => openProfile(user)}><MoreVertical /></Button></>}
                  {state === 'incoming' && <Button size="icon-sm" variant="secondary" aria-label="Accept" onClick={() => setFriend(user, true)}><Check /></Button>}
                  {state !== 'friend' && <Button size="icon-sm" variant="ghost" aria-label={state === 'incoming' ? 'Decline' : 'Cancel request'} onClick={() => setFriend(user, false)}><X /></Button>}
                </Row>
              ))}
              {!rows.length && (
                <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
                  <p>{{ online: 'None of your friends are online right now.', all: 'You have no friends added yet.', pending: 'No requests waiting.' }[tab as View]}</p>
                  <Button size="sm" onClick={() => setTab('add')}>Add a friend</Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <aside className="hidden w-64 shrink-0 space-y-2 overflow-auto border-l p-3 xl:block">
        <h2 className="font-semibold">Active now</h2>
        {!active.length && <Card className="gap-1 p-3 text-center text-sm"><b>It’s quiet for now…</b><span className="text-xs text-muted-foreground">Friends in voice channels show up here.</span></Card>}
        {active.map((x) => <Card key={x.user} className="gap-2 p-3 text-sm"><div className="flex items-center gap-2"><Person user={x.user} status />{person(x.user).name}</div><Button size="sm" variant="secondary" onClick={() => open(x.s, x.c)}><Volume2 />{get(x.s, 'channel', x.c)?.d.name} · {serverOf(x.s)?.n}</Button></Card>)}
      </aside>
    </div>
  );
}
