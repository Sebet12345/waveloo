import { RELAY_FRAME } from './callAudio';

// Only a known, different member may contribute a bounded audio frame.
export function groupAudioPacket(value: unknown, me: string, members: ReadonlySet<string>): { uid: string; d: string } | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as Record<string, unknown>;
  const uid = p['uid']; const d = p['d'];
  if (typeof uid !== 'string' || uid === me || !members.has(uid) || typeof d !== 'string') return null;
  if (d.length !== Math.ceil(RELAY_FRAME / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(d)) return null;
  return { uid, d };
}

export function liveGroupCall(row: { ended_at: string | null; alive_at: string }, now = Date.now()): boolean {
  return !row.ended_at && now - Date.parse(row.alive_at) < 45_000;
}