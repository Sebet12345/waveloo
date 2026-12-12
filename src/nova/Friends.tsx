import { FormEvent, ReactNode, useState } from 'react';
import { Friendship, Profile, Status, errText, supabase } from './lib';
import { Avatar, Dot, NameText, Tabs } from './ui';

type Props = {
  me: Profile; friends: Friendship[]; blockedProfiles: Profile[]; presence: Map<string, Status>;
  openDm: (id: string) => void; reload: () => void; onProfile: (p: Profile) => void;
};

export default function Friends({ me, friends, blockedProfiles, presence, openDm, reload, onProfile }: Props) {
  const [tab, setTab] = useState('Online');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const other = (f: Friendship) => (f.a.id === me.id ? f.b : f.a);
  const accepted = friends.filter((f) => f.status === 'accepted');
  const pending = friends.filter((f) => f.status === 'pending');

  async function act(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setNote('');
    try { const { error } = await fn(); if (error) throw error; reload(); } catch (e) { setNote(errText(e)); }
  }
  async function add(e: FormEvent) {
    e.preventDefault(); setNote('');
    const term = name.trim().replace(/^@/, '');
    const found = await supabase.rpc('find_user_id', { name: term });
    if (!found.data) return setNote(found.error?.message ?? 'User not found.');
    await act(() => supabase.rpc('friend_request', { other: found.data }));
    setName(''); setNote('Request sent (or accepted if they had already asked you).');
  }

  const row = (p: Profile, buttons: ReactNode) => (
    <div className="card-row" key={p.id}>
      <button className="plain" onClick={() => onProfile(p)}><span className="av-wrap"><Avatar p={p} size={36} /><Dot s={presence.get(p.id)} /></span></button>
      <b className="grow"><NameText name={p.display_name} p={p} /><small>@{p.username}{p.custom_status ? ` · ${p.custom_status}` : ''}</small></b>{buttons}
    </div>);

  return (
    <main className="friends-page">
      <header className="pane-head friends-head"><div><b>Friends</b><small>Your people, requests and blocks</small></div><Tabs tabs={['Online', 'All', 'Pending', 'Blocked']} value={tab} onChange={setTab} /></header>
      <div className="friend-add">
        <form onSubmit={add}>
          <label htmlFor="friend-name">Add a friend</label>
          <div><input id="friend-name" placeholder="Exact username" value={name} onChange={(e) => setName(e.target.value)} /><button className="primary">Send request</button></div>
          <small>Use their full username, without guessing from a list of strangers.</small>
        </form>
        {note && <p role="status">{note}</p>}
      </div>
      <section className="friends-list">
        {tab !== 'Pending' && tab !== 'Blocked' && accepted.map(other).filter((p) => tab === 'All' || presence.has(p.id)).map((p) =>
          row(p, <div className="friend-actions"><button onClick={() => openDm(p.id)}>Message</button><button onClick={() => act(() => supabase.rpc('remove_friend', { other: p.id }))}>Remove</button>
            <button className="danger" onClick={() => window.confirm(`Block ${p.display_name}?`) && act(() => supabase.from('blocks').insert({ blocked: p.id }))}>Block</button></div>))}
        {tab === 'Pending' && pending.map((f) => { const p = other(f); const incoming = f.requested_by !== me.id;
          return row(p, <div className="friend-actions">{incoming && <button className="primary" onClick={() => act(() => supabase.rpc('friend_request', { other: p.id }))}>Accept</button>}
            <button onClick={() => act(() => supabase.rpc('remove_friend', { other: p.id }))}>{incoming ? 'Decline' : 'Cancel'}</button></div>); })}
        {tab === 'Blocked' && blockedProfiles.map((p) => row(p, <button onClick={() => act(() => supabase.from('blocks').delete().eq('blocked', p.id))}>Unblock</button>))}
        {tab === 'Online' && !accepted.some((f) => presence.has(other(f).id)) && <p className="empty">Nobody’s online right now.</p>}
        {tab === 'All' && !accepted.length && <p className="empty">Your accepted friends will appear here.</p>}
        {tab === 'Pending' && !pending.length && <p className="empty">No pending requests.</p>}
        {tab === 'Blocked' && !blockedProfiles.length && <p className="empty">You haven’t blocked anyone.</p>}
      </section>
    </main>
  );
}
