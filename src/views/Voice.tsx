import { useEffect, useRef } from 'react';
import { Mic, MicOff, Camera, CameraOff, MonitorUp, PhoneOff, Hand, Headphones, HeadphoneOff, Maximize, Clapperboard, Pause, Play, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { S, person, voiceMembers, type VoiceMember, joinVoice, leaveVoice, toggleVoice, toggleCamera, toggleScreen, playFilm, pauseFilm, film } from '@/lib/engine';
import Person from '@/views/Person';
import UserMenu from '@/views/UserMenu';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { Soundboard } from '@/views/Extras';

function Video({ stream, mirror }: { stream: MediaStream; mirror: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const el = ref.current; if (!el) return; if (el.srcObject !== stream) el.srcObject = stream; el.play().catch(() => {}); });
  return <video ref={ref} muted autoPlay playsInline className={cn('absolute inset-0 size-full object-contain', mirror && '-scale-x-100')} />;
}
function Tile({ user, s, stream, screen, state }: { user: string; s: string; stream?: MediaStream | null; screen?: boolean; state: VoiceMember }) {
  const ref = useRef<HTMLDivElement>(null);
  const full = () => ref.current?.requestFullscreen?.();
  if (S.hiddenVideo[user]) stream = null;
  return (
    <UserMenu user={user} s={s} extra={stream && <DropdownMenuItem onClick={full}><Maximize />Full screen</DropdownMenuItem>}>
    <Card ref={ref} data-tile tabIndex={0} className="relative aspect-video cursor-pointer items-center justify-center overflow-hidden bg-black/40 py-0">
      {stream ? <Video stream={stream} mirror={user === S.me && !screen} /> : <Person user={user} s={s} className="!size-20" />}
      <Badge variant="secondary" className="absolute bottom-2 left-2 gap-1">{person(user, s).name}{screen ? '’s screen' : <>{!state.mic && <MicOff />}{state.deaf && <HeadphoneOff />}{state.hand && ' ✋'}</>}</Badge>
      {stream && <Button variant="ghost" size="icon-xs" aria-label="Full screen" className="absolute right-2 top-2" onPointerDown={(e) => e.stopPropagation()} onClick={full}><Maximize /></Button>}
    </Card>
    </UserMenu>
  );
}
interface ToggleProps { id: string; label: string; on?: boolean; off?: boolean; icon: LucideIcon; offIcon?: LucideIcon; onClick: () => void }
function Toggle({ id, label, on, off, icon: Icon, offIcon: Off = Icon, onClick }: ToggleProps) {
  return <Button id={id} size="icon" variant={off ? 'destructive' : on ? 'default' : 'secondary'} aria-label={label} title={label} onClick={onClick}>{off ? <Off /> : <Icon />}</Button>;
}
function VoiceControls() {
  const v = S.voice, pick = useRef<HTMLInputElement>(null);
  if (!v) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Toggle id="v-mic" label="Mute" icon={Mic} offIcon={MicOff} off={!v.mic || v.deaf} onClick={() => toggleVoice('mic')} />
      <Toggle id="v-deaf" label="Deafen" icon={Headphones} offIcon={HeadphoneOff} off={v.deaf} onClick={() => toggleVoice('deaf')} />
      <Toggle id="v-cam" label="Camera" icon={v.camStream ? Camera : CameraOff} on={!!v.camStream} onClick={toggleCamera} />
      <Toggle id="v-screen" label="Share screen" icon={MonitorUp} on={!!v.screenStream} onClick={toggleScreen} />
      {film ? <Toggle id="v-pause" label={film.paused ? 'Play film' : 'Pause film'} on icon={film.paused ? Play : Pause} onClick={pauseFilm} /> : <Toggle id="v-film" label="Play a video file for everyone" icon={Clapperboard} onClick={() => pick.current?.click()} />}
      <input ref={pick} id="film-file" type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) playFilm(f); e.target.value = ''; }} />
      <Toggle id="v-hand" label="Raise hand" icon={Hand} on={v.hand} onClick={() => toggleVoice('hand')} />
      <Soundboard />
      <Button id="v-leave" variant="destructive" onClick={leaveVoice}><PhoneOff />Leave</Button>
    </div>
  );
}
export default function Voice({ s, c }: { s: string; c: string }) {
  const people = voiceMembers(s, c), inside = S.voice?.s === s && S.voice.c === c;
  const tiles = people.length + people.filter((p) => p.screen).length;
  return (
    <div className="flex h-full flex-col">
      <div id="stage" className="flex min-h-0 flex-1 flex-col overflow-auto p-3">
        <div className={cn('m-auto grid w-full gap-3', tiles < 2 ? 'max-w-3xl' : tiles < 5 ? 'max-w-5xl sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-3')}>
        {people.map((p) => {
          const mine = p.user === S.me;
          const cam = p.cam ? (mine ? S.voice?.camStream : p.streams?.cam) : null, screen = p.screen ? (mine ? S.voice?.screenStream : p.streams?.screen) : null;
          return [<Tile key={p.user} user={p.user} s={s} state={p} stream={cam} />, screen && <Tile key={p.user + 's'} user={p.user} s={s} state={p} stream={screen} screen />];
        })}
        {!people.length && <p className="text-center text-muted-foreground">No one is here yet.</p>}
        </div>
      </div>
      <div className="border-t p-3">{inside ? <VoiceControls /> : <div className="flex justify-center"><Button id="v-join" onClick={() => joinVoice(s, c)}>Join voice</Button></div>}</div>
    </div>
  );
}
