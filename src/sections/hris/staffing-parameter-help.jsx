import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';

import { Iconify } from 'src/components/iconify';

const guides = {
  structural: {
    title: 'Posisi struktural',
    instructions: [
      'Isi Jumlah formasi dengan jumlah posisi yang dibutuhkan di cabang ini. Jumlah ini berlaku untuk semua bulan.',
    ],
    example: 'Untuk satu posisi Waka Kesiswaan, isi Jumlah formasi = 1.',
  },
  ratio: {
    title: 'Rasio santri',
    instructions: [
      'Isi Standar rasio dengan jumlah santri per petugas. Untuk rasio 1:30, ketik 30.',
      'Pilih Kelompok santri sesuai layanan: Semua, Ikhwan, atau Akhwat. Jika mengisi Proyeksi jumlah santri, gunakan jumlah untuk kelompok itu di bulan yang sedang dibuka.',
    ],
    example:
      'Jika proyeksinya 65 santri dan standarnya 30 santri per petugas, sistem membulatkan kebutuhan ke atas menjadi 3 petugas.',
  },
  workload: {
    title: 'Beban kerja',
    instructions: [
      'Isi jam kerja per hari untuk Full-time (FT) atau Part-time (PT) yang digunakan, hari kerja efektif standar, target pemakaian, dan faktor produktivitas untuk level yang dipakai. Masukkan target dan cadangan sebagai persen, misalnya 80 untuk 80%, serta faktor produktivitas sebagai angka, misalnya 1 untuk kapasitas standar.',
      'Isi Hari efektif bulan ini jika berbeda dari standar. Jika kosong, perhitungan memakai Hari kerja efektif dari kapasitas standar.',
      'Klik Tambah aktivitas. Isi nama, jenis kerja, level produktivitas, jam per siklus, frekuensi per bulan, serta bulan mulai dan selesai. Isi Interval = 1 untuk setiap bulan atau 2 untuk setiap dua bulan. Centang Pakai cadangan bila tambahan jam dari persentase cadangan perlu diterapkan.',
    ],
    example:
      'Kapasitas FT dengan 8 jam/hari, 20 hari efektif, dan target 80% adalah 128 jam. Aktivitas rapat koordinasi dengan 2 jam per siklus dan 4 siklus per bulan menghasilkan 8 jam beban dasar sebelum penyesuaian.',
  },
};

export default function StaffingParameterHelp({ method, hibro, lastDay }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const guide = guides[method];

  return (
    <Box>
      <Stack direction="row" spacing={0.5} alignItems="center">
        <Typography variant="subtitle2">Parameter perhitungan</Typography>
        <Tooltip title={open ? 'Sembunyikan panduan' : 'Cara mengisi dan contoh'}>
          <IconButton
            type="button"
            color={open ? 'primary' : 'default'}
            aria-label="Cara mengisi dan contoh"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            <Iconify icon="eva:info-outline" width={18} />
          </IconButton>
        </Tooltip>
      </Stack>

      <Collapse in={open} id={id}>
        <Stack spacing={1} sx={{ bgcolor: 'background.neutral', borderRadius: 2, p: 2, mt: 0.5 }}>
          <Typography variant="subtitle2">
            {guide ? `Cara mengisi · ${guide.title}` : 'Cara memilih metode kebutuhan'}
          </Typography>
          {guide ? (
            <>
              <Box component="ul" sx={{ display: 'grid', gap: 0.75, m: 0, pl: 2.5 }}>
                {guide.instructions.map((instruction) => (
                  <Typography key={instruction} component="li" variant="body2">
                    {instruction}
                  </Typography>
                ))}
                {hibro && (method === 'structural' || method === 'ratio') && (
                  <Typography component="li" variant="body2">
                    Isi Tanggal layanan dengan tanggal di bulan yang sedang dibuka (1–{lastDay}),
                    dipisahkan koma, misalnya 1, 8, 15. Tanggal ini dipakai untuk mengecek cakupan
                    dari alokasi penuh yang tercatat.
                  </Typography>
                )}
                {hibro && method === 'ratio' && (
                  <Typography component="li" variant="body2">
                    Jika proyeksi dikosongkan, jumlah santri aktual dipakai bila data untuk bulan itu
                    tersedia. Tanpa keduanya, kebutuhan belum bisa dihitung.
                  </Typography>
                )}
                {!hibro && (
                  <Typography component="li" variant="body2">
                    Gunakan Koreksi manual tersedia jika jumlah pegawai contoh perlu disesuaikan.
                    Ketik 1 untuk menambah satu orang atau -1 untuk mengurangi satu orang.
                  </Typography>
                )}
              </Box>
              <Typography variant="body2">
                <strong>Contoh:</strong> {guide.example}
              </Typography>
            </>
          ) : (
            <Typography variant="body2">
              Pilih Rasio santri jika kebutuhan mengikuti jumlah santri, Beban kerja jika mengikuti
              jam aktivitas, atau Posisi struktural jika jumlah posisi sudah ditetapkan. Contoh:
              Waka Kesiswaan dengan satu posisi dapat memakai metode Posisi struktural.
            </Typography>
          )}
          {hibro && (
            <Typography variant="body2">
              Untuk Bidang, pilih unit yang sesuai dengan jabatan, Semua bidang untuk jabatan
              lintas bidang (mis. Direktur Pendidikan), atau Belum dipetakan jika belum diketahui.
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            Angka di atas hanya contoh pengisian. Gunakan parameter yang berlaku di cabang Anda.
          </Typography>
        </Stack>
      </Collapse>
    </Box>
  );
}
