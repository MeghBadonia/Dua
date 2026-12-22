import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import * as vault from '@/lib/vault';
import * as net from '@/lib/net';
import { fileURL, safeMime, download } from '@/lib/media';
import { S, all, put, profile, today } from '@/lib/store';
import { Page } from '@/views/Us';
import { applyTheme, copy } from '@/App';

export function Memories() {
  const list = all('msg').filter((m) => m.d.file && safeMime(m.d.file.mime).startsWith('image/')).reverse();
  const [urls, setUrls] = useState([]);
  useEffect(() => { Promise.all(list.map((m) => fileURL(m.d.file.id))).then((u) => setUrls(u.filter(Boolean))); }, [list.length, S.filesRev]);
  return (
    <div className="h-full overflow-auto p-3">
      {!urls.length && <p className="text-muted-foreground">Photos you share will collect here.</p>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">{urls.map((u) => <a key={u} href={u} download="memory"><img src={u} alt="memory" className="aspect-square w-full rounded-lg object-cover" /></a>)}</div>
    </div>
  );
}
const shrink = (file) => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(file);
  i.onload = () => { const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), k = Math.max(96 / i.width, 96 / i.height); c.getContext('2d').drawImage(i, (96 - i.width * k) / 2, (96 - i.height * k) / 2, i.width * k, i.height * k); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8)); };
  i.onerror = no; i.src = u;
});

export default function Settings({ identity, onLogout }) {
  const p = profile(S.me);
  const [form, setForm] = useState({ name: p.name || S.account, status: p.status || '', presence: p.presence || 'online' });
  const [theme, setTheme] = useState({ name: '', accent: '' }), [turn, setTurn] = useState({ urls: '', username: '', credential: '' });
  useEffect(() => { vault.metaGet('theme').then((t) => t && setTheme(t)); vault.metaGet('turn').then((t) => t && setTurn(t)); }, []);
  const field = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  const look = (patch) => { const t = { ...theme, ...patch }; setTheme(t); applyTheme(t); vault.metaSet('theme', t); };
  const avatar = async (e) => {
    try { put('profile', { ...profile(S.me), avatar: await shrink(e.target.files[0]) }, 'profile-' + S.me); toast('Photo saved'); }
    catch { toast.error('Could not read that photo'); }
  };
  const forget = async () => {
    if (!confirm('Change partner? This erases all chats, photos and shared lists on this device so the new person never receives them.')) return;
    net.stop(); await vault.clearShared(); await vault.metaSet('partner', ''); onLogout();
  };
  const destroy = async () => {
    if (!confirm('Permanently delete this account and every chat and photo on this device? This cannot be undone.')) return;
    net.stop(); await vault.deleteAccount(S.account); location.reload();
  };
  return (
    <Page>
      <Card className="space-y-2"><CardTitle>Profile</CardTitle>
        <Input placeholder="Name" maxLength={30} {...field('name')} />
        <Input placeholder="Custom status" maxLength={80} {...field('status')} />
        <Select {...field('presence')}><option>online</option><option>idle</option><option>busy</option></Select>
        <label className="block text-sm">Photo <Input type="file" accept="image/*" onChange={avatar} /></label>
        <Button onClick={() => { put('profile', { ...profile(S.me), ...form }, 'profile-' + S.me); toast('Saved'); }}>Save profile</Button>
      </Card>
      <Card className="space-y-2"><CardTitle>Peer codes</CardTitle>
        <p className="text-xs text-muted-foreground">Yours</p><code className="block select-all break-all text-sm">{vault.pretty(identity.code)}</code>
        <Button variant="secondary" onClick={() => copy(vault.pretty(identity.code))}>Copy</Button>
        <p className="text-xs text-muted-foreground">Partner</p><code className="block break-all text-sm">{vault.pretty(S.partner)}</code>
        <Button variant="outline" onClick={forget}>Change partner</Button>
      </Card>
      <Card className="space-y-2"><CardTitle>Look and alerts</CardTitle>
        <Select value={theme.name} onChange={(e) => look({ name: e.target.value })}><option value="">Dark rose</option><option value="light">Light</option><option value="midnight">Midnight</option></Select>
        <label className="flex items-center gap-2 text-sm">Accent <input type="color" value={theme.accent || '#ff6b9a'} onChange={(e) => look({ accent: e.target.value })} /></label>
        <Button variant="secondary" onClick={async () => toast(window.Notification ? 'Notifications: ' + (await Notification.requestPermission()) : 'Not supported here')}>Enable notifications</Button>
      </Card>
      <Card className="space-y-2"><CardTitle>Relay server (optional)</CardTitle>
        <p className="text-xs text-muted-foreground">Only if you can’t connect over mobile data or strict Wi-Fi.</p>
        {['urls', 'username', 'credential'].map((k) => <Input key={k} type={k === 'credential' ? 'password' : 'text'} placeholder={{ urls: 'turn:host:3478', username: 'username', credential: 'password' }[k]} value={turn[k]} onChange={(e) => setTurn({ ...turn, [k]: e.target.value })} />)}
        <Button variant="secondary" onClick={async () => { await vault.metaSet('turn', turn); toast('Saved. Log in again to use it.'); }}>Save</Button>
      </Card>
      <Card className="space-y-2"><CardTitle>Encrypted backup</CardTitle>
        <p className="text-xs text-muted-foreground">Restore it from the login screen with the same password.</p>
        <Button id="export" variant="secondary" onClick={async () => download(await vault.exportBackup(), `duo-backup-${today()}.json`)}>Download backup</Button>
      </Card>
      <Card className="space-y-2"><CardTitle>Danger zone</CardTitle><Button variant="destructive" onClick={destroy}>Delete account</Button></Card>
    </Page>
  );
}
