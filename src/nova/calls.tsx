import { useCallback, useEffect, useRef, useState } from 'react';
import { Profile, Status, errText, getPrefs, setPrefs, supabase } from './lib';
import { audioCtx, playCallBlip, startRingback, startRingtone, wantsRingtone } from './sounds';
import { createPlayer, fromBase64, muLawDecode, muLawEncode, needsRelay, peakOf, stageOf, startCapture, toBase64, videoAllowed } from './callAudio';
import { Avatar } from './ui';
import { notifyPush } from './push';
import { IconExpand, IconFullscreen, IconMic, IconMicOff, IconMinimize, IconPhone, IconPhoneOff, IconRotate, IconScreen, IconVideo, IconVideoOff } from './icons';

// Voice calls in DMs. The calls table rings the other person; the two apps then talk over a live channel named
// after the call id (known only to the two of them). Sound goes directly between the devices when the networks
// allow it, and through that same channel ("Wavelo relay") when they don't, so a call never hangs on "Connecting".
// Camera and screen sharing use two video lanes that are agreed when the call is set up, so switching them on later
// needs no new negotiation. They only work on the direct connection: the relay carries voice only.

type Row = { id: string; conversation_id: string; caller_id: string; callee_id: string; status: string; created_at: string };
type Sig =
  | { t: 'ready' } | { t: 'bye' } | { t: 'relay'; on: boolean } | { t: 'ping' | 'media'; cam?: boolean; screen?: boolean }
  | { t: 'offer' | 'answer'; sdp: RTCSessionDescriptionInit } | { t: 'ice'; c: RTCIceCandidateInit };
export type CallView = { id: string; peer: Profile; dir: 'in' | 'out'; phase: 'ringing' | 'connecting' | 'active'; relay: boolean; muted: boolean; since: number | null } & MediaView;
type MediaView = { direct: boolean; cam: MediaStream | null; screen: MediaStream | null; peerCam: MediaStream | null; peerScreen: MediaStream | null };
const NO_MEDIA: MediaView = { direct: false, cam: null, screen: null, peerCam: null, peerScreen: null };
type Sess = {
  row: Row; dir: 'in' | 'out'; peer: Profile; ch: ReturnType<typeof supabase.channel>;
  pc: RTCPeerConnection | null; stream: MediaStream | null; audio: HTMLAudioElement | null; pending: RTCIceCandidateInit[];
  timers: number[]; ringTimer: number; stopTone: (() => void) | null; stopCap: (() => void) | null; capToken: number;
  player: ReturnType<typeof createPlayer> | null; relay: boolean; peerRelay: boolean; waitFrom: number | null;
  accepted: boolean; negotiating: boolean; gotOffer: boolean; active: boolean; muted: boolean;
  lastHeard: number; lastLoud: number; lastRestart: number; queue: Promise<void>;
  cam: MediaStream | null; screen: MediaStream | null; peerCam: boolean; peerScreen: boolean; remote: (MediaStream | null)[];
  wantCam: boolean; facing: 'user' | 'environment';
};
type Live = { dms: { id: string; peer: Profile }[]; status: Status; blocked: Set<string>; resolve: (p: Profile) => Profile };

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RING_MS = 35_000;
const LOST_MS = 15_000;
const DEBUG_KEY = 'nova.callDebug'; // "relay" blocks the direct path, for testing the fallback
export const callStats = { framesOut: 0, framesIn: 0, peakIn: 0, pc: 'none' };

async function getMic(): Promise<MediaStream> {
  const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const mic = getPrefs().mic;
  if (mic) { try { return await navigator.mediaDevices.getUserMedia({ audio: { ...base, deviceId: { exact: mic } } }); } catch { /* that microphone is gone: use the default */ } }
  return navigator.mediaDevices.getUserMedia({ audio: base });
}

const getCam = (facing: 'user' | 'environment') => navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } });
export const canShareScreen = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;
// The two video lanes, always in the same order on both sides: camera first, screen second.
const videoTx = (s: Sess) => s.pc?.getTransceivers().filter((t) => t.receiver.track.kind === 'video') ?? [];
const mediaView = (s: Sess): MediaView => {
  const direct = videoAllowed(s.pc?.connectionState ?? 'new');
  videoTx(s).slice(0, 2).forEach((t, i) => { s.remote[i] ??= new MediaStream([t.receiver.track]); });
  return { direct, cam: s.cam, screen: s.screen, peerCam: direct && s.peerCam ? s.remote[0] ?? null : null, peerScreen: direct && s.peerScreen ? s.remote[1] ?? null : null };
};

export function useCalls(userId: string, props: Live) {
  const [call, setCall] = useState<CallView | null>(null);
  const [note, setNote] = useState('');
  const S = useRef<Sess | null>(null);
  const starting = useRef(false);
  const live = useRef(props);
  live.current = props;

  const patch = (p: Partial<CallView>) => setCall((v) => (v ? { ...v, ...p } : v));
  const say = useCallback((text: string) => { setNote(text); window.setTimeout(() => setNote((n) => (n === text ? '' : n)), 5000); }, []);
  const send = (s: Sess, payload: Sig) => { void s.ch.send({ type: 'broadcast', event: 'sig', payload }); };

  const teardown = useCallback((text?: string) => {
    const s = S.current; if (!s) return;
    S.current = null;
    s.timers.forEach((t) => { window.clearTimeout(t); window.clearInterval(t); });
    window.clearTimeout(s.ringTimer);
    s.stopTone?.(); s.capToken++; s.stopCap?.(); s.player?.stop();
    if (s.pc) { s.pc.onconnectionstatechange = null; s.pc.close(); }
    s.stream?.getTracks().forEach((t) => t.stop());
    for (const v of [s.cam, s.screen]) v?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    if (s.audio) { s.audio.pause(); s.audio.srcObject = null; }
    void supabase.removeChannel(s.ch);
    if (s.negotiating) playCallBlip('end');
    callStats.pc = 'none';
    setCall(null);
    if (text) say(text);
  }, [say]);

  const finish = useCallback((status: 'ended' | 'declined' | 'missed', text?: string) => {
    const s = S.current; if (!s) return;
    send(s, { t: 'bye' });
    void supabase.from('calls').update({ status, ended_at: new Date().toISOString() }).eq('id', s.row.id).then(() => undefined);
    teardown(text);
  }, [teardown]);

  // Starts or stops sending the microphone through the relay, depending on what both sides need.
  const syncCapture = (s: Sess) => {
    const want = s.relay || s.peerRelay;
    if (!want) { s.capToken++; s.stopCap?.(); s.stopCap = null; return; }
    const ctx = audioCtx();
    if (s.stopCap || !s.stream || !ctx) return;
    const token = ++s.capToken;
    s.stopCap = () => undefined; // marks "starting"
    startCapture(ctx, s.stream, (f) => {
      if (S.current !== s || s.muted) return;
      const now = Date.now();
      if (peakOf(f) > 0.006) s.lastLoud = now;
      if (now - s.lastLoud > 600) return; // silence is not sent
      callStats.framesOut++;
      void s.ch.send({ type: 'broadcast', event: 'a', payload: { d: toBase64(muLawEncode(f)) } });
    }).then((stop) => { if (s.capToken === token && S.current === s) s.stopCap = stop; else stop(); })
      .catch(() => { if (s.capToken === token) s.stopCap = null; });
  };

  const offer = async (s: Sess, restart = false) => {
    if (!s.pc) return;
    if (!s.pc.localDescription || restart) await s.pc.setLocalDescription(await s.pc.createOffer(restart ? { iceRestart: true } : undefined));
    if (s.pc.localDescription) send(s, { t: 'offer', sdp: s.pc.localDescription.toJSON() });
  };

  // Puts a camera or screen picture on its lane (or takes it off with null) and tells the other side.
  const setVideo = async (s: Sess, k: 'cam' | 'screen', stream: MediaStream | null) => {
    const old = s[k]; const track = stream?.getVideoTracks()[0] ?? null;
    s[k] = track ? stream : null;
    old?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    if (track) track.onended = () => { if (S.current === s && s[k] === stream) void setVideo(s, k, null); };
    await videoTx(s)[k === 'cam' ? 0 : 1]?.sender.replaceTrack(track).catch(() => undefined);
    if (S.current !== s) return;
    send(s, { t: 'media', cam: !!s.cam, screen: !!s.screen }); patch(mediaView(s));
  };
  const camOn = async (s: Sess) => {
    if (!videoAllowed(s.pc?.connectionState ?? 'new')) return say('Video needs a direct connection between you two. This call is voice only for now.');
    let stream: MediaStream;
    try { stream = await getCam(s.facing); } catch { return say('Wavelo needs your camera for video. Allow it in your browser and try again.'); }
    if (S.current !== s) { stream.getTracks().forEach((t) => t.stop()); return; }
    await setVideo(s, 'cam', stream);
  };

  const evaluate = (s: Sess) => {
    if (S.current !== s || !s.negotiating) return;
    const now = Date.now();
    const st = s.pc?.connectionState ?? 'new';
    callStats.pc = st;
    if (st === 'connected') s.waitFrom = null; else s.waitFrom ??= now;
    const relay = needsRelay(st, s.waitFrom ? now - s.waitFrom : 0);
    if (relay !== s.relay) { s.relay = relay; send(s, { t: 'relay', on: relay }); syncCapture(s); }
    if (!s.active && (st === 'connected' || relay)) { s.active = true; playCallBlip('connect'); patch({ phase: 'active', since: now }); }
    patch({ relay: st !== 'connected' && (relay || s.peerRelay), ...mediaView(s) });
    if (s.wantCam && (st === 'connected' || relay)) { s.wantCam = false; void camOn(s); }
    if (st === 'failed' && s.dir === 'out' && now - s.lastRestart > 15_000) { s.lastRestart = now; void offer(s, true).catch(() => undefined); }
    if (now - s.lastHeard > LOST_MS) finish('ended', 'The call was lost.');
  };

  const makePc = (s: Sess) => {
    const pc = new RTCPeerConnection({ iceServers: ICE, ...(localStorage.getItem(DEBUG_KEY) === 'relay' ? { iceTransportPolicy: 'relay' as const } : {}) });
    s.stream?.getTracks().forEach((t) => pc.addTrack(t, s.stream!));
    if (s.dir === 'out') { pc.addTransceiver('video'); pc.addTransceiver('video'); } // camera lane, screen lane
    const audio = new Audio(); audio.autoplay = true; s.audio = audio;
    pc.onicecandidate = (e) => { if (e.candidate) send(s, { t: 'ice', c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { if (e.track.kind !== 'audio') return; audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); void audio.play().catch(() => undefined); };
    pc.onconnectionstatechange = () => evaluate(s);
    s.pc = pc;
  };

  const negotiate = (s: Sess) => {
    if (s.negotiating) return;
    s.negotiating = true; s.waitFrom = Date.now(); s.lastHeard = Date.now();
    s.stopTone?.(); s.stopTone = null; window.clearTimeout(s.ringTimer);
    patch({ phase: 'connecting' });
    s.timers.push(window.setInterval(() => evaluate(s), 500));
    s.timers.push(window.setInterval(() => send(s, { t: 'ping', cam: !!s.cam, screen: !!s.screen }), 3000));
  };

  const onSig = async (s: Sess, p: Sig) => {
    if (S.current !== s) return;
    s.lastHeard = Date.now();
    if (p.t === 'bye') return teardown('Call ended.');
    if (p.t === 'relay') { s.peerRelay = p.on; syncCapture(s); return; }
    if (p.t === 'ping' || p.t === 'media') { s.peerCam = !!p.cam; s.peerScreen = !!p.screen; patch(mediaView(s)); return; }
    if (p.t === 'ready' && s.dir === 'out') {
      negotiate(s);
      if (!s.pc) makePc(s);
      if (!s.pc?.remoteDescription) await offer(s);
      return;
    }
    const pc = s.pc; if (!pc) return;
    if (p.t === 'offer' && s.dir === 'in') {
      s.gotOffer = true;
      if (pc.remoteDescription?.sdp !== p.sdp.sdp) {
        await pc.setRemoteDescription(p.sdp);
        for (const c of s.pending.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
        videoTx(s).forEach((t) => { if (t.direction !== 'sendrecv') t.direction = 'sendrecv'; }); // so this side can send video too
        await pc.setLocalDescription(await pc.createAnswer());
      }
      if (pc.localDescription) send(s, { t: 'answer', sdp: pc.localDescription.toJSON() });
    } else if (p.t === 'answer' && s.dir === 'out' && pc.signalingState === 'have-local-offer') {
      await pc.setRemoteDescription(p.sdp);
      for (const c of s.pending.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
    } else if (p.t === 'ice') {
      if (pc.remoteDescription) await pc.addIceCandidate(p.c).catch(() => undefined); else s.pending.push(p.c);
    }
  };

  const open = (row: Row, dir: 'in' | 'out', peer: Profile, stream: MediaStream | null): Sess => {
    const ch = supabase.channel(`call:${row.id}`, { config: { broadcast: { self: false } } });
    const s: Sess = {
      row, dir, peer, ch, pc: null, stream, audio: null, pending: [], timers: [], ringTimer: 0, stopTone: null, stopCap: null, capToken: 0, player: null,
      relay: false, peerRelay: false, waitFrom: null, accepted: false, negotiating: false, gotOffer: false, active: false, muted: false,
      lastHeard: Date.now(), lastLoud: 0, lastRestart: 0, queue: Promise.resolve(),
      cam: null, screen: null, peerCam: false, peerScreen: false, remote: [], wantCam: false, facing: 'user',
    };
    ch.on('broadcast', { event: 'sig' }, ({ payload }) => { s.queue = s.queue.then(() => onSig(s, payload as Sig)).catch(() => undefined); });
    ch.on('broadcast', { event: 'a' }, ({ payload }) => {
      if (S.current !== s || !s.negotiating) return;
      const ctx = audioCtx(); if (!ctx) return;
      s.lastHeard = Date.now();
      const f = muLawDecode(fromBase64((payload as { d: string }).d));
      callStats.framesIn++; callStats.peakIn = Math.max(callStats.peakIn, peakOf(f));
      (s.player ??= createPlayer(ctx)).push(f);
    });
    ch.subscribe();
    S.current = s;
    setCall({ id: row.id, peer, dir, phase: 'ringing', relay: false, muted: false, since: null, ...NO_MEDIA });
    return s;
  };

  const start = useCallback(async (conversationId: string, peer: Profile, video = false) => {
    if (S.current || starting.current) return;
    starting.current = true;
    try {
      let stream: MediaStream;
      try { stream = await getMic(); } catch { return say('Wavelo needs your microphone to make a call. Allow it in your browser and try again.'); }
      void audioCtx()?.resume();
      const { data, error } = await supabase.from('calls').insert({ conversation_id: conversationId, callee_id: peer.id }).select().single();
      if (error || !data) { stream.getTracks().forEach((t) => t.stop()); return say(`Call not started: ${errText(error)}`); }
      void notifyPush('call', data.id);
      const s = open(data as Row, 'out', peer, stream);
      s.wantCam = video;
      s.stopTone = startRingback();
      s.ringTimer = window.setTimeout(() => finish('missed', `${peer.display_name} didn’t answer.`), RING_MS);
    } finally { starting.current = false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish, say]);

  const accept = useCallback(async () => {
    const s = S.current; if (!s || s.dir !== 'in' || s.accepted) return;
    s.accepted = true; s.stopTone?.(); s.stopTone = null;
    try { s.stream = await getMic(); } catch { return finish('declined', 'Wavelo needs your microphone to answer. Allow it in your browser and try again.'); }
    if (S.current !== s) { s.stream.getTracks().forEach((t) => t.stop()); return; }
    void audioCtx()?.resume();
    makePc(s);
    negotiate(s);
    const { error } = await supabase.from('calls').update({ status: 'active', answered_at: new Date().toISOString() }).eq('id', s.row.id);
    if (error) return finish('ended', `Call not answered: ${errText(error)}`);
    const ready = () => { if (!s.gotOffer) send(s, { t: 'ready' }); };
    ready(); s.timers.push(window.setInterval(ready, 1000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finish]);

  const hangup = useCallback(() => {
    const s = S.current; if (!s) return;
    finish(s.dir === 'in' && !s.accepted ? 'declined' : 'ended');
  }, [finish]);

  const toggleMute = useCallback(() => {
    const s = S.current; if (!s) return;
    s.muted = !s.muted; s.stream?.getAudioTracks().forEach((t) => { t.enabled = !s.muted; });
    patch({ muted: s.muted });
  }, []);

  const toggleCam = useCallback(async () => {
    const s = S.current; if (!s) return;
    if (s.cam) await setVideo(s, 'cam', null); else await camOn(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const flipCam = useCallback(async () => {
    const s = S.current; if (!s?.cam) return;
    s.facing = s.facing === 'user' ? 'environment' : 'user';
    s.cam.getTracks().forEach((t) => { t.onended = null; t.stop(); }); // phones cannot open both cameras at once
    let next: MediaStream | null = null;
    try { next = await getCam(s.facing); } catch { say('That camera could not be used.'); }
    if (S.current !== s) { next?.getTracks().forEach((t) => t.stop()); return; }
    await setVideo(s, 'cam', next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const toggleScreen = useCallback(async () => {
    const s = S.current; if (!s) return;
    if (s.screen) return setVideo(s, 'screen', null);
    if (!videoAllowed(s.pc?.connectionState ?? 'new')) return say('Screen sharing needs a direct connection between you two.');
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }); }
    catch (e) { if ((e as Error).name !== 'NotAllowedError') say('Screen sharing is not available on this device.'); return; }
    if (S.current !== s) { stream.getTracks().forEach((t) => t.stop()); return; }
    const track = stream.getVideoTracks()[0]; if (track) track.contentHint = 'detail';
    await setVideo(s, 'screen', stream);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const setMic = useCallback(async (deviceId: string) => {
    setPrefs({ ...getPrefs(), mic: deviceId });
    const s = S.current; if (!s?.stream) return;
    let next: MediaStream;
    try { next = await getMic(); } catch { return say('That microphone could not be used.'); }
    if (S.current !== s) { next.getTracks().forEach((t) => t.stop()); return; }
    const track = next.getAudioTracks()[0];
    if (track) { track.enabled = !s.muted; await s.pc?.getSenders().find((x) => x.track?.kind === 'audio')?.replaceTrack(track).catch(() => undefined); }
    s.stream.getTracks().forEach((t) => t.stop());
    s.stream = next;
    s.capToken++; s.stopCap?.(); s.stopCap = null; syncCapture(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  // Incoming calls and state changes made by the other side.
  useEffect(() => {
    if (localStorage.getItem(DEBUG_KEY)) (window as unknown as { __waveloCall?: typeof callStats }).__waveloCall = callStats;
    const ch = supabase.channel(`calls-${userId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'calls' }, async (e) => {
      if (e.eventType === 'DELETE') return;
      const row = e.new as Row; const s = S.current;
      if (e.eventType === 'INSERT') {
        if (row.callee_id !== userId || row.status !== 'ringing' || Date.now() - Date.parse(row.created_at) > RING_MS) return;
        if (live.current.blocked.has(row.caller_id)) return;
        if (s || starting.current) { void supabase.from('calls').update({ status: 'busy', ended_at: new Date().toISOString() }).eq('id', row.id).then(() => undefined); return; }
        starting.current = true;
        let peer = live.current.dms.find((d) => d.id === row.conversation_id)?.peer;
        if (!peer) peer = ((await supabase.from('profiles').select('*').eq('id', row.caller_id).single()).data as Profile | null) ?? undefined;
        starting.current = false;
        if (!peer || S.current) return;
        peer = live.current.resolve(peer);
        const n = open(row, 'in', peer, null);
        if (wantsRingtone({ status: live.current.status, volume: getPrefs().volume })) n.stopTone = startRingtone();
        n.ringTimer = window.setTimeout(() => { if (S.current === n && !n.accepted) teardown(`Missed call from ${peer.display_name}.`); }, RING_MS + 5000);
        if (getPrefs().notify && live.current.status !== 'dnd' && !document.hasFocus() && 'Notification' in window && Notification.permission === 'granted')
          try { new Notification('Incoming call', { body: `${peer.display_name} is calling you`, tag: 'incoming-call' }); } catch { /* mobil: Push übernimmt */ }
        return;
      }
      if (!s || row.id !== s.row.id) return;
      const name = s.peer.display_name;
      if (row.status === 'active') { if (s.dir === 'out') negotiate(s); else if (!s.accepted) teardown(); }
      else if (row.status === 'ended') teardown('Call ended.');
      else if (row.status === 'declined') teardown(s.dir === 'out' ? `${name} declined the call.` : undefined);
      else if (row.status === 'missed') teardown(s.dir === 'out' ? `${name} didn’t answer.` : `Missed call from ${name}.`);
      else if (row.status === 'busy') teardown(s.dir === 'out' ? `${name} is in another call.` : undefined);
    }).subscribe();
    const leave = () => { if (S.current) finish('ended'); };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  return { call, note, start, accept, hangup, toggleMute, setMic, toggleCam, flipCam, toggleScreen };
}

const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

function Vid({ stream, mirror, label }: { stream: MediaStream; mirror?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { const v = ref.current; if (!v) return; v.srcObject = stream; void v.play().catch(() => undefined); }, [stream]);
  return <video ref={ref} autoPlay playsInline muted aria-label={label} className={mirror ? 'mirror' : undefined} />;
}

export function CallPanel({ c }: { c: ReturnType<typeof useCalls> }) {
  const { call } = c;
  const [small, setSmall] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cams, setCams] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const inCall = !!call && !(call.dir === 'in' && call.phase === 'ringing');
  useEffect(() => { if (!call) setSmall(false); }, [call]);
  useEffect(() => {
    if (!call?.since) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [call?.since]);
  useEffect(() => {
    if (!inCall || !navigator.mediaDevices?.enumerateDevices) return;
    const load = () => { void navigator.mediaDevices.enumerateDevices().then((d) => { setMics(d.filter((x) => x.kind === 'audioinput' && x.deviceId)); setCams(d.filter((x) => x.kind === 'videoinput').length); }).catch(() => undefined); };
    load();
    navigator.mediaDevices.addEventListener?.('devicechange', load);
    return () => navigator.mediaDevices.removeEventListener?.('devicechange', load);
  }, [inCall, call?.cam]);

  if (!call) return c.note ? <p role="status" className="call-note">{c.note}</p> : null;
  const state = call.phase === 'ringing' ? (call.dir === 'in' ? 'Incoming call…' : 'Calling…')
    : call.phase === 'connecting' ? 'Connecting…'
    : `${clock(now - (call.since ?? now))}${call.relay ? ' · via Wavelo relay' : ''}`;
  const hang = <button className="call-btn end" title="Hang up" aria-label="Hang up" onClick={c.hangup}><IconPhoneOff /></button>;

  if (!inCall) return (
    <div className="call-card ringing" role="dialog" aria-label="Incoming call">
      <Avatar p={call.peer} size={56} />
      <div className="call-who"><b>{call.peer.display_name}</b><small role="status">{state}</small></div>
      <div className="call-actions">
        <button className="call-btn accept" title="Accept" aria-label="Accept call" onClick={c.accept}><IconPhone /></button>
        <button className="call-btn end" title="Decline" aria-label="Decline call" onClick={c.hangup}><IconPhoneOff /></button>
      </div>
    </div>);

  if (small) return (
    <div className="call-card small" role="region" aria-label="Call">
      <button className="plain call-pill" title="Show call" aria-label="Show call" onClick={() => setSmall(false)}>
        <Avatar p={call.peer} size={28} /><span className="call-who"><b>{call.peer.display_name}</b><small role="status">{state}</small></span><IconExpand /></button>
      {hang}
    </div>);

  const name = call.peer.display_name;
  const views = [
    call.peerScreen && { id: 'peerScreen' as const, stream: call.peerScreen, label: `${name}’s screen`, mirror: false },
    call.peerCam && { id: 'peerCam' as const, stream: call.peerCam, label: name, mirror: false },
    call.screen && { id: 'screen' as const, stream: call.screen, label: 'Your screen', mirror: false },
    call.cam && { id: 'cam' as const, stream: call.cam, label: 'You', mirror: true },
  ].filter((v) => !!v);
  const hasVideo = views.length > 0;
  const mainId = stageOf({ peerScreen: !!call.peerScreen, peerCam: !!call.peerCam, screen: !!call.screen });
  const main = views.find((v) => v.id === mainId);
  const tiles = views.filter((v) => v.id !== mainId);

  return (
    <div className={`call-card${hasVideo ? ' video' : ''}`} role="region" aria-label="Call">
      <button className="icon-btn call-min" title="Minimise" aria-label="Minimise call" onClick={() => setSmall(true)}><IconMinimize /></button>
      {hasVideo ? (
        <div className="call-stage" ref={stage}>
          {main ? <Vid stream={main.stream} label={main.label} mirror={main.mirror} /> : <Avatar p={call.peer} size={72} />}
          {main && <small className="call-cap">{main.label}</small>}
          {tiles.length > 0 && <div className="call-tiles">{tiles.map((t) => <div key={t.label} className="call-tile"><Vid stream={t.stream} label={t.label} mirror={t.mirror} /><small>{t.label}</small></div>)}</div>}
          {document.fullscreenEnabled && <button className="icon-btn call-full" title="Full screen" aria-label="Full screen" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void stage.current?.requestFullscreen().catch(() => undefined); }}><IconFullscreen /></button>}
        </div>) : <Avatar p={call.peer} size={64} />}
      <div className="call-who"><b>{call.peer.display_name}</b><small role="status">{state}</small></div>
      {call.phase === 'active' && call.relay && <small className="call-hint">Your networks don’t allow a direct connection, so the sound travels through Wavelo. Quality is a little lower, and video and screen sharing are not available.</small>}
      <div className="call-actions">
        <button className={`call-btn${call.muted ? ' on' : ''}`} title={call.muted ? 'Unmute' : 'Mute'} aria-label={call.muted ? 'Unmute microphone' : 'Mute microphone'} aria-pressed={call.muted} onClick={c.toggleMute}>{call.muted ? <IconMicOff /> : <IconMic />}</button>
        <button className={`call-btn${call.cam ? ' on' : ''}`} disabled={!call.cam && !call.direct} title={call.cam ? 'Turn camera off' : call.direct ? 'Turn camera on' : 'Video needs a direct connection'} aria-label={call.cam ? 'Turn camera off' : 'Turn camera on'} aria-pressed={!!call.cam} onClick={() => { void c.toggleCam(); }}>{call.cam ? <IconVideo /> : <IconVideoOff />}</button>
        {call.cam && cams > 1 && <button className="call-btn" title="Switch camera" aria-label="Switch camera" onClick={() => { void c.flipCam(); }}><IconRotate /></button>}
        {canShareScreen() && <button className={`call-btn${call.screen ? ' on' : ''}`} disabled={!call.screen && !call.direct} title={call.screen ? 'Stop sharing your screen' : call.direct ? 'Share your screen' : 'Screen sharing needs a direct connection'} aria-label={call.screen ? 'Stop sharing your screen' : 'Share your screen'} aria-pressed={!!call.screen} onClick={() => { void c.toggleScreen(); }}><IconScreen /></button>}
        {hang}
      </div>
      {mics.length > 0 && (
        <label className="call-mic">Microphone
          <select value={mics.some((m) => m.deviceId === getPrefs().mic) ? getPrefs().mic : mics[0]?.deviceId ?? ''} onChange={(e) => { void c.setMic(e.target.value); }}>
            {mics.map((m, i) => <option key={m.deviceId} value={m.deviceId}>{m.label || `Microphone ${i + 1}`}</option>)}
          </select></label>)}
    </div>);
}
