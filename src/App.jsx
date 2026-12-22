import { useEffect, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { MessageCircle, Video, Heart, Gamepad2, Palette, Images, Settings, LogOut, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import * as vault from '@/lib/vault';
import * as net from '@/lib/net';
import * as media from '@/lib/media';
import { S, set, useStore, loadRecords, nameOf, profile, put } from '@/lib/store';
import Auth, { PartnerSetup } from '@/views/Auth';
import Chat from '@/views/Chat';
import Call from '@/views/Call';
import Us from '@/views/Us';
import Play from '@/views/Play';
import Draw from '@/views/Draw';
import Extra, { Memories } from '@/views/Settings';

const TABS = [['chat', 'Chat', MessageCircle], ['call', 'Call', Video], ['us', 'Us', Heart], ['play', 'Play', Gamepad2], ['draw', 'Draw', Palette], ['memories', 'Memories', Images], ['settings', 'Settings', Settings]];
export const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select the text and copy it'); } };
export function applyTheme(t = {}) {
  document.documentElement.dataset.theme = t.name || '';
  t.accent ? document.documentElement.style.setProperty('--primary', t.accent) : document.documentElement.style.removeProperty('--primary');
}

function Manual({ open, onOpenChange }) {
  const [out, setOut] = useState(''), [inp, setInp] = useState('');
  const first = open && net.isOfferer();
  const apply = async () => {
    try { const reply = await net.manualApply(inp); setInp(''); if (reply) setOut(reply); }
    catch (e) { toast.error(e.message || 'That code does not work'); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Connect by copy and paste">
      <p className="text-sm text-muted-foreground">No signalling service. {first ? 'You go first: create a code, send it, then paste the reply.' : 'Your partner goes first: paste their code, press Apply, then send back the reply.'}</p>
      {first && <Button onClick={async () => setOut(await net.manualOffer())}>Create my code</Button>}
      <Textarea id="manout" readOnly value={out} placeholder="Your code to send" rows={3} />
      <Button variant="outline" onClick={() => copy(out)}>Copy</Button>
      <Textarea id="manin" value={inp} onChange={(e) => setInp(e.target.value)} placeholder="Paste your partner’s code" rows={3} />
      <Button onClick={apply}>Apply</Button>
    </Dialog>
  );
}

function Mini({ onClick }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.srcObject = net.remoteCam; ref.current.play().catch(() => {}); }, []);
  return <video ref={ref} muted playsInline onClick={onClick} className="fixed bottom-20 right-3 z-30 w-44 rounded-lg border-2 border-primary bg-black" />;
}

function Main({ identity, onLogout }) {
  const [tab, setTab] = useState('chat'), [manual, setManual] = useState(false);
  const connected = net.ready(), their = profile(S.partner);
  useEffect(() => { if (S.status === 'connected') setManual(false); });
  return (
    <div className="grid h-dvh grid-rows-[auto_1fr_auto] md:grid-cols-[5.5rem_1fr] md:grid-rows-[auto_1fr]">
      <nav className="order-3 flex gap-1 overflow-x-auto border-t bg-card p-1 md:order-none md:row-span-2 md:flex-col md:border-r md:border-t-0 md:p-2">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} id={'nav-' + id} onClick={() => setTab(id)} className={cn('flex min-w-14 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px]', tab === id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}><Icon className="size-5" />{label}</button>
        ))}
      </nav>
      <header className="flex min-w-0 flex-wrap items-center gap-2 border-b px-3 py-2">
        <span className={cn('size-2.5 rounded-full', connected ? 'bg-green-400' : 'bg-destructive')} />
        <strong>{nameOf(S.partner)}</strong>
        <span id="status" className="text-xs text-muted-foreground">{connected ? [their.presence || 'online', their.status].filter(Boolean).join(' · ') : S.status}</span>
        <span className="flex-1" />
        <span id="safety" title="Both of you should see the same emojis">{S.safety}</span>
        {!connected && <Button size="sm" variant="outline" onClick={() => setManual(true)}>Copy/paste</Button>}
        <Button size="sm" variant="secondary" onClick={() => media.sendFeel('💗')}>💗 Miss you</Button>
        <Button size="sm" variant="ghost" title="Copy my peer code" onClick={() => copy(vault.pretty(identity.code))}><Copy /></Button>
        <Button size="sm" variant="ghost" title="Log out and lock" onClick={onLogout}><LogOut /></Button>
      </header>
      <main className="relative min-h-0 min-w-0">
        {tab === 'chat' && <Chat />}
        {tab === 'call' && <Call />}
        {tab === 'us' && <Us />}
        {tab === 'play' && <Play />}
        {tab === 'draw' && <Draw />}
        {tab === 'memories' && <Memories />}
        {tab === 'settings' && <Extra identity={identity} onLogout={onLogout} />}
      </main>
      {/* partner audio keeps playing while you browse other tabs */}
      <Speaker stream={net.remoteCam} live={media.call.on && !!S.theirCall.on} />
      <Speaker stream={net.remoteScreen} live={media.call.on && !!S.theirCall.screen} />
      {media.call.on && S.theirCall.on && tab !== 'call' && <Mini onClick={() => setTab('call')} />}
      <Manual open={manual} onOpenChange={setManual} />
      <Dialog open={S.ring} onOpenChange={(o) => !o && set({ ring: false })} title={`${nameOf(S.partner)} is calling 📹`}>
        <div className="flex gap-2">
          <Button id="answer" onClick={() => { setTab('call'); media.join(); }}>Answer</Button>
          <Button variant="outline" onClick={() => { set({ ring: false }); net.send({ t: 'declined' }); }}>Not now</Button>
        </div>
      </Dialog>
    </div>
  );
}

function Speaker({ stream, live }) {
  const ref = useRef(null);
  useEffect(() => {
    const a = ref.current;
    a.srcObject = live ? stream : null;
    if (live) a.play().catch(() => document.addEventListener('click', () => a.play().catch(() => {}), { once: true }));
  }, [live]);
  return <audio ref={ref} autoPlay />;
}

export default function App() {
  useStore();
  const [identity, setIdentity] = useState(null), [partner, setPartner] = useState(null);
  const enter = async (id, account) => {
    set({ me: id.code, account });
    const saved = (await vault.metaGet('partner')) || '';
    set({ partner: saved });
    await loadRecords();
    if (!profile(id.code).name) put('profile', { ...profile(id.code), name: account }, 'profile-' + id.code);
    applyTheme(await vault.metaGet('theme'));
    setIdentity(id); setPartner(saved);
    if (saved) net.start(id, saved);
  };
  const connectTo = async (code) => {
    await vault.metaSet('partner', code); set({ partner: code }); setPartner(code); net.start(identity, code);
  };
  const logout = () => {
    media.leave(); net.send({ t: 'bye' }); net.stop(); media.clearFiles();
    location.reload(); // drops the key and every decrypted item from memory
  };
  return (
    <>
      <Toaster theme="dark" position="top-center" />
      {!identity ? <Auth onDone={enter} />
        : !partner ? <PartnerSetup identity={identity} onDone={connectTo} />
        : <Main identity={identity} onLogout={logout} />}
    </>
  );
}
