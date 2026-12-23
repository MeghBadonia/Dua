import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import Settings from '@/views/Settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import * as vault from '@/lib/vault';
import { put, createServer, joinServer, inviteLink, serverOf, open, pref } from '@/lib/engine';

// tiny global opener, so any component can show a dialog
let state = { kind: null }, confirmState = null, refresh = () => {};
export const openDialog = (kind, s, extra) => { state = { kind, s, extra }; refresh(); };
export const confirmAction = (title, text, run) => { confirmState = { title, text, run }; refresh(); };
const close = () => openDialog(null);
const Field = ({ label, children }) => <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;

function AddServer() {
  const [name, setName] = useState(''), [invite, setInvite] = useState(() => location.hash.startsWith('#invite=') ? location.href : ''), [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); try { await fn(); history.replaceState(null, '', location.pathname); close(); } catch (e) { toast.error(e.message); setBusy(false); } };
  return (
    <Tabs defaultValue={invite ? 'join' : 'create'}>
      <TabsList className="w-full"><TabsTrigger value="create">Create</TabsTrigger><TabsTrigger value="join">Join with invite</TabsTrigger></TabsList>
      <TabsContent value="create"><form className="space-y-3 pt-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) run(() => createServer(name.trim())); }}><Field label="Server name"><Input id="server-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></Field><Button type="submit" id="create-server" disabled={busy} className="w-full">Create server</Button></form></TabsContent>
      <TabsContent value="join"><form className="space-y-3 pt-2" onSubmit={(e) => { e.preventDefault(); run(() => joinServer(invite)); }}><Field label="Invite link or code"><Input id="invite-in" value={invite} onChange={(e) => setInvite(e.target.value)} /></Field><Button type="submit" id="join-server" disabled={busy} className="w-full">Join server</Button></form></TabsContent>
    </Tabs>
  );
}
function Invite({ s }) {
  const link = inviteLink(s);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Anyone with this link can join, so share it only with people you trust. Someone already in the server needs to be online.</p>
      <Textarea id="invite-out" readOnly value={link} rows={4} className={'break-all font-mono text-xs' + (pref('streamer') ? ' blur-sm select-none' : '')} />
      <Button className="w-full" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Invite copied'), () => toast('Select the link and copy it'))}>Copy invite link</Button>
    </div>
  );
}
function NewChannel({ s, kind: initial = 'text' }) {
  const [name, setName] = useState(''), [kind, setKind] = useState(initial);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = 'c.' + vault.uid(6);
    await put(s, 'channel', { name: name.trim(), kind, t: Date.now() }, id);
    if (kind === 'text') open(s, id);
    close();
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field label="Name"><Input id="channel-name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Type"><NativeSelect className="w-full" value={kind} onChange={(e) => setKind(e.target.value)}><NativeSelectOption value="text">Text</NativeSelectOption><NativeSelectOption value="voice">Voice and video</NativeSelectOption></NativeSelect></Field>
      <Button type="submit" id="create-channel" className="w-full">Create channel</Button>
    </form>
  );
}
function ServerName({ s }) {
  const [name, setName] = useState(serverOf(s)?.n || '');
  return <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { put(s, 'server', { name: name.trim() }, 'meta'); close(); } }}><Field label="Server name"><Input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></Field><Button type="submit" className="w-full">Save</Button></form>;
}
const TITLES = { add: ['Add a server', 'Start your own or join one.'], invite: ['Invite people', ''], channel: ['Create channel', ''], server: ['Server settings', ''] };
export function Dialogs() {
  const [, setTick] = useState(0);
  refresh = () => setTick((n) => n + 1);
  useEffect(() => { if (location.hash.startsWith('#invite=')) openDialog('add'); }, []);
  const { kind, s, extra } = state, [title, description] = TITLES[kind] || ['', ''];
  return (
    <>
      <Dialog open={!!kind && kind !== 'settings'} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90dvh] overflow-auto" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
          {kind === 'add' && <AddServer />}
          {kind === 'invite' && <Invite s={s} />}
          {kind === 'channel' && <NewChannel s={s} kind={extra} />}
          {kind === 'server' && <ServerName s={s} />}
        </DialogContent>
      </Dialog>
      {kind === 'settings' && <Settings initial={extra} onClose={close} />}
      <AlertDialog open={!!confirmState} onOpenChange={(o) => { if (!o) { confirmState = null; refresh(); } }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirmState?.title}</AlertDialogTitle><AlertDialogDescription>{confirmState?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction id="confirm" onClick={() => confirmState?.run()}>Confirm</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
