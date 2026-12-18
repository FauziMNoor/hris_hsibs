import { paths } from 'src/routes/paths';
import { sectionHref, wageSections, staffingSections } from 'src/routes/dashboard-sections';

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

function moduleMenu(subheader, path, iconName, sections) {
  return {
    subheader,
    path,
    icon: icon(iconName),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    sections,
    items: sections.map(({ id, label, divider }) => ({
      id,
      title: label,
      divider,
      path: sectionHref(path, sections, id),
    })),
  };
}

export const navData = [
  {
    subheader: 'Dasbor',
    path: paths.dashboard.root,
    icon: icon('ic-dashboard'),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [{ title: 'Dasbor Kepegawaian', path: paths.dashboard.root }],
  },
  moduleMenu('Struktur & Skala Upah', paths.dashboard.wageScale, 'ic-banking', wageSections),
  moduleMenu('Man Power Planning', paths.dashboard.staffingMap, 'ic-user', staffingSections),
  {
    subheader: 'Pengaturan',
    path: paths.dashboard.staffingAccess,
    icon: icon('ic-lock'),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [{ title: 'Pengaturan Mandat', path: paths.dashboard.staffingAccess }],
  },
];
