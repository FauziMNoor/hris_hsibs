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
      'Lihat pegawai aktif dan jabatan HIBRO. Simulasikan kenaikan 30 tahun dan anggaran lima tahun berdasarkan penetapan upah HRIS sesuai mandat.',
    href: paths.dashboard.wageScale,
    button: 'Buka Struktur & Skala Upah',
  },
  {
    title: 'Master Komponen Payroll',
    description: 'Atur jenis penghasilan, potongan dan biaya lembaga beserta cara hitungnya.',
    href: paths.dashboard.payrollComponents,
    button: 'Buka master komponen',
  },
  {
    title: 'Tunjangan Tetap',
    description:
      'Susun rincian tunjangan bulanan per pegawai dan tinjau keputusan Direktur berdasarkan tanggal berlaku.',
    href: paths.dashboard.fixedAllowances,
    button: 'Buka tunjangan tetap',
  },
  {
    title: 'Tunjangan Tidak Tetap',
    description:
      'Hitung tunjangan per bulan dari kuantitas dan tarif, lalu bandingkan dengan bulan sebelumnya.',
    href: paths.dashboard.variableAllowances,
    button: 'Buka tunjangan tidak tetap',
  },
  {
    title: 'Honorarium & Penghasilan Tambahan',
    description:
      'Susun honor mengajar, menguji, membimbing dan mendampingi kegiatan berdasarkan bukti penugasan.',
    href: paths.dashboard.honoraria,
    button: 'Buka honorarium',
  },
  {
    title: 'Lembur',
    description:
      'Rencanakan jam lembur per tanggal dan periksa dasar upah, pengali dan total bulanan.',
    href: paths.dashboard.overtime,
    button: 'Buka lembur',
  },
  {
    title: 'THR Keagamaan',
    description: 'Periksa masa kerja, hitung THR dan susun jadwal pembayaran sebelum hari raya.',
    href: paths.dashboard.thr,
    button: 'Buka THR',
  },
  {
    title: 'Insentif & Bonus',
    description: 'Periksa kriteria penerima, bukti capaian dan dasar nominal untuk setiap program.',
    href: paths.dashboard.bonuses,
    button: 'Buka insentif dan bonus',
  },
  {
    title: 'Prorata, Rapel & Koreksi',
    description:
      'Hitung selisih penghasilan dari keputusan bulan asal dan tinjau dampaknya pada bulan rencana.',
    href: paths.dashboard.adjustments,
    button: 'Buka penyesuaian',
  },
  {
    title: 'BPJS Kesehatan',
    description: 'Periksa dasar JKN, batas upah, potongan pegawai dan iuran lembaga.',
    href: paths.dashboard.bpjsHealth,
    button: 'Buka BPJS Kesehatan',
  },
  {
    title: 'BPJS Ketenagakerjaan',
    description: 'Tinjau kepesertaan, kelas risiko JKK, plafon JP dan iuran tiap program.',
    href: paths.dashboard.bpjsEmployment,
    button: 'Buka BPJS Ketenagakerjaan',
  },
  {
    title: 'Profil Pajak',
    description: 'Tetapkan PTKP, periode dan metode tunjangan pajak pegawai tetap per tahun.',
    href: paths.dashboard.taxProfile,
    button: 'Buka profil pajak',
  },
  {
    title: 'PPh 21',
    description: 'Hitung rencana potongan, tunjangan pajak dan rekonsiliasi masa terakhir.',
    href: paths.dashboard.pph21,
    button: 'Buka PPh 21',
  },
  {
    title: 'Potongan Lain',
    description:
      'Kelola kasbon, angsuran, koperasi dan titipan sukarela. Tinjau saldo, batas potongan dan kuasa pegawai.',
    href: paths.dashboard.deductions,
    button: 'Buka potongan lain',
  },
  {
    title: 'Penggantian Biaya Dinas',
    description: 'Periksa bukti pengeluaran, panjar dan penggantian biaya di luar THP.',
    href: paths.dashboard.refunds,
    button: 'Buka penggantian biaya',
  },
  {
    title: 'Fasilitas & Manfaat Nonkas',
    description: 'Tinjau manfaat pegawai, alokasi biaya bersama dan bagian kena pajak di luar THP.',
    href: paths.dashboard.benefits,
    button: 'Buka fasilitas nonkas',
  },
  {
    title: 'Periode Rencana Payroll',
    description:
      'Atur jadwal cabang dan periksa kelengkapan keputusan setiap pegawai sebelum proyeksi THP.',
    href: paths.dashboard.payrollPeriods,
    button: 'Periksa periode',
  },
  {
    title: 'Proyeksi Take Home Pay',
    description:
      'Periksa pendapatan bruto, potongan, pengembalian pajak dan perubahan THP setiap pegawai.',
    href: paths.dashboard.thp,
    button: 'Buka proyeksi THP',
  },
  {
    title: 'Anggaran Biaya Lembaga',
    description: 'Bandingkan biaya payroll per cabang dari periode THP yang sudah dikunci.',
    href: paths.dashboard.payrollBudget,
    button: 'Buka rekap anggaran',
  },
  {
    title: 'Laporan Rincian Proyeksi Payroll',
    description: 'Periksa rincian per pegawai dan cetak laporan resmi untuk satu cabang dan bulan.',
    href: paths.dashboard.payrollReport,
    button: 'Buka laporan payroll',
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
