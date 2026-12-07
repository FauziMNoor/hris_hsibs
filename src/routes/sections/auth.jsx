import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router';

import { paths } from 'src/routes/paths';

import { AuthSplitLayout } from 'src/layouts/auth-split';

import { SplashScreen } from 'src/components/loading-screen';

import { GuestGuard } from 'src/auth/guard';

const SignInPage = lazy(() => import('src/pages/auth/supabase/sign-in'));

export const authRoutes = [
  {
    path: 'auth/supabase/sign-in',
    element: (
      <Suspense fallback={<SplashScreen />}>
        <GuestGuard>
          <AuthSplitLayout slotProps={{ section: { title: 'HRIS, Selamat Datang' } }}>
            <SignInPage />
          </AuthSplitLayout>
        </GuestGuard>
      </Suspense>
    ),
  },
  {
    path: 'auth/jwt/sign-in',
    element: <Navigate to={paths.auth.supabase.signIn} replace />,
  },
];
