import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { User, IdCard, ShieldHalf, Bell, Mic, Palette, Radio, Database } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';
import * as vault from '@/lib/vault';
import { S, saveProfile, setDevices, setPrefs, pref, person, toggleBlock, blip, audioOptions } from '@/lib/engine';
import { confirmAction } from '@/views/Dialogs';

const Field = ({ label, children }) => <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
const Heading = ({ children }) => <h3 className="border-t pt-4 text-base font-semibold first:border-0 first:pt-0">{children}</h3>;
function Toggle({ k, label, help }) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span><span className="block">{label}</span>{help && <span className="block text-xs text-muted-foreground">{help}</span>}</span>
      <Switch data-pref={k} checked={!!pref(k)} onCheckedChange={(v) => setPrefs({ [k]: v })} />
    </label>
  );
}
const shrink = (file) => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), k = Math.max(96 / i.width, 96 / i.height); c.getContext('2d').drawImage(i, (96 - i.width * k) / 2, (96 - i.height * k) / 2, i.width * k, i.height * k); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8)); };
  i.onerror = no; i.src = u;
});

function Account() {
  const [now, setNow] = useState(''), [next, setNext] = useState(''), [busy, setBusy] = useState(false);
  const change = async (e) => {
    e.preventDefault();
    if (next.length < 8) return toast.error('Use at least 8 characters');
    setBusy(true);
    try { await vault.changePassword(S.account, now, next); setNow(''); setNext(''); toast('Password changed. Old backups still use the old password.'); } catch (err) { toast.error(err.message); }
    setBusy(false);
  };
  return (
    <>
      <Heading>Account info</Heading>
      <p className="text-sm">Signed in on this device as <b>{S.account}</b></p>
      {!pref('streamer') && <Field label="User ID"><div className="flex gap-2"><Input readOnly value={S.me} className="font-mono text-xs" /><Button variant="secondary" onClick={() => navigator.clipboard.writeText(S.me).then(() => toast('User ID copied'))}>Copy</Button></div></Field>}
      <Heading>Password</Heading>
      <form className="space-y-3" onSubmit={change}>
        <Field label="Current password"><Input id="pw-now" type="password" autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} /></Field>
        <Field label="New password"><Input id="pw-next" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Button type="submit" id="pw-save" disabled={busy}>Change password</Button>
      </form>
      <Heading>Sessions</Heading>
      <Button variant="secondary" onClick={vault.logout}>Log out</Button>
      <Button variant="destructive" onClick={() => confirmAction('Delete account?', 'Your identity, servers and messages are erased from this device. This cannot be undone.', async () => { await vault.deleteAccount(S.account); location.reload(); })}>Delete account</Button>
    </>
  );
}
function Profile() {
  const [f, setF] = useState({ name: S.profile.name || S.account, pronouns: S.profile.pronouns || '', note: S.profile.note || '', about: S.profile.about || '', banner: S.profile.banner || '#3f3f46' });
  const bind = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value }) });
  return (
    <>
      <Field label="Display name"><Input id="display-name" maxLength={30} {...bind('name')} /></Field>
      <Field label="Pronouns"><Input maxLength={20} {...bind('pronouns')} /></Field>
      <Field label="Custom status"><Input id="note" maxLength={60} {...bind('note')} /></Field>
      <Field label="About me"><Textarea maxLength={200} {...bind('about')} /></Field>
      <Field label="Banner colour"><Input type="color" className="w-20" {...bind('banner')} /></Field>
      <Field label="Photo"><Input type="file" accept="image/*" onChange={async (e) => { try { await saveProfile({ avatar: await shrink(e.target.files[0]) }); toast('Photo saved'); } catch { toast.error('Could not read that photo'); } }} /></Field>
      <Button id="save-profile" onClick={() => saveProfile({ ...f, name: f.name.trim() || S.account }).then(() => toast('Saved'))}>Save profile</Button>
    </>
  );
}
function Privacy() {
  return (
    <>
      <Heading>Direct messages</Heading>
      <Toggle k="friendsOnly" label="Only friends can message me" help="Messages from anyone else are not saved on this device." />
      <Heading>Blocked accounts</Heading>
      {!S.blocked.length && <p className="text-sm text-muted-foreground">You have not blocked anyone.</p>}
      {S.blocked.map((u) => <div key={u} className="flex items-center justify-between rounded-lg border p-2 text-sm">{person(u).name}<Button size="sm" variant="secondary" onClick={() => toggleBlock(u)}>Unblock</Button></div>)}
      <Heading>Encryption</Heading>
      <p className="text-sm text-muted-foreground">Messages and calls are encrypted between devices. To check who you are talking to, open their profile and compare safety codes.</p>
    </>
  );
}
function Notifications() {
  return (
    <>
      <Toggle k="desktop" label="Desktop notifications" help="For direct messages and mentions while this tab is in the background." />
      <Button variant="secondary" onClick={async () => toast(window.Notification ? 'Browser permission: ' + (await Notification.requestPermission()) : 'Not supported here')}>Allow in browser</Button>
      <Toggle k="badge" label="Unread count in the tab title" />
      <Heading>Sounds</Heading>
      <Toggle k="soundMessage" label="New message" />
      <Toggle k="soundVoice" label="Voice: join, mute and deafen" />
      <Toggle k="mute" label="Disable all sounds" />
      <Button variant="secondary" onClick={() => blip(880)}>Preview sound</Button>
    </>
  );
}
function VoiceVideo() {
  const [devices, setList] = useState([]), [level, setLevel] = useState(0), [testing, setTesting] = useState(''), [turn, setTurn] = useState({ urls: '', username: '', credential: '' });
  const video = useRef(null), stop = useRef(() => {});
  const refresh = () => navigator.mediaDevices?.enumerateDevices().then(setList);
  useEffect(() => { refresh(); vault.metaGet('turn').then((t) => t && setTurn(t)); return () => stop.current(); }, []);
  const test = async (kind) => {
    const was = testing;
    stop.current(); stop.current = () => {}; setTesting(''); setLevel(0);
    if (was === kind) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: audioOptions() } : { video: S.devices.cam ? { deviceId: { ideal: S.devices.cam } } : true });
      let timer, context;
      stop.current = () => { clearInterval(timer); context?.close(); stream.getTracks().forEach((t) => t.stop()); if (video.current) video.current.srcObject = null; };
      setTesting(kind); refresh();
      if (kind === 'cam') { video.current.srcObject = stream; return video.current.play(); }
      context = new AudioContext();
      const analyser = context.createAnalyser(), data = new Uint8Array(analyser.fftSize);
      context.createMediaStreamSource(stream).connect(analyser);
      timer = setInterval(() => { analyser.getByteTimeDomainData(data); setLevel(Math.min(100, Math.max(...data.map((v) => Math.abs(v - 128))) * 1.6)); }, 80);
    } catch { toast.error(kind === 'mic' ? 'Microphone not available' : 'Camera not available'); }
  };
  const picker = (label, kind, key) => <Field label={label}><NativeSelect className="w-full" value={S.devices[key] || ''} onChange={(e) => setDevices({ [key]: e.target.value })}><NativeSelectOption value="">Default</NativeSelectOption>{devices.filter((d) => d.kind === kind && d.deviceId).map((d, i) => <NativeSelectOption key={d.deviceId} value={d.deviceId}>{d.label || `${label} ${i + 1}`}</NativeSelectOption>)}</NativeSelect></Field>;
  return (
    <>
      <Heading>Voice</Heading>
      <div className="grid gap-3 sm:grid-cols-2">{picker('Microphone', 'audioinput', 'mic')}{picker('Speaker', 'audiooutput', 'spk')}</div>
      <Field label={`Speaker volume ${pref('outputVolume')}%`}><input type="range" min="0" max="100" className="w-full accent-primary" value={pref('outputVolume')} onChange={(e) => setPrefs({ outputVolume: +e.target.value })} /></Field>
      <div className="flex items-center gap-3"><Button id="mic-test" variant="secondary" onClick={() => test('mic')}>{testing === 'mic' ? 'Stop test' : 'Mic test'}</Button><div className="h-2 flex-1 overflow-hidden rounded bg-muted"><div className="h-full bg-emerald-500 transition-all" style={{ width: level + '%' }} /></div></div>
      <Toggle k="noise" label="Noise suppression" />
      <Toggle k="echo" label="Echo cancellation" />
      <Toggle k="gain" label="Automatic input sensitivity" />
      <Heading>Camera</Heading>
      {picker('Camera', 'videoinput', 'cam')}
      <video ref={video} muted playsInline className={cn('aspect-video w-full rounded-lg border bg-black', testing !== 'cam' && 'opacity-40')} />
      <Button variant="secondary" onClick={() => test('cam')}>{testing === 'cam' ? 'Stop video' : 'Test video'}</Button>
      <p className="text-xs text-muted-foreground">Device and processing changes apply the next time you join voice.</p>
      <Heading>TURN relay (only if calls fail to connect)</Heading>
      {['urls', 'username', 'credential'].map((k) => <Input key={k} type={k === 'credential' ? 'password' : 'text'} placeholder={{ urls: 'turn:host:3478', username: 'username', credential: 'password' }[k]} value={turn[k]} onChange={(e) => setTurn({ ...turn, [k]: e.target.value })} />)}
      <Button variant="secondary" onClick={() => vault.metaSet('turn', turn).then(() => toast('Saved. Log in again to use it.'))}>Save relay</Button>
    </>
  );
}
function Appearance() {
  const swatch = (k, value, color, label) => <button key={value} type="button" aria-label={label} title={label} data-swatch={value} onClick={() => setPrefs({ [k]: value })} className={cn('size-11 rounded-lg border', pref(k) === value && 'ring-2 ring-ring ring-offset-2 ring-offset-background')} style={{ background: color }} />;
  return (
    <>
      <Heading>Theme</Heading>
      <div className="flex flex-wrap gap-3">{[['light', '#fff', 'Light'], ['graphite', '#26272b', 'Graphite'], ['black', '#000', 'Black'], ['system', 'linear-gradient(135deg,#fff 50%,#26272b 50%)', 'Same as device']].map(([v, c, l]) => swatch('theme', v, c, l))}</div>
      <Heading>Accent colour</Heading>
      <div className="flex flex-wrap gap-3">{[['marigold', '#eba937'], ['neutral', '#a1a1aa'], ['blue', '#5865f2'], ['green', '#22a06b'], ['rose', '#e11d68'], ['violet', '#9333ea']].map(([v, c]) => swatch('accent', v, c, v))}</div>
      <Toggle k="serverThemes" label="Use each server’s colours and wallpaper" />
      <Heading>Messages</Heading>
      <Toggle k="compact" label="Compact mode" help="Hide avatars and tighten spacing." />
      <Toggle k="media" label="Show images, video and files" />
      <Toggle k="reactions" label="Show emoji reactions" />
      <Toggle k="spoilers" label="Always show spoilers" help="Write ||like this|| to hide text." />
      <Heading>Chat box</Heading>
      <Toggle k="emoticons" label="Turn emoticons like :) into emoji" />
      <Toggle k="sendButton" label="Show send button" />
    </>
  );
}
const Streamer = () => <><Toggle k="streamer" label="Streamer mode" help="Blurs invite links, hides user IDs, and turns off sounds and notifications." /></>;
function Data() {
  const backup = async () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await vault.exportBackup()), download: 'dua-backup.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
  return <><p className="text-sm text-muted-foreground">Backups stay encrypted with your password. Restore from the login screen.</p><Button id="export" variant="secondary" onClick={backup}>Download backup</Button></>;
}

const SECTIONS = [['account', 'My account', User, Account], ['profile', 'Profile', IdCard, Profile], ['privacy', 'Privacy & safety', ShieldHalf, Privacy], ['notifications', 'Notifications', Bell, Notifications], ['voice', 'Voice & video', Mic, VoiceVideo], ['appearance', 'Appearance', Palette, Appearance], ['streamer', 'Streamer mode', Radio, Streamer], ['data', 'Data & backup', Database, Data]];
export default function Settings({ initial = 'account', onClose }) {
  const [id, setId] = useState(initial), [q, setQ] = useState('');
  const [, title, , Section] = SECTIONS.find((x) => x[0] === id);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[85dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl sm:flex-row" aria-describedby={undefined}>
        <nav className="flex shrink-0 gap-1 overflow-auto border-b bg-sidebar p-2 pr-12 sm:w-52 sm:flex-col sm:border-b-0 sm:border-r sm:pr-2">
          <Input aria-label="Search settings" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="hidden sm:block" />
          {SECTIONS.filter((x) => x[1].toLowerCase().includes(q.toLowerCase())).map(([key, label, Icon]) => <Button key={key} data-section={key} variant={id === key ? 'secondary' : 'ghost'} size="sm" className="shrink-0 justify-start" onClick={() => setId(key)}><Icon />{label}</Button>)}
        </nav>
        <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5">
          <DialogTitle>{title}</DialogTitle>
          <Section key={id} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
