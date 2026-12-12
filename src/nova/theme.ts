import { useSyncExternalStore } from 'react';

export type Theme = {
  preset: string; accent: string; bg: string; side: string; panel: string; line: string; text: string; muted: string;
  font: 'system' | 'serif' | 'mono' | 'rounded'; fontSize: number; radius: number; sidebar: number;
  density: 'cozy' | 'compact'; layout: 'flat' | 'bubbles'; time24: boolean; animations: boolean; showAvatars: boolean;
  customCss: string;
};

type Colors = Pick<Theme, 'accent' | 'bg' | 'side' | 'panel' | 'line' | 'text' | 'muted'>;

export const presets: Record<string, Colors> = {
  Wavelo: { accent: '#7C6CFF', bg: '#0D0E12', side: '#13151B', panel: '#1B1E26', line: '#2A2E3A', text: '#ECEEF4', muted: '#8A90A2' },
  Graphite: { accent: '#3DDC97', bg: '#101112', side: '#161819', panel: '#202324', line: '#2E3234', text: '#EEF1F0', muted: '#8E9794' },
  Rose: { accent: '#FF5C8A', bg: '#120E11', side: '#191317', panel: '#241A20', line: '#38262E', text: '#F6ECF0', muted: '#A38F98' },
  Midnight: { accent: '#4DA3FF', bg: '#0A0F1E', side: '#0F1730', panel: '#152041', line: '#223059', text: '#E8EEFF', muted: '#8A98C4' },
  AMOLED: { accent: '#FF4D8D', bg: '#000000', side: '#080808', panel: '#121212', line: '#222222', text: '#FFFFFF', muted: '#8E8E8E' },
  Forest: { accent: '#4CC38A', bg: '#0F1512', side: '#141D18', panel: '#1B2820', line: '#26372D', text: '#E9F5EE', muted: '#8FA89A' },
  Sunset: { accent: '#FF8A4C', bg: '#1A1214', side: '#221619', panel: '#2D1D21', line: '#442A30', text: '#FFF1EC', muted: '#B89A9A' },
  Paper: { accent: '#5B4BDB', bg: '#F6F5F1', side: '#ECEAE3', panel: '#FFFFFF', line: '#D9D6CC', text: '#1D1D22', muted: '#6C6C78' },
  Snow: { accent: '#2F7BFF', bg: '#FFFFFF', side: '#F2F4F8', panel: '#E8ECF3', line: '#D5DBE6', text: '#14171F', muted: '#5F6B7F' },
};

export const defaultTheme: Theme = {
  preset: 'Wavelo', ...(presets['Wavelo'] as Colors), font: 'system', fontSize: 14, radius: 8, sidebar: 250,
  density: 'cozy', layout: 'flat', time24: true, animations: true, showAvatars: true, customCss: '',
};

const fonts: Record<Theme['font'], string> = {
  system: '"Segoe UI Variable","Segoe UI",system-ui,sans-serif',
  serif: 'Georgia,"Times New Roman",serif',
  mono: 'ui-monospace,Consolas,"Cascadia Mono",monospace',
  rounded: '"Nunito","Varela Round","Segoe UI",system-ui,sans-serif',
};

// Imported themes are untrusted text: no @import and no remote url() (those would load things from the internet).
export function cleanCss(css: string): string {
  return css.slice(0, 20000).replace(/@import[^;]*;?/gi, '').replace(/url\(\s*['"]?\s*(https?:)?\/\//gi, 'blocked(');
}

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === 'number' && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d);

// Accepts anything (localStorage, profile row, imported file) and returns a valid theme.
export function normalize(raw: unknown): Theme {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = defaultTheme;
  // Themes saved before the rename still carry the old preset name.
  const preset = r['preset'] === 'Nova' ? 'Wavelo' : r['preset'];
  const named = typeof preset === 'string' ? presets[preset] : undefined;
  const color = (k: keyof Colors) => named?.[k] ?? (isHex(r[k]) ? (r[k] as string) : d[k]);
  return {
    preset: typeof preset === 'string' ? preset.slice(0, 30) : 'Custom',
    accent: color('accent'), bg: color('bg'), side: color('side'), panel: color('panel'), line: color('line'), text: color('text'), muted: color('muted'),
    font: r['font'] === 'serif' || r['font'] === 'mono' || r['font'] === 'rounded' ? r['font'] : 'system',
    fontSize: clamp(r['fontSize'], 11, 20, d.fontSize), radius: clamp(r['radius'], 0, 28, d.radius), sidebar: clamp(r['sidebar'], 200, 360, d.sidebar),
    density: r['density'] === 'compact' ? 'compact' : 'cozy', layout: r['layout'] === 'bubbles' ? 'bubbles' : 'flat',
    time24: r['time24'] !== false, animations: r['animations'] !== false, showAvatars: r['showAvatars'] !== false,
    customCss: typeof r['customCss'] === 'string' ? cleanCss(r['customCss']) : '',
  };
}

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

export function applyTheme(t: Theme) {
  const s = document.documentElement.style;
  (['accent', 'bg', 'side', 'panel', 'line', 'text', 'muted'] as const).forEach((k) => s.setProperty(`--${k}`, t[k]));
  s.setProperty('--radius', `${t.radius}px`);
  s.setProperty('--side-w', `${t.sidebar}px`);
  s.setProperty('--font', fonts[t.font]);
  s.setProperty('--gap', t.density === 'compact' ? '2px' : '12px');
  s.setProperty('--accent-ink', lum(t.accent) > 0.48 ? '#19170F' : '#FFFFFF');
  s.fontSize = `${t.fontSize}px`;
  s.colorScheme = lum(t.bg) > 0.5 ? 'light' : 'dark';
  document.documentElement.dataset['layout'] = t.layout;
  document.documentElement.dataset['motion'] = t.animations ? 'on' : 'off';
  let el = document.getElementById('nova-custom-css') as HTMLStyleElement | null;
  if (!el) { el = document.createElement('style'); el.id = 'nova-custom-css'; document.head.appendChild(el); }
  el.textContent = t.customCss;
}

const KEY = 'nova.theme';
function load(): Theme {
  try { return normalize(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaultTheme; }
}

let current = load();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const getTheme = () => current;
export function setTheme(patch: Partial<Theme>) {
  current = normalize({ ...current, ...patch });
  applyTheme(current);
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage full or disabled */ }
  emit();
}
export const useTheme = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getTheme);
export const initTheme = () => applyTheme(current);
export const exportTheme = (t: Theme) => JSON.stringify({ nova_theme: 1, ...t }, null, 2);
export function importTheme(text: string): Theme {
  const data = JSON.parse(text);
  if (!data || data.nova_theme !== 1) throw new Error('This is not a Wavelo theme file.');
  return normalize(data);
}
