import { Navigate, useSearchParams } from 'react-router';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from '../hooks';

export function GuestGuard({ children }) {
  const { loading, authenticated } = useAuthContext();
  const [searchParams] = useSearchParams();

  if (loading) return <SplashScreen />;
  if (authenticated) {
    // returnTo boleh memuat query string; daftar putih diperiksa pada
    // pathname-nya saja supaya tab/filter tetap dipulihkan setelah login.
    const returnTo = searchParams.get('returnTo');
    const returnToPath = returnTo?.split('?')[0];
    const allowed = [paths.dashboard.wageScale, paths.dashboard.staffingMap];
    const destination = allowed.includes(returnToPath) ? returnTo : paths.dashboard.root;
    return <Navigate to={destination} replace />;
  }
  return children;
}
