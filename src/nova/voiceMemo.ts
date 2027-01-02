export const MAX_VOICE_SECONDS = 300;
export const MAX_VOICE_BYTES = 25 * 1048576;
export const VOICE_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'] as const;

export function voiceType(supported: (type: string) => boolean): string | undefined {
  return VOICE_TYPES.find(supported);
}

export function voiceFile(blob: Blob, now = Date.now()): File {
  if (!blob.size) throw new Error('The recording was empty. Please try again.');
  if (blob.size > MAX_VOICE_BYTES) throw new Error('The recording is too large. Please record a shorter memo.');
  const type = blob.type || 'audio/webm';
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
  return new File([blob], `Voice memo ${now}.${ext}`, { type });
}

export function voiceTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}