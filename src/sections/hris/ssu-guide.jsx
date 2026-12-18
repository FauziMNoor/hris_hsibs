import { useState } from 'react';

import { Box, Link, Alert, Stack, Button, Divider, Typography } from '@mui/material';

import { edu, areas, bands, grade, scale, score, stepIndex } from 'src/lib/hris/calc/ssu';

import { Row, Tag, grid, Panel, money, Select, DataTable } from './ssu-shared';

const methods = [
  [
    'Nilai jabatan dengan metode poin faktor',
    'Skor = jumlah seluruh (level × bobot dalam angka persen)',
    'Nilai tuntutan jabatan dengan rubrik level 1–5. Misalnya, pertimbangkan tanggung jawab pengasuhan santri sesuai uraian tugas. Gunakan kriteria yang sama untuk jabatan setara. Total bobot 100% menghasilkan 100–500 poin. Jika ada level kosong, lengkapi evaluasi dahulu.',
  ],
  [
    'Temukan grade dan rentang upah',
    'Minimum berikutnya = minimum sebelumnya × (1 + jarak antar-grade)',
    'Pilih grade pertama dengan batas atas yang mencapai skor. Skor tepat pada batas masuk grade tersebut. Minimum G1 berasal dari acuan wilayah yang dibulatkan ke atas. Maksimum = minimum × (1 + lebar rentang). Bulatkan setiap tahap berikutnya ke kelipatan terdekat sesuai Parameter. Titik tengah adalah rata-rata minimum dan maksimum, dibulatkan ke rupiah.',
  ],
  [
    'Hitung masa kerja dan pendidikan',
    'Step = 1 + jumlah interval tahun penuh, paling tinggi sebesar jumlah step',
    'Hitung tahun penuh sejak tanggal masuk sampai tanggal acuan simulasi atau tanggal berlaku usulan. Step pertama belum mendapat kenaikan. Ambil satu persentase tambahan dari pendidikan tertinggi yang dikenali. D4 dan S1 berada dalam kelompok yang sama.',
  ],
  [
    'Hitung target pokok bulanan',
    'Target awal = minimum × [1 + (step − 1) × tarif step + tambahan pendidikan]',
    'Kedua persentase dihitung dari minimum grade. Bulatkan hasil ke kelipatan terdekat, lalu batasi pada maksimum grade. Jika dua step memberi target sama, periksa pembulatan dan batas maksimum.',
  ],
  [
    'Baca posisi gaji dan kebutuhan penyesuaian',
    'Tambahan simulasi = nilai yang lebih besar antara nol dan (target − pokok berlaku)',
    'Simulasi mempertahankan pokok yang sudah lebih tinggi. Status di bawah skala berarti pokok di bawah target individu, walaupun sudah mencapai minimum grade. Di atas rentang berarti pokok melampaui maksimum. Rekomendasi saat mengajukan gaji memakai target kebijakan aktif. Nominal yang berbeda memerlukan alasan.',
  ],
  [
    'Periksa komponen upah',
    'Porsi pokok = pokok ÷ (pokok + tunjangan tetap) × 100%',
    'Aplikasi membandingkan pokok ditambah tunjangan tetap dengan acuan wilayah, dan porsi pokok dengan ambang yang diatur. Jika komponen belum diketahui, pemeriksaan belum lengkap. Ambang kosong menonaktifkan pemeriksaan porsi. Periksa ketentuan hukum sesuai komposisi upah di bawah.',
  ],
  [
    'Uji 30 tahun dan anggaran',
    'Anggaran pokok tahunan = 12 × total pokok bulanan hasil simulasi',
    'Uji 30 tahun menahan rentang tetap sejak tahun masuk hingga tahun ke-30. Hasil penuh mensyaratkan kenaikan pada setiap interval sampai tahun ke-30. Anggaran memproyeksikan tahun acuan dan lima tahun berikutnya memakai asumsi pertumbuhan acuan dan plafon. Sisa = plafon bulanan dikurangi total bulanan. Nilai negatif menunjukkan kekurangan. Plafon nol berarti tanpa batas simulasi. Total yang belum lengkap ditampilkan sebagai tanda pisah.',
  ],
];

const sources = [
  [
    'UU 13/2003 tentang Ketenagakerjaan',
    'https://jdih.kemnaker.go.id/peraturan/detail/27/undang-undang-nomor-13-tahun-2003',
    'Baca Pasal 92 tentang struktur dan skala upah bersama perubahan dan putusan di bawah.',
  ],
  [
    'UU 6/2023 tentang Cipta Kerja',
    'https://www.peraturan.go.id/id/uu-no-6-tahun-2023',
    'Lampiran Pasal 81 angka 33 mengubah Pasal 92 UU Ketenagakerjaan.',
  ],
  [
    'Putusan MK 168/PUU-XXI/2023',
    'https://jdih.mkri.id/produk-hukum/putusan?frase=168%2FPUU-XXI%2F2023&jenis=PUU&page=1&search=168%2FPUU-XXI%2F2023',
    'Gunakan pemaknaan Pasal 92 ayat (1) dalam amar putusan untuk menentukan faktor penyusunan skala.',
  ],
  [
    'PP 36/2021 tentang Pengupahan',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/1724',
    'Pasal 7 ayat (2)–(3) menetapkan porsi pokok minimal 75% dari pokok ditambah tunjangan tetap untuk susunan upah yang mencakup kedua komponen tersebut, dengan atau tanpa tunjangan tidak tetap. Lihat juga Pasal 20 dan 23.',
  ],
  [
    'PP 51/2023 · Perubahan pertama PP 36/2021',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/2406',
    'Pasal 24 mengatur upah minimum bagi masa kerja di bawah satu tahun. Sejak satu tahun, gunakan struktur dan skala upah sebagai pedoman.',
  ],
  [
    'PP 49/2025 · Perubahan kedua PP 36/2021',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/2802',
    'Pasal 21 mewajibkan penyusunan dan penerapan skala dengan mempertimbangkan kemampuan perusahaan, produktivitas, golongan, jabatan, masa kerja, pendidikan dan kompetensi. Beri tahu setiap pekerja secara pribadi setidaknya tentang skala golongan jabatannya.',
  ],
  [
    'Permenaker 1/2017 tentang Struktur dan Skala Upah',
    'https://jdih.kemnaker.go.id/peraturan/detail/1442/peraturan-menteri-ketenagakerjaan-nomor-1-tahun-2017',
    'Lampiran menjelaskan alternatif metode peringkat sederhana, dua titik dan poin faktor. SSU HSIBS memakai pendekatan poin faktor.',
  ],
];

function Walkthrough({ d }) {
  const [jobIndex, setJob] = useState(0);
  const [area, setArea] = useState(0);
  const [education, setEducation] = useState(0);
  const [years, setYears] = useState(0);
  const jobs = d.jobs.filter((j) => score(j, d) != null);
  const index = jobs[jobIndex] ? jobIndex : 0;
  const job = jobs[index];
  if (!d.bounds.length || !job)
    return (
      <Alert severity="info">
        Contoh interaktif tersedia setelah parameter dan minimal satu evaluasi jabatan lengkap.
      </Alert>
    );
  const points = score(job, d);
  const g = grade(job, d);
  const band = bands(d, area)[g];
  if (!band) return <Alert severity="warning">Periksa batas grade untuk skor ini.</Alert>;
  const t = stepIndex(d, years);
  const result = scale(d, band, t, education);
  return (
    <Panel
      title="Telusuri perhitungan satu jabatan"
      subtitle="Memakai parameter simulasi yang sedang dibuka. Pilihan di sini tidak disimpan dan tidak memakai gaji individu."
    >
      <Stack spacing={2}>
        <Box sx={grid}>
          <Select
            label="Jabatan yang sudah dinilai"
            items={jobs.map((j) => j.n)}
            value={index}
            onChange={setJob}
          />
          <Select label="Wilayah" items={areas} value={area} onChange={setArea} />
          <Select label="Pendidikan" items={edu} value={education} onChange={setEducation} />
          <Select
            label="Masa kerja"
            items={Array.from({ length: 31 }, (_, i) => i + ' tahun penuh')}
            value={years}
            onChange={setYears}
          />
        </Box>
        <DataTable
          headers={['Faktor', 'Level', 'Bobot', 'Poin']}
          rows={d.factors.map((f, i) => [f.n, job.l[i], f.w + '%', job.l[i] * f.w])}
        />
        <Row>
          <Tag color="info">
            {points} poin · G{g + 1}
          </Tag>
          <Tag>Batas atas {d.bounds[g]} poin</Tag>
          <Tag>
            Step {t + 1} dari {d.limit}
          </Tag>
        </Row>
        <Typography>
          Acuan {money(d.umk[area])} · Minimum {money(band.min)} · Tengah {money(band.mid)} ·
          Maksimum {money(band.max)}
        </Typography>
        <Box sx={{ p: 2, bgcolor: 'background.neutral', borderRadius: 1 }} aria-live="polite">
          <Typography variant="body2">
            {money(band.min)} × [1 + {t} × {d.step}% + {d.bonus[education]}%] · Pembulatan{' '}
            {money(d.unit)}
          </Typography>
          <Typography variant="h6">Target bulanan {money(result.target)}</Typography>
          {result.capped && (
            <Typography variant="body2">Target mencapai batas maksimum grade.</Typography>
          )}
        </Box>
      </Stack>
    </Panel>
  );
}

export function Guide({ d, go }) {
  return (
    <>
      <Panel
        title="Dari evaluasi jabatan ke penetapan gaji"
        subtitle="Panduan struktur dan skala upah pokok bulanan HSIBS"
      >
        <Stack spacing={1.5}>
          <Typography>
            Mulai di Parameter. Cocokkan wilayah dan tahun dengan keputusan gubernur yang berlaku,
            termasuk ketentuan sektoral bila relevan. Kabupaten dan Kota Bekasi memakai acuan
            terpisah. Periksa satuan pembulatan, batas grade dan tarif kenaikan.
          </Typography>
          <Typography>
            Lengkapi Evaluasi jabatan. Periksa Matriks upah, Uji 30 tahun dan Anggaran. Simpan
            alternatif di Skenario & data lalu ajukan pilihan kepada Direktur. Jika dikembalikan,
            perbaiki dan simpan skenario baru.
          </Typography>
          <Typography>
            Persetujuan kebijakan mengaktifkan dasar perhitungan. Ajukan nominal terpisah dari Data
            pegawai. Pemegang mandat keputusan yang bukan pengusul atau penerima gaji meninjau
            usulan di Persetujuan gaji. Jika kebijakan berubah, periksa kembali rekomendasi. Revisi
            memiliki tanggal berlaku dan riwayat sendiri.
          </Typography>
          <Row>
            {[
              ['parameters', 'Parameter'],
              ['evaluation', 'Evaluasi jabatan'],
              ['structure', 'Matriks upah'],
              ['policy', 'Kebijakan aktif & persetujuan'],
            ].map(([id, label]) => (
              <Button key={id} variant="outlined" size="small" onClick={() => go(id)}>
                {label}
              </Button>
            ))}
          </Row>
          <Alert severity="info">
            Bobot, batas grade, persentase, interval dan pembulatan adalah pilihan kebijakan
            internal. Simulasi tidak menetapkan gaji atau menjalankan payroll. Honor per jam
            pelajaran, paruh waktu dan tugas tambahan perlu diperiksa terpisah.
          </Alert>
        </Stack>
      </Panel>
      <Panel title="Cara menghitung dan membaca hasil">
        <Stack spacing={2} divider={<Divider />}>
          {methods.map(([title, formula, detail], i) => (
            <Stack spacing={0.75} key={title}>
              <Typography variant="subtitle1" component="h3">
                {i + 1}. {title}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: 'primary.dark',
                  bgcolor: 'primary.lighter',
                  px: 1.5,
                  py: 1,
                  borderRadius: 1,
                }}
              >
                {formula}
              </Typography>
              <Typography variant="body2">{detail}</Typography>
            </Stack>
          ))}
        </Stack>
      </Panel>
      {d.source.canRead && <Walkthrough d={d} />}
      <Panel
        title="Dasar hukum dan rujukan metode"
        subtitle="Tautan membuka dokumen resmi di tab baru. Periksa perubahan aturan dan keputusan upah wilayah sebelum menetapkan nominal."
      >
        <Stack spacing={1.5} divider={<Divider />}>
          {sources.map(([label, url, detail]) => (
            <Box key={url}>
              <Link
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                underline="always"
                variant="subtitle2"
              >
                {label}
              </Link>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {detail}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Panel>
    </>
  );
}
