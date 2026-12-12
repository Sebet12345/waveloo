import type { ReactNode } from 'react';

// Nova's own emoji set. Messages and reactions store them as shortcodes like :nv_heart:.
const Y = '#FFC94A', O = '#2B1D0E';
const face = (inner: ReactNode) => <><circle cx="16" cy="16" r="13" fill={Y} stroke={O} strokeWidth="2" />{inner}</>;
const eyes = <><circle cx="11.5" cy="13" r="1.8" fill={O} /><circle cx="20.5" cy="13" r="1.8" fill={O} /></>;
const L = { fill: 'none', stroke: O, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const CUSTOM_EMOJI: [string, string, ReactNode][] = [
  ['smile', 'Smile', face(<>{eyes}<path d="M10.5 19c3 3 8 3 11 0" {...L} /></>)],
  ['grin', 'Grin', face(<>{eyes}<path d="M9.5 18h13c-.8 4-3.4 6-6.5 6s-5.7-2-6.5-6z" fill={O} /></>)],
  ['lol', 'LOL', face(<><path d="M9 13l3-1.5L9 10M23 13l-3-1.5L23 10" {...L} /><path d="M9.5 17.5h13c-.8 4.5-3.4 6.5-6.5 6.5s-5.7-2-6.5-6.5z" fill={O} /></>)],
  ['wink', 'Wink', face(<><circle cx="11.5" cy="13" r="1.8" fill={O} /><path d="M18.5 13.2h4" {...L} /><path d="M10.5 19c3 3 8 3 11 0" {...L} /></>)],
  ['cool', 'Cool', face(<><path d="M6.5 11.5h19l-1 4.5h-6.5l-1-2.5h-2l-1 2.5H7.5z" fill={O} /><path d="M11 20.5c3 2 7 2 10 0" {...L} /></>)],
  ['think', 'Hmm', face(<><circle cx="11.5" cy="12.5" r="1.8" fill={O} /><circle cx="20.5" cy="12.5" r="1.8" fill={O} /><path d="M9.5 9l4-1M18.5 8l4 1.5" {...L} /><path d="M13 20.5h7" {...L} /></>)],
  ['wow', 'Wow', face(<>{eyes}<ellipse cx="16" cy="21" rx="2.6" ry="3.2" fill={O} /></>)],
  ['sad', 'Sad', face(<>{eyes}<path d="M11 22c3-2.6 7-2.6 10 0" {...L} /><path d="M21.5 16.5c0 1.6 2.5 1.6 2.5 0l-1.25-2.5z" fill="#4AA8FF" /></>)],
  ['mad', 'Mad', face(<><path d="M9 10.5l4.5 2M23 10.5l-4.5 2" {...L} /><circle cx="12" cy="14.5" r="1.6" fill={O} /><circle cx="20" cy="14.5" r="1.6" fill={O} /><path d="M11.5 22c3-2 6-2 9 0" {...L} /></>)],
  ['love', 'Love', face(<><path d="M8.5 12.3c0-2 2.6-2.6 3.3-.8.7-1.8 3.3-1.2 3.3.8 0 1.6-3.3 3.7-3.3 3.7s-3.3-2.1-3.3-3.7zM16.9 12.3c0-2 2.6-2.6 3.3-.8.7-1.8 3.3-1.2 3.3.8 0 1.6-3.3 3.7-3.3 3.7s-3.3-2.1-3.3-3.7z" fill="#E8434F" /><path d="M10.5 19.5c3 3 8 3 11 0" {...L} /></>)],
  ['heart', 'Heart', <path d="M16 27S3.5 19.5 3.5 11.5C3.5 7.4 6.6 5 9.8 5c2.6 0 4.8 1.5 6.2 3.7C17.4 6.5 19.6 5 22.2 5c3.2 0 6.3 2.4 6.3 6.5C28.5 19.5 16 27 16 27z" fill="#E8434F" stroke={O} strokeWidth="2" strokeLinejoin="round" />],
  ['thumbsup', 'Thumbs up', <><path d="M10 14l4.5-9c2 0 3 1.4 2.6 3.4L16.4 12H24a2.5 2.5 0 0 1 2.4 3.1l-2.1 8.2A3 3 0 0 1 21.4 26H10z" fill={Y} stroke={O} strokeWidth="2" strokeLinejoin="round" /><rect x="4.5" y="13.5" width="5.5" height="12.5" rx="1.5" fill="#F29E38" stroke={O} strokeWidth="2" /></>],
  ['thumbsdown', 'Thumbs down', <g transform="rotate(180 16 16)"><path d="M10 14l4.5-9c2 0 3 1.4 2.6 3.4L16.4 12H24a2.5 2.5 0 0 1 2.4 3.1l-2.1 8.2A3 3 0 0 1 21.4 26H10z" fill={Y} stroke={O} strokeWidth="2" strokeLinejoin="round" /><rect x="4.5" y="13.5" width="5.5" height="12.5" rx="1.5" fill="#F29E38" stroke={O} strokeWidth="2" /></g>],
  ['fire', 'Fire', <><path d="M16 3c1 5 7 7.5 7 15a7 7 0 0 1-14 0c0-4 2-6 3.5-7.5.2 2.4 1 3.7 2.5 4.5C14.5 11 15 7 16 3z" fill="#FF6B2C" stroke={O} strokeWidth="2" strokeLinejoin="round" /><path d="M16 17c1.6 1.6 3 3 3 5.2a3 3 0 0 1-6 0c0-2 1.5-3.4 3-5.2z" fill={Y} /></>],
  ['party', 'Party', <><path d="M5 27l5.5-15.5 10 10z" fill="#9B6BFF" stroke={O} strokeWidth="2" strokeLinejoin="round" /><path d="M17 4.5c.5 2-1 3-1 5M24 9c-2 .3-3 1.8-3.5 3.5M27.5 15.5c-2-.5-3.5.3-4.5 1.5" {...L} /><circle cx="22" cy="5" r="1.4" fill="#E8434F" /><circle cx="27" cy="11" r="1.4" fill="#4AA8FF" /><circle cx="13" cy="7.5" r="1.4" fill="#3CC48A" /></>],
  ['check', 'Done', <><rect x="4" y="4" width="24" height="24" rx="7" fill="#3CC48A" stroke={O} strokeWidth="2" /><path d="M10 16.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></>],
  ['cross', 'No', <><rect x="4" y="4" width="24" height="24" rx="7" fill="#E8434F" stroke={O} strokeWidth="2" /><path d="M11 11l10 10M21 11L11 21" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></>],
  ['eyes', 'Eyes', <><ellipse cx="10.5" cy="16" rx="6" ry="8.5" fill="#fff" stroke={O} strokeWidth="2" /><ellipse cx="21.5" cy="16" rx="6" ry="8.5" fill="#fff" stroke={O} strokeWidth="2" /><circle cx="12.5" cy="17" r="3" fill={O} /><circle cx="23.5" cy="17" r="3" fill={O} /></>],
  ['star', 'Star', <path d="M16 3.5l3.8 7.8 8.5 1.2-6.2 6 1.5 8.5L16 23l-7.6 4 1.5-8.5-6.2-6 8.5-1.2z" fill={Y} stroke={O} strokeWidth="2" strokeLinejoin="round" />],
  ['rocket', 'Rocket', <><path d="M19.5 4.5c4 0 8 0 8 0s0 4-0 8L17 23l-8-8z" fill="#E9EDF5" stroke={O} strokeWidth="2" strokeLinejoin="round" /><circle cx="20.5" cy="11.5" r="2.5" fill="#4AA8FF" stroke={O} strokeWidth="2" /><path d="M9 15l-4.5 1 3-5.5L12 10M17 23l-1 4.5 5.5-3L22 20" fill="#E8434F" stroke={O} strokeWidth="2" strokeLinejoin="round" /><path d="M9.5 22.5L5 27" {...L} /></>],
  ['coffee', 'Coffee', <><path d="M6 12h16v7a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z" fill="#C98A55" stroke={O} strokeWidth="2" strokeLinejoin="round" /><path d="M22 14h2a3 3 0 0 1 0 6h-2.5M11 4.5c-1 1.5 1 2.5 0 4M16 4.5c-1 1.5 1 2.5 0 4" {...L} /></>],
  ['skull', 'Skull', <><path d="M16 4C9.4 4 5 8.4 5 14c0 3.5 1.8 5.6 3.5 6.6V25a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4.4c1.7-1 3.5-3.1 3.5-6.6C27 8.4 22.6 4 16 4z" fill="#F1EEE6" stroke={O} strokeWidth="2" strokeLinejoin="round" /><circle cx="11.5" cy="15" r="2.6" fill={O} /><circle cx="20.5" cy="15" r="2.6" fill={O} /><path d="M13.5 27v-3M18.5 27v-3" {...L} /></>],
  ['sleep', 'Sleepy', face(<><path d="M9 13.5c1.5 1.2 3.5 1.2 5 0M18 13.5c1.5 1.2 3.5 1.2 5 0" {...L} /><ellipse cx="16" cy="21" rx="2" ry="1.6" fill={O} /></>)],
  ['clap', 'Clap', <><path d="M9 23.5l-3-8.5a1.6 1.6 0 0 1 3-1l2 4-3.5-10a1.6 1.6 0 0 1 3-1L14 14l-1.5-6a1.6 1.6 0 0 1 3-.8L18 15l.3-4a1.6 1.6 0 0 1 3.2.3L21 19c-.5 5-4 8-8 7.5-1.7-.2-3.2-1.2-4-3z" fill={Y} stroke={O} strokeWidth="2" strokeLinejoin="round" /><path d="M23 6l1.5-2.5M26 9.5l2.5-1M25.5 14l2.5.5" {...L} /></>],
];

const MAP = new Map(CUSTOM_EMOJI.map(([k, label, svg]) => [k, { label, svg }]));
export const EMOJI_RE = /:nv_([a-z]+):/g;
export const shortcode = (k: string) => `:nv_${k}:`;

const LEGACY: Record<string, string> = {
  '😀': 'smile', '😂': 'lol', '🤣': 'lol', '😅': 'grin', '😉': 'wink', '😎': 'cool', '🤔': 'think', '😮': 'wow', '😢': 'sad', '😭': 'sad',
  '😡': 'mad', '😍': 'love', '🥰': 'love', '❤️': 'heart', '💜': 'heart', '👍': 'thumbsup', '👎': 'thumbsdown', '🔥': 'fire', '🎉': 'party',
  '✅': 'check', '❌': 'cross', '👀': 'eyes', '⭐': 'star', '🌟': 'star', '🚀': 'rocket', '☕': 'coffee', '💀': 'skull', '😴': 'sleep', '👏': 'clap',
};

export function Emoji({ code, size = 20 }: { code: string; size?: number }) {
  const legacy = LEGACY[code];
  const key = (legacy ? `nv_${legacy}` : code).replace(/^:nv_|:$/g, '');
  const e = MAP.get(key) ?? (code.startsWith(':nv_') ? undefined : MAP.get('star'));
  if (!e) return <span className="legacy-reaction" aria-label="Reaction">{code}</span>;
  return <svg className="nv-emoji" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label={e.label}>{e.svg}</svg>;
}
