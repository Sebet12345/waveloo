import { useCallback, useEffect, useRef, useState } from 'react';
import { Profile, Status, errText, getPrefs, supabase } from './lib';
import { Group, GroupCall, GroupMember } from './Groups';
import { audioCtx, playCallBlip, startRingtone, wantsRingtone } from './sounds';
import { createPlayer, fromBase64, muLawDecode, muLawEncode, peakOf, startCapture, toBase64 } from './callAudio';
import { groupAudioPacket, liveGroupCall } from './groupAudio';
import { Avatar } from './ui';
import { IconMic, IconMicOff, IconPhone, IconPhoneOff } from './icons';

type View = { row: GroupCall; group: Group; ready: boolean; muted: boolean; people: { profile: Profile; muted: boolean }[] };
type Live = { groups: Group[]; members: GroupMember[]; calls: GroupCall[]; status: Status; busy: boolean; reload: () => Promise<void> };
type Session = { row: GroupCall; ch: ReturnType<typeof supabase.channel>; stream: MediaStream; stop: (() => void) | null; players: Map<string, ReturnType<typeof createPlayer>>; timer: number; muted: boolean; lastLoud: number };
export const groupCallStats = { framesOut: 0, framesIn: 0, peakIn: 0 };

export function useGroupCalls(me: Profile | undefined, props: Live) {
  const [call, setCall] = useState<View | null>(null);
  const [incoming, setIncoming] = useState<GroupCall | null>(null);
  const [note, setNote] = useState('');
  const session = useRef<Session | null>(null);
  const starting = useRef(false);
  const live = useRef(props); live.current = props;
  const dismissed = useRef(new Set<string>());
  const noteTimer = useRef(0);
  const say = useCallback((text: string) => { setNote(text); window.clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(''), 6000); }, []);
  const stop = useCallback((leave = true) => {
    const s = session.current; session.current = null;
    if (s) {
      window.clearInterval(s.timer); s.stop?.(); s.stream.getTracks().forEach((t) => t.stop());
      s.players.forEach((p) => p.stop()); void supabase.removeChannel(s.ch);
      if (leave) void supabase.rpc('leave_group_call', { cid: s.row.id }).then(() => { void live.current.reload(); });
      playCallBlip('end');
    }
    setCall(null);
  }, []);
  const join = useCallback(async (group: Group, existing?: GroupCall) => {
    if (!me || starting.current || session.current || live.current.busy) return;
    starting.current = true; setIncoming(null); setNote('');
    let stream: MediaStream | null = null;
    let row: GroupCall | undefined;
    try {
      const ctx = audioCtx(); if (!ctx) throw new Error('Audio is not supported on this device.');
      await ctx.resume();
      const mic = getPrefs().mic;
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(mic ? { deviceId: { ideal: mic } } : {}) } });
      if (live.current.busy) throw new Error('Leave your other call first.');
      if (existing) row = existing;
      else {
        const r = await supabase.rpc('start_group_call', { gid: group.id });
        if (r.error) throw r.error; row = r.data;
      }
      const admitted = await supabase.rpc('join_group_call', { cid: row.id });
      if (admitted.error) throw admitted.error;
      const ch = supabase.channel(`group-audio:${row.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: me.id } } });
      const s: Session = { row, ch, stream, stop: null, players: new Map(), timer: 0, muted: false, lastLoud: 0 };
      session.current = s;
      setCall({ row, group, ready: false, muted: false, people: [{ profile: me, muted: false }] });
      ch.on('broadcast', { event: 'audio' }, ({ payload }) => {
        if (session.current !== s) return;
        const members = new Set(live.current.members.filter((m) => m.group_id === group.id).map((m) => m.user_id));
        const p = groupAudioPacket(payload, me.id, members); if (!p) return;
        const frame = muLawDecode(fromBase64(p.d));
        groupCallStats.framesIn++; groupCallStats.peakIn = Math.max(groupCallStats.peakIn, peakOf(frame));
        let player = s.players.get(p.uid); if (!player) { player = createPlayer(ctx); s.players.set(p.uid, player); }
        player.push(frame);
      });
      ch.on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState<{ muted: boolean }>();
        const known = live.current.members.filter((m) => m.group_id === group.id);
        const people = known.filter((m) => state[m.user_id]?.length).map((m) => ({ profile: m.profile, muted: state[m.user_id]?.[0]?.muted ?? false }));
        setCall((v) => v?.row.id === s.row.id ? { ...v, people } : v);
        for (const [id, p] of s.players) if (!state[id]?.length) { p.stop(); s.players.delete(id); }
      });
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => reject(new Error('The group call could not connect. Try again.')), 12_000);
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') { window.clearTimeout(timeout); resolve(); void ch.track({ muted: s.muted }); }
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { window.clearTimeout(timeout); reject(new Error('The group call connection was lost.')); if (session.current === s) { stop(); say('The group call connection was lost. Try joining again.'); } }
        });
      });
      if (session.current !== s) return;
      const captureStop = await startCapture(ctx, stream, (frame) => {
        if (session.current !== s || s.muted) return;
        const now = Date.now(); if (peakOf(frame) > 0.006) s.lastLoud = now;
        if (now - s.lastLoud > 600) return;
        groupCallStats.framesOut++;
        void ch.send({ type: 'broadcast', event: 'audio', payload: { uid: me.id, d: toBase64(muLawEncode(frame)) } });
      });
      if (session.current !== s) { captureStop(); return; }
      s.stop = captureStop;
      setCall((v) => v?.row.id === s.row.id ? { ...v, ready: true } : v); playCallBlip('connect');
      s.timer = window.setInterval(() => {
        void supabase.rpc('ping_group_call', { cid: s.row.id }).then((r) => { if (r.error && session.current === s) { stop(); say('This group call has ended or you are no longer a member.'); } });
      }, 10_000);
      void live.current.reload();
      if (localStorage.getItem('nova.callDebug')) (window as unknown as { __waveloGroupCall: typeof groupCallStats }).__waveloGroupCall = groupCallStats;
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (session.current) stop(); else if (row) void supabase.rpc('leave_group_call', { cid: row.id });
      say(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Allow microphone access to join the group call.' : errText(e));
    } finally { starting.current = false; }
  }, [me, say, stop]);
  const dismiss = useCallback(() => { if (incoming) dismissed.current.add(incoming.id); setIncoming(null); }, [incoming]);
  const mute = useCallback(() => {
    const s = session.current; if (!s) return;
    s.muted = !s.muted; s.stream.getAudioTracks().forEach((t) => { t.enabled = !s.muted; });
    setCall((v) => v ? { ...v, muted: s.muted } : v); void s.ch.track({ muted: s.muted });
  }, []);
  useEffect(() => {
    if (!me || call || props.busy) { setIncoming(null); return; }
    const next = props.calls.find((r) => r.started_by !== me.id && liveGroupCall(r) && Date.now() - Date.parse(r.created_at) < 35_000 && !dismissed.current.has(r.id));
    setIncoming(next ?? null);
  }, [me, call, props.calls, props.busy]);
  useEffect(() => {
    if (!incoming) return;
    const tone = wantsRingtone({ status: props.status, volume: getPrefs().volume }) ? startRingtone() : () => {};
    const timeout = window.setTimeout(() => { dismissed.current.add(incoming.id); setIncoming(null); }, Math.max(0, 35_000 - (Date.now() - Date.parse(incoming.created_at))));
    return () => { tone(); window.clearTimeout(timeout); };
  }, [incoming, props.status]);
  useEffect(() => {
    const s = session.current; if (!s) return;
    if (!props.groups.some((g) => g.id === s.row.group_id) || !props.calls.some((r) => r.id === s.row.id)) stop();
  }, [props.groups, props.calls, stop]);
  useEffect(() => {
    const leave = () => stop(); window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); stop(); window.clearTimeout(noteTimer.current); };
  }, [stop]);
  return { call, incoming, note, join, dismiss, mute, hangup: stop };
}

export function GroupCallPanel({ c, groups }: { c: ReturnType<typeof useGroupCalls>; groups: Group[] }) {
  const [small, setSmall] = useState(false);
  useEffect(() => { if (!c.call) setSmall(false); }, [c.call]);
  const incomingGroup = groups.find((g) => g.id === c.incoming?.group_id);
  if (c.incoming && incomingGroup) return <div className="call-card" role="dialog" aria-label="Incoming group call"><IconPhone /><b>{incomingGroup.name}</b><p role="status">Incoming group call…</p><div className="call-actions"><button aria-label="Join group call" onClick={() => { void c.join(incomingGroup, c.incoming ?? undefined); }}><IconPhone /> Join</button><button aria-label="Dismiss group call" onClick={c.dismiss}>Not now</button></div></div>;
  if (!c.call) return c.note ? <p role="status" className="call-note">{c.note}</p> : null;
  return <div className={`call-card group-call${small ? ' small' : ''}`} role="region" aria-label="Group call">
    <b>{c.call.group.name}</b><small role="status">{c.call.ready ? `${c.call.people.length} in call · Wavelo voice relay` : 'Connecting to group call…'}</small>
    {!small && <div className="group-call-people">{c.call.people.map(({ profile, muted }) => <div key={profile.id}><Avatar p={profile} size={36} /><span>{profile.display_name}</span>{muted && <IconMicOff />}</div>)}</div>}
    {!small && c.call.people.length < 2 && c.call.ready && <small>Waiting for others to join. They can join from the group chat.</small>}
    <div className="call-actions"><button className="call-btn" aria-label={c.call.muted ? 'Unmute group microphone' : 'Mute group microphone'} aria-pressed={c.call.muted} onClick={c.mute}>{c.call.muted ? <IconMicOff /> : <IconMic />}</button><button className="call-btn end" aria-label="Leave group call" onClick={() => c.hangup()}><IconPhoneOff /></button><button onClick={() => setSmall(!small)}>{small ? 'Show' : 'Minimise'}</button></div>
  </div>;
}