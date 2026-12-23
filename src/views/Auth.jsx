import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import * as vault from '@/lib/vault';

export default function Auth({ onDone }) {
  const [list, setList] = useState(vault.accounts);
  const [mode, setMode] = useState(list.length ? 'login' : 'create');
  const [name, setName] = useState(list[0] || ''), [pass, setPass] = useState(''), [file, setFile] = useState(null), [busy, setBusy] = useState(false);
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
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle className="text-xl">Commons</CardTitle><CardDescription>Servers without a server. Your account lives in this browser.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={mode} onValueChange={change}>
            <TabsList className="w-full"><TabsTrigger value="login" disabled={!list.length}>Log in</TabsTrigger><TabsTrigger value="create">Create</TabsTrigger><TabsTrigger value="restore">Restore</TabsTrigger></TabsList>
          </Tabs>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="name">{mode === 'login' ? 'Account' : 'Display name'}</Label>
              {mode === 'login'
                ? <NativeSelect id="name" className="w-full" value={name} onChange={(e) => setName(e.target.value)}>{list.map((a) => <NativeSelectOption key={a} value={a}>{a}</NativeSelectOption>)}</NativeSelect>
                : <Input id="name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />}
            </div>
            <div className="space-y-1.5"><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} /></div>
            {mode === 'restore' && <Input type="file" accept=".json" onChange={(e) => setFile(e.target.files[0])} />}
            <Button type="submit" id="go" className="w-full" disabled={busy}>{busy ? 'Unlocking…' : { create: 'Create account', login: 'Log in', restore: 'Restore backup' }[mode]}</Button>
          </form>
          {mode === 'create' && <p className="text-xs text-muted-foreground">The password encrypts your data on this device. Nobody can reset it.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
