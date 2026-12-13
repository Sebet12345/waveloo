import { useEffect, useState } from 'react';
import { errText, supabase } from './lib';

/** Alle Nutzer, deren Zweitprofil ich sehen darf. null = lädt noch. */
export function useAltOwners(meId: string): Set<string> | null {
  const [owners, setOwners] = useState<Set<string> | null>(null);
  useEffect(() => {
    let live = true;
    supabase.from('profile_overrides').select('user_id').eq('viewer_id', meId).then(({ data, error }) => {
      if (error) console.error(error);
      if (live) setOwners(new Set((data ?? []).map((r) => r.user_id)));
    });
    return () => { live = false; };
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
