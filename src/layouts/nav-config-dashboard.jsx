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

function moduleMenu(subheader, path, iconName, sections, groups) {
  const items = sections.map(({ id, label, divider }) => ({
    id,
    title: label,
    divider,
    path: sectionHref(path, sections, id),
  }));

  const resolvedGroups = groups?.map((group) => ({
    label: group.label,
    items: group.itemIds.map((id) => {
      const section = sections.find((s) => s.id === id);
      return {
        id: section.id,
        title: section.label,
        divider: section.divider,
        path: sectionHref(path, sections, id),
      };
    }),
  }));

  return {
    subheader,
    path,
    icon: icon(iconName),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    sections,
    items,
    groups: resolvedGroups,
  };
}

const payrollSections = [
  { id: 'components', label: 'Master Komponen Payroll' },
  { id: 'tunjangan-tetap', label: 'Tunjangan Tetap' },
  { id: 'tunjangan-tidak-tetap', label: 'Tunjangan Tidak Tetap' },
  { id: 'honorarium', label: 'Honorarium & Penghasilan Tambahan' },
  { id: 'lembur', label: 'Lembur' },
  { id: 'thr', label: 'THR Keagamaan' },
  { id: 'insentif-bonus', label: 'Insentif & Bonus' },
  { id: 'prorata-rapel-koreksi', label: 'Prorata, Rapel & Koreksi' },
  { id: 'bpjs-kesehatan', label: 'BPJS Kesehatan' },
  { id: 'bpjs-ketenagakerjaan', label: 'BPJS Ketenagakerjaan' },
  { id: 'profil-pajak', label: 'Profil Pajak' },
  { id: 'pph-21', label: 'PPh 21' },
  { id: 'potongan-lain', label: 'Potongan Lain' },
  { id: 'penggantian-biaya-dinas', label: 'Penggantian Biaya Dinas' },
  { id: 'fasilitas-nonkas', label: 'Fasilitas & Manfaat Nonkas' },
  { id: 'periode-payroll', label: 'Periode Rencana Payroll' },
  { id: 'proyeksi-thp', label: 'Proyeksi Take Home Pay' },
  { id: 'anggaran-payroll', label: 'Anggaran Biaya Lembaga' },
  { id: 'laporan-payroll', label: 'Laporan Rincian Proyeksi Payroll' },
];

const payrollGroups = [
  { label: 'Master & Katalog Komponen', itemIds: ['components'] },
  {
    label: 'Komponen Penghasilan',
    itemIds: [
      'tunjangan-tetap',
      'tunjangan-tidak-tetap',
      'honorarium',
      'lembur',
      'thr',
      'insentif-bonus',
    ],
  },
  { label: 'Penyesuaian Gaji', itemIds: ['prorata-rapel-koreksi'] },
  {
    label: 'BPJS & Perpajakan',
    itemIds: ['bpjs-kesehatan', 'bpjs-ketenagakerjaan', 'profil-pajak', 'pph-21'],
  },
  { label: 'Potongan & Angsuran', itemIds: ['potongan-lain'] },
  {
    label: 'Penggantian Biaya & Fasilitas',
    itemIds: ['penggantian-biaya-dinas', 'fasilitas-nonkas'],
  },
  {
    label: 'Integrasi Periode Payroll',
    itemIds: ['periode-payroll', 'proyeksi-thp', 'anggaran-payroll', 'laporan-payroll'],
  },
];

export const navData = [
  {
    subheader: 'Dasbor',
    path: paths.dashboard.root,
    icon: icon('ic-dashboard'),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [{ title: 'Dasbor Kepegawaian', path: paths.dashboard.root }],
  },
  moduleMenu('Struktur & Skala Upah', paths.dashboard.wageScale, 'ic-banking', wageSections),
  moduleMenu(
    'Payroll',
    paths.dashboard.payrollComponents,
    'ic-invoice',
    payrollSections,
    payrollGroups,
  ),
  moduleMenu('Man Power Planning', paths.dashboard.staffingMap, 'ic-user', staffingSections),
  {
    subheader: 'Pengaturan',
    path: paths.dashboard.staffingAccess,
    icon: icon('ic-lock'),
    allowedRoles: HRIS_ELIGIBLE_ROLES,
    items: [{ title: 'Pengaturan Mandat', path: paths.dashboard.staffingAccess }],
  },
];
