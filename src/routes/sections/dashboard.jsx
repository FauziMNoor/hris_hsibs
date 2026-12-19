import { lazy, Suspense } from 'react';
import { Outlet, useSearchParams } from 'react-router';

import { DashboardLayout } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { AuthGuard } from 'src/auth/guard';

const DashboardHome = lazy(() => import('src/sections/hris/dashboard-home'));
const ThpProjections = lazy(() => import('src/sections/hris/thp-projections'));
const PayrollBudget = lazy(() => import('src/sections/hris/payroll-budget'));
const PayrollReport = lazy(() => import('src/sections/hris/payroll-report'));
const PayrollPeriods = lazy(() => import('src/sections/hris/payroll-periods'));
const PayrollComponents = lazy(() => import('src/sections/hris/payroll-components'));
const FixedAllowances = lazy(() => import('src/sections/hris/fixed-allowances'));
const VariableAllowances = lazy(() => import('src/sections/hris/variable-allowances'));
const Thr = lazy(() => import('src/sections/hris/thr'));

function PayrollPage() {
  const [query] = useSearchParams();
  if (query.get('tab') === 'honorarium') return <VariableAllowances key="honor" honor />;
  if (query.get('tab') === 'lembur') return <VariableAllowances key="overtime" overtime />;
  if (query.get('tab') === 'thr') return <Thr />;
  if (query.get('tab') === 'insentif-bonus') return <VariableAllowances key="bonus" bonus />;
  if (query.get('tab') === 'prorata-rapel-koreksi')
    return <VariableAllowances key="adjustment" adjustment />;
  if (query.get('tab') === 'bpjs-kesehatan')
    return <VariableAllowances key="health" scheme="health" />;
  if (query.get('tab') === 'bpjs-ketenagakerjaan')
    return <VariableAllowances key="employment" scheme="employment" />;
  if (query.get('tab') === 'profil-pajak')
    return <VariableAllowances key="tax_profile" tax="tax_profile" />;
  if (query.get('tab') === 'pph-21') return <VariableAllowances key="pph21" tax="pph21" />;
  if (query.get('tab') === 'potongan-lain') return <VariableAllowances key="deduction" deduction />;
  if (query.get('tab') === 'penggantian-biaya-dinas')
    return <VariableAllowances key="refund" refund />;
  if (query.get('tab') === 'fasilitas-nonkas') return <VariableAllowances key="benefit" benefit />;
  if (query.get('tab') === 'periode-payroll') return <PayrollPeriods />;
  if (query.get('tab') === 'proyeksi-thp') return <ThpProjections />;
  if (query.get('tab') === 'anggaran-payroll') return <PayrollBudget />;
  if (query.get('tab') === 'laporan-payroll') return <PayrollReport />;
  if (query.get('tab') === 'tunjangan-tidak-tetap') return <VariableAllowances />;
  return query.get('tab') === 'tunjangan-tetap' ? <FixedAllowances /> : <PayrollComponents />;
}
const WageScalePage = lazy(() => import('src/sections/hris/wage-scale-structure'));
const StaffingMapPage = lazy(() => import('src/sections/hris/staffing-map'));
const StaffingBudget = lazy(() => import('src/sections/hris/staffing-budget'));
function StaffingPage() {
  const [query, setQuery] = useSearchParams();
  if (query.get('tab') !== 'anggaran') return <StaffingMapPage />;
  return (
    <StaffingBudget
      year={Number(query.get('tahun'))}
      onYear={(value) => {
        const next = new URLSearchParams(query);
        next.set('tahun', value);
        setQuery(next);
      }}
    />
  );
}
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
      { path: 'master-komponen-payroll', element: <PayrollPage /> },
      { path: 'struktur-upah', element: <WageScalePage /> },
      { path: 'perencanaan-pegawai', element: <StaffingPage /> },
      { path: 'pengaturan-mandat', element: <StaffingAccessPage /> },
    ],
  },
];
