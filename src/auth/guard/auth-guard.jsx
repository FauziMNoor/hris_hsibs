import { Navigate, useLocation } from 'react-router';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from '../hooks';

export function AuthGuard({ children }) {
  const { authenticated, loading } = useAuthContext();
  const { pathname } = useLocation();

  if (loading) return <SplashScreen />;
  if (!authenticated) {
    const query = new URLSearchParams({ returnTo: pathname });
    return <Navigate to={`${paths.auth.supabase.signIn}?${query}`} replace />;
  }
  return children;
}
