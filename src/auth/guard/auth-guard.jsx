import { Navigate, useLocation } from 'react-router';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from '../hooks';

export function AuthGuard({ children }) {
  const { authenticated, loading } = useAuthContext();
  // Simpan pathname + search agar tab/filter aktif kembali setelah login
  // ulang (query string ikut terjaga, tidak dibuang).
  const { pathname, search } = useLocation();

  if (loading) return <SplashScreen />;
  if (!authenticated) {
    const query = new URLSearchParams({ returnTo: `${pathname}${search}` });
    return <Navigate to={`${paths.auth.supabase.signIn}?${query}`} replace />;
  }
  return children;
}
