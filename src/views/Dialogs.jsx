import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import * as vault from '@/lib/vault';
import { S, put, createServer, joinServer, inviteLink, saveProfile, setDevices, serverOf, open } from '@/lib/engine';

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
      <Textarea id="invite-out" readOnly value={link} rows={4} className="break-all font-mono text-xs" />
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
const shrink = (file) => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), k = Math.max(96 / i.width, 96 / i.height); c.getContext('2d').drawImage(i, (96 - i.width * k) / 2, (96 - i.height * k) / 2, i.width * k, i.height * k); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8)); };
  i.onerror = no; i.src = u;
});
function SettingsPanel() {
  const [name, setName] = useState(S.profile.name || S.account), [about, setAbout] = useState(S.profile.about || '');
  const [devices, setList] = useState([]), [turn, setTurn] = useState({ urls: '', username: '', credential: '' });
  useEffect(() => { navigator.mediaDevices?.enumerateDevices().then(setList); vault.metaGet('turn').then((t) => t && setTurn(t)); }, []);
  const picker = (label, kind, key) => <Field label={label}><NativeSelect className="w-full" value={S.devices[key] || ''} onChange={(e) => setDevices({ [key]: e.target.value })}><NativeSelectOption value="">Default</NativeSelectOption>{devices.filter((d) => d.kind === kind && d.deviceId).map((d, i) => <NativeSelectOption key={d.deviceId} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</NativeSelectOption>)}</NativeSelect></Field>;
  const backup = async () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await vault.exportBackup()), download: 'commons-backup.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
  return (
    <Tabs defaultValue="profile">
      <TabsList className="w-full"><TabsTrigger value="profile">Profile</TabsTrigger><TabsTrigger value="voice">Voice</TabsTrigger><TabsTrigger value="data">Data</TabsTrigger></TabsList>
      <TabsContent value="profile" className="space-y-3 pt-2">
        <Field label="Display name"><Input id="display-name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="About"><Textarea maxLength={200} value={about} onChange={(e) => setAbout(e.target.value)} /></Field>
        <Field label="Photo"><Input type="file" accept="image/*" onChange={async (e) => { try { await saveProfile({ avatar: await shrink(e.target.files[0]) }); toast('Photo saved'); } catch { toast.error('Could not read that photo'); } }} /></Field>
        <Button onClick={() => saveProfile({ name: name.trim() || S.account, about }).then(() => toast('Saved'))}>Save profile</Button>
      </TabsContent>
      <TabsContent value="voice" className="space-y-3 pt-2">
        {picker('Microphone', 'audioinput', 'mic')}{picker('Camera', 'videoinput', 'cam')}
        <p className="text-xs text-muted-foreground">Applies the next time you join voice.</p>
        <Button variant="secondary" onClick={async () => toast(window.Notification ? 'Notifications: ' + (await Notification.requestPermission()) : 'Not supported here')}>Enable notifications</Button>
        <Field label="TURN relay (only if calls fail to connect)">{['urls', 'username', 'credential'].map((k) => <Input key={k} type={k === 'credential' ? 'password' : 'text'} placeholder={{ urls: 'turn:host:3478', username: 'username', credential: 'password' }[k]} value={turn[k]} onChange={(e) => setTurn({ ...turn, [k]: e.target.value })} />)}</Field>
        <Button variant="secondary" onClick={() => vault.metaSet('turn', turn).then(() => toast('Saved. Log in again to use it.'))}>Save relay</Button>
      </TabsContent>
      <TabsContent value="data" className="space-y-3 pt-2">
        <p className="text-sm text-muted-foreground">Backups stay encrypted with your password. Restore from the login screen.</p>
        <Button id="export" variant="secondary" onClick={backup}>Download backup</Button>
        <Button variant="destructive" onClick={() => confirmAction('Delete account?', 'Your identity, servers and messages are erased from this device. This cannot be undone.', async () => { await vault.deleteAccount(S.account); location.reload(); })}>Delete account</Button>
      </TabsContent>
    </Tabs>
  );
}

const TITLES = { add: ['Add a server', 'Start your own or join one.'], invite: ['Invite people', ''], channel: ['Create channel', ''], server: ['Server settings', ''], settings: ['Settings', ''] };
export function Dialogs() {
  const [, setTick] = useState(0);
  refresh = () => setTick((n) => n + 1);
  useEffect(() => { if (location.hash.startsWith('#invite=')) openDialog('add'); }, []);
  const { kind, s, extra } = state, [title, description] = TITLES[kind] || ['', ''];
  return (
    <>
      <Dialog open={!!kind} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90dvh] overflow-auto" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>
          {kind === 'add' && <AddServer />}
          {kind === 'invite' && <Invite s={s} />}
          {kind === 'channel' && <NewChannel s={s} kind={extra} />}
          {kind === 'server' && <ServerName s={s} />}
          {kind === 'settings' && <SettingsPanel />}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!confirmState} onOpenChange={(o) => { if (!o) { confirmState = null; refresh(); } }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirmState?.title}</AlertDialogTitle><AlertDialogDescription>{confirmState?.text}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction id="confirm" onClick={() => confirmState?.run()}>Confirm</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
