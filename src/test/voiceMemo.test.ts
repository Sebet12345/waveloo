import { describe, expect, it } from 'vitest';
import { MAX_VOICE_BYTES, voiceFile, voiceTime, voiceType } from '@/nova/voiceMemo';

describe('voice memo files', () => {
  it('uses Opus when supported and MP4 on browsers that only support MP4', () => {
    expect(voiceType(() => true)).toBe('audio/webm;codecs=opus');
    expect(voiceType((type) => type === 'audio/mp4')).toBe('audio/mp4');
    expect(voiceType(() => false)).toBeUndefined();
  });
  it('keeps audio type and uses a matching file extension', () => {
    for (const [type, ext] of [['audio/webm;codecs=opus', 'webm'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg']] as const) {
      const file = voiceFile(new Blob(['recording'], { type }), 123);
      expect(file.name).toBe(`Voice memo 123.${ext}`);
      expect(file.type).toBe(type);
      expect(file.size).toBe(9);
    }
  });
  it('does not create empty or oversized memos', () => {
    expect(() => voiceFile(new Blob([]))).toThrow('empty');
    expect(() => voiceFile(new Blob([new Uint8Array(MAX_VOICE_BYTES + 1)]))).toThrow('too large');
  });
  it('formats elapsed recording time', () => {
    expect(voiceTime(0)).toBe('0:00'); expect(voiceTime(61)).toBe('1:01'); expect(voiceTime(300)).toBe('5:00');
  });
});