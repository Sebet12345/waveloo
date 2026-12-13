import { CSSProperties, ReactNode, useState } from 'react';
import { BADGES, Friendship, Profile, Role, Status, useAvatarUrl, effectiveProfile, errText, supabase } from './lib';
import { ShowAltToggle, useAltOwners } from './altProfile';
import { Avatar, Dot, NameText } from './ui';
import { BadgeIcon, IconChat } from './icons';

// Pure display; also used as the live preview in settings.
export function CardBody({ p, status, nickname, roles, children }: { p: Profile; status?: Status | undefined; nickname?: string | null | undefined; roles?: Role[] | undefined; children?: ReactNode }) {
  const bannerUrl = useAvatarUrl(p.banner_path);
  const fx = !p.banner_path && p.banner_fx && p.banner_fx !== 'none' ? p.banner_fx : null;
  const banner = p.banner_path && bannerUrl ? { backgroundImage: `url("${bannerUrl}")` } : fx ? ({ '--b1': p.banner_color ?? '#7867FF', '--b2': p.banner_color2 ?? '#FF4D8D' } as CSSProperties) : { background: p.banner_color2 ? `linear-gradient(135deg, ${p.banner_color ?? 'var(--accent)'}, ${p.banner_color2})` : p.banner_color ?? 'var(--accent)' };
  return (
    <div className={`pcard cs-${p.card_style || 'none'}`} style={({ '--fc': p.frame_color ?? undefined } as CSSProperties)}>
      <div className={`pc-banner${fx ? ` bfx-${fx}` : ''}`} style={banner} />
      <div className="pc-av"><span className="av-wrap"><Avatar p={p} size={80} /><Dot s={status} /></span></div>
      <div className="pc-body">
        <h2><NameText name={nickname || p.display_name} p={p} /></h2>
        <small>@{p.username}{p.pronouns ? ` · ${p.pronouns}` : ''}</small>
        {!!p.badges?.length && <div className="pc-badges">{p.badges.map((k) => <span key={k} title={BADGES.find(([x]) => x === k)?.[1]}><BadgeIcon k={k} size={15} /></span>)}</div>}
        {p.custom_status && <p className="pc-status"><IconChat size={15} /> {p.custom_status}</p>}
        {p.bio && <><h3>About me</h3><p className="pc-bio">{p.bio}</p></>}
        {!!roles?.length && <><h3>Roles</h3><div className="chips">{roles.map((r) => <span key={r.id} className="role-chip" style={{ borderColor: r.color }}><i style={{ background: r.color }} />{r.name}</span>)}</div></>}
        {children}
      </div>
    </div>
  );
}

type Props = {
  p: Profile; me: Profile; status?: Status | undefined; nickname?: string | null | undefined; roles?: Role[] | undefined; friendship?: Friendship | undefined; blocked: boolean;
  onMessage: (id: string) => void; onEdit: () => void; onChanged: () => void; onClose: () => void;
};

export default function ProfileCard({ p, me, status, nickname, roles, friendship, blocked, onMessage, onEdit, onChanged, onClose }: Props) {
  const [note, setNote] = useState('');
  const self = p.id === me.id;
  const altOwners = useAltOwners(me.id);
  async function act(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setNote('');
    try { const { error } = await fn(); if (error) throw error; onChanged(); } catch (e) { setNote(errText(e)); }
  }
  const incoming = friendship?.status === 'pending' && friendship.requested_by !== me.id;
  // Erst anzeigen, wenn klar ist, welches Profil gilt (sonst blitzt das Hauptprofil auf).
  if (!altOwners) return null;
  const shown = effectiveProfile(p, !self && altOwners.has(p.id));
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <CardBody p={shown} status={status} nickname={shown === p ? nickname : null} roles={roles}>
        <div className="row-btns pc-actions">
          {self ? <button className="primary" onClick={onEdit}>Edit profile</button> : <>
            {!blocked && <button className="primary" onClick={() => { onMessage(p.id); onClose(); }}>Message</button>}
            {!friendship && !blocked && <button onClick={() => act(() => supabase.rpc('friend_request', { other: p.id }))}>Add friend</button>}
            {incoming && <button onClick={() => act(() => supabase.rpc('friend_request', { other: p.id }))}>Accept request</button>}
            {friendship && !incoming && <button onClick={() => act(() => supabase.rpc('remove_friend', { other: p.id }))}>{friendship.status === 'pending' ? 'Cancel request' : 'Remove friend'}</button>}
            {blocked ? <button onClick={() => act(() => supabase.from('blocks').delete().eq('blocked', p.id))}>Unblock</button>
              : <button className="danger" onClick={() => window.confirm(`Block ${shown.display_name}?`) && act(() => supabase.from('blocks').insert({ blocked: p.id }))}>Block</button>}
          </>}
          <button onClick={onClose}>Close</button>
        </div>
        {!self && !blocked && <ShowAltToggle key={p.id} meId={me.id} viewerId={p.id} />}
        {note && <p role="alert">{note}</p>}
      </CardBody>
    </div>
  );
}
