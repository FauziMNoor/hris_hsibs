import { useMemo, useState, useEffect } from 'react';

import { supabase } from 'src/lib/supabase';

import { AuthContext } from '../auth-context';

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: Boolean(supabase) });

  useEffect(() => {
    if (!supabase) return undefined;

    let version = 0;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      version += 1;
      const checkVersion = version;
      if (!session) {
        setState({ loading: false });
        return;
      }

      // Clear the previous account before checking a different account's session.
      setState((current) => (current.user?.id === session.user.id ? current : { loading: true }));

      // Pass the token explicitly so this check doesn't reacquire the auth lock.
      supabase.auth.mfa
        .getAuthenticatorAssuranceLevel(session.access_token)
        .then((result) => {
          if (result.error) throw result.error;
          if (checkVersion !== version) return;
          const { currentLevel, nextLevel } = result.data;
          setState({
            loading: false,
            user: session.user,
            needsMfa: nextLevel === 'aal2' && currentLevel !== 'aal2',
          });
        })
        .catch(() => {
          if (checkVersion === version) {
            setState({
              loading: false,
              sessionError: 'Sesi tidak dapat diverifikasi. Masuk kembali.',
            });
          }
        });
    });

    return () => {
      version += 1;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => {
    const authenticated = Boolean(state.user && !state.needsMfa);
    return { ...state, authenticated, unauthenticated: !state.loading && !authenticated };
  }, [state]);

  return <AuthContext value={value}>{children}</AuthContext>;
}
