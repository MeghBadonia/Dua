/* The focus timer and its background sounds. They live outside the page, so they keep going while you use other tools. */
import { toast } from 'sonner';
import { blip, bump, ME, putItem } from './engine';
import { dayKey } from './days';

export type Sound = 'rain' | 'waves' | 'hum';
export const timer = { min: 25, left: 25 * 60, ends: 0, rest: false, sound: null as Sound | null, volume: 50 };
let tick = 0;
const change = () => bump();
export const secondsLeft = () => (timer.ends ? Math.max(0, Math.round((timer.ends - Date.now()) / 1000)) : timer.left);
export function setLength(min: number, rest = false) { window.clearInterval(tick); Object.assign(timer, { min, rest, left: min * 60, ends: 0 }); change(); }
export function startPause() {
  window.clearInterval(tick);
  if (timer.ends) { timer.left = secondsLeft(); timer.ends = 0; change(); return; }
  timer.ends = Date.now() + (timer.left || timer.min * 60) * 1000;
  tick = window.setInterval(() => { if (secondsLeft() > 0) change(); else finish(); }, 500);
  change();
}
function finish() {
  window.clearInterval(tick); timer.ends = 0;
  blip(660); setTimeout(() => blip(880), 250);
  if (timer.rest) { toast('Break’s over'); setLength(25); return; }
  putItem(ME, 'focus', { min: timer.min, day: dayKey() });
  toast(`${timer.min} minutes done. Take a break.`); setLength(5, true);
}

let ctx: AudioContext | null = null, gain: GainNode | null = null;
export function setSound(sound: Sound | null) {
  ctx?.close(); ctx = gain = null; timer.sound = sound; change();
  if (!sound) return;
  ctx = new AudioContext(); ctx.resume();
  gain = ctx.createGain(); gain.connect(ctx.destination);
  const size = ctx.sampleRate * 6, buf = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < size; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; d[i] = sound === 'rain' ? white * 0.25 + last * 1.5 : last * 3.5; }
    // blend the end into the start, so the loop has no click
    const fade = ctx.sampleRate / 2;
    for (let i = 0; i < fade; i++) { const k = i / fade; d[size - fade + i] = (d[size - fade + i] ?? 0) * (1 - k) + (d[i] ?? 0) * k; }
  }
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), swell = ctx.createGain();
  src.buffer = buf; src.loop = true; src.loopStart = 0.5; f.type = 'lowpass'; f.frequency.value = { rain: 5200, waves: 900, hum: 260 }[sound];
  if (sound === 'waves') { const o = ctx.createOscillator(), depth = ctx.createGain(); o.frequency.value = 0.11; depth.gain.value = 0.4; swell.gain.value = 0.55; o.connect(depth).connect(swell.gain); o.start(); }
  src.connect(f).connect(swell).connect(gain); src.start();
  setVolume(timer.volume);
}
export function setVolume(v: number) { timer.volume = v; if (gain) gain.gain.value = (v / 100) ** 2 * 1.4; change(); }
