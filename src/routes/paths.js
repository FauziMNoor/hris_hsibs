// ----------------------------------------------------------------------

const ROOTS = {
  AUTH: '/auth',
  DASHBOARD: '/dashboard',
};

// ----------------------------------------------------------------------

export const paths = {
  faqs: '/faqs',
  minimalStore: 'https://mui.com/store/items/minimal-dashboard/',
  // AUTH
  auth: {
    amplify: {
      signIn: `${ROOTS.AUTH}/amplify/sign-in`,
      verify: `${ROOTS.AUTH}/amplify/verify`,
      signUp: `${ROOTS.AUTH}/amplify/sign-up`,
      updatePassword: `${ROOTS.AUTH}/amplify/update-password`,
      resetPassword: `${ROOTS.AUTH}/amplify/reset-password`,
    },
    jwt: {
      signIn: `${ROOTS.AUTH}/jwt/sign-in`,
      signUp: `${ROOTS.AUTH}/jwt/sign-up`,
    },
    firebase: {
      signIn: `${ROOTS.AUTH}/firebase/sign-in`,
      verify: `${ROOTS.AUTH}/firebase/verify`,
      signUp: `${ROOTS.AUTH}/firebase/sign-up`,
      resetPassword: `${ROOTS.AUTH}/firebase/reset-password`,
    },
    auth0: {
      signIn: `${ROOTS.AUTH}/auth0/sign-in`,
    },
    supabase: {
      signIn: `${ROOTS.AUTH}/supabase/sign-in`,
      verify: `${ROOTS.AUTH}/supabase/verify`,
      signUp: `${ROOTS.AUTH}/supabase/sign-up`,
      updatePassword: `${ROOTS.AUTH}/supabase/update-password`,
      resetPassword: `${ROOTS.AUTH}/supabase/reset-password`,
    },
  },
  // DASHBOARD
  dashboard: {
    root: ROOTS.DASHBOARD,
    wageScale: `${ROOTS.DASHBOARD}/struktur-upah`,
    payrollComponents: `${ROOTS.DASHBOARD}/master-komponen-payroll`,
    fixedAllowances: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=tunjangan-tetap`,
    variableAllowances: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=tunjangan-tidak-tetap`,
    honoraria: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=honorarium`,
    overtime: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=lembur`,
    thr: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=thr`,
    bonuses: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=insentif-bonus`,
    adjustments: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=prorata-rapel-koreksi`,
    bpjsHealth: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=bpjs-kesehatan`,
    bpjsEmployment: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=bpjs-ketenagakerjaan`,
    taxProfile: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=profil-pajak`,
    pph21: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=pph-21`,
    deductions: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=potongan-lain`,
    refunds: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=penggantian-biaya-dinas`,
    benefits: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=fasilitas-nonkas`,
    payrollPeriods: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=periode-payroll`,
    thp: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=proyeksi-thp`,
    payrollBudget: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=anggaran-payroll`,
    payrollReport: `${ROOTS.DASHBOARD}/master-komponen-payroll?tab=laporan-payroll`,
    staffingMap: `${ROOTS.DASHBOARD}/perencanaan-pegawai`,
    staffingBudget: `${ROOTS.DASHBOARD}/perencanaan-pegawai?tab=anggaran`,
    staffingAccess: `${ROOTS.DASHBOARD}/pengaturan-mandat`,
  },
};
