import { useState, type ComponentType } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import Field from '@/views/Field';
import FileButton from '@/views/FileButton';
import QR from '@/views/QR';
import { sha } from '@/lib/vault';
import { pretty } from '@/lib/formula';
import { download } from './shared';

const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast('Copied'), () => toast.error('Could not copy. Select the text instead.'));
const below = (n: number) => { const max = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1); do crypto.getRandomValues(a); while ((a[0] ?? 0) >= max); return (a[0] ?? 0) % n; };

function Codes() {
  const [text, setText] = useState('');
  return <div className="space-y-4"><Field label="Link or text"><Textarea id="qr-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></Field>{text && <><QR id="qr-out" text={text} label="QR code for your text" className="w-64 max-w-full" /><Button variant="secondary" onClick={() => { const el = document.getElementById('qr-out'); if (el) download('qr-code.svg', new XMLSerializer().serializeToString(el), 'image/svg+xml'); }}>Download</Button></>}</div>;
}
function Passwords() {
  const SETS = { letters: 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', digits: '23456789', symbols: '!@#$%&*-_=+?' };
  const make = (n: number, symbols: boolean) => { const all = SETS.letters + SETS.digits + (symbols ? SETS.symbols : ''); return Array.from({ length: n }, () => all[below(all.length)]).join(''); };
  const [n, setN] = useState(20), [symbols, setSymbols] = useState(true), [out, setOut] = useState(() => make(20, true));
  const update = (len: number, sym: boolean) => { setN(len); setSymbols(sym); setOut(make(len, sym)); };
  return <div className="space-y-4"><p id="password-out" className="rounded bg-sidebar p-4 font-mono text-xl break-all">{out}</p><label className="flex items-center gap-3">Length<input type="range" min="8" max="64" value={n} className="flex-1 accent-primary" onChange={(e) => update(+e.target.value, symbols)} /><span className="w-8 tabular-nums">{n}</span></label><label className="flex items-center gap-2"><input type="checkbox" className="accent-primary" checked={symbols} onChange={(e) => update(n, e.target.checked)} />Use symbols</label><div className="flex gap-2"><Button onClick={() => copy(out)}>Copy</Button><Button variant="secondary" onClick={() => update(n, symbols)}>Make another</Button></div><p className="text-sm text-muted-foreground">Made on this device and not saved anywhere.</p></div>;
}
const UNITS: Record<string, Record<string, number>> = {
  Length: { metre: 1, kilometre: 1000, centimetre: 0.01, millimetre: 0.001, mile: 1609.344, yard: 0.9144, foot: 0.3048, inch: 0.0254 },
  Weight: { kilogram: 1, gram: 0.001, quintal: 100, tonne: 1000, pound: 0.45359237, ounce: 0.028349523125, tola: 0.0116638038 },
  Area: { 'square metre': 1, hectare: 10000, acre: 4046.8564224, 'square foot': 0.09290304, 'square kilometre': 1e6 },
  Volume: { litre: 1, millilitre: 0.001, 'US gallon': 3.785411784, 'US cup': 0.2365882365, 'imperial pint': 0.56826125 },
  Speed: { 'metre per second': 1, 'kilometre per hour': 1 / 3.6, 'mile per hour': 0.44704, knot: 1852 / 3600 },
  Data: { megabyte: 1, kilobyte: 0.001, gigabyte: 1000, terabyte: 1e6, mebibyte: 1.048576, gibibyte: 1073.741824 },
  Temperature: { Celsius: 0, Fahrenheit: 0, Kelvin: 0 },
};
function Units() {
  const [kind, setKind] = useState('Length'), units = Object.keys(UNITS[kind] ?? {}), [from, setFrom] = useState('kilometre'), [to, setTo] = useState('mile'), [v, setV] = useState('1');
  const warm = (x: number) => { const c = from === 'Celsius' ? x : from === 'Kelvin' ? x - 273.15 : ((x - 32) * 5) / 9; return to === 'Celsius' ? c : to === 'Kelvin' ? c + 273.15 : (c * 9) / 5 + 32; };
  const n = kind === 'Temperature' ? warm(+v) : (+v * (UNITS[kind]?.[from] ?? 1)) / (UNITS[kind]?.[to] ?? 1);
  const pick = (value: string, set: (v: string) => void) => <NativeSelect className="w-full" value={value} onChange={(e) => set(e.target.value)}>{units.map((u) => <NativeSelectOption key={u} value={u}>{u}</NativeSelectOption>)}</NativeSelect>;
  return <div className="space-y-4"><Field label="Measure"><NativeSelect className="w-full" value={kind} onChange={(e) => { const [a = '', b = ''] = Object.keys(UNITS[e.target.value] ?? {}); setKind(e.target.value); setFrom(a); setTo(b); }}>{Object.keys(UNITS).map((k) => <NativeSelectOption key={k} value={k}>{k}</NativeSelectOption>)}</NativeSelect></Field><div className="grid gap-3 sm:grid-cols-3"><Field label="Amount"><Input id="unit-in" type="number" value={v} onChange={(e) => setV(e.target.value)} /></Field><Field label="From">{pick(from, setFrom)}</Field><Field label="To">{pick(to, setTo)}</Field></div><p id="unit-out" className="font-display text-3xl font-bold">{pretty(Number(n.toPrecision(8)))} <span className="text-lg font-normal text-muted-foreground">{to}</span></p></div>;
}
function Pictures() {
  const [f, setF] = useState({ max: 1600, type: 'image/webp', quality: 80 }), [done, setDone] = useState('');
  const run = async (file: File) => {
    try {
      const img = await createImageBitmap(file), k = Math.min(1, f.max / Math.max(img.width, img.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) }), ctx = c.getContext('2d');
      if (!ctx) return;
      if (f.type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, f.type, f.quality / 100));
      if (!blob) throw new Error();
      // some browsers can't make every format and quietly give a PNG instead
      download(`${file.name.replace(/\.[^.]+$/, '')}.${blob.type.split('/')[1]?.replace('jpeg', 'jpg')}`, blob, blob.type);
      setDone(`${Math.round(file.size / 1000)} KB is now ${Math.round(blob.size / 1000)} KB, at ${c.width} by ${c.height}.`);
    } catch { toast.error('Could not read that picture'); }
  };
  return <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-3"><Field label="Longest side, pixels"><Input type="number" min="16" max="8000" value={f.max} onChange={(e) => setF({ ...f, max: Math.max(16, Math.min(8000, +e.target.value || 16)) })} /></Field><Field label="Format"><NativeSelect className="w-full" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><NativeSelectOption value="image/webp">WebP</NativeSelectOption><NativeSelectOption value="image/jpeg">JPEG</NativeSelectOption><NativeSelectOption value="image/png">PNG</NativeSelectOption></NativeSelect></Field><Field label={`Quality ${f.quality}%`}><input type="range" min="10" max="100" className="w-full accent-primary" value={f.quality} onChange={(e) => setF({ ...f, quality: +e.target.value })} /></Field></div><FileButton id="shrink" accept="image/*" onChange={run}>Choose a picture</FileButton><p className="text-sm text-muted-foreground">{done || 'Makes a smaller copy and removes hidden details such as location. The picture never leaves this device.'}</p></div>;
}
function Text() {
  const [text, setText] = useState('');
  const act = (label: string, run: () => string | Promise<string>) => <Button key={label} size="sm" variant="secondary" disabled={!text} onClick={async () => { try { setText(await run()); } catch { toast.error(`That text can’t be used with “${label}”`); } }}>{label}</Button>;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return <div className="space-y-3"><Textarea id="text-in" aria-label="Text" rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste some text" /><p className="text-sm text-muted-foreground">{words} words, {[...text].length} characters, about {Math.max(1, Math.round(words / 220))} min to read</p><div className="flex flex-wrap gap-1.5">{act('Capitals', () => text.toUpperCase())}{act('Small letters', () => text.toLowerCase())}{act('Sort lines', () => text.split('\n').sort((a, b) => a.localeCompare(b)).join('\n'))}{act('Remove repeated lines', () => [...new Set(text.split('\n'))].join('\n'))}{act('Tidy JSON', () => JSON.stringify(JSON.parse(text), null, 2))}{act('To Base64', () => btoa(String.fromCharCode(...new TextEncoder().encode(text))))}{act('From Base64', () => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0))))}{act('SHA-256', () => sha(text))}<Button size="sm" disabled={!text} onClick={() => copy(text)}>Copy</Button></div></div>;
}
function Chance() {
  const [names, setNames] = useState(''), [out, setOut] = useState('');
  const list = names.split('\n').map((x) => x.trim()).filter(Boolean);
  const shuffle = () => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = below(i + 1); [a[i], a[j]] = [a[j] ?? '', a[i] ?? '']; } return a; };
  return <div className="space-y-4"><div aria-live="polite" className="min-h-16 font-display text-3xl font-bold whitespace-pre-line">{out || <span className="text-xl font-normal text-muted-foreground">Let chance decide.</span>}</div><div className="flex flex-wrap gap-2"><Button onClick={() => setOut(below(2) ? 'Heads' : 'Tails')}>Flip a coin</Button><Button variant="secondary" onClick={() => setOut(String(below(6) + 1))}>Roll a die</Button><Button variant="secondary" onClick={() => setOut(String(below(20) + 1))}>Roll a D20</Button></div><Field label="Names, one on each line"><Textarea rows={5} value={names} onChange={(e) => setNames(e.target.value)} /></Field><div className="flex gap-2"><Button variant="secondary" disabled={!list.length} onClick={() => setOut(list[below(list.length)] ?? '')}>Pick one</Button><Button variant="secondary" disabled={list.length < 2} onClick={() => { const a = shuffle(), h = Math.ceil(a.length / 2); setOut(`Team 1: ${a.slice(0, h).join(', ')}\nTeam 2: ${a.slice(h).join(', ')}`); }}>Make two teams</Button></div></div>;
}
function Clocks() {
  const zones = ['Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'Australia/Sydney', 'UTC'], [shift, setShift] = useState(0), at = new Date(Date.now() + shift * 1800000);
  return <div className="space-y-4"><label className="block space-y-2"><span>{shift ? `${Math.abs(shift) / 2} hours ${shift > 0 ? 'from now' : 'ago'}` : 'Right now'}</span><input type="range" min="-48" max="48" value={shift} className="w-full accent-primary" onChange={(e) => setShift(+e.target.value)} /></label><ul className="divide-y">{zones.map((z) => <li key={z} className="flex items-baseline justify-between py-2"><span>{z === 'UTC' ? 'UTC' : z.split('/')[1]?.replace('_', ' ')}</span><span className="tabular-nums"><b className="font-display text-xl">{at.toLocaleTimeString([], { timeZone: z, hour: 'numeric', minute: '2-digit' })}</b><span className="ml-2 inline-block w-10 text-sm text-muted-foreground">{at.toLocaleDateString([], { timeZone: z, weekday: 'short' })}</span></span></li>)}</ul><p className="text-sm text-muted-foreground">Drag to find a time that suits everyone.</p></div>;
}
const TOOLS: [string, ComponentType][] = [['QR code', Codes], ['Password', Passwords], ['Units', Units], ['Shrink a picture', Pictures], ['Text', Text], ['Coin, dice, teams', Chance], ['World clock', Clocks]];
export default function Toolbox() {
  const [at, setAt] = useState(0), [name, View] = TOOLS[at] ?? ['', Codes];
  return (
    <div className="grid h-full grid-rows-[auto_1fr] overflow-auto md:grid-rows-1 md:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label="Toolbox" className="flex gap-1 overflow-x-auto p-3 md:flex-col md:border-r">{TOOLS.map(([label], i) => <Button key={label} variant={i === at ? 'secondary' : 'ghost'} aria-current={i === at} className="shrink-0 md:justify-start" onClick={() => setAt(i)}>{label}</Button>)}</nav>
      <div className="max-w-2xl space-y-5 p-4 md:p-8"><h1 className="text-2xl font-extrabold">{name}</h1><View /></div>
    </div>
  );
}
