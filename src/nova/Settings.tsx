import { ChangeEvent, FormEvent, useState } from 'react';
import { BADGES, BANNER_FX, CARD_STYLES, FRAMES, NAME_EFFECTS, NAME_FONTS, Profile, Status, effectiveProfile, errText, getPrefs, hexOk, setPrefs, supabase } from './lib';
import { CardBody } from './ProfileCard';
import { Theme, defaultTheme, exportTheme, importTheme, presets, setTheme, useTheme } from './theme';
import { Avatar, ColorPicker, Modal, NameText, Tabs } from './ui';
import AvatarCropper from './AvatarCropper';
import { BadgeIcon } from './icons';
import { AltViewerList } from './altProfile';
import { playMessageSound } from './sounds';
import { PushButton } from './PushButton';
import { unsubscribeFromPush } from './push';

const COLORS: [keyof Theme, string][] = [['accent', 'Accent'], ['bg', 'Background'], ['side', 'Sidebar'], ['panel', 'Panels'], ['line', 'Borders'], ['text', 'Text'], ['muted', 'Muted text']];

function Appearance() {
  const t = useTheme();
  const [css, setCss] = useState(t.customCss);
  const [note, setNote] = useState('');
  const set = (p: Partial<Theme>) => setTheme({ preset: 'Custom', ...p });
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportTheme(t)], { type: 'application/json' }));
    a.download = `wavelo-theme-${t.preset.toLowerCase()}.json`; a.click(); URL.revokeObjectURL(a.href);
  }
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { const n = importTheme(await f.text()); setTheme(n); setCss(n.customCss); setNote('Theme imported.'); } catch (err) { setNote(errText(err)); }
  }
  const range = (k: 'fontSize' | 'radius' | 'sidebar', label: string, min: number, max: number) => (
    <label>{label}: {t[k]}px<input type="range" min={min} max={max} value={t[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>);
  return (
    <div className="stack">
      <h3>Theme</h3>
      <div className="presets">{Object.entries(presets).map(([n, c]) => (
        <button key={n} className={t.preset === n ? 'on' : ''} onClick={() => setTheme({ preset: n, ...c })} style={{ background: c.bg, color: c.text, borderColor: c.accent }}>
          <i style={{ background: c.accent }} />{n}</button>))}</div>
      <div className="grid2">{COLORS.map(([k, label]) => (
        <ColorPicker key={k} label={label} value={t[k] as string} onChange={(v) => set({ [k]: v })} />))}</div>
      <h3>Text & shape</h3>
      <label>Font<select value={t.font} onChange={(e) => set({ font: e.target.value as Theme['font'] })}>
        <option value="system">System</option><option value="serif">Serif</option><option value="mono">Monospace</option><option value="rounded">Rounded</option></select></label>
      {range('fontSize', 'Text size', 11, 20)}{range('radius', 'Corner radius (0 = square, 28 = very round)', 0, 28)}{range('sidebar', 'Sidebar width', 200, 360)}
      <h3>Layout</h3>
      <label>Message layout<select value={t.layout} onChange={(e) => set({ layout: e.target.value as Theme['layout'] })}><option value="flat">Flat list</option><option value="bubbles">Chat bubbles</option></select></label>
      <label>Density<select value={t.density} onChange={(e) => set({ density: e.target.value as Theme['density'] })}><option value="cozy">Cozy</option><option value="compact">Compact</option></select></label>
      <label className="check"><input type="checkbox" checked={t.showAvatars} onChange={(e) => set({ showAvatars: e.target.checked })} />Show avatars in messages</label>
      <label className="check"><input type="checkbox" checked={t.time24} onChange={(e) => set({ time24: e.target.checked })} />24-hour clock</label>
      <label className="check"><input type="checkbox" checked={t.animations} onChange={(e) => set({ animations: e.target.checked })} />Animations</label>
      <h3>Custom CSS</h3>
      <textarea className="code" rows={7} spellCheck={false} placeholder={'/* e.g. */\n.msg .body { font-size: 1.05em; }\n:root { --accent: hotpink; }'} value={css}
        onChange={(e) => { setCss(e.target.value); setTheme({ customCss: e.target.value }); }} />
      <small>Remote images and @import are blocked.</small>
      <div className="row-btns">
        <button onClick={download}>Export theme</button>
        <label className="btn">Import theme<input type="file" accept="application/json,.json" hidden onChange={upload} /></label>
        <button onClick={() => { setTheme(defaultTheme); setCss(''); }}>Reset</button>
      </div>
      {note && <p role="status">{note}</p>}
    </div>
  );
}

type ImgCol = 'avatar_path' | 'alt_avatar_path' | 'banner_path' | 'alt_banner_path';
const colPatch = (col: ImgCol, value: string | null): Partial<Record<ImgCol, string | null>> => ({ [col]: value });

export default function UserSettings({ me, status, setStatus, onSaved, onClose, initialTab = 'Appearance' }: { me: Profile; status: Status; setStatus: (s: Status) => void; onSaved: () => void; onClose: () => void; initialTab?: string }) {
  const [tab, setTab] = useState(initialTab);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [profileTab, setProfileTab] = useState('Hauptprofil');
  const isAlt = profileTab === 'Zweitprofil';
  const avatarCol = isAlt ? 'alt_avatar_path' : 'avatar_path';
  const bannerCol = isAlt ? 'alt_banner_path' : 'banner_path';
  const [a, setA] = useState({ alt_display_name: me.alt_display_name ?? '', alt_pronouns: me.alt_pronouns ?? '', alt_bio: me.alt_bio ?? '', alt_banner_color: me.alt_banner_color ?? '' });
  const [f, setF] = useState({ display_name: me.display_name, bio: me.bio ?? '', custom_status: me.custom_status ?? '', banner_color: me.banner_color ?? '#7867FF',
    pronouns: me.pronouns ?? '', avatar_frame: me.avatar_frame ?? 'none', frame_color: me.frame_color ?? '#7867FF', card_style: me.card_style ?? 'none', name_font: me.name_font ?? 'default',
    name_effect: me.name_effect ?? 'none', name_color: me.name_color ?? '#7C6CFF', name_color2: me.name_color2 ?? '#FF4D8D', banner_color2: me.banner_color2 ?? '', badges: me.badges ?? [], banner_fx: me.banner_fx ?? 'none' });
  const [uname, setUname] = useState('');
  const [pw, setPw] = useState('');
  const [prefs, setP] = useState(getPrefs());
  const [note, setNote] = useState('');
  const next = me.username_changed_at ? new Date(Date.parse(me.username_changed_at) + 14 * 864e5) : null;
  const locked = !!next && next.getTime() > Date.now();

  async function run(fn: () => Promise<void>, ok: string) {
    setNote('');
    try { await fn(); setNote(ok); onSaved(); } catch (e) { setNote(`Not saved: ${errText(e)}`); }
  }
  const saveProfile = (e: FormEvent) => { e.preventDefault(); run(async () => {
    if (!f.display_name.trim()) throw new Error('Display name can’t be empty.');
    if (!hexOk(f.banner_color)) throw new Error('Banner colour must look like #7867FF.');
    const { error } = await supabase.from('profiles').update({ display_name: f.display_name.trim().slice(0, 32), bio: f.bio.trim() || null, custom_status: f.custom_status.trim() || null, banner_color: f.banner_color,
      pronouns: f.pronouns.trim() || null, avatar_frame: f.avatar_frame, frame_color: hexOk(f.frame_color) ? f.frame_color : null, card_style: f.card_style, name_font: f.name_font,
      name_effect: f.name_effect, name_color: f.name_color, name_color2: f.name_color2, banner_color2: f.banner_color2 || null, badges: f.badges, banner_fx: f.banner_fx }).eq('id', me.id);
    if (error) throw error;
  }, 'Saved.'); };
  const saveAlt = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await supabase.from('profiles').update({ alt_display_name: a.alt_display_name.trim().slice(0, 32) || null, alt_pronouns: a.alt_pronouns.trim() || null,
      alt_bio: a.alt_bio.trim() || null, alt_banner_color: hexOk(a.alt_banner_color) ? a.alt_banner_color : null }).eq('id', me.id);
    if (error) throw error;
  }, 'Saved.'); };
  const clearAvatar = () => run(async () => {
    const { error } = await supabase.from('profiles').update({ alt_avatar_path: null }).eq('id', me.id);
    if (error) throw error;
    if (me.alt_avatar_path) await supabase.storage.from('avatars').remove([me.alt_avatar_path]);
  }, 'Avatar removed.');
  const avatar = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return setNote('Use a PNG, JPEG, WebP or GIF image.');
    if (file.size > 2097152) return setNote('Image must be under 2 MB.');
    if (file.type === 'image/gif') return void run(async () => {  // animated avatars skip the cropper so they keep moving
      const path = `${me.id}/${Date.now()}.gif`;
      const up = await supabase.storage.from('avatars').upload(path, file, { contentType: 'image/gif' });
      if (up.error) throw up.error;
      const { error } = await supabase.from('profiles').update(colPatch(avatarCol, path)).eq('id', me.id);
      if (error) throw error;
      const old = me[avatarCol];
      if (old) await supabase.storage.from('avatars').remove([old]);
    }, 'Animated avatar updated.');
    setAvatarFile(file);
  };
  async function saveAvatar(blob: Blob) {
    setNote('');
    try {
      const path = `${me.id}/${Date.now()}.webp`;
      const up = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp' });
      if (up.error) throw up.error;
      const { error } = await supabase.from('profiles').update(colPatch(avatarCol, path)).eq('id', me.id);
      if (error) throw error;
      const old = me[avatarCol];
      if (old) await supabase.storage.from('avatars').remove([old]);
      setAvatarFile(null); setNote('Profile picture updated.'); onSaved();
    } catch (e) { setNote(errText(e)); throw e; }
  }
  const banner = (e: ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; run(async () => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Use a PNG, JPEG, WebP or GIF image.');
    if (file.size > 2097152) throw new Error('Banner must be under 2 MB.');
    const path = `${me.id}/banner-${Date.now()}.${file.type.split('/')[1]}`;
    const up = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type });
    if (up.error) throw up.error;
    const { error } = await supabase.from('profiles').update(colPatch(bannerCol, path)).eq('id', me.id);
    if (error) throw error;
    const old = me[bannerCol];
    if (old) await supabase.storage.from('avatars').remove([old]);
  }, 'Banner updated.'); };
  const clearBanner = () => run(async () => {
    const { error } = await supabase.from('profiles').update(colPatch(bannerCol, null)).eq('id', me.id);
    if (error) throw error;
    const old = me[bannerCol];
    if (old) await supabase.storage.from('avatars').remove([old]);
  }, 'Banner removed.');
  const draft: Profile = { ...me, display_name: f.display_name || me.display_name, bio: f.bio || null, custom_status: f.custom_status || null, banner_color: f.banner_color,
    pronouns: f.pronouns || null, avatar_frame: f.avatar_frame, frame_color: hexOk(f.frame_color) ? f.frame_color : null, card_style: f.card_style, name_font: f.name_font,
    name_effect: f.name_effect, name_color: f.name_color, name_color2: f.name_color2, banner_color2: f.banner_color2 || null, badges: f.badges, banner_fx: f.banner_fx };
  const altDraft = effectiveProfile({ ...draft, alt_display_name: a.alt_display_name, alt_pronouns: a.alt_pronouns, alt_bio: a.alt_bio, alt_banner_color: a.alt_banner_color }, true);
  const rename = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await supabase.from('profiles').update({ username: uname }).eq('id', me.id);
    if (error) throw new Error(error.code === '23505' ? 'That username is taken.' : error.message);
    setUname('');
  }, 'Username changed.'); };
  const changePw = (e: FormEvent) => { e.preventDefault(); run(async () => {
    const { error } = await supabase.auth.updateUser({ password: pw }); if (error) throw error; setPw('');
  }, 'Password changed.'); };
  const savePrefs = (p: typeof prefs) => { setP(p); setPrefs(p); };
  async function toggleNotify(on: boolean) {
    if (on && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    const p = { ...prefs, notify: on }; setP(p); setPrefs(p);
  }

  return (
    <>
    <Modal title="Settings" onClose={onClose} wide>
      <Tabs tabs={['Appearance', 'Profile', 'Account', 'Notifications']} value={tab} onChange={(x) => { setTab(x); setNote(''); }} />
      {tab === 'Appearance' && <Appearance />}
      {tab === 'Profile' && (
        <div className="split">
          <div className="stack">
            <Tabs tabs={['Hauptprofil', 'Zweitprofil']} value={profileTab} onChange={(x) => { setProfileTab(x); setNote(''); }} />
            {isAlt ? (<>
              <form className="stack" onSubmit={saveAlt}>
                <small>Without a name here, your @username is shown. Other empty fields show your main profile.</small>
                <label>Display name<input maxLength={32} value={a.alt_display_name} onChange={(e) => setA({ ...a, alt_display_name: e.target.value })} /></label>
                <label>Pronouns<input maxLength={24} placeholder="optional" value={a.alt_pronouns} onChange={(e) => setA({ ...a, alt_pronouns: e.target.value })} /></label>
                <label>About me<textarea rows={3} maxLength={300} value={a.alt_bio} onChange={(e) => setA({ ...a, alt_bio: e.target.value })} /></label>
                <ColorPicker label="Banner colour" value={a.alt_banner_color || f.banner_color} onChange={(v) => setA({ ...a, alt_banner_color: v })} />
                <div className="row-btns">
                  <label className="btn">Upload & edit avatar<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={avatar} /></label>
                  <label className="btn">Upload banner<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={banner} /></label>
                  {me.alt_avatar_path && <button type="button" onClick={clearAvatar}>Remove avatar</button>}
                  {me.alt_banner_path && <button type="button" onClick={clearBanner}>Remove banner</button>}
                </div>
                <button className="primary">Save profile</button>
              </form>
              <AltViewerList meId={me.id} />
            </>) : (<>
            <form className="stack" onSubmit={saveProfile}>
              <label>Display name<input maxLength={32} value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></label>
              <label>Pronouns<input maxLength={24} placeholder="optional" value={f.pronouns} onChange={(e) => setF({ ...f, pronouns: e.target.value })} /></label>
              <label>Custom status<input maxLength={80} placeholder="What are you up to?" value={f.custom_status} onChange={(e) => setF({ ...f, custom_status: e.target.value })} /></label>
              <label>About me<textarea rows={3} maxLength={300} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
              <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                <option value="online">Online</option><option value="idle">Idle</option><option value="dnd">Do not disturb</option><option value="invisible">Invisible</option></select></label>
              <h3>Name font</h3>
              <div className="namefonts">{NAME_FONTS.map(([k, label]) => (
                <button type="button" key={k} className={f.name_font === k ? 'on' : ''} onClick={() => setF({ ...f, name_font: k })}>
                  <NameText name={f.display_name.trim() || me.display_name} font={k} /><small>{label}</small></button>))}</div>
              <small>Only your name changes, the rest of Wavelo keeps its font.</small>
              <h3>Name effect</h3>
              <div className="row-btns">{NAME_EFFECTS.map(([k, l]) => (
                <button type="button" key={k} className={f.name_effect === k ? 'on' : ''} onClick={() => setF({ ...f, name_effect: k })}>{l}</button>))}</div>
              {f.name_effect !== 'none' && <>
                <ColorPicker label={f.name_effect === 'gradient' ? 'Name colour 1' : 'Name colour'} value={f.name_color} onChange={(v) => setF({ ...f, name_color: v })} />
                {f.name_effect === 'gradient' && <ColorPicker label="Name colour 2" value={f.name_color2} onChange={(v) => setF({ ...f, name_color2: v })} />}
              </>}
              <h3>Badges (up to 4)</h3>
              <div className="badge-pick">{BADGES.map(([k, l]) => (
                <button type="button" key={k} className={f.badges.includes(k) ? 'on' : ''} onClick={() => setF({ ...f, badges: f.badges.includes(k) ? f.badges.filter((x) => x !== k) : f.badges.length < 4 ? [...f.badges, k] : f.badges })}>
                  <BadgeIcon k={k} size={16} />{l}</button>))}</div>
              <h3>Avatar frame</h3>
              <div className="frames">{FRAMES.map(({ id: k, label }) => (
                <button type="button" key={k} title={label} className={f.avatar_frame === k ? 'on' : ''} onClick={() => setF({ ...f, avatar_frame: k })}>
                  <Avatar p={me} size={40} frame={{ style: k, color: hexOk(f.frame_color) ? f.frame_color : null }} /><small>{label}</small></button>))}</div>
              <ColorPicker label="Frame & card colour" value={hexOk(f.frame_color) ? f.frame_color : '#7867FF'} onChange={(v) => setF({ ...f, frame_color: v })} />
              <h3>Profile card</h3>
              <label>Card border<select value={f.card_style} onChange={(e) => setF({ ...f, card_style: e.target.value })}>{CARD_STYLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label>Animated banner<select value={f.banner_fx} onChange={(e) => setF({ ...f, banner_fx: e.target.value })}>{BANNER_FX.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <ColorPicker label="Banner colour" value={f.banner_color} onChange={(v) => setF({ ...f, banner_color: v })} />
              {f.banner_color2 ? <><ColorPicker label="Banner colour 2" value={f.banner_color2} onChange={(v) => setF({ ...f, banner_color2: v })} /><button type="button" onClick={() => setF({ ...f, banner_color2: '' })}>Use one colour</button></>
                : <button type="button" onClick={() => setF({ ...f, banner_color2: '#FF4D8D' })}>Add a second banner colour (gradient)</button>}
              <div className="row-btns">
                <label className="btn">Upload & edit avatar<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={avatar} /></label>
                <label className="btn">Upload banner<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={banner} /></label>
                {me.banner_path && <button type="button" onClick={clearBanner}>Remove banner</button>}
              </div>
              <button className="primary">Save profile</button>
            </form>
            {locked ? <small>You can change your username again on {next.toLocaleDateString()}.</small>
              : <form className="stack" onSubmit={rename}><label>New username (@{me.username} now)<input pattern="\w{3,20}" required value={uname} onChange={(e) => setUname(e.target.value)} /></label><button>Change username</button></form>}
            </>)}
          </div>
          <div className="preview"><small>Preview</small><CardBody p={isAlt ? altDraft : draft} status={status === 'invisible' ? undefined : status} /></div>
        </div>
      )}
      {tab === 'Account' && (
        <div className="stack">
          <form className="stack" onSubmit={changePw}><label>New password<input type="password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} /></label><button>Change password</button></form>
          <button onClick={() => void unsubscribeFromPush().catch(() => undefined).then(() => supabase.auth.signOut())}>Log out</button>
        </div>
      )}
      {tab === 'Notifications' && (
        <div className="stack">
          <PushButton userId={me.id} />
          <label className="check"><input type="checkbox" checked={prefs.notify} onChange={(e) => toggleNotify(e.target.checked)} />Desktop notifications for DMs and @mentions</label>
          <small>Only shown while Wavelo isn’t focused. “Do not disturb” silences them.</small>
          <h3>Sounds</h3>
          <label className="check"><input type="checkbox" checked={prefs.sound} onChange={(e) => savePrefs({ ...prefs, sound: e.target.checked })} />Play a sound for new DMs and @mentions</label>
          <label>Volume: {Math.round(prefs.volume * 100)}%<input type="range" min={0} max={100} step={5} value={Math.round(prefs.volume * 100)} onChange={(e) => savePrefs({ ...prefs, volume: Number(e.target.value) / 100 })} /></label>
          <div className="row-btns"><button type="button" onClick={() => playMessageSound({ test: true })}>Play test sound</button></div>
          <small>Sounds stay off while your status is “Do not disturb”, and never play for the chat you have open.</small>
        </div>
      )}
      {note && <p role="status">{note}</p>}
    </Modal>
    {avatarFile && <AvatarCropper file={avatarFile} onCancel={() => setAvatarFile(null)} onSave={saveAvatar} />}
    </>
  );
}
