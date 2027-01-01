import { FormEvent, useCallback, useEffect, useState } from 'react';
import type { Database } from '@/integrations/supabase/types';
import { Profile, errText, supabase } from './lib';
import { Avatar, Modal } from './ui';
import { liveGroupCall } from './groupAudio';

export type Group = Database['public']['Tables']['groups']['Row'];
export type GroupCall = Database['public']['Tables']['group_calls']['Row'];
export type GroupMember = { group_id: string; user_id: string; profile: Profile };

export function useGroups(userId: string) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [calls, setCalls] = useState<GroupCall[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const [g, m, c] = await Promise.all([
      supabase.from('groups').select('*').order('created_at'),
      supabase.from('group_members').select('group_id,user_id,profile:profiles(*)'),
      supabase.from('group_calls').select('*').is('ended_at', null).order('created_at', { ascending: false }),
    ]);
    const e = g.error ?? m.error ?? c.error;
    if (e) return setError(errText(e));
    setError(''); setGroups(g.data ?? []); setMembers((m.data ?? []) as unknown as GroupMember[]); setCalls((c.data ?? []).filter((r) => liveGroupCall(r)));
  }, []);
  useEffect(() => {
    void load();
    const ch = supabase.channel(`my-group-members-${userId}-${Math.random()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_members', filter: `user_id=eq.${userId}` }, () => { void load(); })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_members' }, () => { void load(); })
      .subscribe();
    window.addEventListener('focus', load);
    return () => { window.removeEventListener('focus', load); void supabase.removeChannel(ch); };
  }, [userId, load]);
  const ids = groups.map((g) => g.id).sort().join(',');
  useEffect(() => {
    if (!ids) return;
    let timer = 0;
    const refresh = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { void load(); }, 150); };
    const ch = supabase.channel(`group-list-${userId}-${Math.random()}`);
    for (const id of ids.split(',')) {
      ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${id}` }, refresh);
      ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_members', filter: `group_id=eq.${id}` }, refresh);
      ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_calls', filter: `group_id=eq.${id}` }, refresh);
      ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_calls', filter: `group_id=eq.${id}` }, refresh);
    }
    ch.subscribe((s) => { if (s === 'SUBSCRIBED') void load(); });
    return () => { window.clearTimeout(timer); void supabase.removeChannel(ch); };
  }, [ids, userId, load]);
  return { groups, members, calls, error, load };
}

export function CreateGroup({ friends, onClose, onCreated }: { friends: Profile[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create(e: FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true);
    const r = await supabase.rpc('create_group', { group_name: name.trim(), member_ids: selected });
    setBusy(false);
    if (r.error) setError(errText(r.error)); else onCreated(r.data);
  }
  return <Modal title="Create group" onClose={onClose}><form className="stack" onSubmit={create}>
    <label>Group name<input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <p>Choose up to 9 friends. You can add more later.</p>
    <div className="group-pick">{friends.map((p) => <label key={p.id} className="group-person"><input type="checkbox" aria-label={`Add ${p.display_name}`} checked={selected.includes(p.id)} disabled={!selected.includes(p.id) && selected.length >= 9} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((id) => id !== p.id))} /><Avatar p={p} size={28} /><span>{p.display_name}</span></label>)}</div>
    {!friends.length && <p>Add a friend first to create a group.</p>}
    <button className="primary" disabled={busy || !selected.length || !name.trim()}>{busy ? 'Creating…' : 'Create group'}</button>
    {error && <p role="alert">{error}</p>}
  </form></Modal>;
}

export function GroupSettings({ group, me, members, friends, reload, onClose, onLeft }: { group: Group; me: Profile; members: GroupMember[]; friends: Profile[]; reload: () => Promise<void>; onClose: () => void; onLeft: () => void }) {
  const [name, setName] = useState(group.name);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const owner = group.owner_id === me.id;
  async function act(run: () => PromiseLike<{ error: unknown }>, done?: () => void) {
    if (busy) return; setBusy(true); setError('');
    try { const r = await run(); if (r.error) setError(errText(r.error)); else { await reload(); done?.(); } }
    finally { setBusy(false); }
  }
  return <Modal title="Group members" onClose={onClose}><div className="stack">
    <label>Group name<input value={name} maxLength={40} disabled={!owner} onChange={(e) => setName(e.target.value)} /></label>
    {owner && <button disabled={busy || !name.trim()} onClick={() => { void act(() => supabase.from('groups').update({ name: name.trim() }).eq('id', group.id)); }}>Save group name</button>}
    <p>{members.length} / 10 members</p>
    {members.map((m) => <div className="group-person" key={m.user_id}><Avatar p={m.profile} size={32} /><span className="grow">{m.profile.display_name}{m.user_id === group.owner_id ? ' · Owner' : ''}</span>{owner && m.user_id !== me.id && <button disabled={busy} onClick={() => { void act(() => supabase.rpc('remove_group_member', { gid: group.id, uid: m.user_id })); }}>Remove {m.profile.display_name}</button>}</div>)}
    {members.length < 10 && friends.filter((p) => !members.some((m) => m.user_id === p.id)).map((p) => <button key={p.id} disabled={busy} onClick={() => { void act(() => supabase.rpc('add_group_member', { gid: group.id, uid: p.id })); }}>Add {p.display_name}</button>)}
    <button disabled={busy} onClick={() => { if (window.confirm('Leave this group?')) void act(() => supabase.rpc('leave_group', { gid: group.id }), onLeft); }}>Leave group</button>
    {error && <p role="alert">{error}</p>}
  </div></Modal>;
}