import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import { Profile, Status, downloadFile, hexOk, useAvatarUrl } from './lib';
import { CUSTOM_EMOJI, Emoji, shortcode } from './emojis';
import { IconClose } from './icons';
import { frameById } from './frames';

// Display name in the font the person picked (names only, not the rest of the UI).
export function NameText({ name, font, p }: { name: string; font?: string | null | undefined; p?: Profile | null | undefined }) {
  const f = p ? p.name_font : font;
  const eff = p?.name_effect && p.name_effect !== 'none' ? p.name_effect : null;
  const cls = [f && f !== 'default' ? `nf nf-${f}` : '', eff ? `ne ne-${eff}` : ''].filter(Boolean).join(' ') || undefined;
  const style = eff ? ({ '--n1': p?.name_color ?? undefined, '--n2': p?.name_color2 ?? undefined } as CSSProperties) : undefined;
  return <span className={cls} style={style}>{name}</span>;
}

const SWATCHES = ['#FF5D5D', '#FF8A4C', '#F5B53F', '#7C6CFF', '#E8E15A', '#9BDB4D', '#3FCF8E', '#2DD4BF', '#4DA3FF', '#2F7BFF', '#7867FF', '#A855F7', '#E879F9', '#FF4D8D', '#FFFFFF', '#B4B8C4', '#6B7080', '#000000'];
// Easy colour picking: tap a swatch, or type a hex code, or use the full picker.
export function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  return (
    <div className="cpick">
      <button type="button" className="cpick-head" aria-expanded={open} onClick={() => setOpen(!open)}><span>{label}</span><i style={{ background: value }} /></button>
      {open && <div className="cpick-body">
        <div className="swatches">{SWATCHES.map((c) => <button type="button" key={c} aria-label={c} className={c.toLowerCase() === value.toLowerCase() ? 'on' : ''} style={{ background: c }} onClick={() => onChange(c)} />)}</div>
        <div className="cpick-row">
          <input aria-label="Hex colour" value={hex} maxLength={7} onChange={(e) => { const v = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`; setHex(v); if (hexOk(v)) onChange(v); }} />
          <input type="color" aria-label="Custom colour" value={hexOk(value) ? value : '#7867FF'} onChange={(e) => onChange(e.target.value)} />
        </div>
      </div>}
    </div>
  );
}

// Opens images inside Nova instead of a new browser tab.
export function Lightbox({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="lightbox" role="dialog" aria-label={name} onClick={onClose}>
      <div className="lb-bar" onClick={(e) => e.stopPropagation()}><b className="grow">{name}</b><button onClick={() => downloadFile(url, name)}>Download</button><button className="icon-btn" aria-label="Close" onClick={onClose}><IconClose /></button></div>
      <img src={url} alt={name} onClick={(e) => e.stopPropagation()} />
    </div>
  );
}

export function Avatar({ p, name, path, size = 36, color, frame }: { p?: Profile | null | undefined; name?: string; path?: string | null; size?: number; color?: string; frame?: { style: string; color: string | null } }) {
  const label = (p?.display_name ?? name ?? '?').trim();
  const src = useAvatarUrl(p ? p.avatar_path : path ?? null);
  const style = { width: size, height: size, fontSize: size * 0.42, background: color ?? 'var(--accent)' };
  const img = src ? <img className="avatar" style={style} src={src} alt="" /> : <span className="avatar" style={style}>{label.slice(0, 1).toUpperCase()}</span>;
  const f = frame ?? (p ? { style: p.avatar_frame, color: p.frame_color } : null);
  if (!f || !f.style || f.style === 'none') return img;
  const pad = Math.max(2, Math.round(size * 0.09));
  const def = frameById(f.style);
  if (def?.img) return <span className="frame fr-img" style={{ width: size, height: size }}>{img}<img className="frame-img" src={def.img} alt="" style={{ transform: `scale(${def.scale ?? 1.3})` }} /></span>;
  return <span className={`frame fr-${f.style}`} style={({ padding: pad, '--fc': f.color ?? undefined } as CSSProperties)}>{img}</span>;
}

export const Dot = ({ s }: { s?: Status | undefined }) => <i className={`dot ${s ?? 'offline'}`} title={s ?? 'offline'} />;

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <header><b>{title}</b><button className="x icon-btn" onClick={onClose} aria-label="Close"><IconClose /></button></header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: string[]; value: string; onChange: (t: string) => void }) {
  return <div className="tabs" role="tablist">{tabs.map((t) => <button key={t} role="tab" aria-selected={t === value} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>{t}</button>)}</div>;
}

export function EmojiPicker({ onPick }: { onPick: (e: string) => void }) {
  return <div className="emoji-pop" role="group" aria-label="Wavelo emoji">{CUSTOM_EMOJI.map(([key, label]) => (
    <button key={key} type="button" title={label} aria-label={label} onClick={() => onPick(shortcode(key))}><Emoji code={shortcode(key)} size={26} /></button>
  ))}</div>;
}

export function AvatarImg({ path, alt }: { path: string; alt: string }) {
  const src = useAvatarUrl(path);
  return src ? <img src={src} alt={alt} /> : <span>{alt.slice(0, 2).toUpperCase()}</span>;
}
