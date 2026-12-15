import type { SVGProps } from 'react';

// Line icons drawn for Nova. The UI uses these instead of emoji glyphs.
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
type I = SVGProps<SVGSVGElement> & { size?: number };
const Svg = ({ size = 18, children, ...r }: I) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...P} {...r}>{children}</svg>;

export const IconSettings = (p: I) => <Svg {...p}><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></Svg>;
export const IconUsers = (p: I) => <Svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5" /><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.6.6 2.7 2.2 3 4.7" /></Svg>;
export const IconPlus = (p: I) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const IconClose = (p: I) => <Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const IconReply = (p: I) => <Svg {...p}><path d="M9 7L4 12l5 5" /><path d="M4 12h9a7 7 0 0 1 7 7" /></Svg>;
export const IconEdit = (p: I) => <Svg {...p}><path d="M14.5 5.5l4 4L9 19H5v-4z" /><path d="M13 7l4 4" /></Svg>;
export const IconTrash = (p: I) => <Svg {...p}><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /><path d="M10 11v5M14 11v5" /></Svg>;
export const IconSmile = (p: I) => <Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M8.5 14.2c1.9 2.2 5.1 2.2 7 0" /><path d="M9 9.5v.5M15 9.5v.5" /></Svg>;
export const IconClip = (p: I) => <Svg {...p}><path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7-7L13 4.5a3.4 3.4 0 0 1 4.8 4.8l-7.5 7.5a1.7 1.7 0 0 1-2.4-2.4L15 7.3" /></Svg>;
export const IconChat = (p: I) => <Svg {...p}><path d="M5 5h14v10H10l-5 4z" /></Svg>;
export const IconMenu = (p: I) => <Svg {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>;
export const IconRotate = (p: I) => <Svg {...p}><path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6" /></Svg>;
export const IconCamera = (p: I) => <Svg {...p}><path d="M4 7h4l1.5-2h5L16 7h4v12H4z" /><circle cx="12" cy="13" r="3.5" /></Svg>;
export const IconHash = (p: I) => <Svg {...p}><path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" /></Svg>;
export const IconPhone = (p: I) => <Svg {...p}><path d="M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z" /></Svg>;
export const IconPhoneOff = (p: I) => <Svg {...p}><path d="M3 14.5c5.5-5 12.500-5 18 0l-2 2.500-3.500-1.500v-2.500a10 10 0 0 0-7 0v2.500L5 17z" /></Svg>;
export const IconMic = (p: I) => <Svg {...p}><rect x="9" y="3.5" width="6" height="10.5" rx="3" /><path d="M5.5 11.500a6.500 6.500 0 0 0 13 0M12 18v2.500" /></Svg>;
export const IconMicOff = (p: I) => <Svg {...p}><rect x="9" y="3.5" width="6" height="10.5" rx="3" /><path d="M5.5 11.500a6.500 6.500 0 0 0 13 0M12 18v2.500M4 4l16 16" /></Svg>;
export const IconVideo = (p: I) => <Svg {...p}><rect x="3" y="6.5" width="12" height="11" rx="2" /><path d="M15 10.5l6-3v9l-6-3" /></Svg>;
export const IconVideoOff = (p: I) => <Svg {...p}><rect x="3" y="6.5" width="12" height="11" rx="2" /><path d="M15 10.5l6-3v9l-6-3M4 4l16 16" /></Svg>;
export const IconScreen = (p: I) => <Svg {...p}><rect x="3" y="4.5" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 16.5V20M12 13V8M9.5 10.5L12 8l2.5 2.5" /></Svg>;
export const IconFullscreen = (p: I) => <Svg {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Svg>;
export const IconMinimize = (p: I) => <Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>;
export const IconExpand = (p: I) => <Svg {...p}><path d="M6 15l6-6 6 6" /></Svg>;

const BADGE_PATHS: Record<string, string> = {
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z',
  bolt: 'M13 3L5 13.5h6L10 21l8-10.5h-6z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  moon: 'M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9z',
  flame: 'M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.2.2 1.6 1 2.2 1.8 2.2C11 8.6 11.3 5.5 12 3z',
  diamond: 'M12 3l7 8-7 10-7-10zM5 11h14',
};
export const BadgeIcon = ({ k, ...p }: I & { k: string }) => <Svg {...p}><path d={BADGE_PATHS[k] ?? BADGE_PATHS['star']} /></Svg>;
export const IconGame = (p: I) => <Svg {...p}><rect x="2.5" y="7" width="19" height="10" rx="5" /><path d="M7.5 10.2v3.6M5.7 12h3.6M15.5 10.8v.4M18 13v.4" /></Svg>;
