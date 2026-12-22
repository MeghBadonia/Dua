/* Peer-to-peer link. The handshake is signed with each account's key, so only the owner of a peer code can connect. */
import { Peer } from 'peerjs';
import { toast } from 'sonner';
import * as vault from './vault';
import { S, R, set, bump, merge, all, hooks } from './store';

const MAXFILE = 100 * 1024 * 1024;
let pc = null, chan = null, tx = [], peer = null, sig = null, mode = null, timer = null, lost = null, dialled = 0, run = 0;
const local = [null, null, null, null]; // mic, camera, screen, screen audio
export const remoteCam = new MediaStream(), remoteScreen = new MediaStream();
export const events = { message: () => {}, record: () => {}, up: () => {}, down: () => {} };
export const ready = () => chan?.readyState === 'open';
export const send = (o) => { if (ready()) { try { chan.send(JSON.stringify(o)); } catch { /* closing */ } } };
hooks.send = send;
const offerer = () => S.me < S.partner;
const peerId = (code) => 'duo2-' + code;

async function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const turn = await vault.metaGet('turn');
  if (turn?.urls) list.push(turn);
  return list;
}
function closePC() {
  const old = pc; pc = null; chan = null; tx = []; clearTimeout(lost);
  old?.close();
  for (const s of [remoteCam, remoteScreen]) s.getTracks().forEach((t) => s.removeTrack(t));
  events.down();
  set({ status: 'offline', safety: '', theirCall: {}, ring: false });
}
async function newPC() {
  const servers = await iceServers();
  closePC();
  const p = (pc = new RTCPeerConnection({ iceServers: servers }));
  p.ontrack = (e) => { (p.getTransceivers().indexOf(e.transceiver) < 2 ? remoteCam : remoteScreen).addTrack(e.track); bump(); };
  p.onconnectionstatechange = () => {
    if (p !== pc) return;
    clearTimeout(lost);
    if (p.connectionState === 'failed') drop();
    else if (p.connectionState === 'disconnected') { set({ status: 'reconnecting…' }); lost = setTimeout(drop, 8000); }
    else set({ status: p.connectionState });
  };
  p.ondatachannel = (e) => (e.channel.label === 'd' ? wire(e.channel) : receiveFile(e.channel));
  return p;
}
function drop() {
  closePC(); sig?.close(); sig = null;
  if (mode === 'code') schedule(); else if (mode) toast('Connection lost. Pair again.');
}

function wire(c) {
  chan = c;
  c.onopen = async () => {
    // the channel can open a moment before setRemoteDescription() has resolved
    while (chan === c && !pc.remoteDescription) await new Promise((r) => setTimeout(r, 50));
    if (chan !== c) return;
    const prints = [pc.localDescription.sdp, pc.remoteDescription.sdp].map((s) => /a=fingerprint:\S+ (\S+)/.exec(s)?.[1]).sort();
    const h = await vault.sha(prints.join('|')), faces = ['🌹', '🌙', '⭐', '🍓', '🐼', '🦊', '🌈', '🍪', '🎈', '🐳', '🍀', '🔥', '🎵', '🐧', '🍋', '💎'];
    set({ status: 'connected', safety: [0, 1, 2, 3, 4].map((i) => faces[parseInt(h[i], 16)]).join('') });
    const items = [...R.values()].map((r) => [r.id, r.u]);
    for (let i = 0; i === 0 || i < items.length; i += 500) send({ t: 'have', items: items.slice(i, i + 500), first: i === 0, last: i + 500 >= items.length });
    events.up();
  };
  c.onclose = () => { if (chan === c) drop(); };
  let theirs = new Map(), chain = Promise.resolve();
  c.onmessage = (e) => {
    chain = chain.then(async () => {
      const m = JSON.parse(e.data);
      if (m.t === 'have') {
        if (m.first) theirs = new Map();
        for (const [id, u] of m.items) theirs.set(id, u);
        if (!m.last) return;
        for (const r of R.values()) {
          if (theirs.get(r.id) >= r.u) continue;
          while (ready() && chan.bufferedAmount > 1e6) await new Promise((ok) => setTimeout(ok, 30));
          send({ t: 'rec', rec: r });
        }
        send({ t: 'synced' });
      } else if (m.t === 'rec') { if (merge(m.rec)) events.record(m.rec); }
      else if (m.t === 'synced') {
        for (const msg of all('msg')) if (msg.d.file && !(await vault.hasFile(msg.d.file.id))) send({ t: 'want', id: msg.d.file.id });
      } else if (m.t === 'want') sendFile(m.id);
      else events.message(m);
    }).catch((err) => console.error(err));
  };
}

export async function sendFile(id) {
  const f = await vault.getFile(id);
  if (!f || !ready()) return;
  const c = pc.createDataChannel('file:' + id);
  c.binaryType = 'arraybuffer';
  c.onopen = async () => {
    c.send(JSON.stringify({ id, mime: f.mime, name: f.name, size: f.blob.size }));
    for (let o = 0; o < f.blob.size; o += 16384) {
      while (c.bufferedAmount > 1e6) await new Promise((r) => setTimeout(r, 20));
      const buf = await f.blob.slice(o, o + 16384).arrayBuffer();
      if (c.readyState !== 'open') return;
      c.send(buf);
    }
  };
}
function receiveFile(c) {
  let meta, got = 0;
  const parts = [];
  c.binaryType = 'arraybuffer';
  c.onmessage = async (e) => {
    if (!meta) meta = JSON.parse(e.data); else { parts.push(e.data); got += e.data.byteLength; }
    if (meta.size > MAXFILE || got > MAXFILE) return c.close();
    if (got < meta.size) return;
    await vault.putFile({ id: meta.id, mime: meta.mime, name: meta.name, blob: new Blob(parts, { type: meta.mime }) });
    c.close(); set({ filesRev: S.filesRev + 1 });
  };
}

export function setTrack(i, track) { local[i] = track; tx[i]?.sender.replaceTrack(track).catch(() => {}); }
const attach = () => tx.forEach((t, i) => t.sender.replaceTrack(local[i]).catch(() => {}));
const gathered = (p) => new Promise((ok) => {
  if (p.iceGatheringState === 'complete') return ok();
  const t = setTimeout(ok, 3000);
  p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
});

/* --- signed handshake --- */
const signedText = (d, from, to) => ['duo-v2', d.type, from, to, d.sdp].join('\n');
async function signed(p) {
  await gathered(p);
  const { type, sdp } = p.localDescription;
  return { type, sdp, key: vault_publicKey, sig: await vault.sign(signedText({ type, sdp }, S.me, S.partner)) };
}
let vault_publicKey = '';
async function check(m, type) {
  const ok = m && m.type === type && typeof m.sdp === 'string'
    && (await vault.codeOf(vault.unb64(m.key))) === S.partner
    && (await vault.verify(m.key, m.sig, signedText(m, S.partner, S.me)));
  if (!ok) throw new Error('Rejected a connection that could not prove your partner’s peer code');
}
async function makeOffer() {
  const p = await newPC();
  tx = ['audio', 'video', 'video', 'audio'].map((k) => p.addTransceiver(k, { direction: 'sendrecv' }));
  wire(p.createDataChannel('d')); attach();
  await p.setLocalDescription(await p.createOffer());
  return signed(p);
}
async function makeAnswer(offer) {
  await check(offer, 'offer');
  const p = await newPC();
  await p.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
  tx = p.getTransceivers(); tx.forEach((t) => (t.direction = 'sendrecv')); attach();
  await p.setLocalDescription(await p.createAnswer());
  return signed(p);
}
async function acceptAnswer(answer) {
  await check(answer, 'answer');
  await pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp });
}

/* --- by peer code: the public PeerJS service only passes the signed handshake --- */
function schedule() { clearTimeout(timer); timer = setTimeout(dial, 4000); }
function listen(conn) {
  conn.on('data', async (m) => {
    if (sig !== conn) return;
    try {
      if (m?.type === 'offer' && !offerer()) conn.send(await makeAnswer(m));
      else if (m?.type === 'answer' && offerer() && pc) await acceptAnswer(m);
    } catch (e) { toast.error(e.message); }
  });
}
function dial() {
  if (mode !== 'code' || ready() || !peer || peer.destroyed) return;
  if (peer.disconnected) { peer.reconnect(); return schedule(); }
  if (!offerer()) return;
  if (!sig || Date.now() - dialled > 12000) {
    dialled = Date.now(); sig?.close();
    const conn = (sig = peer.connect(peerId(S.partner), { reliable: true, serialization: 'json' }));
    conn.on('open', async () => { const offer = await makeOffer(); if (sig === conn) conn.send(offer); });
    listen(conn);
  }
  schedule();
}
export async function start(identity, partner) {
  stop(); const mine = ++run;
  vault_publicKey = identity.publicKey;
  set({ me: identity.code, partner, status: 'contacting pairing service…' });
  mode = 'code';
  const me = (peer = new Peer(peerId(identity.code), window.DUO_SIGNAL || {}));
  me.on('open', () => { if (mine !== run) return; set({ status: 'waiting for partner…' }); dial(); });
  me.on('connection', (conn) => {
    if (mine !== run || offerer() || conn.peer !== peerId(S.partner)) return conn.close();
    if (sig !== conn) sig?.close();
    sig = conn; listen(conn);
  });
  me.on('error', (e) => {
    if (mine !== run) return;
    if (e.type === 'peer-unavailable') return set({ status: 'waiting for partner…' });
    set({ status: e.type === 'unavailable-id' ? 'already open in another tab?' : 'pairing service: ' + e.type });
    setTimeout(() => mine === run && !ready() && start(identity, partner), 6000);
  });
  me.on('disconnected', () => setTimeout(() => mine === run && !me.destroyed && me.reconnect(), 3000));
}

/* --- copy and paste: no signalling service at all --- */
const pack = async (d) => vault.b64(await new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const unpack = async (s) => JSON.parse(await new Response(new Blob([vault.unb64(s.replace(/\s/g, ''))]).stream().pipeThrough(new DecompressionStream('deflate'))).text());
export const isOfferer = () => offerer();
export async function manualOffer() { stop(); mode = 'manual'; return pack(await makeOffer()); }
export async function manualApply(text) {
  const m = await unpack(text);
  if (m.type === 'offer' && !offerer()) { stop(); mode = 'manual'; return pack(await makeAnswer(m)); }
  if (m.type === 'answer' && offerer() && pc) { await acceptAnswer(m); return ''; }
  throw new Error('That is not the code expected here');
}
export function stop() { run++; mode = null; clearTimeout(timer); sig?.close(); sig = null; dialled = 0; peer?.destroy(); peer = null; closePC(); }
export async function stats() {
  if (!pc) return 'Not connected';
  const out = []; let bytes = 0;
  (await pc.getStats()).forEach((s) => {
    if (s.type === 'candidate-pair' && s.nominated && s.currentRoundTripTime != null) out.push(`ping ${Math.round(s.currentRoundTripTime * 1000)} ms`);
    if (s.type === 'inbound-rtp') bytes += s.bytesReceived;
  });
  return [...out, `${(bytes / 1048576).toFixed(1)} MB media received`].join(' · ');
}
