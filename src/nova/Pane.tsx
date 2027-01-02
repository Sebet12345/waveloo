import type { Json } from '@/integrations/supabase/types';
import { ClipboardEvent, DragEvent, FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Attachment, Message, Profile, Reaction, downloadFile, errText, fmtSize, safeName, signedUrl, supabase } from './lib';
import { renderBody } from './markdown';
import { useTheme } from './theme';
import { Avatar, EmojiPicker, Lightbox, NameText } from './ui';
import { Emoji } from './emojis';
import { IconClip, IconClose, IconEdit, IconReply, IconSmile, IconTrash } from './icons';
import { notifyPush } from './push';
import { VoicePreview, VoiceRecorder } from './VoiceMemo';

export type Person = { profile: Profile; nickname?: string | null | undefined; color?: string | undefined };
export type Scope = { kind: 'dm' | 'channel' | 'group'; id: string };
type Props = {
  scope: Scope; me: Profile; title: string; topic?: string | null; extra?: ReactNode; people: Map<string, Person>; blocked: Set<string>;
  canSend: boolean; canAttach: boolean; canReact: boolean; canModerate: boolean; onProfile: (p: Profile, nickname?: string | null) => void;
};
const MAX_FILE = 25 * 1048576;

function AttachmentView({ a }: { a: Attachment }) {
  const [url, setUrl] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const [audioError, setAudioError] = useState('');
  const img = a.type.startsWith('image/');
  const audio = a.type.startsWith('audio/');
  useEffect(() => { if (img) signedUrl(a.path).then(setUrl); }, [a.path, img]);
  if (audio) return <div className="voice-attachment"><small>{a.name.startsWith('Voice memo ') ? 'Voice memo' : a.name}</small>{url
    ? <audio className="voice-player" controls preload="none" src={url} aria-label="Play voice memo" onError={() => setAudioError('Could not play this memo. Please try a recent browser.')} />
    : <button type="button" onClick={async () => { try { const next = await signedUrl(a.path); if (next) { setUrl(next); setAudioError(''); } else setAudioError('Could not load this memo. Please try again.'); } catch { setAudioError('Could not load this memo. Please try again.'); } }}>Load voice memo</button>}{audioError && <small role="alert">{audioError}</small>}</div>;
  if (img) return url ? <><img className="att-img" src={url} alt={a.name} onClick={() => setBig(true)} />{big && <Lightbox url={url} name={a.name} onClose={() => setBig(false)} />}</> : <div className="att-img ph" />;
  return <button className="att-file" onClick={async () => { const u = await signedUrl(a.path); if (u) downloadFile(u, a.name); }}><IconClip /> <span>{a.name}</span><small>{fmtSize(a.size)}</small></button>;
}

export default function Pane({ scope, me, title, topic, extra, people, blocked, canSend, canAttach, canReact, canModerate, onProfile }: Props) {
  const theme = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [reply, setReply] = useState<Message | null>(null);
  const [edit, setEdit] = useState<{ id: number; text: string } | null>(null);
  const [pick, setPick] = useState<number | 'composer' | null>(null);
  const [typing, setTyping] = useState<Record<string, { name: string; until: number }>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean }>({ timer: 0, x: 0, y: 0, fired: false });
  const section = useRef<HTMLElement>(null);
  const stick = useRef(true);
  const anchor = useRef<number | null>(null);
  const chan = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastTyping = useRef(0);
  const col = scope.kind === 'dm' ? 'conversation_id' : scope.kind === 'group' ? 'group_id' : 'channel_id';

  const merge = useCallback((list: Message[]) => setMessages((old) =>
    [...new Map([...old, ...list].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id)), []);
  const addReactions = useCallback((list: Reaction[]) => setReactions((old) => {
    const map = new Map(old.map((r) => [`${r.message_id}|${r.user_id}|${r.emoji}`, r]));
    list.forEach((r) => map.set(`${r.message_id}|${r.user_id}|${r.emoji}`, r));
    return [...map.values()];
  }), []);

  const fetchPage = useCallback(async (before?: number) => {
    let q = supabase.from('messages').select('*').eq(col, scope.id).order('id', { ascending: false }).limit(50);
    if (before) q = q.lt('id', before);
    const { data, error: err } = await q;
    if (err) return setError(err.message);
    const list = data as Message[];
    setMore(list.length === 50);
    if (before) anchor.current = section.current ? section.current.scrollHeight - section.current.scrollTop : null;
    merge(list);
    if (list.length) {
      const r = await supabase.from('message_reactions').select('*').in('message_id', list.map((m) => m.id));
      if (r.data) addReactions(r.data as Reaction[]);
    }
  }, [col, scope.id, merge, addReactions]);

  useEffect(() => {
    setMessages([]); setReactions([]); setReply(null); setEdit(null); setDraft(''); setFiles([]); setError(''); setTyping({}); setRecording(false); stick.current = true;
    const filter = `${col}=eq.${scope.id}`;
    const ch = supabase.channel(`scope:${scope.id}`, { config: { broadcast: { self: false } } })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter }, (e) => merge([e.new as Message]))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter }, (e) => merge([e.new as Message]))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (e) => {
        const id = (e.old as { id?: number }).id;
        if (id) setMessages((old) => old.filter((m) => m.id !== id));
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (e) => addReactions([e.new as Reaction]))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (e) => {
        const o = e.old as Partial<Reaction>;
        setReactions((old) => old.filter((r) => !(r.message_id === o.message_id && r.user_id === o.user_id && r.emoji === o.emoji)));
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { id: string; name: string };
        setTyping((old) => ({ ...old, [p.id]: { name: p.name, until: Date.now() + 4000 } }));
      })
      .subscribe((status) => { if (status === 'SUBSCRIBED') fetchPage(); }); // also runs after reconnecting
    chan.current = ch;
    return () => { chan.current = null; supabase.removeChannel(ch); };
  }, [scope.id, col, merge, addReactions, fetchPage]);

  useEffect(() => {
    const t = setInterval(() => setTyping((old) => {
      const now = Date.now(); const keep = Object.entries(old).filter(([, v]) => v.until > now);
      return keep.length === Object.keys(old).length ? old : Object.fromEntries(keep);
    }), 1500);
    return () => clearInterval(t);
  }, []);

  // Aktionsleiste schließt bei Tipp/Klick daneben oder Escape
  useEffect(() => {
    if (menu === null) return;
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest('.tools')) setMenu(null); };
    const key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [menu]);

  const cancelPress = () => window.clearTimeout(press.current.timer);
  const skipMenu = (target: EventTarget) => !!(target as Element).closest('a, textarea, input, audio, .voice-attachment, .tools, .pop');

  useLayoutEffect(() => {
    const el = section.current; if (!el) return;
    if (anchor.current !== null) { el.scrollTop = el.scrollHeight - anchor.current; anchor.current = null; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, reactions]);

  const grouped = useMemo(() => {
    const m = new Map<number, Map<string, string[]>>();
    for (const r of reactions) {
      if (!m.has(r.message_id)) m.set(r.message_id, new Map());
      const e = m.get(r.message_id)!; e.set(r.emoji, [...(e.get(r.emoji) ?? []), r.user_id]);
    }
    return m;
  }, [reactions]);

  const visible = useMemo(() => messages.filter((m) => !blocked.has(m.sender_id)), [messages, blocked]);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const who = (id: string) => people.get(id);
  const nameOf = (id: string) => who(id)?.nickname || who(id)?.profile.display_name || 'Unknown user';
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !theme.time24 });

  async function toggleReaction(m: Message, emoji: string) {
    setPick(null);
    if (!canReact) return;
    const mine = reactions.some((r) => r.message_id === m.id && r.user_id === me.id && r.emoji === emoji);
    const r: Reaction = { message_id: m.id, user_id: me.id, emoji };
    if (mine) {
      setReactions((old) => old.filter((x) => !(x.message_id === m.id && x.user_id === me.id && x.emoji === emoji)));
      const { error: err } = await supabase.from('message_reactions').delete().match(r);
      if (err) { setError(err.message); addReactions([r]); }
    } else {
      addReactions([r]);
      const { error: err } = await supabase.from('message_reactions').insert({ message_id: m.id, emoji });
      if (err) { setError(err.message); setReactions((old) => old.filter((x) => !(x.message_id === m.id && x.user_id === me.id && x.emoji === emoji))); }
    }
  }

  function addFiles(list: FileList | File[]) {
    const next = [...files];
    for (const f of Array.from(list)) {
      if (f.size > MAX_FILE) { setError(`${f.name} is larger than ${fmtSize(MAX_FILE)}.`); continue; }
      if (next.length < 10) next.push(f);
    }
    setFiles(next);
  }

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const body = draft.trim();
    if ((!body && !files.length) || busy || recording || !canSend) return;
    setBusy(true); setError('');
    try {
      const attachments: Attachment[] = [];
      for (const f of files) {
        const path = `${scope.id}/${crypto.randomUUID()}-${safeName(f.name)}`;
        const up = await supabase.storage.from('attachments').upload(path, f, { contentType: f.type || 'application/octet-stream' });
        if (up.error) throw up.error;
        attachments.push({ path, name: f.name, size: f.size, type: f.type || 'application/octet-stream' });
      }
      const row = { ...(scope.kind === 'dm' ? { conversation_id: scope.id } : scope.kind === 'group' ? { group_id: scope.id } : { channel_id: scope.id }), body, attachments: attachments as unknown as NonNullable<Json>, reply_to: reply?.id ?? null };
      const { data, error: err } = await supabase.from('messages').insert([row]).select().single();
      if (err) throw err;
      if (scope.kind === 'dm') void notifyPush('dm', String(data.id));
      merge([data as Message]); stick.current = true;
      setDraft(''); setFiles([]); setReply(null);
    } catch (err) { setError(`Not sent: ${errText(err)}`); } finally { setBusy(false); }
  }

  async function saveEdit() {
    if (!edit) return;
    const text = edit.text.trim();
    const old = byId.get(edit.id);
    setEdit(null);
    if (!old || text === old.body) return;
    const { data, error: err } = await supabase.from('messages').update({ body: text }).eq('id', edit.id).select().single();
    if (err) setError(err.message); else merge([data as Message]);
  }
  async function remove(m: Message) {
    if (!window.confirm('Delete this message?')) return;
    const { error: err } = await supabase.from('messages').delete().eq('id', m.id);
    if (err) setError(err.message); else setMessages((old) => old.filter((x) => x.id !== m.id));
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); }
    if (e.key === 'ArrowUp' && !draft) {
      const mineLast = [...messages].reverse().find((m) => m.sender_id === me.id);
      if (mineLast) setEdit({ id: mineLast.id, text: mineLast.body });
    }
    if (e.key === 'Escape') setReply(null);
  }
  function onChange(v: string) {
    setDraft(v);
    if (v && Date.now() - lastTyping.current > 2500) {
      lastTyping.current = Date.now();
      chan.current?.send({ type: 'broadcast', event: 'typing', payload: { id: me.id, name: me.display_name } });
    }
  }
  const onPaste = (e: ClipboardEvent) => { if (e.clipboardData.files.length && canAttach) { e.preventDefault(); addFiles(e.clipboardData.files); } };
  const onDrop = (e: DragEvent) => { e.preventDefault(); if (canAttach && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); };

  const typers = Object.entries(typing).filter(([id]) => id !== me.id && !blocked.has(id)).map(([id]) => (who(id) ? nameOf(id) : 'Someone'));
  let prev: Message | undefined; let prevDay = '';

  return (
    <main onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <header className="pane-head"><b>{title}</b>{topic && <small className="topic">{topic}</small>}<span className="grow" />{extra}</header>
      <section ref={section} onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
        {more && <button className="more" onClick={() => fetchPage(messages[0]?.id)}>Load older messages</button>}
        {visible.map((m) => {
          const day = new Date(m.created_at).toDateString();
          const sep = day !== prevDay; prevDay = day;
          const same = !sep && prev && prev.sender_id === m.sender_id && !m.reply_to && Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60_000;
          prev = m;
          const p = who(m.sender_id); const mine = m.sender_id === me.id;
          const rp = m.reply_to ? byId.get(m.reply_to) : undefined;
          const rx = grouped.get(m.id);
          return (
            <div key={m.id}>
              {sep && <div className="day"><span>{new Date(m.created_at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>}
              <article className={`msg${same ? ' same' : ''}${mine ? ' mine' : ''}`}
                onContextMenu={(e) => {
                  if (skipMenu(e.target) || window.getSelection()?.toString()) return;
                  e.preventDefault(); cancelPress(); setMenu(m.id);
                }}
                onTouchStart={(e) => {
                  cancelPress(); press.current.fired = false;
                  if (skipMenu(e.target)) return;
                  const t = e.touches[0]!;
                  press.current.x = t.clientX; press.current.y = t.clientY;
                  press.current.timer = window.setTimeout(() => { press.current.fired = true; setMenu(m.id); navigator.vibrate?.(20); }, 450);
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0]!;
                  if (Math.hypot(t.clientX - press.current.x, t.clientY - press.current.y) > 10) cancelPress();
                }}
                onTouchEnd={(e) => { cancelPress(); if (press.current.fired) { press.current.fired = false; e.preventDefault(); } }}
                onTouchCancel={cancelPress}>
                {m.reply_to && <div className="reply-ref"><IconReply size={14} /> {rp ? <><b>{nameOf(rp.sender_id)}</b> {rp.body.slice(0, 80) || 'Attachment'}</> : 'Original message not loaded'}</div>}
                <div className="row">
                  {theme.showAvatars && (same ? <span className="av-gap" /> : <button className="plain" onClick={() => p && onProfile(p.profile, p.nickname)}><Avatar p={p?.profile} name={nameOf(m.sender_id)} size={36} /></button>)}
                  <div className="content">
                    {!same && <div className="head"><button className="plain name" style={{ color: p?.color }} onClick={() => p && onProfile(p.profile, p.nickname)}><NameText name={nameOf(m.sender_id)} p={p?.profile} /></button><small>{fmtTime(m.created_at)}</small></div>}
                    {edit?.id === m.id
                      ? <textarea className="edit" autoFocus value={edit.text} onChange={(e) => setEdit({ id: m.id, text: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); } if (e.key === 'Escape') setEdit(null); }} />
                      : m.body && <p className="body">{renderBody(m.body, me.username)}{m.edited_at && <small className="edited"> (edited)</small>}</p>}
                    {m.attachments?.length > 0 && <div className="atts">{m.attachments.map((a) => <AttachmentView key={a.path} a={a} />)}</div>}
                    {rx && <div className="rx">{[...rx].map(([emoji, users]) => (
                       <button key={emoji} className={users.includes(me.id) ? 'on' : ''} onClick={() => toggleReaction(m, emoji)}><Emoji code={emoji} size={18} /><span>{users.length}</span></button>))}</div>}
                  </div>
                  <div className={`tools${menu === m.id ? ' open' : ''}`} onClick={() => setMenu(null)}>
                    {canReact && <button title="React" aria-label="React" onClick={() => setPick(pick === m.id ? null : m.id)}><IconSmile /></button>}
                    {canSend && <button title="Reply" aria-label="Reply" onClick={() => setReply(m)}><IconReply /></button>}
                    {m.body && <button title="Copy" aria-label="Copy" onClick={() => void navigator.clipboard.writeText(m.body)}>Copy</button>}
                    {mine && <button title="Edit" aria-label="Edit" onClick={() => setEdit({ id: m.id, text: m.body })}><IconEdit /></button>}
                    {(mine || canModerate) && <button title="Delete" aria-label="Delete" onClick={() => remove(m)}><IconTrash /></button>}
                  </div>
                  {pick === m.id && <div className="pop"><EmojiPicker onPick={(e) => toggleReaction(m, e)} /></div>}
                </div>
              </article>
            </div>
          );
        })}
        {!visible.length && <p className="empty">This is the beginning of the conversation.</p>}
      </section>
      <div className="typing">{typers.length ? `${typers.slice(0, 3).join(', ')} ${typers.length > 1 ? 'are' : 'is'} typing…` : ''}</div>
      {error && <p role="alert" onClick={() => setError('')}>{error}</p>}
      {canSend ? (
        <form className="composer" onSubmit={send}>
          {reply && <div className="bar">Replying to <b>{nameOf(reply.sender_id)}</b><button type="button" aria-label="Cancel reply" onClick={() => setReply(null)}><IconClose size={15} /></button></div>}
          {files.length > 0 && <div className="bar files">{files.map((f, i) => <span key={i}><IconClip size={15} /> {f.name} <small>{fmtSize(f.size)}</small>{f.type.startsWith('audio/') && <VoicePreview file={f} />}<button type="button" disabled={busy} aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><IconClose size={15} /></button></span>)}</div>}
          {canAttach && <div className={recording ? 'voice-bar active' : 'voice-bar'}><VoiceRecorder key={`${scope.kind}:${scope.id}`} disabled={busy || files.length >= 10} onReady={(file) => setFiles((old) => [...old, file].slice(0, 10))} onError={setError} onActive={setRecording} /></div>}
          <div className="input-row">
            {canAttach && <label className="icon-btn" title="Attach files" aria-label="Attach files"><IconClip /><input type="file" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} /></label>}
            <textarea rows={1} placeholder={`Message ${title}`} maxLength={4000} value={draft} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} onPaste={onPaste} />
            <button type="button" className="icon-btn" title="Wavelo emoji" aria-label="Choose a Wavelo emoji" onClick={() => setPick(pick === 'composer' ? null : 'composer')}><IconSmile /></button>
            <button className="send" disabled={busy || recording}>{busy ? '…' : 'Send'}</button>
            {pick === 'composer' && <div className="pop up"><EmojiPicker onPick={(e) => { setDraft(draft + e); setPick(null); }} /></div>}
          </div>
        </form>
      ) : <p className="readonly">You can’t send messages here.</p>}
    </main>
  );
}
