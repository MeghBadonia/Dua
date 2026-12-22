import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Card, CardTitle } from '@/components/ui/card';
import * as vault from '@/lib/vault';

const Center = ({ children }) => <div className="flex min-h-dvh items-center justify-center p-4"><Card className="w-full max-w-md space-y-3 p-6">{children}</Card></div>;

export default function Auth({ onDone }) {
  const [list, setList] = useState(vault.accounts);
  const [mode, setMode] = useState(list.length ? 'login' : 'create');
  const [name, setName] = useState(list[0] || ''), [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [file, setFile] = useState(null);
  const change = (m) => { setMode(m); setName(m === 'login' ? list[0] || '' : ''); setPass(''); };
  const submit = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast.error('Enter a name');
    if (mode !== 'login' && pass.length < 8) return toast.error('Use at least 8 characters');
    setBusy(true);
    try {
      if (mode === 'restore') {
        if (!file) throw new Error('Choose your backup file');
        await vault.restoreBackup(file, n);
      }
      const identity = mode === 'create' ? await vault.createAccount(n, pass) : await vault.login(n, pass);
      navigator.storage?.persist?.();
      await onDone(identity, n);
    } catch (err) { toast.error(err.message); setList(vault.accounts()); setBusy(false); }
  };
  return (
    <Center>
      <h1 className="text-2xl font-bold">💞 Duo</h1>
      <p className="text-sm text-muted-foreground">A private space for two. Your account lives only in this browser.</p>
      <form onSubmit={submit} className="space-y-3">
        {mode === 'login'
          ? <Select id="name" className="w-full" value={name} onChange={(e) => setName(e.target.value)}>{list.map((a) => <option key={a}>{a}</option>)}</Select>
          : <Input id="name" placeholder="Your name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />}
        <Input id="password" type="password" placeholder="Password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} />
        {mode === 'restore' && <Input type="file" accept=".json" onChange={(e) => setFile(e.target.files[0])} />}
        <Button type="submit" id="go" className="w-full" disabled={busy}>{busy ? 'Unlocking…' : { create: 'Create account', login: 'Log in', restore: 'Restore backup' }[mode]}</Button>
      </form>
      {mode === 'create' && <p className="text-xs text-muted-foreground">The password encrypts everything on this device. Nobody can reset it, so don’t lose it.</p>}
      <div className="flex flex-wrap gap-2">
        {mode !== 'login' && list.length > 0 && <Button variant="ghost" size="sm" onClick={() => change('login')}>Log in</Button>}
        {mode !== 'create' && <Button variant="ghost" size="sm" onClick={() => change('create')}>New account</Button>}
        {mode !== 'restore' && <Button variant="ghost" size="sm" onClick={() => change('restore')}>Restore backup</Button>}
      </div>
    </Center>
  );
}

export function PartnerSetup({ identity, onDone }) {
  const [code, setCode] = useState('');
  const submit = (e) => {
    e.preventDefault();
    const c = vault.clean(code);
    if (c.length !== 20) return toast.error('A peer code has 20 letters and numbers');
    if (c === identity.code) return toast.error('That is your own code. Paste your partner’s.');
    onDone(c);
  };
  return (
    <Center>
      <CardTitle className="text-lg">Swap peer codes</CardTitle>
      <p className="text-sm text-muted-foreground">Send yours to your partner. Paste theirs below. You both need to do this.</p>
      <div className="flex items-center gap-2">
        <code id="mycode" className="flex-1 select-all break-all rounded-md bg-muted p-3 text-center">{vault.pretty(identity.code)}</code>
        <Button variant="outline" onClick={() => navigator.clipboard.writeText(vault.pretty(identity.code)).then(() => toast('Copied'))}>Copy</Button>
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input id="theircode" placeholder="Partner’s peer code" value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="submit" id="pair">Connect</Button>
      </form>
    </Center>
  );
}
