import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
export { supabase };
export const brand = { name: 'Wavelo', accent: '#7C6CFF' };

export type Profile = {
  id: string; username: string; display_name: string; username_changed_at: string | null;
  avatar_path: string | null; bio: string | null; custom_status: string | null; banner_color: string | null; theme: unknown;
  banner_path: string | null; avatar_frame: string; frame_color: string | null; card_style: string; pronouns: string | null; name_font: string;
  name_effect: string; name_color: string | null; name_color2: string | null; banner_color2: string | null; badges: string[]; banner_fx?: string | null;
  alt_display_name?: string | null; alt_avatar_path?: string | null; alt_banner_path?: string | null;
  alt_banner_color?: string | null; alt_bio?: string | null; alt_pronouns?: string | null;
};

// Zweitprofil: Der Name fällt auf @username zurück, nie auf den Haupt-Anzeigenamen.
// Andere leere alt_-Felder zeigen weiterhin das Hauptprofil.
export function effectiveProfile(p: Profile, useAlt: boolean): Profile {
  if (!useAlt) return p;
  return {
    ...p,
    display_name: p.alt_display_name?.trim() || `@${p.username}`,
    avatar_path: p.alt_avatar_path || p.avatar_path,
    banner_path: p.alt_banner_path || p.banner_path,
    banner_color: p.alt_banner_color || p.banner_color,
    banner_color2: p.alt_banner_color ? null : p.banner_color2,
    bio: p.alt_bio || p.bio,
    pronouns: p.alt_pronouns || p.pronouns,
  };
}

export type Attachment = { path: string; name: string; size: number; type: string };
export type Message = {
  id: number; sender_id: string; body: string; created_at: string; edited_at: string | null;
  conversation_id: string | null; channel_id: string | null; reply_to: number | null; attachments: Attachment[];
};
export type Reaction = { message_id: number; user_id: string; emoji: string };
export type Space = { id: string; name: string; description: string | null; icon_path: string | null; accent: string | null; owner_id: string; default_permissions: string[] };
export type Channel = { id: string; space_id: string; name: string; topic: string | null; category: string | null; kind: 'text' | 'announcement'; position: number };
export type Role = { id: string; space_id: string; name: string; color: string; position: number; permissions: string[] };
export type Member = { space_id: string; user_id: string; nickname: string | null; profile: Profile };
export type Friendship = { user_a: string; user_b: string; requested_by: string; status: 'pending' | 'accepted'; a: Profile; b: Profile };
export type Status = 'online' | 'idle' | 'dnd' | 'invisible';

export const PERMISSIONS: [string, string][] = [
  ['administrator', 'Administrator (everything)'], ['manage_space', 'Manage space'], ['manage_channels', 'Manage channels'],
  ['manage_roles', 'Manage roles'], ['manage_messages', 'Delete others’ messages'], ['kick', 'Kick members'], ['ban', 'Ban members'],
  ['create_invite', 'Create invites'], ['send_messages', 'Send messages'], ['attach_files', 'Attach files'],
  ['add_reactions', 'Add reactions'], ['mention_everyone', 'Use @everyone'],
];

// The avatars bucket is private on Lovable Cloud, so avatars, banners and space icons load through signed URLs.
const avatarCache = new Map<string, { url: string; exp: number }>();
const avatarPending = new Map<string, Promise<string | null>>();
export function avatarUrlAsync(path: string): Promise<string | null> {
  const hit = avatarCache.get(path);
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.url);
  const pending = avatarPending.get(path);
  if (pending) return pending;
  const p = supabase.storage.from('avatars').createSignedUrl(path, 3600).then(({ data }) => {
    avatarPending.delete(path);
    if (!data) return null;
    avatarCache.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60_000 });
    return data.signedUrl;
  });
  avatarPending.set(path, p);
  return p;
}
export function useAvatarUrl(path: string | null | undefined): string | null {
  const cached = path ? avatarCache.get(path) : undefined;
  const [url, setUrl] = useState<string | null>(cached && cached.exp > Date.now() ? cached.url : null);
  useEffect(() => {
    let live = true;
    if (!path) { setUrl(null); return; }
    avatarUrlAsync(path).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [path]);
  return url;
}

const signed = new Map<string, { url: string; exp: number }>();
export async function signedUrl(path: string): Promise<string | null> {
  const hit = signed.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await supabase.storage.from('attachments').createSignedUrl(path, 3600);
  if (!data) return null;
  signed.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60_000 });
  return data.signedUrl;
}

export const safeName = (n: string) => n.replace(/[^\w.\- ]+/g, '_').slice(-80) || 'file';
export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const errText = (e: unknown) => (e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : 'Something went wrong.');
export const hexOk = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

const PREFS = 'nova.prefs';
export type Prefs = { notify: boolean; sound: boolean; volume: number; mic?: string };
const defaultPrefs: Prefs = { notify: true, sound: true, volume: 0.6 };
export const getPrefs = (): Prefs => { try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return defaultPrefs; } };
export const setPrefs = (p: Prefs) => { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* ignore */ } };

export const FRAMES: [string, string][] = [['none', 'None'], ['clean', 'Thin ring'], ['ring', 'Solid ring'], ['sketch', 'Sketch'], ['hex', 'Hexagon'], ['spikes', 'Spikes'], ['gear', 'Gear'], ['sparkle', 'Sparkles'],
  ['cat', 'Cat ears'], ['bunny', 'Bunny ears'], ['horns', 'Horns'], ['angel', 'Angel wings'], ['bat', 'Bat wings'], ['crown', 'Crown'], ['halo', 'Halo'], ['headset', 'Headset'],
  ['santa', 'Santa hat'], ['witch', 'Witch hat'], ['party', 'Party hat'], ['laurel', 'Laurel'], ['flowers', 'Flowers'], ['hearts', 'Hearts'], ['snow', 'Snowflakes'],
  ['aura', 'Aura'], ['comet', 'Comet'], ['fireflies', 'Fireflies'], ['plasma', 'Plasma'], ['inferno', 'Inferno'], ['frost', 'Frost'], ['lightning', 'Lightning'], ['sakura', 'Sakura'], ['cosmos', 'Cosmos'], ['wingsangel', 'Angel wings (flap)'], ['wingsbat', 'Bat wings (flap)'], ['bubbles', 'Bubbles'], ['confetti', 'Confetti'], ['sonar', 'Sonar'], ['ember', 'Embers'],
  ['neonpulse', 'Neon pulse (animated)'], ['cyberpunk', 'Cyberpunk (animated)'], ['royal', 'Royal laurel + crown'], ['flamev2', 'Blazing flames (animated)'], ['diamond', 'Diamond (animated)'], ['pixel8', 'Pixel 8-bit (animated)'],
  // v7: illustrated frames (first 10 follow the frame colour, the rest keep their own colours)
  ['silvercrown', 'Crown ring + sparkles'], ['starduo', 'Twin ring + stars'], ['planetring', 'Planet ring'], ['chainring', 'Chain'], ['pixelheart', 'Pixel ring + heart'], ['leafring', 'Leaf wreath'], ['hudring', 'HUD ring'], ['bladering', 'Blade ring'], ['dripring', 'Slime drip + crown'], ['catneon', 'Neon cat ears'], ['violetflame', 'Violet flames (animated)'], ['goldwings', 'Golden wings + crown (animated)'], ['sakurabloom', 'Cherry blossoms'], ['demonhorns', 'Demon horns'], ['moonclouds', 'Moon & clouds'], ['icecrystal', 'Ice crystals'], ['vinemush', 'Vine & mushrooms'], ['magmarock', 'Lava rock (animated)'], ['ghostdrip', 'Ghost slime'], ['haloclouds', 'Halo & clouds'], ['ninjastar', 'Ninja stars (animated)'], ['creeperblock', 'Pixel grass block'], ['seawave', 'Ocean waves'], ['glitchring', 'Glitch ring (animated)'], ['thornwire', 'Barbed wire'], ['techoctagon', 'Neon octagon'], ['orbitstar', 'Orbit & star']];
export const CARD_STYLES: [string, string][] = [['none', 'Plain'], ['solid', 'Solid'], ['gradient', 'Gradient'], ['neon', 'Neon glow'], ['dashed', 'Dashed'], ['double', 'Double'], ['glass', 'Glass'], ['rainbow', 'Rainbow'], ['aurora', 'Aurora'],
  ['spin', 'Spinning border (animated)'], ['cyber', 'Cyber (animated)'], ['pulse', 'Pulse glow (animated)'], ['frost', 'Frost (animated)'], ['shine', 'Shine (animated)'], ['fire', 'Fire (animated)']];
export const BANNER_FX: [string, string][] = [['none', 'None (plain colours)'], ['aurora', 'Aurora flow'], ['waves', 'Waves'], ['stars', 'Starfield'], ['rain', 'Rain'], ['grid', 'Cyber grid'], ['lava', 'Lava'], ['shimmer', 'Shimmer'], ['galaxy', 'Galaxy'], ['matrix', 'Matrix rain'], ['synthwave', 'Synthwave'], ['clouds', 'Drifting clouds']];
// Ready-made banners: one click sets banner_color, banner_color2 and banner_fx (no DB change needed).
export const BANNER_PRESETS: { id: string; label: string; color: string; color2: string; fx: string }[] = [
  { id: 'sunset', label: 'Sunset', color: '#ff7e5f', color2: '#7b2ff7', fx: 'aurora' },
  { id: 'ocean', label: 'Ocean', color: '#0f2027', color2: '#00c6ff', fx: 'waves' },
  { id: 'night', label: 'Starry night', color: '#101a3d', color2: '#05060f', fx: 'stars' },
  { id: 'retro', label: 'Retro 80s', color: '#14002e', color2: '#ff2e97', fx: 'synthwave' },
  { id: 'hacker', label: 'Hacker', color: '#00140a', color2: '#00ff66', fx: 'matrix' },
  { id: 'sky', label: 'Sky', color: '#4da3ff', color2: '#cfeeff', fx: 'clouds' },
  { id: 'lava', label: 'Lava', color: '#3a0a00', color2: '#ff5a00', fx: 'lava' },
];
// Fonts for display names only. Lookalikes from Google Fonts: the real Minecraft / GTA fonts are not freely licensed.
export const NAME_FONTS: [string, string][] = [['default', 'Default'], ['pixel', 'Pixel (Minecraft-style)'], ['blocky', 'Blocky pixel'], ['terminal', 'Terminal'], ['heavy', 'GTA-style'], ['comic', 'Comic'], ['marker', 'Marker'],
  ['script', 'Script'], ['hand', 'Handwriting'], ['horror', 'Horror'], ['future', 'Futuristic'], ['elegant', 'Elegant'], ['bubble', 'Bubble']];
export const NAME_EFFECTS: [string, string][] = [['none', 'None'], ['gradient', 'Gradient'], ['shimmer', 'Shimmer'], ['glow', 'Glow'], ['rainbow', 'Rainbow (animated)'], ['glitch', 'Glitch (animated)'], ['fire', 'Fire (animated)'], ['neon', 'Neon sign']];
export const BADGES: [string, string][] = [['star', 'Star'], ['bolt', 'Bolt'], ['heart', 'Heart'], ['moon', 'Night owl'], ['flame', 'Flame']];
export async function downloadFile(url: string, name: string) {
  try {
    const blob = await (await fetch(url)).blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  } catch { window.location.href = url; }
}
