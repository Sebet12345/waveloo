import { describe, expect, it } from 'vitest';
import { groupAudioPacket, liveGroupCall } from '@/nova/groupAudio';
import { RELAY_FRAME } from '@/nova/callAudio';

describe('private group voice rules', () => {
  const d = 'A'.repeat(Math.ceil(RELAY_FRAME / 3) * 4);
  const members = new Set(['friend']);
  it('accepts the voice of another group member', () => { expect(groupAudioPacket({ uid: 'friend', d }, 'me', members)).toEqual({ uid: 'friend', d }); });
  it('does not play your own voice back', () => { expect(groupAudioPacket({ uid: 'me', d }, 'me', new Set(['me']))).toBeNull(); });
  it('does not play audio from a person outside the group', () => { expect(groupAudioPacket({ uid: 'outsider', d }, 'me', members)).toBeNull(); });
  it('rejects malformed and oversized frames', () => { for (const p of [null, { uid: 'friend', d: '%' }, { uid: 'friend', d: d + d }]) expect(groupAudioPacket(p, 'me', members)).toBeNull(); });
  it('only lets people join fresh calls that have not ended', () => {
    const now = Date.parse('2027-01-01T00:00:00Z');
    expect(liveGroupCall({ ended_at: null, alive_at: new Date(now - 44_000).toISOString() }, now)).toBe(true);
    expect(liveGroupCall({ ended_at: null, alive_at: new Date(now - 46_000).toISOString() }, now)).toBe(false);
    expect(liveGroupCall({ ended_at: new Date(now).toISOString(), alive_at: new Date(now).toISOString() }, now)).toBe(false);
  });
});