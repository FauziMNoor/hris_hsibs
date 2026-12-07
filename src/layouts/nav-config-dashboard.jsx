import { paths } from 'src/routes/paths';

import { CONFIG } from 'src/global-config';

import { SvgColor } from 'src/components/svg-color';

// ----------------------------------------------------------------------
// Config navigasi HRIS (mengikuti pola nav-config HIBRO).
//
// allowedRoles = role HIBRO yang eligible memakai modul HRIS
// (prinsip disetujui: Direktur, superadmin, kepsek, admin).
// Penyaringan ini hanya UX — otorisasi yang sah tetap mandat
// berbasis auth.uid() di RPC (fail-closed), bukan role HIBRO.
//
// Role keys mengikuti nilai users_hibro.role:
// direktur_pendidikan | super_admin | kepala_sekolah | admin
// ----------------------------------------------------------------------

const HRIS_ELIGIBLE_ROLES = ['direktur_pendidikan', 'super_admin', 'kepala_sekolah', 'admin'];

const icon = (name) => <SvgColor src={`${CONFIG.assetsDir}/assets/icons/navbar/${name}.svg`} />;

export const navData = [
  {
    subheader: 'Overview',
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [{ title: 'Dasbor', path: paths.dashboard.root, icon: icon('ic-dashboard') }],
  },
  {
    subheader: 'Upah',
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [
      {
        title: 'Struktur & Skala Upah',
        path: paths.dashboard.wageScale,
        icon: icon('ic-banking'),
      },
    ],
  },
  {
    subheader: 'Tenaga kerja',
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [
      {
        title: 'Man Power Planning',
        path: paths.dashboard.staffingMap,
        icon: icon('ic-user'),
      },
    ],
  },
  {
    subheader: 'Pengaturan',
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [
      {
        title: 'Pengaturan Mandat',
        path: paths.dashboard.staffingAccess,
        icon: icon('ic-lock'),
      },
    ],
  },
];
