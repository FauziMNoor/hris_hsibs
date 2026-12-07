import { Navigate, useSearchParams } from 'react-router';

import { paths } from 'src/routes/paths';

import { SplashScreen } from 'src/components/loading-screen';

import { useAuthContext } from '../hooks';

export function GuestGuard({ children }) {
  const { loading, authenticated } = useAuthContext();
  const [searchParams] = useSearchParams();

  if (loading) return <SplashScreen />;
  if (authenticated) {
    const returnTo = searchParams.get('returnTo');
    const allowed = [paths.dashboard.wageScale, paths.dashboard.staffingMap];
    const destination = allowed.includes(returnTo) ? returnTo : paths.dashboard.root;
    return <Navigate to={destination} replace />;
  }
  return children;
}
