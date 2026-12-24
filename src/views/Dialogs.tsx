import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Settings from '@/views/Settings';
import ServerSettings from '@/views/ServerSettings';
import { Events } from '@/views/Extras';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Field from '@/views/Field';
import QR from '@/views/QR';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import * as vault from '@/lib/vault';
import { errorText } from '@/lib/utils';
import type { ChannelKind } from '@/lib/types';
import { get, list, put, createServer, joinServer, inviteLink, open, pref } from '@/lib/engine';

// tiny global opener, so any component can show a dialog
type Kind = 'add' | 'invite' | 'channel' | 'editChannel' | 'events' | 'settings' | 'server';
interface Confirm { title: string; text: string; run: () => unknown }
let state: { kind: Kind | null; s?: string | null; extra?: string } = { kind: null }, confirmState: Confirm | null = null, refresh = () => {};
export const openDialog = (kind: Kind | null, s?: string | null, extra?: string) => { state = { kind, s, extra }; refresh(); };
export const confirmAction = (title: string, text: string, run: () => unknown) => { confirmState = { title, text, run }; refresh(); };
const close = () => openDialog(null);

function AddServer() {
  const [name, setName] = useState(''), [invite, setInvite] = useState(() => location.hash.startsWith('#invite=') ? location.href : ''), [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); history.replaceState(null, '', location.pathname); close(); } catch (e) { toast.error(errorText(e)); setBusy(false); } };
  return (
    <Tabs defaultValue={invite ? 'join' : 'create'}>
      <TabsList className="w-full"><TabsTrigger value="create">Create</TabsTrigger><TabsTrigger value="join">Join with invite</TabsTrigger></TabsList>
      <TabsContent value="create"><form className="space-y-3 pt-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => createServer(name.trim())); }}><Field label="Server name"><Input id="server-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></Field><Button type="submit" id="create-server" disabled={busy} className="w-full">Create server</Button></form></TabsContent>
      <TabsContent value="join"><form className="space-y-3 pt-2" onSubmit={(e) => { e.preventDefault(); run(() => joinServer(invite)); }}><Field label="Invite link or code"><Input id="invite-in" value={invite} onChange={(e) => setInvite(e.target.value)} /></Field><Button type="submit" id="join-server" disabled={busy} className="w-full">Join server</Button></form></TabsContent>
    </Tabs>
  );
}
function Invite({ s }: { s: string }) {
  const link = inviteLink(s);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Anyone with this link can join, so share it only with people you trust. Someone already in the server needs to be online.</p>
      <Textarea id="invite-out" readOnly value={link} rows={4} className={'break-all font-mono text-xs' + (pref('streamer') ? ' blur-sm select-none' : '')} />
      {!pref('streamer') && <QR text={link} label="QR code of the invite link" className="mx-auto w-52" />}
      <Button className="w-full" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Invite copied'), () => toast('Select the link and copy it'))}>Copy invite link</Button>
    </div>
  );
}
function ChannelForm({ s, kind: initial = 'text', channel }: { s: string; kind?: ChannelKind; channel?: string }) {
  const old = channel ? get(s, 'channel', channel)?.d : null;
  const [f, setF] = useState({ name: '', kind: initial, cat: '', icon: '', topic: '', readOnly: false, slow: 0, limit: 0, ...old });
  const bind = (k: 'name' | 'kind' | 'cat' | 'icon' | 'topic' | 'slow' | 'limit') => ({ value: f[k], onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return;
    const id = channel || 'c.' + vault.uid(6);
    await put(s, 'channel', { ...f, name: f.name.trim(), cat: f.cat.trim(), slow: +f.slow || 0, limit: +f.limit || 0, t: old?.t || Date.now() }, id);
    if (f.kind === 'text') open(s, id);
    close();
  };
  const move = async (step: -1 | 1) => {
    if (!old || !channel) return;
    const same = list(s, 'channel').filter((c) => c.d.kind === f.kind && (c.d.cat || '') === (old.cat || '')).sort((a, b) => (a.d.t ?? 0) - (b.d.t ?? 0)), i = same.findIndex((c) => c.id === channel), other = same[i + step];
    if (!other) return;
    await put(s, 'channel', { ...old, t: other.d.t }, channel); await put(s, 'channel', { ...other.d, t: old.t }, other.id);
    toast('Moved');
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field label="Name"><Input id="channel-name" maxLength={30} {...bind('name')} /></Field>
      {!channel && <Field label="Type"><NativeSelect className="w-full" {...bind('kind')}><NativeSelectOption value="text">Text</NativeSelectOption><NativeSelectOption value="voice">Voice and video</NativeSelectOption></NativeSelect></Field>}
      <div className="flex gap-2"><div className="flex-1"><Field label="Category (optional)"><Input id="channel-cat" maxLength={30} {...bind('cat')} /></Field></div><Field label="Emoji icon"><Input className="w-24" maxLength={4} {...bind('icon')} /></Field></div>
      {f.kind === 'text' ? (
        <>
          <Field label="Topic"><Input id="channel-topic" maxLength={150} {...bind('topic')} /></Field>
          <label className="flex items-center justify-between text-sm">Only moderators can post<Switch id="channel-readonly" checked={!!f.readOnly} onCheckedChange={(v) => setF({ ...f, readOnly: v })} /></label>
          <Field label="Slow mode, seconds between messages"><Input type="number" min="0" max="3600" {...bind('slow')} /></Field>
        </>
      ) : <Field label="Member limit (0 for none)"><Input type="number" min="0" max="50" {...bind('limit')} /></Field>}
      {channel && <div className="flex gap-2"><Button type="button" variant="secondary" size="sm" onClick={() => move(-1)}>Move up</Button><Button type="button" variant="secondary" size="sm" onClick={() => move(1)}>Move down</Button></div>}
      <Button type="submit" id="create-channel" className="w-full">{channel ? 'Save channel' : 'Create channel'}</Button>
    </form>
  );
}
const TITLES: Partial<Record<Kind, [string, string]>> = { add: ['Add a server', 'Start your own or join one.'], invite: ['Invite people', ''], channel: ['Create channel', ''], editChannel: ['Channel settings', ''], events: ['Events', ''] };
export function Dialogs() {
  const [, setTick] = useState(0);
  refresh = () => setTick((n) => n + 1);
  useEffect(() => { if (location.hash.startsWith('#invite=')) openDialog('add'); }, []);
  const { kind, s, extra } = state, [title, description] = (kind && TITLES[kind]) || ['', ''];
  return (
    <>
      <Dialog open={!!kind && kind !== 'settings' && kind !== 'server'} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90dvh] overflow-auto" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
          {kind === 'add' && <AddServer />}
          {kind === 'invite' && s && <Invite s={s} />}
          {kind === 'channel' && s && <ChannelForm s={s} kind={extra === 'voice' ? 'voice' : 'text'} />}
          {kind === 'editChannel' && s && <ChannelForm key={extra} s={s} channel={extra} />}
          {kind === 'events' && s && <Events s={s} />}
        </DialogContent>
      </Dialog>
      {kind === 'settings' && <Settings initial={extra} onClose={close} />}
      {kind === 'server' && s && <ServerSettings s={s} initial={extra} onClose={close} />}
      <AlertDialog open={!!confirmState} onOpenChange={(o) => { if (!o) { confirmState = null; refresh(); } }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirmState?.title}</AlertDialogTitle><AlertDialogDescription>{confirmState?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction id="confirm" onClick={() => confirmState?.run()}>Confirm</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
