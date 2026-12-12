import { ChangeEvent, useCallback, useEffect, useState } from 'react';
import { Channel, Member, PERMISSIONS, Profile, Role, Space, errText, hexOk, supabase } from './lib';
import { Avatar, Modal, Tabs } from './ui';

type Props = {
  space: Space; me: Profile; channels: Channel[]; roles: Role[]; members: Member[]; memberRoles: Map<string, string[]>;
  can: (perm: string) => boolean; reload: () => void; onClose: () => void; onGone: () => void;
};
type Run = (fn: () => PromiseLike<{ error: { message: string } | null }>) => void;
type Invite = { code: string; uses: number; max_uses: number | null; expires_at: string | null };
type Ban = { user_id: string; reason: string | null; profile?: Profile | undefined };

function PermBoxes({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  return <div className="perms">{PERMISSIONS.map(([k, label]) => (
    <label key={k} className="check"><input type="checkbox" disabled={disabled} checked={value.includes(k)}
      onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} />{label}</label>))}</div>;
}

function ChannelRow({ c, run }: { c: Channel; run: Run }) {
  const [f, setF] = useState({ name: c.name, topic: c.topic ?? '', category: c.category ?? '', position: c.position });
  return (
    <div className="card-row">
      <input aria-label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-') })} />
      <input aria-label="Category" placeholder="Category" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
      <input aria-label="Topic" placeholder="Topic" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} />
      <input aria-label="Position" type="number" className="num" value={f.position} onChange={(e) => setF({ ...f, position: Number(e.target.value) })} />
      <button onClick={() => run(() => supabase.from('channels').update({ name: f.name, topic: f.topic || null, category: f.category || null, position: f.position }).eq('id', c.id))}>Save</button>
      <button className="danger" onClick={() => window.confirm(`Delete #${c.name} and all its messages?`) && run(() => supabase.from('channels').delete().eq('id', c.id))}>Delete</button>
    </div>
  );
}

function RoleEditor({ r, run }: { r: Role; run: Run }) {
  const [f, setF] = useState(r);
  return (
    <div className="stack role-edit">
      <div className="card-row">
        <input aria-label="Role name" value={f.name} maxLength={32} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input aria-label="Colour" type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} />
        <input aria-label="Position" title="Higher = more powerful" type="number" min={1} className="num" value={f.position} onChange={(e) => setF({ ...f, position: Math.max(1, Number(e.target.value)) })} />
      </div>
      <PermBoxes value={f.permissions} onChange={(permissions) => setF({ ...f, permissions })} />
      <div className="row-btns">
        <button className="primary" onClick={() => run(() => supabase.from('roles').update({ name: f.name.trim(), color: f.color, position: f.position, permissions: f.permissions }).eq('id', r.id))}>Save role</button>
        <button className="danger" onClick={() => window.confirm(`Delete role ${r.name}?`) && run(() => supabase.from('roles').delete().eq('id', r.id))}>Delete</button>
      </div>
    </div>
  );
}

export default function SpaceSettings({ space, me, channels, roles, members, memberRoles, can, reload, onClose, onGone }: Props) {
  const owner = space.owner_id === me.id;
  const tabs = ['Members', ...(can('manage_space') ? ['Overview'] : []), ...(can('manage_channels') ? ['Channels'] : []), ...(can('manage_roles') ? ['Roles'] : []),
    ...(can('create_invite') ? ['Invites'] : []), ...(can('ban') ? ['Bans'] : [])];
  const [tab, setTab] = useState(tabs.includes('Overview') ? 'Overview' : 'Members');
  const [note, setNote] = useState('');
  const [ov, setOv] = useState({ name: space.name, description: space.description ?? '', accent: space.accent ?? '' });
  const [perms, setPerms] = useState(space.default_permissions);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [bans, setBans] = useState<Ban[]>([]);
  const [maxUses, setMaxUses] = useState('');
  const [expiry, setExpiry] = useState('');
  const [roleId, setRoleId] = useState<string>();
  const [newCh, setNewCh] = useState('');

  const run = useCallback(async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok = 'Saved.') => {
    setNote('');
    try { const { error } = await fn(); if (error) throw error; setNote(ok); reload(); } catch (e) { setNote(errText(e)); }
  }, [reload]);

  const loadExtra = useCallback(async () => {
    if (can('create_invite')) { const r = await supabase.from('invites').select('code, uses, max_uses, expires_at').eq('space_id', space.id).order('created_at', { ascending: false }); setInvites((r.data ?? []) as Invite[]); }
    if (can('ban')) {
      const r = await supabase.from('bans').select('user_id, reason').eq('space_id', space.id);
      const list = (r.data ?? []) as Ban[];
      if (list.length) { const p = await supabase.from('profiles').select('*').in('id', list.map((b) => b.user_id)); const m = new Map((p.data as Profile[] ?? []).map((x) => [x.id, x])); list.forEach((b) => { b.profile = m.get(b.user_id); }); }
      setBans(list);
    }
  }, [space.id, can]);
  useEffect(() => { loadExtra(); }, [loadExtra]);

  const icon = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    run(async () => {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 2097152) return { error: { message: 'Use a PNG/JPEG/WebP/GIF under 2 MB.' } };
      const path = `spaces/${space.id}/${Date.now()}.${file.type.split('/')[1]}`;
      const up = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type });
      if (up.error) return { error: up.error };
      return supabase.from('spaces').update({ icon_path: path }).eq('id', space.id);
    }, 'Icon updated.');
  };
  async function copy(code: string) { try { await navigator.clipboard.writeText(code); setNote(`Copied ${code}`); } catch { setNote(code); } }
  const role = roles.find((r) => r.id === roleId);
  const sortedRoles = [...roles].sort((a, b) => b.position - a.position);

  return (
    <Modal title={`${space.name} – settings`} onClose={onClose} wide>
      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setNote(''); }} />

      {tab === 'Overview' && (
        <div className="stack">
          <label>Name<input maxLength={40} value={ov.name} onChange={(e) => setOv({ ...ov, name: e.target.value })} /></label>
          <label>Description<textarea rows={2} maxLength={300} value={ov.description} onChange={(e) => setOv({ ...ov, description: e.target.value })} /></label>
          <label className="color">Space accent colour (replaces your accent inside this space)
            <span><input type="color" value={hexOk(ov.accent) ? ov.accent : '#7867FF'} onChange={(e) => setOv({ ...ov, accent: e.target.value })} /> <button type="button" onClick={() => setOv({ ...ov, accent: '' })}>None</button></span></label>
          <label className="btn">Upload icon<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={icon} /></label>
          <button className="primary" onClick={() => run(() => supabase.from('spaces').update({ name: ov.name.trim(), description: ov.description.trim() || null, accent: hexOk(ov.accent) ? ov.accent : null }).eq('id', space.id))}>Save</button>
          <h3>Default permissions (everyone)</h3>
          <PermBoxes value={perms} onChange={setPerms} disabled={!owner} />
          {owner ? <button onClick={() => run(() => supabase.from('spaces').update({ default_permissions: perms }).eq('id', space.id))}>Save default permissions</button> : <small>Only the owner can change these.</small>}
          {owner && <button className="danger" onClick={() => { if (window.prompt(`Type "${space.name}" to delete this space forever.`) === space.name) run(() => supabase.from('spaces').delete().eq('id', space.id), 'Deleted.').then(onGone); }}>Delete space</button>}
        </div>
      )}

      {tab === 'Channels' && (
        <div className="stack">
          {[...channels].sort((a, b) => a.position - b.position).map((c) => <ChannelRow key={c.id} c={c} run={run} />)}
          <form className="card-row" onSubmit={(e) => { e.preventDefault(); if (!newCh) return; run(() => supabase.from('channels').insert({ space_id: space.id, name: newCh, category: 'Text', position: channels.length }), 'Channel created.'); setNewCh(''); }}>
            <input placeholder="new-channel" value={newCh} onChange={(e) => setNewCh(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-'))} /><button>Add channel</button>
          </form>
        </div>
      )}

      {tab === 'Roles' && (
        <div className="stack">
          <div className="chips">{sortedRoles.map((r) => <button key={r.id} className={r.id === roleId ? 'on' : ''} style={{ borderColor: r.color }} onClick={() => setRoleId(r.id)}>{r.name} <small>#{r.position}</small></button>)}
            <button onClick={() => run(() => supabase.from('roles').insert({ space_id: space.id, name: 'New role', position: 1, permissions: [] }), 'Role created.')}>＋ New role</button></div>
          {role ? <RoleEditor key={role.id + JSON.stringify(role)} r={role} run={run} /> : <small>Pick a role. Members with a higher position outrank lower ones (kick, ban, assigning roles).</small>}
        </div>
      )}

      {tab === 'Members' && (
        <div className="stack">
          {members.map((m) => {
            const mine = memberRoles.get(m.user_id) ?? [];
            const self = m.user_id === me.id; const isOwner = m.user_id === space.owner_id;
            return (
              <div key={m.user_id} className="card-row">
                <Avatar p={m.profile} size={28} /><b className="grow">{m.nickname || m.profile.display_name}<small>@{m.profile.username}{isOwner ? ' · owner' : ''}</small></b>
                {can('manage_roles') && <div className="chips">{sortedRoles.map((r) => (
                  <button key={r.id} className={mine.includes(r.id) ? 'on' : ''} style={{ borderColor: r.color }}
                    onClick={() => run(() => supabase.rpc('set_member_role', { sid: space.id, uid: m.user_id, rid: r.id, on_off: !mine.includes(r.id) }))}>{r.name}</button>))}</div>}
                {!self && !isOwner && can('kick') && <button onClick={() => window.confirm(`Kick ${m.profile.display_name}?`) && run(() => supabase.rpc('kick_member', { sid: space.id, uid: m.user_id }), 'Kicked.')}>Kick</button>}
                {!self && !isOwner && can('ban') && <button className="danger" onClick={() => window.confirm(`Ban ${m.profile.display_name}?`) && run(() => supabase.rpc('kick_member', { sid: space.id, uid: m.user_id, do_ban: true }), 'Banned.').then(loadExtra)}>Ban</button>}
              </div>
            );
          })}
          {!owner && <button className="danger" onClick={() => window.confirm('Leave this space?') && run(() => supabase.rpc('leave_space', { sid: space.id }), 'Left.').then(onGone)}>Leave space</button>}
        </div>
      )}

      {tab === 'Invites' && (
        <div className="stack">
          <div className="card-row">
            <select aria-label="Max uses" value={maxUses} onChange={(e) => setMaxUses(e.target.value)}><option value="">Unlimited uses</option><option value="1">1 use</option><option value="5">5 uses</option><option value="25">25 uses</option></select>
            <select aria-label="Expires" value={expiry} onChange={(e) => setExpiry(e.target.value)}><option value="">Never expires</option><option value="1">1 day</option><option value="7">7 days</option></select>
            <button className="primary" onClick={() => run(async () => {
              const r = await supabase.from('invites').insert({ space_id: space.id, max_uses: maxUses ? Number(maxUses) : null, expires_at: expiry ? new Date(Date.now() + Number(expiry) * 864e5).toISOString() : null });
              await loadExtra(); return r;
            }, 'Invite created.')}>Create invite</button>
          </div>
          {invites.map((i) => (
            <div key={i.code} className="card-row"><code className="grow">{i.code}</code><small>{i.uses}{i.max_uses ? `/${i.max_uses}` : ''} uses{i.expires_at ? ` · until ${new Date(i.expires_at).toLocaleDateString()}` : ''}</small>
              <button onClick={() => copy(i.code)}>Copy</button><button className="danger" onClick={() => run(async () => { const r = await supabase.from('invites').delete().eq('code', i.code); await loadExtra(); return r; }, 'Deleted.')}>Delete</button></div>))}
          {!invites.length && <small>No invites yet. Share the code; others join with “Join a space”.</small>}
        </div>
      )}

      {tab === 'Bans' && (
        <div className="stack">
          {bans.map((b) => <div key={b.user_id} className="card-row"><b className="grow">{b.profile?.display_name ?? b.user_id}<small>@{b.profile?.username}</small></b>
            <button onClick={() => run(async () => { const r = await supabase.rpc('unban_member', { sid: space.id, uid: b.user_id }); await loadExtra(); return r; }, 'Unbanned.')}>Unban</button></div>)}
          {!bans.length && <small>Nobody is banned.</small>}
        </div>
      )}
      {note && <p role="status">{note}</p>}
    </Modal>
  );
}
