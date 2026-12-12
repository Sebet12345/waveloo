import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { brand, supabase } from './lib';
import Auth from './Auth';
import Shell from './Shell';
import { initTheme } from './theme';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    document.title = brand.name;
    initTheme();
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === 'PASSWORD_RECOVERY') setRecovery(true); setSession(s); });
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <p className="center">Loading…</p>;
  if (recovery) return <Auth recovery onDone={() => setRecovery(false)} />;
  return session ? <Shell key={session.user.id} userId={session.user.id} /> : <Auth />;
}
