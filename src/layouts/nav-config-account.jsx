import { paths } from 'src/routes/paths';

import { Iconify } from 'src/components/iconify';

// ----------------------------------------------------------------------
// Menu akun HRIS (dipakai AccountDrawer).
// HRIS belum punya halaman profil sendiri — master pegawai tetap di HIBRO.
// ----------------------------------------------------------------------

export const accountMenu = [
  {
    label: 'Home',
    href: paths.dashboard.root,
    icon: <Iconify icon="solar:home-angle-bold-duotone" />,
  },
];
