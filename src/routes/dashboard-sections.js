import { paths } from './paths.js';

export const wageSections = [
  { id: 'summary', label: 'Ringkasan' },
  { id: 'roster', label: 'Data pegawai', divider: true },
  { id: 'approval', label: 'Persetujuan gaji' },
  { id: 'evaluation', label: 'Evaluasi jabatan' },
  { id: 'structure', label: 'Matriks upah' },
  { id: 'parameters', label: 'Parameter' },
  { id: 'budget', label: 'Anggaran', divider: true },
  { id: 'scenarios', label: 'Skenario & data' },
  { id: 'policy', label: 'Kebijakan aktif & persetujuan' },
  { id: 'guide', label: 'Panduan' },
];

export const staffingSections = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'kebutuhan', label: 'Kebutuhan' },
  { id: 'usulan', label: 'Usulan' },
  { id: 'kandidat', label: 'Kandidat' },
  { id: 'anggaran', label: 'Anggaran Upah' },
];

export function activeSection(sections, search) {
  const id = new URLSearchParams(search).get('tab');
  // Tautan proyeksi lama membuka halaman tempat tombolnya sekarang berada.
  if (sections === wageSections && id === 'career')
    return sections.find((item) => item.id === 'parameters');
  return sections.find((item) => item.id === id) ?? sections[0];
}

// Menu dan pencarian menggunakan tautan yang sama. Filter milik modul lain tidak ikut dibawa.
export function sectionHref(path, sections, id, location) {
  const params = new URLSearchParams(location?.pathname === path ? location.search : '');
  if (path === paths.dashboard.wageScale) params.delete('cek');
  if (id === sections[0].id) params.delete('tab');
  else params.set('tab', id);
  return params.size ? path + '?' + params.toString() : path;
}
