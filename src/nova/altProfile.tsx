import { useEffect, useState } from 'react';
import { Profile, effectiveProfile, errText, supabase } from './lib';
import { Avatar } from './ui';

/** Alle Nutzer, deren Zweitprofil ich sehen darf. null = lädt noch. */
export function useAltOwners(meId: string): Set<string> | null {
  const [owners, setOwners] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => {
      supabase.from('profile_overrides').select('user_id').eq('viewer_id', meId).then(({ data, error }) => {
        if (!live) return;
        if (error) { console.error(error); setOwners((old) => old ?? new Set()); return; }
        setOwners(new Set(data.map((r) => r.user_id)));
      });
    };
    load();
    window.addEventListener('focus', load);
    const timer = window.setInterval(load, 60_000);
    return () => { live = false; window.removeEventListener('focus', load); window.clearInterval(timer); };
  }, [meId]);
  return owners;
}

/** Schalter: Darf viewerId mein Zweitprofil sehen? */
export function ShowAltToggle({ meId, viewerId }: { meId: string; viewerId: string }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState('');

  useEffect(() => {
    let live = true;
    supabase.from('profile_overrides').select('user_id').eq('user_id', meId).eq('viewer_id', viewerId).maybeSingle().then(({ data, error }) => {
      if (!live) return;
      if (error) return setNote(errText(error));
      setOn(!!data);
      setBusy(false);
    });
    return () => { live = false; };
  }, [meId, viewerId]);

  async function toggle(next: boolean) {
    setBusy(true);
    setNote('');
    const table = supabase.from('profile_overrides');
    const { error } = next
      ? await table.insert({ user_id: meId, viewer_id: viewerId })
      : await table.delete().eq('user_id', meId).eq('viewer_id', viewerId);
    if (error) setNote(errText(error)); else setOn(next);
    setBusy(false);
  }

  return (
    <>
      <label className="check"><input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)} />Diesem Nutzer mein Zweitprofil zeigen</label>
      {note && <p role="alert">{note}</p>}
    </>
  );
}

/** Einstellungen: Liste aller Freunde mit Schalter für mein Zweitprofil. */
export function AltViewerList({ meId }: { meId: string }) {
  const altOwners = useAltOwners(meId);
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      const friends = await supabase.from('friendships').select('user_a, user_b').eq('status', 'accepted').or(`user_a.eq.${meId},user_b.eq.${meId}`);
      if (friends.error) throw friends.error;
      // Auch Nicht-Freunde mit Freigabe anzeigen, damit man sie wieder ausschalten kann.
      const shared = await supabase.from('profile_overrides').select('viewer_id').eq('user_id', meId);
      if (shared.error) throw shared.error;
      const ids = [...new Set([...friends.data.map((x) => (x.user_a === meId ? x.user_b : x.user_a)), ...shared.data.map((x) => x.viewer_id)])];
      const profiles = await supabase.from('profiles').select('*').in('id', ids);
      if (profiles.error) throw profiles.error;
      if (live) setPeople(profiles.data as unknown as Profile[]);
    })().catch((e) => { if (live) setNote(errText(e)); });
    return () => { live = false; };
  }, [meId]);

  return (
    <div className="stack">
      <h3>Wer sieht mein Zweitprofil?</h3>
      {note && <p role="alert">{note}</p>}
      {!note && (!people || !altOwners) && <small>Loading…</small>}
      {people && altOwners && (people.length === 0 ? <small>Add friends to choose who sees it.</small> : people.map((person) => {
        const shown = effectiveProfile(person, altOwners.has(person.id));
        return (
          <div key={person.id} className="stack">
            <span><Avatar p={shown} size={32} /> {shown.display_name}</span>
            <ShowAltToggle meId={meId} viewerId={person.id} />
          </div>
        );
      }))}
    </div>
  );
}
