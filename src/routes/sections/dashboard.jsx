import { lazy, Suspense } from 'react';

import { LoadingScreen } from 'src/components/loading-screen';

import { AuthGuard } from 'src/auth/guard';

const WagePage = lazy(() => import('src/sections/hris/wage-workspace'));
const TeacherWorkloadPage = lazy(() => import('src/sections/hris/teacher-workload'));

export const dashboardRoutes = [
  {
    path: 'dashboard',
    element: (
      <AuthGuard>
        <Suspense fallback={<LoadingScreen />}>
          <WagePage />
        </Suspense>
      </AuthGuard>
    ),
  },
  {
    path: 'dashboard/manpower',
    element: (
      <AuthGuard>
        <Suspense fallback={<LoadingScreen />}>
          <TeacherWorkloadPage />
        </Suspense>
      </AuthGuard>
    ),
  },
];
