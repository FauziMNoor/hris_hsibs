import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { DashboardContent } from 'src/layouts/dashboard';

const modules = [
  {
    title: 'Perencanaan & Pemetaan Pegawai',
    description:
      'Kebutuhan tenaga per bulan per peran (rasio santri, beban kerja, posisi struktural), KPI, grafik bulanan, rencana kebutuhan, dan pipeline kandidat. Data santri & pegawai aktif dimuat dari HIBRO.',
    href: paths.dashboard.staffingMap,
    button: 'Buka pemetaan pegawai',
  },
  {
    title: 'Struktur & Skala Upah',
    description:
      'Atur parameter upah (UMK, jarak, lebar rentang), evaluasi jabatan, cek posisi gaji pegawai, dan simulasi dampak perubahan UMK terhadap anggaran. Data pegawai dimuat dari HIBRO; parameter contoh hanya untuk pengembangan.',
    href: paths.dashboard.wageScale,
    button: 'Buka Struktur & Skala Upah',
  },
];

export default function DashboardHome() {
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1">
            Dasbor Kepegawaian
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Petakan tenaga kerja dan susun rencana upah di satu tempat.
          </Typography>
        </Box>
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(320px, 1fr))' },
          }}
        >
          {modules.map((item) => (
            <Card key={item.href}>
              <CardContent sx={{ height: 1 }}>
                <Stack spacing={1.5} sx={{ height: 1 }}>
                  <Typography variant="h6" component="h2">
                    {item.title}
                  </Typography>
                  <Typography color="text.secondary" sx={{ flexGrow: 1 }}>
                    {item.description}
                  </Typography>
                  <Button
                    component={RouterLink}
                    href={item.href}
                    variant="outlined"
                    sx={{ alignSelf: 'flex-start' }}
                  >
                    {item.button}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Stack>
    </DashboardContent>
  );
}
