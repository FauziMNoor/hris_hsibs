// =====================================================
// Panduan faktor evaluasi jabatan (ikon "i")
// =====================================================
// Faktor, bobot, dan rubrik tetap dibaca dari data HRIS.
// Ikon "i" pada judul faktor membuka penjelasan singkat,
// bukti yang dapat dipakai, dan seluruh pilihan level beserta
// poinnya supaya penilai tidak menebak arti tiap level.
// =====================================================

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Table from '@mui/material/Table';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import TableContainer from '@mui/material/TableContainer';

import { Iconify } from 'src/components/iconify';

import { Tag, fmt } from './ssu-shared';

const guides = {
  pendidikan: {
    what: 'Menilai pendidikan formal minimum yang dituntut jabatan agar pekerjaan dapat dijalankan dengan benar, bukan ijazah tertinggi yang dimiliki pemegang jabatan.',
    evidence: [
      'Syarat kualifikasi pada uraian jabatan atau regulasi yang mengikat jabatan.',
      'Jenis pengetahuan formal yang dipakai sehari-hari untuk mengambil keputusan kerja.',
    ],
    avoid:
      'Jangan menaikkan level karena pemegang jabatan kebetulan bergelar lebih tinggi. Tambahan pendidikan pegawai dihitung terpisah pada skala upah.',
  },
  pengalaman: {
    what: 'Menilai pengalaman kerja sejenis yang diperlukan untuk bekerja mandiri di jabatan ini, bukan total masa kerja pegawai.',
    evidence: [
      'Lama orientasi atau pendampingan yang lazim sebelum pegawai dapat mandiri.',
      'Syarat pengalaman pada uraian jabatan, SOP, atau praktik rekrutmen jabatan sejenis.',
    ],
    avoid:
      'Masa kerja untuk kenaikan step sudah dihitung pada skala upah. Jangan menghitungnya dua kali di sini.',
  },
  'tanggung jawab': {
    what: 'Menilai besarnya hasil, orang, aset, anggaran, atau keputusan yang menjadi tanggung jawab jabatan.',
    evidence: [
      'Jumlah dan jenis staf yang dikoordinasikan.',
      'Kewenangan menyetujui, menandatangani, atau menetapkan yang melekat pada jabatan.',
      'Dampak bila jabatan gagal menjalankan tugasnya.',
    ],
    avoid:
      'Gunakan tanggung jawab yang tertulis pada uraian tugas, bukan kesibukan atau beban kerja harian.',
  },
  kompleksitas: {
    what: 'Menilai kerumitan masalah yang harus dipecahkan dan kebebasan memilih cara kerja.',
    evidence: [
      'Ragam kasus dan jumlah variabel yang harus dipertimbangkan.',
      'Ketersediaan prosedur, pedoman, dan contoh penyelesaian.',
      'Kebutuhan analisis sebelum mengambil keputusan.',
    ],
    avoid: 'Jangan menilai dari banyaknya tugas. Banyak tugas rutin yang serupa tetap tergolong sederhana.',
  },
  'kondisi kerja': {
    what: 'Menilai lingkungan, waktu kerja, dan risiko yang melekat pada jabatan.',
    evidence: [
      'Jadwal shift, kerja malam, atau hari kerja khusus.',
      'Lokasi kerja: ruang terkendali, lapangan, dapur, bengkel, atau area berisiko.',
      'Paparan fisik dan alat pelindung yang diwajibkan.',
    ],
    avoid: 'Nilai kondisi normal jabatan, bukan kejadian darurat atau lembur sesekali.',
  },
  'keahlian jabatan': {
    what: 'Menilai kedalaman keahlian teknis yang dituntut jabatan, bukan gelar atau sertifikat pribadi.',
    evidence: [
      'Tingkat pengarahan atau demonstrasi yang masih diperlukan.',
      'Kasus spesialis yang harus ditangani sendiri.',
      'Peran sebagai rujukan teknis bagi rekan sebidang.',
    ],
    avoid: 'Jangan menilai dari prestasi atau keahlian tambahan yang tidak dituntut jabatan.',
  },
  'analisis dan keputusan': {
    what: 'Menilai kerumitan analisis dan bobot keputusan yang harus diambil jabatan.',
    evidence: [
      'Jenis data yang harus ditelaah dan tingkat ketidakpastiannya.',
      'Kewenangan memutuskan dan konsekuensi bila keputusan keliru.',
      'Ketersediaan pedoman saat menghadapi kasus baru.',
    ],
    avoid: 'Jangan menghitung keputusan yang hanya diteruskan kepada atasan.',
  },
  'tanggung jawab hasil': {
    what: 'Menilai keluaran atau hasil yang menjadi tanggung jawab langsung jabatan.',
    evidence: [
      'Keluaran yang harus diterima pengguna atau kelompok binaan.',
      'Cakupan satu siklus layanan, kelas, kelompok asrama, atau unit kerja.',
      'Perbaikan yang wajib dilakukan bila mutu tidak tercapai.',
    ],
    avoid: 'Jangan menilai dari jumlah kegiatan. Fokus pada hasil yang dijamin jabatan.',
  },
  'perlindungan dan keselamatan': {
    what: 'Menilai tanggung jawab jabatan atas keselamatan dan perlindungan orang, data, atau area.',
    evidence: [
      'Kontrol pencegahan rutin yang dijalankan.',
      'Kewenangan merespons, merujuk, dan menindaklanjuti insiden.',
      'Cakupan orang atau area yang dilindungi.',
    ],
    avoid: 'Jangan menilai dari keberanian pribadi atau kejadian insiden yang pernah terjadi.',
  },
  'komunikasi dan pembinaan': {
    what: 'Menilai tingkat komunikasi, pengajaran, dan pembinaan yang dituntut jabatan.',
    evidence: [
      'Pihak yang dilayani: rekan, santri, wali, atau pihak luar.',
      'Kebutuhan menjelaskan, mengajar, membina, atau memediasi konflik.',
      'Tingkat sensitivitas dan kesepakatan yang harus dicapai.',
    ],
    avoid: 'Jangan menilai dari keramahan pribadi. Nilai tuntutan komunikasi jabatan.',
  },
  'koordinasi dan sumber daya': {
    what: 'Menilai pengaturan orang, jadwal, sarana, dan anggaran yang menjadi tugas jabatan.',
    evidence: [
      'Jumlah orang atau unit yang dikoordinasikan.',
      'Jenis sumber daya yang dikendalikan dan nilainya.',
      'Kewenangan menetapkan prioritas antarprogram.',
    ],
    avoid: 'Jangan menilai dari banyaknya rapat. Fokus pada keputusan alokasi yang melekat.',
  },
  'upaya fisik, mental atau emosional': {
    what: 'Menilai tuntutan upaya dominan yang harus dikeluarkan untuk menjalankan jabatan.',
    evidence: [
      'Intensitas dan lama fokus, tenaga fisik, atau pengendalian emosi.',
      'Kesempatan jeda dan pemulihan selama bekerja.',
      'Kebutuhan kewaspadaan berkelanjutan.',
    ],
    avoid:
      'Gunakan tuntutan dominan, bukan menjumlahkan beban fisik, mental, dan emosional sekaligus.',
  },
  'kondisi dan waktu kerja': {
    what: 'Menilai lingkungan dan pola waktu kerja yang melekat pada jabatan.',
    evidence: [
      'Paparan cuaca, kebisingan, bahan kerja, atau risiko fisik.',
      'Pola shift, kerja malam, dan gangguan waktu istirahat.',
      'Perlindungan khusus yang diwajibkan.',
    ],
    avoid: 'Nilai kondisi normal jabatan, bukan keadaan darurat atau lembur sesekali.',
  },
};

const fallbackGuide = {
  what: 'Faktor ini memakai rubrik level 1–5 yang diisi pada Faktor & bobot.',
  evidence: [
    'Uraian tugas, SOP, jadwal, dan bukti lain yang menunjukkan tuntutan rutin jabatan.',
  ],
  avoid: 'Jangan menilai prestasi pribadi pemegang jabatan atau tugas tambahan sementara.',
};

export function factorGuide(name) {
  return guides[String(name ?? '').trim().toLowerCase()] ?? fallbackGuide;
}

export function FactorHelp({ factor, index, selected }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const guide = factorGuide(factor.n);
  const points = (level) => level * factor.w;
  return (
    <>
      <Tooltip title="Penjelasan faktor dan pilihan level">
        <IconButton
          type="button"
          size="small"
          aria-label={'Penjelasan faktor ' + factor.n}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          sx={{ ml: 0.25 }}
        >
          <Iconify icon="eva:info-outline" width={18} />
        </IconButton>
      </Tooltip>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="sm"
        fullWidth
        scroll="paper"
        aria-labelledby={titleId}
      >
        <DialogTitle id={titleId}>
          {index + 1}. {factor.n} · {factor.w}%
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Apa yang dinilai
              </Typography>
              <Typography variant="body2">{guide.what}</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Bukti yang dapat dipakai
              </Typography>
              <Box component="ul" sx={{ display: 'grid', gap: 0.5, m: 0, pl: 2.5 }}>
                {guide.evidence.map((item) => (
                  <Typography component="li" variant="body2" key={item}>
                    {item}
                  </Typography>
                ))}
              </Box>
            </Box>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Pilihan level
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Pilih level tertinggi yang seluruh kriterianya didukung tugas rutin jabatan.
              </Typography>
              <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 72 }}>Level</TableCell>
                      <TableCell>Kriteria rubrik</TableCell>
                      <TableCell align="right" sx={{ width: 76 }}>
                        Poin
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {factor.r.map((text, k) => {
                      const level = k + 1;
                      const active = selected === level;
                      return (
                        <TableRow
                          key={k}
                          selected={active}
                          sx={{ bgcolor: active ? 'action.selected' : undefined }}
                        >
                          <TableCell sx={{ verticalAlign: 'top', fontWeight: 600 }}>
                            {level}
                            {active && (
                              <Box sx={{ mt: 0.5 }}>
                                <Tag color="info">Dipilih</Tag>
                              </Box>
                            )}
                          </TableCell>
                          <TableCell sx={{ verticalAlign: 'top', whiteSpace: 'normal' }}>
                            <Typography variant="body2">{text}</Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ verticalAlign: 'top' }}>
                            {fmt(points(level))}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography variant="caption" color="text.secondary">
                Poin = level × bobot faktor. Total poin semua faktor menentukan grade jabatan.
              </Typography>
            </Box>
            <Alert severity="info">{guide.avoid}</Alert>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" variant="contained" onClick={() => setOpen(false)}>
            Tutup
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
