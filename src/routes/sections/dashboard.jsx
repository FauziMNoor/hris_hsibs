import { Outlet } from 'react-router';
import { lazy, Suspense } from 'react';

import { DashboardLayout } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { AuthGuard } from 'src/auth/guard';

const DashboardHome = lazy(() => import('src/sections/hris/dashboard-home'));
const WageScalePage = lazy(() => import('src/sections/hris/wage-scale-structure'));
const StaffingMapPage = lazy(() => import('src/sections/hris/staffing-map'));
const StaffingAccessPage = lazy(() => import('src/sections/hris/staffing-access-settings'));

export const dashboardRoutes = [
  {
    path: 'dashboard',
    element: (
      <AuthGuard>
        <DashboardLayout>
          <Suspense fallback={<LoadingScreen />}>
            <Outlet />
          </Suspense>
        </DashboardLayout>
      </AuthGuard>
    ),
    children: [
      { index: true, element: <DashboardHome /> },
      { path: 'struktur-upah', element: <WageScalePage /> },
      { path: 'perencanaan-pegawai', element: <StaffingMapPage /> },
      { path: 'pengaturan-mandat', element: <StaffingAccessPage /> },
    ],
  },
];
