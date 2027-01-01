import { CSSProperties, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Channel, Friendship, Member, Message, Profile, Role, Space, Status, brand, effectiveProfile, errText, getPrefs, supabase } from './lib';
import { getTheme, normalize, setTheme, useTheme } from './theme';
import Friends from './Friends';
import Pane, { Person } from './Pane';
import ProfileCard from './ProfileCard';
import { useAltOwners } from './altProfile';
import UserSettings from './Settings';
import SpaceSettings from './SpaceSettings';
import { Avatar, AvatarImg, Dot, Modal, NameText, Tabs } from './ui';
import logo from './assets/wavelo-logo.png.asset.json';
import { initSounds, playMessageSound, wantsMessageSound } from './sounds';
import { IconMenu, IconPhone, IconPlus, IconSettings, IconUsers, IconVideo } from './icons';
import { CallPanel, useCalls } from './calls';
import { GamesButton } from './Games';
import { CreateGroup, GroupSettings, useGroups } from './Groups';
import { GroupCallPanel, useGroupCalls } from './groupCalls';

type Dm = { id: string; peer: Profile };
type Target = { t: 'friends' } | { t: 'dm'; id: string } | { t: 'channel'; id: string } | { t: 'group'; id: string };
type MyRole = { space_id: string; user_id: string; role_id: string };
const STATUS_KEY = 'nova.status';

export default function Shell({ userId }: { userId: string }) {
  const theme = useTheme();
  const [me, setMe] = useState<Profile>();
  const [rawDms, setDms] = useState<Dm[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [myRoles, setMyRoles] = useState<MyRole[]>([]);
  const [rawMembers, setMembers] = useState<Member[]>([]);
  const [memberRoles, setMemberRoles] = useState<Map<string, string[]>>(new Map());
  const [rawFriends, setFriends] = useState<Friendship[]>([]);
  const [rawBlockedProfiles, setBlockedProfiles] = useState<Profile[]>([]);
  const [presence, setPresence] = useState<Map<string, Status>>(new Map());
  const [status, setStatus] = useState<Status>(() => (localStorage.getItem(STATUS_KEY) as Status) || 'online');
  const [space, setSpace] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>({ t: 'friends' });
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [modal, setModal] = useState<'settings' | 'space' | 'add' | 'group-create' | 'group-settings' | null>(null);
  const [showMembers, setShowMembers] = useState(true);
  const [navOpen, setNavOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('Appearance');
  const [card, setCard] = useState<{ p: Profile; nickname?: string | null | undefined } | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  // ───────── Zweitprofil: hier einmal anwenden, alles darunter nutzt die fertigen Daten ─────────
  const altOwners = useAltOwners(userId);
  const resolve = useCallback((p: Profile) => effectiveProfile(p, !!altOwners?.has(p.id)), [altOwners]);
  const dms = useMemo(() => rawDms.map((d) => ({ ...d, peer: resolve(d.peer) })), [rawDms, resolve]);
  const friends = useMemo(() => rawFriends.map((f) => ({ ...f, a: resolve(f.a), b: resolve(f.b) })), [rawFriends, resolve]);
  const blockedProfiles = useMemo(() => rawBlockedProfiles.map(resolve), [rawBlockedProfiles, resolve]);
  // Space-Spitznamen gehören zum Hauptprofil und werden beim Zweitprofil ausgeblendet.
  const members = useMemo(() => rawMembers.map((m) => ({ ...m, profile: resolve(m.profile), nickname: altOwners?.has(m.user_id) ? null : m.nickname })), [rawMembers, resolve, altOwners]);
  const groupData = useGroups(userId);
  const groupMembers = useMemo(() => groupData.members.map((m) => ({ ...m, profile: resolve(m.profile) })), [groupData.members, resolve]);
  const friendProfiles = useMemo(() => friends.filter((f) => f.status === 'accepted').map((f) => f.a.id === userId ? f.b : f.a), [friends, userId]);

  // ───────── data loading ─────────
  const loadMe = useCallback(async () => {
    const p = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (p.error) return setError(p.error.message);
    setMe(p.data as Profile);
  }, [userId]);
  const loadDms = useCallback(async () => {
    const c = await supabase.from('conversations').select('id, a:profiles!user_a(*), b:profiles!user_b(*)');
    if (c.error) return setError(c.error.message);
    const rows = c.data as unknown as { id: string; a: Profile; b: Profile }[];
    setDms(rows.map((r) => ({ id: r.id, peer: r.a.id === userId ? r.b : r.a })));
  }, [userId]);
  const loadSpaces = useCallback(async () => {
    const [s, c, r, m] = await Promise.all([
      supabase.from('spaces').select('*').order('created_at'), supabase.from('channels').select('*'),
      supabase.from('roles').select('*'), supabase.from('member_roles').select('space_id, user_id, role_id').eq('user_id', userId)]);
    const err = s.error ?? c.error ?? r.error ?? m.error;
    if (err) return setError(err.message);
    setSpaces(s.data as Space[]); setChannels(c.data as Channel[]); setRoles(r.data as Role[]); setMyRoles(m.data as MyRole[]);
  }, [userId]);
  const loadSocial = useCallback(async () => {
    const [f, b] = await Promise.all([
      supabase.from('friendships').select('*, a:profiles!user_a(*), b:profiles!user_b(*)'),
      supabase.from('blocks').select('blocked, p:profiles!blocked(*)')]);
    if (f.error || b.error) return setError((f.error ?? b.error)!.message);
    setFriends(f.data as unknown as Friendship[]);
    setBlockedProfiles((b.data as unknown as { p: Profile }[]).map((x) => x.p));
  }, []);
  const loadMembers = useCallback(async () => {
    if (!space) { setMembers([]); return; }
    const [m, r] = await Promise.all([
      supabase.from('space_members').select('space_id, user_id, nickname, profile:profiles(*)').eq('space_id', space),
      supabase.from('member_roles').select('user_id, role_id').eq('space_id', space)]);
    if (m.error || r.error) return setError((m.error ?? r.error)!.message);
    setMembers(m.data as unknown as Member[]);
    const map = new Map<string, string[]>();
    (r.data as { user_id: string; role_id: string }[]).forEach((x) => map.set(x.user_id, [...(map.get(x.user_id) ?? []), x.role_id]));
    setMemberRoles(map);
  }, [space]);

  const live = useRef({ me, target, dms, channels, status, blocked: new Set<string>(), loadMembers });
  const blocked = useMemo(() => new Set(blockedProfiles.map((p) => p.id)), [blockedProfiles]);
  live.current = { me, target, dms, channels, status, blocked, loadMembers };

  useEffect(() => { loadMe(); loadDms(); loadSpaces(); loadSocial(); }, [loadMe, loadDms, loadSpaces, loadSocial]);
  useEffect(() => { loadMembers(); }, [loadMembers]);
  useEffect(() => { setNavOpen(false); }, [target, space]);

  useEffect(() => {
    const ch = supabase.channel('live');
    for (const [table, fn] of [['conversations', loadDms], ['friendships', loadSocial], ['blocks', loadSocial], ['spaces', loadSpaces], ['channels', loadSpaces], ['roles', loadSpaces]] as const)
      ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => { fn(); });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'member_roles' }, () => { loadSpaces(); live.current.loadMembers(); });
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'space_members' }, () => { loadSpaces(); live.current.loadMembers(); });
    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadDms, loadSocial, loadSpaces]);

  // ───────── unread counters + desktop notifications ─────────
  useEffect(() => {
    const ch = supabase.channel('inbox').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (e) => {
      const m = e.new as Message; const L = live.current;
      if (!L.me || m.sender_id === userId || L.blocked.has(m.sender_id)) return;
      const scope = (m.conversation_id ?? m.channel_id ?? m.group_id)!;
      const active = L.target && L.target.t !== 'friends' ? L.target.id : null;
      if (active === scope && document.hasFocus()) return;
      setUnread((u) => ({ ...u, [scope]: (u[scope] ?? 0) + 1 }));
      const mention = new RegExp(`(^|\\W)@(${L.me.username}|everyone)\\b`, 'i').test(m.body);
      const dm = L.dms.find((d) => d.id === scope);
      if (wantsMessageSound({ own: false, dm: !!dm || !!m.group_id, mention, chatOpen: false, status: L.status, enabled: getPrefs().sound })) playMessageSound();
      if (!getPrefs().notify || L.status === 'dnd' || !(dm || mention) || document.hasFocus() || !('Notification' in window) || Notification.permission !== 'granted') return;
      const sender = dm?.peer.display_name ?? 'Someone';
      try { new Notification(dm ? sender : `#${L.channels.find((c) => c.id === scope)?.name ?? 'channel'}`, { body: m.body.slice(0, 100) || 'Attachment', tag: 'message' }); } catch { /* mobil: Push übernimmt */ }
    }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId]);

  useEffect(() => initSounds(), []);
  const calls = useCalls(userId, { dms, status, blocked, resolve });
  const groupCalls = useGroupCalls(me, { groups: groupData.groups, members: groupMembers, calls: groupData.calls, status, busy: !!calls.call, reload: groupData.load });
  const activeId = target && target.t !== 'friends' ? target.id : null;
  const clearActive = useCallback(() => { if (activeId) setUnread((u) => (u[activeId] ? { ...u, [activeId]: 0 } : u)); }, [activeId]);
  useEffect(() => { clearActive(); window.addEventListener('focus', clearActive); return () => window.removeEventListener('focus', clearActive); }, [clearActive]);
  const total = Object.values(unread).reduce((a, b) => a + b, 0);
  useEffect(() => { document.title = `${total ? `(${total}) ` : ''}${brand.name}`; }, [total]);

  // ───────── presence ─────────
  const presCh = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const presReady = useRef(false);
  useEffect(() => {
    const ch = supabase.channel('presence', { config: { presence: { key: userId } } });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState() as Record<string, { status?: Status }[]>;
      const map = new Map<string, Status>();
      for (const [k, v] of Object.entries(st)) { const s = v[0]?.status; if (s && s !== 'invisible') map.set(k, s); }
      setPresence(map);
    }).subscribe((s) => {
      if (s !== 'SUBSCRIBED') return;
      presReady.current = true;
      if (live.current.status !== 'invisible') ch.track({ status: live.current.status });
    });
    presCh.current = ch;
    return () => { presReady.current = false; presCh.current = null; supabase.removeChannel(ch); };
  }, [userId]);
  useEffect(() => {
    localStorage.setItem(STATUS_KEY, status);
    const ch = presCh.current; if (!ch || !presReady.current) return;
    if (status === 'invisible') ch.untrack(); else ch.track({ status });
  }, [status]);
  const statusOf = (id: string): Status | undefined => (id === userId ? (status === 'invisible' ? undefined : status) : presence.get(id));

  // ───────── theme follows you across devices ─────────
  const hadLocal = useRef(localStorage.getItem('nova.theme') !== null);
  const pushed = useRef('');
  useEffect(() => {
    if (!me) return;
    if (!hadLocal.current && me.theme) { hadLocal.current = true; setTheme(normalize(me.theme)); return; }
    hadLocal.current = true;
    const json = JSON.stringify(getTheme());
    if (json === pushed.current) return;
    const t = setTimeout(async () => {
      const { error: err } = await supabase.from('profiles').update({ theme: JSON.parse(json) }).eq('id', userId);
      if (!err) pushed.current = json;
    }, 1500);
    return () => clearTimeout(t);
  }, [theme, me, userId]);

  // ───────── navigation ─────────
  const sp = spaces.find((s) => s.id === space) ?? null;
  const can = useCallback((sid: string, perm: string) => {
    const s = spaces.find((x) => x.id === sid); if (!s) return false;
    if (s.owner_id === userId) return true;
    if (s.default_permissions.includes(perm) || s.default_permissions.includes('administrator')) return true;
    const mine = myRoles.filter((m) => m.space_id === sid).map((m) => m.role_id);
    return roles.some((r) => mine.includes(r.id) && (r.permissions.includes(perm) || r.permissions.includes('administrator')));
  }, [spaces, roles, myRoles, userId]);
  const canHere = useCallback((perm: string) => (space ? can(space, perm) : false), [can, space]);

  const spaceChannels = useMemo(() => channels.filter((c) => c.space_id === space).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)), [channels, space]);
  useEffect(() => { // pick a channel when entering a space or when the current one disappears
    if (!space) return;
    if (!spaces.some((s) => s.id === space)) { setSpace(null); setTarget({ t: 'friends' }); return; }
    if (!target || target.t !== 'channel' || !spaceChannels.some((c) => c.id === target.id))
      setTarget(spaceChannels[0] ? { t: 'channel', id: spaceChannels[0].id } : null);
  }, [space, spaces, spaceChannels, target]);

  async function openDm(other: string) {
    setError('');
    const dm = await supabase.rpc('open_dm', { other });
    if (dm.error) return setError(dm.error.message);
    await loadDms(); setSpace(null); setTarget({ t: 'dm', id: dm.data as string });
  }
  async function searchDm(e: FormEvent) {
    e.preventDefault(); setError('');
    const term = search.trim().replace(/^@/, '');
    const found = await supabase.rpc('find_user_id', { name: term });
    if (!found.data) return setError(found.error?.message ?? 'User not found.');
    setSearch(''); openDm(found.data);
  }

  const spaceUnread = (sid: string) => channels.filter((c) => c.space_id === sid).reduce((n, c) => n + (unread[c.id] ?? 0), 0);
  const pendingIn = friends.filter((f) => f.status === 'pending' && f.requested_by !== userId).length;

  // ───────── derived view data ─────────
  const roleColor = useCallback((uid: string) => {
    const ids = memberRoles.get(uid) ?? [];
    return roles.filter((r) => ids.includes(r.id)).sort((a, b) => b.position - a.position)[0]?.color;
  }, [memberRoles, roles]);
  const people = useMemo(() => {
    const map = new Map<string, Person>();
    if (target?.t === 'dm') { const d = dms.find((x) => x.id === target.id); if (d) map.set(d.peer.id, { profile: d.peer }); if (me) map.set(me.id, { profile: me }); }
    else if (target?.t === 'group') groupMembers.filter((m) => m.group_id === target.id).forEach((m) => map.set(m.user_id, { profile: m.profile }));
    else members.forEach((m) => map.set(m.user_id, { profile: m.profile, nickname: m.nickname, color: roleColor(m.user_id) }));
    return map;
  }, [target, dms, members, groupMembers, me, roleColor]);

  if (!me || !altOwners) return <p className="center">{error || 'Loading…'}</p>;
  const channel = target?.t === 'channel' ? channels.find((c) => c.id === target.id) : undefined;
  const dm = target?.t === 'dm' ? dms.find((d) => d.id === target.id) : undefined;
  const group = target?.t === 'group' ? groupData.groups.find((g) => g.id === target.id) : undefined;
  const groupCall = group ? groupData.calls.find((c) => c.group_id === group.id) : undefined;
  const style = sp?.accent ? ({ '--accent': sp.accent } as CSSProperties) : undefined;
  const online = members.filter((m) => statusOf(m.user_id));
  const offline = members.filter((m) => !statusOf(m.user_id));
  const categories = [...new Set(spaceChannels.map((c) => c.category ?? 'Channels'))];

  const memberRow = (m: Member) => (
    <button key={m.user_id} className="member" title={m.profile.custom_status ?? `@${m.profile.username}`} onClick={() => setCard({ p: m.profile, nickname: m.nickname })}>
      <span className="av-wrap"><Avatar p={m.profile} size={28} /><Dot s={statusOf(m.user_id)} /></span>
      <span style={{ color: roleColor(m.user_id) }}><NameText name={m.nickname || m.profile.display_name} p={m.profile} /></span>
    </button>);

  return (
    <div className={`app${navOpen ? ' nav-open' : ''}`} style={style}>
      <header className="mobile-bar"><button className="icon-btn" aria-label="Open navigation" onClick={() => setNavOpen(true)}><IconMenu /></button><b>{sp?.name ?? dm?.peer.display_name ?? group?.name ?? (target?.t === 'friends' ? 'Friends' : brand.name)}</b></header>
      {navOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
      <nav className="rail" aria-label="Spaces">
        <button className={`tile${!space ? ' on' : ''}`} title="Home" onClick={() => { setSpace(null); setTarget({ t: 'friends' }); }}><img src={logo.url} alt="" />{!space ? null : (Object.entries(unread).some(([id, n]) => n && dms.some((d) => d.id === id)) && <i className="badge" />)}</button>
        {spaces.map((s) => (
          <button key={s.id} className={`tile${s.id === space ? ' on' : ''}`} title={s.name} onClick={() => { setSpace(s.id); setTarget(null); }}>
            {s.icon_path ? <AvatarImg path={s.icon_path} alt={s.name} /> : s.name.slice(0, 2).toUpperCase()}
            {spaceUnread(s.id) > 0 && s.id !== space && <i className="badge">{spaceUnread(s.id)}</i>}
          </button>))}
        <button className="tile add" title="Create or join a space" aria-label="Create or join a space" onClick={() => setModal('add')}><IconPlus /></button>
      </nav>

      <aside>
        {sp ? (
          <>
            <header className="side-head"><b>{sp.name}</b><span className="grow" />
              <button className="icon-btn" title="Space settings" aria-label="Space settings" onClick={() => setModal('space')}><IconSettings /></button></header>
            <div className="list">
              {categories.map((cat) => (
                <div key={cat}><small className="cat">{cat}</small>
                  {spaceChannels.filter((c) => (c.category ?? 'Channels') === cat).map((c) => (
                    <button key={c.id} className={`item${target?.t === 'channel' && target.id === c.id ? ' on' : ''}${unread[c.id] ? ' unread' : ''}`} onClick={() => setTarget({ t: 'channel', id: c.id })}>
                      <span># {c.name}</span>{unread[c.id] ? <i className="badge">{unread[c.id]}</i> : null}</button>))}
                </div>))}
            </div>
          </>
        ) : (
          <>
            <form onSubmit={searchDm} className="side-search"><input placeholder="Message a username" value={search} onChange={(e) => setSearch(e.target.value)} /></form>
            <div className="list">
              <button className={`item${target?.t === 'friends' ? ' on' : ''}`} onClick={() => setTarget({ t: 'friends' })}><span className="grow">Friends</span>{pendingIn > 0 && <i className="badge">{pendingIn}</i>}</button>
              <small className="cat">Direct messages</small>
              {dms.map((d) => (
                <button key={d.id} className={`item${target?.t === 'dm' && target.id === d.id ? ' on' : ''}${unread[d.id] ? ' unread' : ''}`} onClick={() => setTarget({ t: 'dm', id: d.id })}>
                  <span className="av-wrap"><Avatar p={d.peer} size={26} /><Dot s={statusOf(d.peer.id)} /></span>
                  <span className="grow"><NameText name={d.peer.display_name} p={d.peer} /></span>{unread[d.id] ? <i className="badge">{unread[d.id]}</i> : null}</button>))}
              <div className="group-list-head"><small className="cat">Groups</small><button className="icon-btn" aria-label="Create group" title="Create group" onClick={() => setModal('group-create')}><IconPlus /></button></div>
              {groupData.groups.map((g) => <button key={g.id} className={`item${target?.t === 'group' && target.id === g.id ? ' on' : ''}${unread[g.id] ? ' unread' : ''}`} onClick={() => setTarget({ t: 'group', id: g.id })}><IconUsers /><span className="grow">{g.name}</span>{groupData.calls.some((c) => c.group_id === g.id) && <IconPhone />}{unread[g.id] ? <i className="badge">{unread[g.id]}</i> : null}</button>)}
            </div>
          </>
        )}
        <footer className="me">
          <button className="plain me-profile" title="Edit profile picture and profile" onClick={() => { setSettingsTab('Profile'); setModal('settings'); }}>
            <span className="av-wrap"><Avatar p={me} size={40} /><Dot s={statusOf(userId)} /></span>
            <span className="grow"><b><NameText name={me.display_name} p={me} /></b><small>{me.custom_status || `@${me.username}`}</small></span>
          </button>
          <button className="icon-btn" title="Settings" aria-label="Settings" onClick={() => { setSettingsTab('Appearance'); setModal('settings'); }}><IconSettings /></button>
        </footer>
      </aside>

      {target?.t === 'friends' && <Friends me={me} friends={friends} blockedProfiles={blockedProfiles} presence={presence} openDm={openDm} reload={loadSocial} onProfile={(p) => setCard({ p })} />}
      {dm && <Pane scope={{ kind: 'dm', id: dm.id }} me={me} title={dm.peer.display_name} topic={`@${dm.peer.username}${dm.peer.bio ? ` · ${dm.peer.bio}` : ''}`}
        people={people} blocked={blocked} canSend={!blocked.has(dm.peer.id)} canAttach canReact canModerate={false} onProfile={(p) => setCard({ p })}
        extra={<><GamesButton key={dm.id} me={me} conversationId={dm.id} peer={dm.peer} canStart={!blocked.has(dm.peer.id)} />
          <button className="icon-btn" title="Start voice call" aria-label="Start voice call" disabled={!!calls.call || !!groupCalls.call || blocked.has(dm.peer.id)} onClick={() => calls.start(dm.id, dm.peer)}><IconPhone /></button>
          <button className="icon-btn" title="Start video call" aria-label="Start video call" disabled={!!calls.call || !!groupCalls.call || blocked.has(dm.peer.id)} onClick={() => calls.start(dm.id, dm.peer, true)}><IconVideo /></button></>} />}
      {group && <Pane key={group.id} scope={{ kind: 'group', id: group.id }} me={me} title={group.name} topic={`${people.size} members`} people={people} blocked={blocked} canSend canAttach canReact canModerate={false} onProfile={(p) => setCard({ p })}
        extra={<><button className="icon-btn" title={groupCall ? 'Join group call' : 'Start group call'} aria-label={groupCall ? 'Join group call' : 'Start group call'} disabled={!!calls.call || !!groupCalls.call} onClick={() => { void groupCalls.join(group, groupCall); }}><IconPhone /></button><button className="icon-btn" title="Group members" aria-label="Group members" onClick={() => setModal('group-settings')}><IconUsers /></button></>} />}
      {target?.t === 'group' && !group && <main><p className="empty">This group is no longer available.</p></main>}
      {channel && sp && <Pane scope={{ kind: 'channel', id: channel.id }} me={me} title={`# ${channel.name}`} topic={channel.topic} people={people} blocked={blocked}
        canSend={canHere('send_messages')} canAttach={canHere('attach_files')} canReact={canHere('add_reactions')} canModerate={canHere('manage_messages')} onProfile={(p, nickname) => setCard({ p, nickname })}
        extra={<button className="icon-btn" title="Members" aria-label="Toggle members" onClick={() => setShowMembers(!showMembers)}><IconUsers /></button>} />}
      {!target && <main><p className="empty">{sp ? 'This space has no channels yet.' : 'Pick a conversation.'}</p></main>}
      {sp && showMembers && <aside className="members"><small className="cat">Online — {online.length}</small>{online.map(memberRow)}<small className="cat">Offline — {offline.length}</small>{offline.map(memberRow)}</aside>}

      <CallPanel c={calls} />
      <GroupCallPanel c={groupCalls} groups={groupData.groups} />
      {groupData.error && <p role="alert" className="toast">{groupData.error}</p>}
      {error && <p role="alert" className="toast" onClick={() => setError('')}>{error}</p>}
      {card && (() => {
        const shown = card.p.id === userId ? me : resolve(card.p);
        const rids = space && members.some((m) => m.user_id === shown.id) ? memberRoles.get(shown.id) ?? [] : [];
        return <ProfileCard p={shown} me={me} status={statusOf(shown.id)} nickname={card.nickname} roles={roles.filter((r) => rids.includes(r.id)).sort((a, b) => b.position - a.position)}
          friendship={friends.find((f) => f.a.id === shown.id || f.b.id === shown.id)} blocked={blocked.has(shown.id)}
          onMessage={openDm} onEdit={() => { setCard(null); setModal('settings'); }} onChanged={loadSocial} onClose={() => setCard(null)} />;
      })()}
      {modal === 'settings' && <UserSettings me={me} status={status} setStatus={setStatus} initialTab={settingsTab} onSaved={() => { loadMe(); loadMembers(); loadDms(); }} onClose={() => setModal(null)} />}
      {modal === 'space' && sp && <SpaceSettings space={sp} me={me} channels={spaceChannels} roles={roles.filter((r) => r.space_id === sp.id)} members={members} memberRoles={memberRoles}
        can={canHere} reload={() => { loadSpaces(); loadMembers(); }} onClose={() => setModal(null)} onGone={() => { setModal(null); setSpace(null); setTarget({ t: 'friends' }); loadSpaces(); }} />}
      {modal === 'add' && <AddSpace onClose={() => setModal(null)} onDone={async (id) => { await loadSpaces(); setSpace(id); setTarget(null); setModal(null); }} />}
      {modal === 'group-create' && <CreateGroup friends={friendProfiles} onClose={() => setModal(null)} onCreated={async (id) => { await groupData.load(); setSpace(null); setTarget({ t: 'group', id }); setModal(null); }} />}
      {modal === 'group-settings' && group && <GroupSettings group={group} me={me} members={groupMembers.filter((m) => m.group_id === group.id)} friends={friendProfiles} reload={groupData.load} onClose={() => setModal(null)} onLeft={() => { groupCalls.hangup(); setModal(null); setTarget({ t: 'friends' }); }} />}
    </div>
  );
}

function AddSpace({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [tab, setTab] = useState('Create');
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  async function go(e: FormEvent) {
    e.preventDefault(); setErr('');
    const r = tab === 'Create' ? await supabase.rpc('create_space', { space_name: v }) : await supabase.rpc('join_space', { invite_code: v });
    if (r.error) return setErr(errText(r.error));
    onDone(r.data as string);
  }
  return (
    <Modal title="Spaces" onClose={onClose}>
      <Tabs tabs={['Create', 'Join']} value={tab} onChange={(t) => { setTab(t); setV(''); setErr(''); }} />
      <form className="stack" onSubmit={go}>
        <label>{tab === 'Create' ? 'Name of your new space' : 'Invite code'}<input autoFocus required maxLength={tab === 'Create' ? 40 : 20} value={v} onChange={(e) => setV(e.target.value)} /></label>
        <button className="primary">{tab === 'Create' ? 'Create space' : 'Join space'}</button>
        {err && <p role="alert">{err}</p>}
      </form>
    </Modal>
  );
}
