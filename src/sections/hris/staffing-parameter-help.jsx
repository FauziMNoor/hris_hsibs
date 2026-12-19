import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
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
      'Ambil jumlah formasi dari struktur organisasi yang disahkan. Untuk jabatan tanpa cabang khusus, isi formasi gabungannya satu kali. Isian berlaku untuk semua bulan pada tahun ajaran yang dipilih.',
    ],
    example: 'Untuk satu posisi Waka Kesiswaan, isi Jumlah formasi = 1.',
  },
  ratio: {
    title: 'Rasio santri',
    instructions: [
      'Isi Standar rasio dari kebijakan layanan yang disetujui. Untuk rasio 1:30, ketik 30. Hasilnya adalah kebutuhan untuk populasi tersebut; cakupan shift asrama perlu diperiksa tersendiri.',
      'Pilih Kelompok santri sesuai layanan: Semua, Ikhwan, atau Akhwat. Proyeksi yang diisi menggantikan jumlah aktual pada bulan tersebut, termasuk jika diisi 0. Jika kelompok berubah, tinjau kembali proyeksi bulan lain.',
    ],
    example:
      'Jika proyeksinya 65 santri dan standarnya 30 santri per petugas, sistem membulatkan kebutuhan ke atas menjadi 3 petugas.',
  },
  workload: {
    title: 'Beban kerja',
    instructions: [
      'Kapasitas efektif seorang pegawai = jam kerja per hari × hari efektif × target pemakaian. Untuk guru, pilih kalender KBM HIBRO sesuai cabang, kelas atau rombel. Pada mode manual, gunakan Hari efektif bulan ini jika berbeda dari standar.',
      'Beban dasar = jam per siklus × frekuensi efektif pada bulan aktif. Gunakan jam 60 menit; untuk JP, konversi sesuai durasi sesi. Isi Interval = 1 untuk setiap bulan atau 2 untuk setiap dua bulan. Perubahan hari kerja hanya mengubah kapasitas, jadi sesuaikan juga frekuensi jika jumlah sesi berubah.',
      'Beban dasar dibagi faktor produktivitas (1 berarti tanpa penyesuaian), lalu ditambah cadangan jika dipilih. Catat dasar asumsi dan hindari menghitung kegiatan atau waktu yang sama dua kali melalui aktivitas, target pemakaian, dan cadangan.',
      'Sistem menjumlahkan beban per FT/PT, lalu membagi dengan kapasitas dan membulatkan ke atas. Hasil ini perkiraan jumlah pekerja standar; periksa kecocokan kompetensi dan jadwal sebelum memakainya untuk usulan rekrutmen.',
    ],
    example:
      'Kapasitas FT dengan 8 jam/hari, 20 hari efektif, dan target 80% adalah 128 jam. Aktivitas rapat koordinasi dengan 2 jam per siklus dan 4 siklus per bulan menghasilkan 8 jam beban dasar sebelum penyesuaian.',
  },
};

const workloadReferences = [
  {
    label: 'Pedoman analisis beban kerja ASN — PermenPANRB 1/2020',
    href: 'https://peraturan.bpk.go.id/Details/143660',
  },
  {
    label: 'Standar waktu kegiatan dan waktu kerja tersedia — WHO WISN (sektor kesehatan)',
    href: 'https://www.who.int/publications/i/item/9789240070066',
  },
  {
    label: 'Pemenuhan beban kerja guru — Permendikdasmen 11/2025',
    href: 'https://jdih.kemendikdasmen.go.id/sjdih/siperpu/dokumen/salinan/Permendikdasmen_No_11_Tahun_2025_tentang_Pemenuhan_Beban_Kerja_Guru.pdf',
  },
];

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
                    dipisahkan koma. Klik ikon (i) di samping kolom Tanggal layanan untuk contoh
                    pengisian per pola layanan. Untuk mengisi bulan lain sekaligus dalam tahun
                    ajaran ini, buka tab &quot;Semua bulan&quot;.
                  </Typography>
                )}
                {hibro && (method === 'structural' || method === 'ratio') && (
                  <Typography component="li" variant="body2">
                    Pilih Basis selisih <strong>Per tanggal layanan</strong> bila jabatan punya
                    jadwal dinas, atau <strong>Ketersediaan bulanan</strong> bila cukup
                    membandingkan kebutuhan dengan pegawai unik yang teralokasi pada bulan itu
                    (cocok untuk jabatan manajerial seperti direktur lintas cabang).
                  </Typography>
                )}
                {hibro && method === 'ratio' && (
                  <Typography component="li" variant="body2">
                    Jika proyeksi dikosongkan, jumlah santri aktual dipakai bila data untuk bulan
                    itu tersedia. Tanpa keduanya, kebutuhan belum bisa dihitung.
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
              Untuk Bidang, pilih unit yang sesuai dengan jabatan, Semua bidang untuk jabatan lintas
              bidang (mis. Direktur Pendidikan), atau Belum dipetakan jika belum diketahui.
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            Angka di atas hanya contoh pengisian. Gunakan parameter yang berlaku di cabang Anda.
          </Typography>
          {method === 'workload' && (
            <Stack spacing={0.5}>
              <Typography variant="subtitle2">Rujukan beban kerja</Typography>
              {workloadReferences.map(({ label, href }) => (
                <Link
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="body2"
                >
                  {label}
                </Link>
              ))}
              <Typography variant="caption" color="text.secondary">
                Pedoman ASN dan WHO dipakai sebagai rujukan metode. Untuk guru, cek ketentuan sesuai
                jenis satuan pendidikan; jam tatap muka berbeda dari total jam kerja efektif.
              </Typography>
            </Stack>
          )}
        </Stack>
      </Collapse>
    </Box>
  );
}
