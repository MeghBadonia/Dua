import { useState, type ChangeEvent, type ComponentType, type FormEvent } from 'react';
import type { ExpressionType, Permission } from '@/lib/types';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Field from '@/views/Field';
import { shrinkImage } from '@/lib/image';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Trash2, LayoutDashboard, Smile, Sticker, Volume2, Tags, Users, ShieldCheck, History, Ban, type LucideIcon } from 'lucide-react';
import * as vault from '@/lib/vault';
import { S, get, list, put, rank, person, members, cfg, saveServer, saveNick, setRole, customRoles, rolesOf, hexColor, can, addMedia, expressions, playSound, createServer, serverOf } from '@/lib/engine';
import Person from '@/views/Person';
import { MediaImage } from '@/views/Extras';
import FileButton from '@/views/FileButton';
import SettingsDialog from '@/views/SettingsDialog';

const Row = ({ label, help, checked, onChange, id }: { label: string; help?: string; checked: boolean; onChange: (value: boolean) => unknown; id?: string }) => (
  <label className="flex items-center justify-between gap-4 text-sm">
    <span><span className="block">{label}</span>{help && <span className="block text-xs text-muted-foreground">{help}</span>}</span>
    <Switch id={id} checked={checked} onCheckedChange={onChange} />
  </label>
);
const toBlob = async (file: File, size: number) => {
  if (file.type === 'image/gif' && file.size <= 512000) return file; // keep the animation
  const url = await shrinkImage(file, size, size);
  return new Blob([vault.unb64(url.split(',')[1] ?? '')], { type: url.slice(5, url.indexOf(';')) });
};

function Overview({ s }: { s: string }) {
  const c = cfg(s), owner = rank(s, S.me) === 3;
  const fallback = serverOf(s)?.n ?? '';
  const [f, setF] = useState({ name: c.name || fallback, about: c.about || '', tag: c.tag || '', accent: c.accent || '#eba937', banner: c.banner || '#3f3f46' });
  const [nick, setNick] = useState(serverOf(s)?.nick || '');
  const bind = (k: keyof typeof f) => ({ value: f[k], disabled: !owner, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value }) });
  const image = (key: 'icon' | 'bannerImage' | 'wallpaper', w: number, h: number) => async (file: File) => { try { await saveServer(s, { [key]: await shrinkImage(file, w, h, 'image/jpeg', key === 'wallpaper' ? 150000 : key === 'icon' ? 20000 : 90000) }); toast('Saved'); } catch { toast.error('Could not read that image'); } };
  const art = (v: string | undefined) => (v?.startsWith('data:image/') ? `url("${v}")` : undefined);
  const PICTURES = [['icon', 'Icon', 96, 96], ['bannerImage', 'Banner', 480, 160], ['wallpaper', 'Wallpaper', 800, 500]] as const;
  return (
    <>
      <div id="server-preview" className="overflow-hidden rounded-xl border bg-card">
        <div className="h-24 bg-muted bg-cover bg-center" style={{ backgroundColor: hexColor(f.banner), backgroundImage: art(c.bannerImage) }} />
        <div className="flex gap-3 px-4 pb-4">
          <div className="-mt-7 flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-card bg-cover font-semibold text-black" style={{ backgroundColor: hexColor(f.accent), backgroundImage: art(c.icon) }}>{art(c.icon) ? '' : f.name.slice(0, 2).toUpperCase()}</div>
          <div className="min-w-0 pt-2">
            <div className="flex items-center gap-2"><b className="truncate font-display text-lg">{f.name || fallback}</b>{f.tag && <span className="rounded border px-1 text-[10px]">{f.tag}</span>}</div>
            <p className="text-sm text-muted-foreground">{f.about || `${members(s).length} ${members(s).length === 1 ? 'member' : 'members'}`}</p>
          </div>
        </div>
      </div>
      {owner && (
        <>
          <Field label="Server name"><Input id="srv-name" maxLength={40} {...bind('name')} /></Field>
          <Field label="Description"><Textarea maxLength={300} {...bind('about')} /></Field>
          <Field label="Server tag (up to 4 characters, shown next to members)"><Input id="srv-tag" className="w-28" maxLength={4} {...bind('tag')} /></Field>
          <div className="flex gap-6"><Field label="Accent colour"><Input id="srv-accent" type="color" className="w-20" {...bind('accent')} /></Field><Field label="Banner colour"><Input type="color" className="w-20" {...bind('banner')} /></Field></div>
          <Button id="srv-save" onClick={() => saveServer(s, { ...f, name: f.name.trim() || fallback, banner: f.banner === '#3f3f46' ? '' : f.banner, accent: f.accent === '#eba937' && !c.accent ? '' : f.accent }).then(() => toast('Server saved'))}>Save changes</Button>
          <h3 className="border-t pt-4 text-base font-semibold">Pictures</h3>
          <div className="flex flex-wrap gap-2">
            {PICTURES.map(([key, label, w, h]) => <FileButton key={key} id={'up-' + key} accept="image/*" onChange={image(key, w, h)}>{label}</FileButton>)}
            <Button variant="ghost" onClick={() => saveServer(s, { icon: '', bannerImage: '', wallpaper: '', accent: '' }).then(() => toast('Pictures and accent removed'))}>Remove pictures and accent</Button>
          </div>
          <h3 className="border-t pt-4 text-base font-semibold">New members</h3>
          <Row label="Announce when someone joins" checked={!!c.welcome} id="srv-welcome" onChange={(v) => saveServer(s, { welcome: v })} />
          {c.welcome && <Field label="Join message"><Input defaultValue={c.welcomeText || 'joined the server. Say hello!'} maxLength={120} onBlur={(e) => saveServer(s, { welcomeText: e.target.value })} /></Field>}
        </>
      )}
      <h3 className="border-t pt-4 text-base font-semibold">You in this server</h3>
      <Field label="Nickname"><div className="flex gap-2"><Input id="nick" placeholder={person(S.me).name} maxLength={30} value={nick} onChange={(e) => setNick(e.target.value)} /><Button variant="secondary" id="nick-save" onClick={() => saveNick(s, nick.trim()).then(() => toast('Saved'))}>Save</Button></div></Field>
      <Button variant="outline" onClick={() => createServer(`${f.name} copy`, s).then(() => toast('New server made with the same channels, roles and look'))}>Make a new server from this one</Button>
    </>
  );
}

function Media({ s, type }: { s: string; type: ExpressionType }) {
  const [name, setName] = useState(''), [emoji, setEmoji] = useState('🔊');
  const upload = async (file: File) => {
    const label = (name.trim() || file.name.replace(/\.[^.]+$/, '')).replace(type === 'emoji' ? /[^a-zA-Z0-9_]/g : /[<>]/g, '').slice(0, 32) || type;
    try {
      if (type === 'sound') {
        if (!file.type.startsWith('audio/') || file.size > 1024 * 1024) { toast.error('Use an audio file up to 1 MB'); return; }
        await addMedia(s, type, label, file, { emoji });
      } else await addMedia(s, type, label, await toBlob(file, type === 'emoji' ? 64 : 200));
      setName(''); toast('Added');
    } catch { toast.error('Could not read that file'); }
  };
  const items = expressions(s, type);
  return (
    <>
      <p className="text-sm text-muted-foreground">{{ emoji: 'Type :name: in chat to use them.', sticker: 'Send them from the sticker button in chat.', sound: 'Play them from the soundboard in voice. Clips up to 1 MB; only the first 8 seconds play.' }[type]} No limit on how many.</p>
      {can(s, 'expressions') ? (
        <div className="flex flex-wrap gap-2">
          <Input className="w-40" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
          {type === 'sound' && <Input className="w-16" aria-label="Emoji" maxLength={4} value={emoji} onChange={(e) => setEmoji(e.target.value)} />}
          <FileButton id={'up-' + type} accept={type === 'sound' ? 'audio/*' : 'image/*'} onChange={upload}>Upload {type}</FileButton>
        </div>
      ) : <p className="text-sm">Only moderators can add these here.</p>}
      {!items.length && <p className="text-sm text-muted-foreground">Nothing added yet.</p>}
      {items.map((x) => (
        <div key={x.id} data-media={x.d.name} className="flex items-center gap-3 rounded-lg border p-2 text-sm">
          {type === 'sound' ? <Button size="sm" variant="secondary" onClick={() => playSound(s, x.id)}>{x.d.emoji} Play</Button> : <MediaImage file={x.d.file} s={s} alt={x.d.name} className="size-10 object-contain" />}
          <span className="flex-1 truncate">{type === 'emoji' ? `:${x.d.name}:` : x.d.name}</span>
          {(rank(s, S.me) >= 1 || x.author === S.me) && <Button size="icon-sm" variant="ghost" aria-label={'Delete ' + x.d.name} onClick={() => put(s, type, x.d, x.id, true)}><Trash2 /></Button>}
        </div>
      ))}
    </>
  );
}

function Roles({ s }: { s: string }) {
  const [name, setName] = useState(''), [color, setColor] = useState('#60a5fa');
  const manage = rank(s, S.me) >= 2, owner = rank(s, S.me) === 3;
  const add = (e: FormEvent) => { e.preventDefault(); if (!name.trim()) return; put(s, 'crole', { name: name.trim(), color, hoist: true, t: Date.now() }, 'r.' + vault.uid(6)); setName(''); };
  return (
    <>
      <p className="text-sm text-muted-foreground">Roles give names a colour and group people in the member list. Admin and moderator powers are set from a member’s menu.</p>
      {manage && <form className="flex gap-2" onSubmit={add}><Input id="role-name" placeholder="Role name" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /><Input type="color" aria-label="Role colour" className="w-16" value={color} onChange={(e) => setColor(e.target.value)} /><Button type="submit" id="role-add">Create role</Button></form>}
      {customRoles(s).map((r) => (
        <div key={r.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex items-center justify-between"><b style={{ color: hexColor(r.d.color) }}>{r.d.name}</b>{manage && <Button size="icon-sm" variant="ghost" aria-label="Delete role" onClick={() => put(s, 'crole', r.d, r.id, true)}><Trash2 /></Button>}</div>
          {manage && <Row label="Show separately in the member list" checked={!!r.d.hoist} onChange={(v) => put(s, 'crole', { ...r.d, hoist: v }, r.id)} />}
          <div className="flex flex-wrap gap-1">
            {members(s).map((u) => {
              const tags = get(s, 'role', 'role.' + u)?.d.tags || [], has = tags.includes(r.id);
              return <Button key={u} size="xs" data-assign={person(u, s).name} variant={has ? 'default' : 'outline'} disabled={!owner} onClick={() => setRole(s, u, { tags: has ? tags.filter((t) => t !== r.id) : [...tags, r.id] })}>{person(u, s).name}</Button>;
            })}
          </div>
          {!owner && <p className="text-xs text-muted-foreground">Only the owner can hand out roles.</p>}
        </div>
      ))}
    </>
  );
}

function Safety({ s }: { s: string }) {
  const c = cfg(s), owner = rank(s, S.me) === 3, perms = c.perms || {};
  const [rules, setRules] = useState(c.rules || ''), [words, setWords] = useState((c.words || []).join(', ')), [mentions, setMentions] = useState(String(c.maxMentions || 0));
  const perm = (k: Permission, initial: boolean) => ({ id: 'perm-' + k, checked: perms[k] ?? initial, onChange: (v: boolean) => owner && saveServer(s, { perms: { ...cfg(s).perms, [k]: v } }) });
  return (
    <>
      {!owner && <p className="text-sm text-muted-foreground">Only the owner can change these.</p>}
      <Label>What members can do</Label>
      <Row label="Send files and pictures" {...perm('files', true)} />
      <Row label="Use the soundboard" {...perm('sounds', true)} />
      <Row label="Add emoji, stickers and sounds" {...perm('expressions', false)} />
      <Row label="Create events" {...perm('events', false)} />
      <Field label="Server rules (members must accept before chatting)"><Textarea id="srv-rules" disabled={!owner} rows={4} maxLength={1000} value={rules} onChange={(e) => setRules(e.target.value)} /></Field>
      <Field label="AutoMod: hide messages containing these words (comma separated)"><Input id="srv-words" disabled={!owner} value={words} onChange={(e) => setWords(e.target.value)} /></Field>
      <Field label="AutoMod: most @mentions per message (0 for no limit)"><Input id="srv-mentions" type="number" min="0" max="50" disabled={!owner} value={mentions} onChange={(e) => setMentions(e.target.value)} /></Field>
      {owner && <Button id="safety-save" onClick={() => saveServer(s, { rules: rules.trim(), words: words.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 100), maxMentions: +mentions || 0 }).then(() => toast('Saved'))}>Save rules</Button>}
    </>
  );
}

const joinedText = (at: number | undefined) => (at ? 'Joined ' + new Date(at).toLocaleDateString() : '');
function People({ s }: { s: string }) {
  const [q, setQ] = useState('');
  return (
    <>
      <Input placeholder="Search members" value={q} onChange={(e) => setQ(e.target.value)} />
      {members(s).filter((u) => person(u, s).name.toLowerCase().includes(q.toLowerCase())).map((u) => (
        <div key={u} className="flex items-center gap-3 border-t py-2 text-sm">
          <Person user={u} s={s} />
          <div className="min-w-0 flex-1"><div className="truncate">{person(u, s).name}</div><div className="text-xs text-muted-foreground">{joinedText(person(u, s).joined)}</div></div>
          <span className="text-xs text-muted-foreground">{['Member', 'Moderator', 'Admin', 'Owner'][rank(s, u)]}{rolesOf(s, u).map((r) => ', ' + r.d.name)}</span>
        </div>
      ))}
    </>
  );
}

function Bans({ s }: { s: string }) {
  const bans = list(s, 'ban');
  return (
    <>
      {!bans.length && <p className="text-sm text-muted-foreground">Nobody is banned.</p>}
      {bans.map((b) => <div key={b.id} className="flex items-center justify-between rounded-lg border p-2 text-sm">{person(b.d.user, s).name}{rank(s, S.me) >= 2 && <Button size="sm" variant="secondary" onClick={() => put(s, 'ban', b.d, b.id, true)}>Unban</Button>}</div>)}
    </>
  );
}

const NOUN = { server: 'server settings', channel: 'channel', role: 'member role', ban: 'ban', crole: 'role', emoji: 'emoji', sticker: 'sticker', sound: 'sound', event: 'event' } as const;
function Audit({ s }: { s: string }) {
  const entries = (Object.keys(NOUN) as (keyof typeof NOUN)[]).flatMap((t) => list(s, t).map((r) => ({ r, noun: NOUN[t] }))).sort((a, b) => b.r.u - a.r.u).slice(0, 60);
  const subject = (d: object) => ('name' in d && typeof d.name === 'string' ? d.name : 'user' in d && typeof d.user === 'string' ? person(d.user, s).name : '');
  return (
    <>
      <p className="text-sm text-muted-foreground">The latest change to each thing that still exists.</p>
      {entries.map(({ r, noun }) => <div key={r.id} className="rounded-lg border p-2 text-sm"><b>{person(r.by, s).name}</b> set {noun} {subject(r.d)}<div className="text-xs text-muted-foreground">{new Date(r.u).toLocaleString()}</div></div>)}
    </>
  );
}

const SECTIONS: readonly [string, string, LucideIcon, ComponentType<{ s: string }>][] = [['overview', 'Overview', LayoutDashboard, Overview], ['emoji', 'Emoji', Smile, (p) => <Media {...p} type="emoji" />], ['sticker', 'Stickers', Sticker, (p) => <Media {...p} type="sticker" />], ['sound', 'Soundboard', Volume2, (p) => <Media {...p} type="sound" />], ['roles', 'Roles', Tags, Roles], ['members', 'Members', Users, People], ['safety', 'Permissions & AutoMod', ShieldCheck, Safety], ['audit', 'Audit log', History, Audit], ['bans', 'Bans', Ban, Bans]];
const ITEMS = SECTIONS.map(([key, label, icon]) => [key, label, icon] as const);
export default function ServerSettings({ s, initial = 'overview', onClose }: { s: string; initial?: string; onClose: () => void }) {
  const [id, setId] = useState(initial);
  const [, title = '', , Section = Overview] = SECTIONS.find((x) => x[0] === id) ?? [];
  if (!serverOf(s)) return null;
  return <SettingsDialog items={ITEMS} id={id} onSelect={setId} attr="data-server-section" title={title} onClose={onClose}><Section key={id} s={s} /></SettingsDialog>;
}
