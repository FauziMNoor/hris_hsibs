import { useState } from 'react';

import { Box, Tab, Link, Tabs, Card, Alert, Stack, Button, Divider, Typography } from '@mui/material';

import { wageSections } from 'src/routes/dashboard-sections';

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

const policySteps = [
  {
    menu: 'parameters',
    title: 'Isi dan simpan parameter',
    action:
      'Pilih Isi parameter awal. Isi tanggal acuan, plafon, acuan wilayah, jarak grade, lebar rentang, pembulatan, aturan step, pertumbuhan dan tambahan pendidikan. Cocokkan acuan dengan keputusan gubernur sesuai tahun, lokasi dan sektor. Bedakan Kabupaten dan Kota Bekasi. Isi batas grade berurutan hingga 500, faktor, bobot dan rubrik. Klik Simpan ke HRIS.',
    check:
      'Nomor revisi draf muncul. Untuk memperbarui draf, gunakan Edit parameter atau Atur grade sesuai bagian yang ingin diubah.',
  },
  {
    menu: 'evaluation',
    title: 'Nilai semua jabatan',
    action:
      'Buka Faktor & bobot. Pastikan total bobot 100% dan rubrik level 1–5 jelas. Klik Nilai pada setiap jabatan, pilih level berdasarkan tanggung jawab dalam uraian tugas, lalu simpan. Penilaian kinerja pribadi dilakukan terpisah.',
    check:
      'Jumlah jabatan dinilai sama dengan jumlah seluruh jabatan. Setiap baris memiliki skor dan grade. Jika bukti tugas kurang, lengkapi sebelum mengajukan.',
  },
  {
    menu: 'structure',
    title: 'Periksa rentang setiap grade',
    action:
      'Pilih wilayah dan pendidikan. Bandingkan minimum, titik tengah dan maksimum antar-grade. Ulangi untuk wilayah lain. Untuk melihat perjalanan gaji, gunakan Uji Proyeksi 30 Tahun di Parameter → Struktur dan masa kerja. Uji ini opsional.',
    check:
      'Rentang dan kenaikan sesuai rancangan. Jika perlu penyesuaian, kembali ke Parameter atau Evaluasi jabatan lalu periksa matriks lagi.',
  },
  {
    menu: 'budget',
    title: 'Tinjau kemampuan anggaran',
    action:
      'Bandingkan kebutuhan bulanan dan proyeksi lima tahun dengan plafon. Jika sisa negatif, tinjau besaran kenaikan atau anggaran bersama penanggung jawab.',
    check:
      'Catat kekurangan dan data yang belum tersedia. Tanda pisah berarti hasil belum lengkap. Plafon nol berarti simulasi tanpa batas anggaran.',
  },
  {
    menu: 'scenarios',
    title: 'Simpan dan ajukan versi pilihan',
    action:
      'Klik Simpan skenario. Beri nama yang membedakan periode dan revisinya. Cocokkan nama dan revisi pada baris yang akan diajukan, lalu klik Ajukan ke Direktur. Perubahan draf setelah penyimpanan perlu disimpan sebagai skenario baru.',
    check:
      'Usulan muncul di Menunggu Direktur pada halaman Kebijakan aktif & persetujuan. Skenario yang hanya disimpan belum berlaku.',
  },
  {
    menu: 'policy',
    title: 'Direktur mengesahkan kebijakan',
    action:
      'Pemegang mandat policy.decide yang berbeda dari pengaju membuka Menunggu Direktur → Tinjau. Pilih Sahkan sebagai kebijakan aktif bila sesuai. Jika perlu koreksi, pilih Kembalikan dan isi alasan. Penyusun dapat memuat skenario, memperbaikinya lalu mengulangi langkah 5.',
    check:
      'Di bagian Kebijakan aktif, cocokkan nama, nomor versi dan tanggal berlaku dengan keputusan Direktur.',
  },
];

const salarySteps = [
  {
    menu: 'roster',
    title: 'Ajukan nominal per pegawai',
    action:
      'Cek versi kebijakan di bagian atas Data pegawai. Buka Rincian untuk memeriksa wilayah acuan, jabatan, tanggal masuk dan pendidikan. Pilih Input gaji atau Edit gaji. Periksa cabang dan tanggal berlaku, lalu klik Periksa rekomendasi. Tinjau nominal dan isi alasan jika berbeda dari rekomendasi. Klik Ajukan ke Direktur.',
    check:
      'Tunggu konfirmasi bahwa usulan terkirim. Simpan draf hanya menyimpan pekerjaan untuk dilanjutkan nanti.',
  },
  {
    menu: 'approval',
    title: 'Direktur menetapkan gaji',
    action:
      'Klik Tinjau. Bandingkan pokok sebelumnya, rekomendasi, usulan, alasan dan tanggal berlaku. Pilih Setujui dan tetapkan atau Kembalikan dengan alasan. Pengusul dan penerima gaji tidak dapat memutuskan usulan tersebut.',
    check:
      'Setelah disetujui, buka Data pegawai → Riwayat gaji. Cocokkan nominal dan periode keputusan. Pokok yang tampil hari ini mengikuti tanggal berlaku.',
  },
];

function Workflow({ steps, start, go }) {
  return (
    <Stack component="ol" start={start} spacing={2} sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {steps.map(({ menu, title, action, check }, index) => (
        <Stack
          component="li"
          key={menu}
          direction="row"
          spacing={1.5}
          alignItems="flex-start"
          sx={index ? { pt: 2, borderTop: 1, borderColor: 'divider' } : undefined}
        >
          <Box
            aria-hidden
            sx={{
              flexShrink: 0,
              width: 30,
              height: 30,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'primary.lighter',
              color: 'primary.dark',
              typography: 'subtitle2',
            }}
          >
            {start + index}
          </Box>
          <Stack spacing={0.75} sx={{ minWidth: 0, flex: 1 }}>
            <Row sx={{ justifyContent: 'space-between' }}>
              <Typography component="h3" variant="subtitle1">
                {title}
              </Typography>
              <Button variant="outlined" size="small" onClick={() => go(menu)}>
                Buka {wageSections.find((item) => item.id === menu).label}
              </Button>
            </Row>
            <Typography variant="body2">{action}</Typography>
            <Typography variant="body2" color="text.secondary">
              <strong>Cek hasil · </strong>
              {check}
            </Typography>
          </Stack>
        </Stack>
      ))}
    </Stack>
  );
}

const guideTabs = [
  { id: 'alur', label: 'Alur kerja SSU' },
  { id: 'gaji', label: 'Penetapan gaji pokok' },
  { id: 'hitung', label: 'Cara menghitung & membaca hasil' },
  { id: 'hukum', label: 'Dasar hukum & rujukan' },
];

function GuidePanel({ id, active, children }) {
  return (
    <Box
      role="tabpanel"
      hidden={!active}
      id={`ssu-guide-panel-${id}`}
      aria-labelledby={`ssu-guide-tab-${id}`}
      sx={{
        display: active ? 'block' : 'none',
        minWidth: 0,
        '@media print': { display: 'block' },
      }}
    >
      <Stack spacing={2.5}>{children}</Stack>
    </Box>
  );
}

export function Guide({ d, go }) {
  const [tab, setTab] = useState('alur');
  return (
    <Stack spacing={2.5} sx={{ minWidth: 0 }}>
      <Card sx={{ '@media print': { display: 'none' } }}>
        <Tabs
          value={tab}
          onChange={(_, value) => setTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Bagian panduan SSU"
          sx={{ px: { xs: 1, sm: 2 } }}
        >
          {guideTabs.map(({ id, label }) => (
            <Tab
              key={id}
              value={id}
              label={label}
              id={`ssu-guide-tab-${id}`}
              aria-controls={`ssu-guide-panel-${id}`}
            />
          ))}
        </Tabs>
      </Card>
      <GuidePanel id="alur" active={tab === 'alur'}>
        <Panel
          title="Alur kerja SSU · Dari parameter sampai kebijakan aktif"
          subtitle="Ikuti langkah 1–6 untuk menyusun atau merevisi skala. Jika versi yang diperlukan sudah aktif, langsung ke langkah 7 untuk mengajukan gaji."
        >
          <Stack spacing={2.5}>
            <Alert severity="info">
              Penyusun memerlukan mandat policy.manage untuk menyimpan dan mengajukan skenario.
              Jika hanya tersedia Terapkan sementara, perubahan berlaku lokal. Hubungi pengelola
              mandat untuk akses simpan.
            </Alert>
            <Workflow steps={policySteps} start={1} go={go} />
            <Box sx={{ p: 2, bgcolor: 'background.neutral', borderRadius: 1.5 }}>
              <Typography variant="subtitle1">Kapan skala siap digunakan?</Typography>
              <Typography variant="body2">
                Setelah versi yang dipilih tampil sebagai Kebijakan aktif dan tanggal berlakunya
                tercapai, HRIS dapat menggunakannya untuk menghitung rekomendasi. Pengesahan skala
                tidak otomatis mengubah gaji pegawai.
              </Typography>
            </Box>
          </Stack>
        </Panel>
      </GuidePanel>
      <GuidePanel id="gaji" active={tab === 'gaji'}>
        <Panel
          title="Lanjutan · Penetapan gaji pokok per pegawai"
          subtitle="Kedua pihak memerlukan akses nominal sesuai cabang. Pengusul memerlukan wage.draft dan pemutus memerlukan wage.decide."
        >
          <Workflow steps={salarySteps} start={7} go={go} />
        </Panel>
        <Alert severity="info">
          Bobot, batas grade, persentase, interval dan pembulatan adalah pilihan kebijakan
          internal. HRIS tidak menjalankan payroll. Honor per jam pelajaran, paruh waktu dan tugas
          tambahan perlu diperiksa terpisah.
        </Alert>
      </GuidePanel>
      <GuidePanel id="hitung" active={tab === 'hitung'}>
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
      </GuidePanel>
      <GuidePanel id="hukum" active={tab === 'hukum'}>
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
      </GuidePanel>
    </Stack>
  );
}
