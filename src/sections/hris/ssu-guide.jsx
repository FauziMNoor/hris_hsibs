import { useState } from 'react';

import {
  Box,
  Tab,
  Link,
  Tabs,
  Card,
  Alert,
  Stack,
  Button,
  Divider,
  Typography,
} from '@mui/material';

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
    'HRIS membandingkan pokok ditambah tunjangan tetap dengan acuan wilayah. Jika salah satu nilai belum diketahui, hasil belum lengkap. Ambang di Parameter hanya mengatur peringatan simulasi. Mengosongkannya atau mengisinya di bawah 75% tidak mengubah ketentuan yang berlaku. Lihat tab Dasar hukum & rujukan.',
  ],
  [
    'Uji 30 tahun dan anggaran',
    'Anggaran pokok tahunan = 12 × total pokok bulanan hasil simulasi',
    'Uji 30 tahun menahan rentang tetap sejak tahun masuk hingga tahun ke-30. Hasil penuh mensyaratkan kenaikan pada setiap interval sampai tahun ke-30. Anggaran memproyeksikan tahun acuan dan lima tahun berikutnya memakai asumsi pertumbuhan acuan dan plafon. Sisa = plafon bulanan dikurangi total bulanan. Nilai negatif menunjukkan kekurangan. Plafon nol berarti tanpa batas simulasi. Total yang belum lengkap ditampilkan sebagai tanda pisah.',
  ],
];

const sources = [
  [
    'UU 27/2026 tentang Pelindungan Ketenagakerjaan · Acuan utama',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/3126',
    'Pasal 146 mengatur skala berbasis upah pokok. Pertimbangkan kemampuan lembaga, produktivitas, golongan, jabatan, masa kerja, pendidikan dan kompetensi kerja. Pertimbangkan juga saran perwakilan pekerja atau serikat pekerja. Lampirkan skala pada Peraturan Perusahaan atau Perjanjian Kerja Bersama. Pasal 147 mengatur sanksi administratif dan Pasal 148 mengatur peninjauan upah berkala.',
  ],
  [
    'UU 27/2026 · Upah minimum dan masa kerja',
    'https://jdih.kemnaker.go.id/peraturan/detail/3126',
    'Pasal 140 mengatur upah minimum untuk masa kerja kurang dari satu tahun. Periksa upah tanpa tunjangan atau pokok ditambah tunjangan tetap sesuai susunannya. Jika hanya ada pokok dan tunjangan tidak tetap, pokok sendiri harus mencapai minimum. Sejak satu tahun, gunakan SSU sebagai pedoman sesuai Pasal 146 ayat (4). Periksa keputusan gubernur sesuai tahun, wilayah dan sektor.',
  ],
  [
    'UU 27/2026 · Ketentuan peralihan dan penutup',
    'https://peraturan.bpk.go.id/Details/359755/uu-no-27-tahun-2026-pelindungan-ketenagakerjaan',
    'Berlaku sejak 28 Oktober 2026. Berdasarkan Pasal 310–313, aturan pelaksanaan terdahulu tetap berlaku sepanjang tidak bertentangan dengan UU baru. Baca peraturan berikut dalam batas tersebut.',
  ],
  [
    'PP 36/2021 tentang Pengupahan',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/1724',
    'UU 27/2026 Pasal 150 mensyaratkan pokok minimal 75% dari jumlah pokok dan tunjangan tetap jika upah terdiri dari kedua komponen itu. PP 36/2021 Pasal 7 ayat (2)–(3) juga mengatur susunan dengan tambahan tunjangan tidak tetap. Tunjangan tidak tetap tidak masuk penyebut.',
  ],
  [
    'PP 51/2023 · Perubahan pertama PP 36/2021',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/2406',
    'Pasal 24 mengatur pembedaan menurut masa kerja. Baca bersama UU 27/2026 Pasal 140 dan 146.',
  ],
  [
    'PP 49/2025 · Perubahan kedua PP 36/2021',
    'https://jdih.kemnaker.go.id/peraturan/baca_digital/2802',
    'Pasal 21 mewajibkan penyusunan dan penerapan skala dengan mempertimbangkan kemampuan perusahaan, produktivitas, golongan, jabatan, masa kerja, pendidikan dan kompetensi. Beri tahu setiap pekerja secara pribadi setidaknya tentang skala golongan jabatannya.',
  ],
  [
    'Permenaker 1/2017 tentang Struktur dan Skala Upah',
    'https://jdih.kemnaker.go.id/peraturan/detail/1442/peraturan-menteri-ketenagakerjaan-nomor-1-tahun-2017',
    'Lampiran memuat metode peringkat sederhana, dua titik dan poin faktor. HSIBS menggunakan poin faktor. Bobot, batas grade, tarif step dan persentase tambahan pendidikan merupakan parameter internal.',
  ],
];

const historySources = [
  [
    'UU 13/2003 tentang Ketenagakerjaan · Dicabut',
    'https://jdih.kemnaker.go.id/peraturan/detail/27',
    'UU 27/2026 Pasal 311 mencabut UU ini, termasuk Pasal 92. Gunakan Pasal 146 UU 27/2026 untuk menyusun SSU saat ini.',
  ],
  [
    'UU 6/2023 tentang Cipta Kerja · Dicabut sebagian',
    'https://www.peraturan.go.id/id/uu-no-6-tahun-2023',
    'Pencabutan meliputi Pasal 80 huruf a dan Pasal 81 dalam Bab IV Lampiran, termasuk angka 33 yang dahulu mengubah Pasal 92.',
  ],
  [
    'Putusan MK 168/PUU-XXI/2023 · Riwayat penafsiran',
    'https://jdih.mkri.id/produk-hukum/putusan?frase=168%2FPUU-XXI%2F2023&jenis=PUU&page=1&search=168%2FPUU-XXI%2F2023',
    'Amar terkait Pasal 92 ayat (1) menjelaskan latar belakang faktor penyusunan skala pada aturan lama. Faktor tersebut kini diatur dalam Pasal 146 UU 27/2026.',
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
      'Di Edit parameter, tahun UMK mengikuti tanggal acuan. Untuk menetapkan angka resmi, centang Tetapkan UMK resmi atau Koreksi UMK resmi pada wilayah terkait, isi nomor SK dan cakupan sektor lalu klik Simpan ke HRIS. Biarkan tanpa centang untuk simulasi. Pilih Pakai UMK resmi bila ingin menyamakan simulasi dengan angka yang sudah tersimpan.',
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
      'Bandingkan kebutuhan bulanan dan proyeksi lima tahun dengan plafon. Tinjau kemampuan lembaga dan produktivitas. Sebelum mengajukan skenario, pertimbangkan saran perwakilan pekerja atau serikat pekerja. Simpan catatan pembahasan untuk peninjauan.',
    check:
      'Catat kekurangan dan data yang belum tersedia. Tanda pisah berarti hasil belum lengkap. Plafon nol berarti simulasi tanpa batas anggaran.',
  },
  {
    menu: 'scenarios',
    title: 'Simpan dan ajukan versi pilihan',
    action:
      'Klik Simpan skenario dan beri nama. Pada revisi yang dipilih, klik Ajukan ke Direktur. Isi tanggal konsultasi, perwakilan, masukan, tindak lanjut, rujukan berita acara dan jadwal peninjauan berikutnya. Konfirmasi pengajuan. Simpan perubahan draf berikutnya sebagai skenario baru.',
    check:
      'Usulan muncul di Menunggu Direktur pada halaman Kebijakan aktif & persetujuan. Skenario yang hanya disimpan belum berlaku.',
  },
  {
    menu: 'policy',
    title: 'Direktur mengesahkan kebijakan',
    action:
      'Di Menunggu Direktur → Tinjau, pemegang mandat policy.decide dapat mengesahkan usulan orang lain atau memilih Kembalikan dengan alasan. Penyusun dapat memperbaiki skenario lalu mengulangi langkah 5. Khusus Direktur dengan mandat tambahan policy.self_approve dan policy.manage, isi alasan lalu pilih Sahkan usulan sendiri. Pengecualian ini hanya berlaku untuk kebijakan SSU.',
    check:
      'Cocokkan versi dan tanggal berlaku. Pilih Cetak lampiran PP / PKB. Pengingat tampil di Ringkasan dan Kebijakan aktif. Setelah evaluasi berkala, isi hasil dan jadwal berikutnya lalu pilih Catat tinjauan. Untuk kebijakan lama tanpa tanggal, pilih Jadwalkan.',
  },
];

const salarySteps = [
  {
    menu: 'roster',
    title: 'Ajukan nominal per pegawai',
    action:
      'Di Data pegawai, cek wilayah dan jabatan lewat Rincian. Gunakan Surat pribadi untuk mencetak skala pegawai. Pilih Input gaji atau Edit gaji, cek cabang dan tanggal, lalu Periksa rekomendasi. Tunjangan tetap mengikuti keputusan Payroll. Jika belum ada keputusan, simpan draf dan tetapkan tunjangan di Payroll, termasuk Rp0 bila tidak ada. Buka kembali form setelah disetujui. Jelaskan selisih dari rekomendasi dan klik Ajukan ke Direktur.',
    check:
      'Tunggu konfirmasi bahwa usulan terkirim. Simpan draf hanya menyimpan pekerjaan untuk dilanjutkan nanti.',
  },
  {
    menu: 'approval',
    title: 'Direktur menetapkan gaji',
    action:
      'Klik Tinjau. Periksa pokok, tunjangan tetap, bukti, minimum resmi dan tanggal berlaku. HRIS menolak jumlah di bawah minimum atau porsi pokok di bawah 75%. Pilih Setujui dan tetapkan atau Kembalikan dengan alasan. Direktur dengan mandat pengecualian dapat menyetujui usulannya sendiri dengan alasan yang diaudit. Jika Direktur juga penerima gaji, aktifkan Persetujuan gaji pokok pribadi Direktur di Pengaturan Mandat. Gaji pribadi yang diajukan orang lain tetap memerlukan pemegang mandat lain.',
    check:
      'Setelah disetujui, periksa Gaji pokok disetujui Direktur di bawah antrean. Pilih Akan berlaku untuk penetapan mendatang atau buka Riwayat gaji untuk membandingkan periode pegawai.',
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
              Penyusun memerlukan mandat policy.manage untuk menyimpan dan mengajukan skenario. Jika
              hanya tersedia Terapkan sementara, perubahan berlaku lokal. Hubungi pengelola mandat
              untuk akses simpan.
            </Alert>
            <Workflow steps={policySteps} start={1} go={go} />
            <Box sx={{ p: 2, bgcolor: 'background.neutral', borderRadius: 1.5 }}>
              <Typography variant="subtitle1">Kapan skala siap digunakan?</Typography>
              <Typography variant="body2">
                Setelah versi yang dipilih tampil sebagai Kebijakan aktif dan tanggal berlakunya
                tercapai, HRIS dapat menggunakannya untuk menghitung rekomendasi. Pengesahan skala
                tidak otomatis mengubah gaji pegawai. Lampirkan SSU pada Peraturan Perusahaan atau
                Perjanjian Kerja Bersama. Sampaikan secara pribadi kepada setiap pekerja setidaknya
                skala golongan jabatannya. Jadwalkan peninjauan upah berkala.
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
          Bobot, batas grade, persentase, interval dan pembulatan adalah pilihan kebijakan internal.
          HRIS tidak menjalankan payroll. Honor per jam pelajaran, paruh waktu dan tugas tambahan
          perlu diperiksa terpisah.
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
          subtitle="Rujukan nasional diperiksa pada 18 Desember 2026. Tautan membuka sumber resmi di tab baru."
        >
          <Stack spacing={1.5} divider={<Divider />}>
            <Alert severity="info">
              HRIS memeriksa upah bulanan pada tanggal berlaku menggunakan minimum resmi yang
              dicatat pengelola dan tunjangan tetap yang diverifikasi. Pastikan cakupan sektor,
              dokumen dan komponen sesuai kondisi sebenarnya. Pengesahan di HRIS tidak otomatis
              mengirim surat, melampirkan dokumen atau memproses pengecualian hukum.
            </Alert>
            {[...sources, ...historySources].map(([label, url, detail], index) => (
              <Box key={url}>
                {index === sources.length && (
                  <Typography variant="h6" component="h3" sx={{ mb: 1.5 }}>
                    Riwayat aturan terdahulu
                  </Typography>
                )}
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
