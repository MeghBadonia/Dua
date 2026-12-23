/* Built-in soundboard sounds, synthesised in the browser so there are no audio files to ship. */
let ctx: AudioContext;
const tone = (at: number, from: number, to: number, len: number, type: OscillatorType, vol: number) => {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
};
const noise = (at: number, len: number, vol: number) => {
  const src = ctx.createBufferSource(), g = ctx.createGain(), buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  src.buffer = buf; g.gain.value = vol; src.connect(g).connect(ctx.destination); src.start(ctx.currentTime + at);
};
export const BUILTIN: Record<string, { name: string; emoji: string; play: (volume: number) => void }> = {
  'b.horn': { name: 'Air horn', emoji: '📣', play: (v) => [0, 0.18, 0.36].forEach((t, i) => [440, 554, 660].forEach((f) => tone(t, f, f, i === 2 ? 0.6 : 0.14, 'sawtooth', v / 4))) },
  'b.quack': { name: 'Quack', emoji: '🦆', play: (v) => [0, 0.22].forEach((t) => tone(t, 700, 220, 0.16, 'sawtooth', v / 2)) },
  'b.ding': { name: 'Ding', emoji: '🔔', play: (v) => { tone(0, 1320, 1318, 0.9, 'sine', v); tone(0, 1980, 1975, 0.5, 'sine', v / 3); } },
  'b.drum': { name: 'Ba dum tss', emoji: '🥁', play: (v) => { tone(0, 160, 60, 0.15, 'sine', v); tone(0.2, 130, 50, 0.15, 'sine', v); noise(0.42, 0.7, v / 2); } },
  'b.sad': { name: 'Sad trombone', emoji: '🎺', play: (v) => [311, 294, 277, 262].forEach((f, i) => tone(i * 0.35, f, i === 3 ? 200 : f, i === 3 ? 0.9 : 0.32, 'sawtooth', v / 3)) },
  'b.clap': { name: 'Applause', emoji: '👏', play: (v) => { for (let i = 0; i < 24; i++) noise(i * 0.05 + Math.random() * 0.03, 0.09, v / 2); } },
};
export function playBuiltin(id: string, volume: number) { ctx ||= new AudioContext(); ctx.resume(); BUILTIN[id]?.play(Math.max(0.001, volume * 0.5)); }
