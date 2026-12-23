import { useEffect, useRef } from 'react';
import { Mic, MicOff, Camera, CameraOff, MonitorUp, PhoneOff, Hand, Headphones, HeadphoneOff, Maximize } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { S, person, voiceMembers, joinVoice, leaveVoice, toggleVoice, toggleCamera, toggleScreen } from '@/lib/engine';
import Person from '@/views/Person';
import { Soundboard } from '@/views/Extras';

function Video({ stream, mirror }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current.srcObject !== stream) ref.current.srcObject = stream; ref.current.play().catch(() => {}); });
  return <video ref={ref} muted autoPlay playsInline className={cn('absolute inset-0 size-full object-contain', mirror && '-scale-x-100')} />;
}
function Tile({ user, s, stream, screen, state }) {
  const ref = useRef(null);
  return (
    <Card ref={ref} data-tile className="relative min-h-40 items-center justify-center overflow-hidden bg-black/40 py-0">
      {stream ? <Video stream={stream} mirror={user === S.me && !screen} /> : <Person user={user} s={s} className="!size-20" />}
      <Badge variant="secondary" className="absolute bottom-2 left-2 gap-1">{person(user, s).name}{screen ? '’s screen' : <>{!state.mic && <MicOff />}{state.deaf && <HeadphoneOff />}{state.hand && ' ✋'}</>}</Badge>
      {stream && <Button variant="ghost" size="icon-xs" aria-label="Full screen" className="absolute right-2 top-2" onClick={() => ref.current.requestFullscreen?.()}><Maximize /></Button>}
    </Card>
  );
}
export function VoiceControls() {
  const v = S.voice;
  const Toggle = ({ id, label, on, off, icon: Icon, offIcon: Off = Icon, onClick }) => <Button id={id} size="icon" variant={off ? 'destructive' : on ? 'default' : 'secondary'} aria-label={label} title={label} onClick={onClick}>{off ? <Off /> : <Icon />}</Button>;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Toggle id="v-mic" label="Mute" icon={Mic} offIcon={MicOff} off={!v.mic || v.deaf} onClick={() => toggleVoice('mic')} />
      <Toggle id="v-deaf" label="Deafen" icon={Headphones} offIcon={HeadphoneOff} off={v.deaf} onClick={() => toggleVoice('deaf')} />
      <Toggle id="v-cam" label="Camera" icon={v.camStream ? Camera : CameraOff} on={!!v.camStream} onClick={toggleCamera} />
      <Toggle id="v-screen" label="Share screen" icon={MonitorUp} on={!!v.screenStream} onClick={toggleScreen} />
      <Toggle id="v-hand" label="Raise hand" icon={Hand} on={v.hand} onClick={() => toggleVoice('hand')} />
      <Soundboard />
      <Button id="v-leave" variant="destructive" onClick={leaveVoice}><PhoneOff />Leave</Button>
    </div>
  );
}
export default function Voice({ s, c }) {
  const people = voiceMembers(s, c), inside = S.voice?.s === s && S.voice.c === c;
  return (
    <div className="flex h-full flex-col">
      <div id="stage" className="grid min-h-0 flex-1 auto-rows-fr grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3 overflow-auto p-3">
        {people.map((p) => {
          const mine = p.user === S.me;
          const cam = p.cam ? (mine ? S.voice.camStream : p.streams?.cam) : null, screen = p.screen ? (mine ? S.voice.screenStream : p.streams?.screen) : null;
          return [<Tile key={p.user} user={p.user} s={s} state={p} stream={cam} />, screen && <Tile key={p.user + 's'} user={p.user} s={s} state={p} stream={screen} screen />];
        })}
        {!people.length && <p className="m-auto text-muted-foreground">No one is here yet.</p>}
      </div>
      <div className="border-t p-3">{inside ? <VoiceControls /> : <div className="flex justify-center"><Button id="v-join" onClick={() => joinVoice(s, c)}>Join voice</Button></div>}</div>
    </div>
  );
}
