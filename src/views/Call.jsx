import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Phone, PhoneOff, Mic, MicOff, Camera, CameraOff, MonitorUp, Hand, Aperture, Circle, Captions, PictureInPicture2, Maximize, MessageSquare, SlidersHorizontal, Signal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { S, nameOf } from '@/lib/store';
import * as net from '@/lib/net';
import * as media from '@/lib/media';
import Chat from '@/views/Chat';

// partner audio plays from App, so every tile is muted
function Tile({ stream, label, mirror, filter, hidden }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current.srcObject !== stream) ref.current.srcObject = stream; ref.current.play().catch(() => {}); });
  return (
    <div className="relative min-h-0 overflow-hidden rounded-xl bg-black text-white">
      <video ref={ref} autoPlay playsInline muted className={cn('size-full object-contain', mirror && '-scale-x-100')} style={{ filter: filter || undefined, opacity: hidden ? 0 : 1 }} />
      <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 text-sm">{label}</span>
    </div>
  );
}
function Devices({ open, onOpenChange }) {
  const [list, setList] = useState([]), [d, setD] = useState({ noise: true });
  useEffect(() => { if (open) navigator.mediaDevices.enumerateDevices().then(setList); }, [open]);
  const options = (kind) => list.filter((x) => x.kind === kind).map((x, i) => <option key={x.deviceId || i} value={x.deviceId}>{x.label || `${kind} ${i + 1}`}</option>);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Devices">
      <Select className="w-full" onChange={(e) => setD({ ...d, cam: e.target.value })}>{options('videoinput')}</Select>
      <Select className="w-full" onChange={(e) => setD({ ...d, mic: e.target.value })}>{options('audioinput')}</Select>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={d.noise} onChange={(e) => setD({ ...d, noise: e.target.checked })} />Noise suppression</label>
      <Button onClick={() => { media.setDevices(d); onOpenChange(false); }}>Apply</Button>
    </Dialog>
  );
}
export default function Call() {
  const [side, setSide] = useState(false), [dev, setDev] = useState(false), root = useRef(null);
  const { call } = media, t = S.theirCall;
  const Tool = ({ id, label, icon: Icon, on, onClick }) => <Button id={id} size="icon" variant={on ? 'default' : 'secondary'} title={label} aria-label={label} onClick={onClick}><Icon /></Button>;
  const pip = () => {
    const v = [...document.querySelectorAll('[data-stage] video')].at(-1);
    v?.requestPictureInPicture ? v.requestPictureInPicture().catch(() => toast('Nothing to pop out yet')) : toast('Not supported here');
  };
  return (
    <div ref={root} className="flex h-full flex-col bg-background">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div data-stage className="grid min-h-0 flex-1 auto-rows-fr grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-2 p-2">
          {call.on && <Tile mirror stream={media.streams.cam} filter={call.filter} label={`You${call.mic ? '' : ' 🔇'}${call.hand ? ' ✋' : ''}`} />}
          {call.on && call.screen && <Tile stream={media.streams.screen} label="Your screen" />}
          {call.on && t.on && <Tile stream={net.remoteCam} filter={t.filter} hidden={!t.cam} label={`${nameOf(S.partner)}${t.mic ? '' : ' 🔇'}${t.cam ? '' : ' (camera off)'}${t.hand ? ' ✋' : ''}`} />}
          {call.on && t.on && t.screen && <Tile stream={net.remoteScreen} label={`${nameOf(S.partner)}’s screen`} />}
          {!call.on && <div className="m-auto text-center text-muted-foreground">{t.on ? `${nameOf(S.partner)} is in the call` : 'Ready when you are 💞'}</div>}
        </div>
        {side && <div className="h-2/5 min-h-0 border-t md:h-auto md:w-96 md:border-l md:border-t-0"><Chat compact /></div>}
      </div>
      <div className="min-h-6 px-2 text-center">{S.caption}</div>
      <div className="flex flex-wrap justify-center gap-1.5 border-t p-2">
        <Button id="c-join" variant={call.on ? 'destructive' : 'default'} onClick={() => (call.on ? media.leave() : media.join())}>{call.on ? <><PhoneOff />Leave</> : <><Phone />{t.on ? 'Join them' : 'Join call'}</>}</Button>
        <Tool id="c-mic" label="Microphone" icon={call.mic ? Mic : MicOff} on={!call.mic} onClick={() => media.toggle('mic')} />
        <Tool id="c-cam" label="Camera" icon={call.cam ? Camera : CameraOff} on={!call.cam} onClick={() => media.toggle('cam')} />
        <Tool label="Share screen" icon={MonitorUp} on={call.screen} onClick={media.share} />
        <Tool id="c-hand" label="Raise hand" icon={Hand} on={call.hand} onClick={() => media.toggle('hand')} />
        {['❤️', '😂', '🎉'].map((e) => <Button key={e} size="icon" variant="secondary" onClick={() => { media.floatEmoji(e, 4); net.send({ t: 'float', e }); }}>{e}</Button>)}
        <Select value={call.filter} onChange={(e) => media.setFilter(e.target.value)}>
          <option value="">No filter</option><option value="blur(6px)">Blur all</option><option value="sepia(.7)">Vintage</option><option value="grayscale(1)">B&amp;W</option><option value="saturate(1.6) brightness(1.08)">Glow</option><option value="hue-rotate(320deg) saturate(1.4)">Rosy</option>
        </Select>
        <Tool id="c-snap" label="Photo booth" icon={Aperture} onClick={() => media.booth(false)} />
        <Tool id="c-rec" label="Record" icon={Circle} on={media.recording} onClick={media.toggleRecord} />
        <Tool label="Captions" icon={Captions} on={media.captioning} onClick={media.toggleCaptions} />
        <Tool label="Picture in picture" icon={PictureInPicture2} onClick={pip} />
        <Tool label="Full screen" icon={Maximize} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current.requestFullscreen?.())} />
        <Tool label="Chat" icon={MessageSquare} on={side} onClick={() => setSide(!side)} />
        <Tool label="Devices" icon={SlidersHorizontal} onClick={() => setDev(true)} />
        <Tool label="Connection stats" icon={Signal} onClick={async () => toast(await media.callInfo())} />
      </div>
      <Devices open={dev} onOpenChange={setDev} />
    </div>
  );
}
