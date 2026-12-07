/**
 * Format role HIBRO untuk ditampilkan di UI (port dari HIBRO).
 * Mengubah role key (snake_case) menjadi label yang readable.
 * Label hanya konteks tampilan, bukan penentu izin HRIS.
 */
export function formatRoleLabel(role) {
  if (!role) return '';

  const roleLabels = {
    super_admin: 'Super Admin',
    admin: 'Admin',
    direktur_pendidikan: 'Direktur Pendidikan',
    kepala_sekolah: 'Kepala Sekolah',
    guru: 'Guru',
    guru_ekskul: 'Guru Ekstrakurikuler',
    musyrif: 'Musyrif/ah',
    staff: 'Staff',
    kepala_asrama: 'Kepala Asrama',
    waka_kesiswaan: 'Waka Kesiswaan',
    santri: 'Santri',
    wali_santri: 'Wali Santri',
  };

  return roleLabels[role] || role;
}
