/* Calls, sounds, files and incoming events. */
import { toast } from 'sonner';
import * as vault from './vault';
import * as net from './net';
import { S, set, bump, put, nameOf, today } from './store';

export const call = { on: false, mic: true, cam: true, screen: false, hand: false, filter: '' };
export const streams = { cam: null, screen: null };
export let recording = false, captioning = false;
let recorder, recog, devices = {}, joining = false, started = 0, actx, typingT, capT;

export function floatEmoji(e, n = 1) {
  for (let i = 0; i < n; i++) setTimeout(() => {
    const s = document.createElement('span');
    s.className = 'float-up'; s.textContent = e; s.style.left = `${10 + Math.random() * 80}vw`;
    document.body.append(s); setTimeout(() => s.remove(), 3100);
  }, i * 90);
}
function beep(notes, type = 'sine') {
  actx ||= new AudioContext(); actx.resume();
  notes.forEach((f, i) => {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.13;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.26);
  });
}
export const SOUNDS = { '🎉 Yay': [[523, 659, 784, 1047], 'triangle'], '💋 Smooch': [[900, 1400], 'sine'], '😢 Sad': [[392, 370, 349, 262], 'sawtooth'], '🥁 Ta-da': [[200, 200, 600], 'square'], '🔔 Ding': [[1318, 1760], 'sine'] };
export const sound = (n, remote) => { if (SOUNDS[n]) { beep(...SOUNDS[n]); if (!remote) net.send({ t: 'sound', n }); } };
export const FEELS = { '💗': 'misses you', '🤗': 'sent a hug', '😘': 'sent a kiss', '👉': 'poked you', '🌹': 'gave you a rose', '🌙': 'says good night', '☀️': 'says good morning' };
export function sendFeel(e) {
  if (!net.ready()) return toast.error('Not connected yet');
  net.send({ t: 'feel', e }); floatEmoji(e, 8); toast('Sent ' + e);
}
const alertUser = (text) => { toast(text); if (document.hidden && window.Notification?.permission === 'granted') { try { new Notification('Duo', { body: text }); } catch { /* unsupported */ } } };

export const safeMime = (m) => (/^(image\/(png|jpe?g|gif|webp|avif)|video\/|audio\/)/.test(m || '') ? m : 'application/octet-stream');
const urls = new Map();
export async function fileURL(id) {
  if (!urls.has(id)) {
    const f = await vault.getFile(id);
    if (!f) return null;
    if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([f.blob], { type: safeMime(f.mime) })));
  }
  return urls.get(id);
}
export const clearFiles = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
export async function sendBlob(blob, name, ch) {
  if (blob.size > 100 * 1024 * 1024) return toast.error('Files up to 100 MB only');
  const f = { id: vault.uid(), name: name.slice(0, 120), mime: blob.type || 'application/octet-stream' };
  try { await vault.putFile({ ...f, blob }); } catch { return toast.error('Not enough storage for that file'); }
  put('msg', { ch, t: Date.now(), file: f }); net.sendFile(f.id);
}
export function download(blob, name) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

const sendState = () => net.send({ t: 'call', ...call });
const update = () => { sendState(); bump(); };
async function getMedia() {
  const audio = { echoCancellation: true, noiseSuppression: devices.noise !== false, deviceId: devices.mic ? { ideal: devices.mic } : undefined };
  const video = { width: { ideal: 1280 }, height: { ideal: 720 }, deviceId: devices.cam ? { ideal: devices.cam } : undefined };
  try { return await navigator.mediaDevices.getUserMedia({ audio, video }); }
  catch { toast('Camera unavailable, using microphone only'); call.cam = false; return navigator.mediaDevices.getUserMedia({ audio }); }
}
function useStream(s) {
  streams.cam = s;
  const [a] = s.getAudioTracks(), [v] = s.getVideoTracks();
  if (a) a.enabled = call.mic;
  if (v) v.enabled = call.cam;
  net.setTrack(0, a || null); net.setTrack(1, v || null);
}
export async function join() {
  if (call.on || joining) return;
  joining = true; set({ ring: false });
  try { useStream(await getMedia()); call.on = true; started = Date.now(); update(); }
  catch { toast.error('Allow camera or microphone to join'); }
  joining = false;
}
export function leave() {
  recorder?.stop(); stopShare(); stopCaptions();
  streams.cam?.getTracks().forEach((t) => t.stop()); streams.cam = null;
  net.setTrack(0, null); net.setTrack(1, null);
  Object.assign(call, { on: false, hand: false, mic: true, cam: true });
  update();
}
export function toggle(k) {
  if (k === 'hand') call.hand = !call.hand;
  else if (!call.on) return toast('Join the call first');
  else if (k === 'mic') { call.mic = !call.mic; streams.cam.getAudioTracks().forEach((t) => (t.enabled = call.mic)); }
  else if (k === 'cam') {
    if (!streams.cam.getVideoTracks().length) return toast('No camera found');
    call.cam = !call.cam; streams.cam.getVideoTracks().forEach((t) => (t.enabled = call.cam));
  }
  update();
}
export const setFilter = (f) => { call.filter = f; update(); };
export async function setDevices(d) {
  devices = d;
  if (call.on) { streams.cam.getTracks().forEach((t) => t.stop()); useStream(await getMedia()); bump(); }
}
function stopShare() {
  if (!streams.screen) return;
  streams.screen.getTracks().forEach((t) => t.stop()); streams.screen = null;
  net.setTrack(2, null); net.setTrack(3, null); call.screen = false; update();
}
export async function share() {
  if (call.screen) return stopShare();
  if (!call.on) return toast('Join the call first');
  try {
    streams.screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    const [v] = streams.screen.getVideoTracks(), [a] = streams.screen.getAudioTracks();
    v.onended = stopShare; net.setTrack(2, v); net.setTrack(3, a || null); call.screen = true; update();
  } catch { toast('Screen sharing was cancelled or is not supported here'); }
}
export const callInfo = async () => (call.on ? `${Math.floor((Date.now() - started) / 60000)} min in call · ` : '') + (await net.stats());

const videos = () => [...document.querySelectorAll('[data-stage] video')].filter((v) => v.videoWidth);
function compose(canvas) {
  const g = canvas.getContext('2d'), list = videos(), w = canvas.width / Math.max(1, list.length);
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  list.forEach((v, i) => {
    const k = Math.min(w / v.videoWidth, canvas.height / v.videoHeight), vw = v.videoWidth * k, vh = v.videoHeight * k;
    g.filter = v.style.filter || 'none';
    if (v.style.opacity !== '0') g.drawImage(v, i * w + (w - vw) / 2, (canvas.height - vh) / 2, vw, vh);
  });
  g.filter = 'none';
  return list.length;
}
const canvas = () => Object.assign(document.createElement('canvas'), { width: 1280, height: 480 });
export async function booth(remote) {
  if (!call.on) return remote || toast('Join the call first');
  if (!remote) net.send({ t: 'booth' });
  for (const n of ['3', '2', '1', '📸']) { toast(n, { duration: 700 }); await new Promise((r) => setTimeout(r, 800)); }
  if (remote) return;
  const c = canvas();
  if (compose(c)) c.toBlob((b) => sendBlob(b, `booth-${today()}.png`, 'ch-memories'), 'image/png');
}
export function toggleRecord() {
  if (recorder) return recorder.stop();
  if (!call.on) return toast('Join the call first');
  const c = canvas(), ac = new AudioContext(), dest = ac.createMediaStreamDestination(), parts = [];
  for (const s of [streams.cam, net.remoteCam]) if (s?.getAudioTracks().length) ac.createMediaStreamSource(s).connect(dest);
  compose(c);
  const t = setInterval(() => compose(c), 66);
  recorder = new MediaRecorder(new MediaStream([...c.captureStream(15).getVideoTracks(), ...dest.stream.getAudioTracks()]));
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.onstop = () => { clearInterval(t); ac.close(); download(new Blob(parts, { type: 'video/webm' }), `call-${today()}.webm`); recorder = null; recording = false; net.send({ t: 'rec-state', on: false }); bump(); };
  recorder.start(1000); recording = true; net.send({ t: 'rec-state', on: true }); bump();
}
function stopCaptions() { const r = recog; recog = null; captioning = false; r?.stop(); bump(); }
const caption = (text) => { set({ caption: text }); clearTimeout(capT); capT = setTimeout(() => set({ caption: '' }), 4000); };
export function toggleCaptions() {
  if (recog) return stopCaptions();
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Captions are not supported in this browser');
  if (!confirm('Captions use your browser’s speech service, which may send your voice to its maker. That is less private. Turn on?')) return;
  const r = (recog = new SR()); r.continuous = true; r.interimResults = true; captioning = true;
  r.onresult = (e) => { const text = e.results[e.results.length - 1][0].transcript; if (call.mic) { net.send({ t: 'cap', text }); caption('You: ' + text); } };
  r.onend = () => { if (recog === r) r.start(); };
  r.onerror = (e) => { if (e.error !== 'no-speech') { stopCaptions(); toast('Captions stopped: ' + e.error); } };
  r.start(); bump();
}

export const watch = { handler: null };
net.events.up = () => { sendState(); toast.success(`Connected to ${nameOf(S.partner)} 💞`); };
net.events.record = (r) => { if (r.type === 'msg' && r.by !== S.me && Date.now() - r.d.t < 60000) alertUser(`${nameOf(r.by)}: ${(r.d.text || r.d.file?.name || '').slice(0, 60)}`); };
net.events.message = (m) => {
  const who = nameOf(S.partner);
  if (m.t === 'call') {
    const was = S.theirCall.on;
    set({ theirCall: m, ring: m.on ? (!was && !call.on) || S.ring : false });
    if (m.on && !was && !call.on) { beep([784, 988, 784, 988]); alertUser(`${who} is calling`); }
  } else if (m.t === 'typing') { set({ typing: true }); clearTimeout(typingT); typingT = setTimeout(() => set({ typing: false }), 2000); }
  else if (m.t === 'feel' && FEELS[m.e]) { floatEmoji(m.e, 18); beep([660, 880]); navigator.vibrate?.([120, 60, 120]); alertUser(`${who} ${FEELS[m.e]} ${m.e}`); }
  else if (m.t === 'float') floatEmoji(String(m.e).slice(0, 4), 4);
  else if (m.t === 'sound') sound(m.n, true);
  else if (m.t === 'cap') caption(`${who}: ${m.text}`);
  else if (m.t === 'booth') booth(true);
  else if (m.t === 'rec-state') toast(`${who} ${m.on ? 'started' : 'stopped'} recording the call`);
  else if (m.t === 'td') toast(String(m.text), { duration: 8000 });
  else if (m.t === 'declined') toast(`${who} can’t pick up right now`);
  else if (m.t === 'watch') watch.handler ? watch.handler(m) : toast(`${who} is watching. Open the same file in Play.`);
};
