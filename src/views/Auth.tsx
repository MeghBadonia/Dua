import { useState, type FormEvent } from 'react';
import type { UserIdentity } from 'trystero';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import Mesh from '@/views/Mesh';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import * as vault from '@/lib/vault';
import { errorText } from '@/lib/utils';

type Mode = 'create' | 'login' | 'restore';
export default function Auth({ onDone }: { onDone: (identity: UserIdentity, account: string) => Promise<void> }) {
  const [list, setList] = useState(vault.accounts);
  const [mode, setMode] = useState<Mode>(list.length ? 'login' : 'create');
  const [name, setName] = useState(list[0] || ''), [pass, setPass] = useState(''), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false);
  const change = (value: string) => { const m = value as Mode; setMode(m); setName(m === 'login' ? list[0] || '' : ''); setPass(''); };
  const submit = async (e: FormEvent) => {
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
    } catch (err) { toast.error(errorText(err)); setList(vault.accounts()); setBusy(false); }
  };
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <section className="flex flex-col justify-between gap-6 bg-sidebar p-6 lg:p-12">
        <div className="flex items-center gap-2 font-display text-2xl font-bold"><img src="./icon.svg" alt="" className="size-8" />Dua</div>
        <Mesh names={['Aa', 'Ni', 'Ra', 'Sa', 'Me']} className="mx-auto hidden w-full max-w-lg lg:block" />
        <div className="space-y-3">
          <h1 className="max-w-md text-3xl font-bold leading-tight lg:text-5xl">Talk straight to your people.</h1>
          <p className="max-w-md text-muted-foreground">Chat, calls, docs, tasks, games and more, going straight between your devices, encrypted. No company server keeps your things.</p>
        </div>
      </section>
      <main className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-5">
          <h2 className="text-2xl font-semibold">{{ create: 'Create your account', login: 'Welcome back', restore: 'Restore from a backup' }[mode]}</h2>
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
            {mode === 'restore' && <Input type="file" accept=".json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
            <Button type="submit" id="go" className="w-full" disabled={busy}>{busy ? 'Unlocking…' : { create: 'Create account', login: 'Log in', restore: 'Restore backup' }[mode]}</Button>
          </form>
          {mode === 'create' && <p className="text-xs text-muted-foreground">The password encrypts your data on this device. Nobody can reset it.</p>}
        </div>
      </main>
    </div>
  );
}
