// =====================================================
// Field Tanggal layanan + panduan pengisian (ikon "i")
// =====================================================
// Menyimpan tanggal dalam sebulan ketika layanan jabatan
// harus ada petugas bertugas (mis. jadwal piket/shift).
// Ikon "i" membuka dialog panduan (cara mengisi + contoh
// pola) agar form tetap ringkas untuk semua jabatan.
// =====================================================

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';

import { Iconify } from 'src/components/iconify';

import StaffingFormDialog from './staffing-form-dialog';

export default function StaffingCoverageDaysField({
  value,
  onChange,
  error,
  lastDay,
  monthLabel,
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <TextField
        fullWidth
        label="Tanggal layanan"
        placeholder="1, 8, 15, 22, 29"
        value={value}
        error={error}
        onChange={(event) => onChange(event.target.value)}
        slotProps={{
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <Tooltip title="Cara mengisi dan contoh">
                  <IconButton
                    type="button"
                    size="small"
                    aria-label="Panduan mengisi tanggal layanan"
                    aria-haspopup="dialog"
                    onClick={() => setHelpOpen(true)}
                  >
                    <Iconify icon="eva:info-outline" width={18} />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
      />
      <StaffingFormDialog
        open={helpOpen}
        title="Panduan Tanggal layanan"
        titleId={titleId}
        onClose={() => setHelpOpen(false)}
        actions={
          <Button variant="contained" onClick={() => setHelpOpen(false)}>
            Tutup
          </Button>
        }
      >
        <Typography variant="body2">
          Tulis tanggal pada {monthLabel ?? 'bulan yang dibuka'} ketika layanan jabatan ini harus
          ada petugas bertugas, dipisahkan koma. Nilai ini berlaku untuk bulan tersebut; untuk
          mengisi bulan lain sekaligus dalam tahun ajaran, gunakan tab &quot;Semua bulan&quot; pada
          form parameter.
        </Typography>
        <Box component="ul" sx={{ display: 'grid', gap: 0.75, m: 0, pl: 2.5 }}>
          <Typography component="li" variant="body2">
            Petugas dihitung hanya dari alokasi penuh (jam alokasi = kapasitas) yang tercatat pada
            tanggal tersebut. Kekurangan di tabel adalah kekurangan pada tanggal tersulit.
          </Typography>
          <Typography component="li" variant="body2">
            Alokasi penuh bisa berarti seluruh 2 jam kontrak PT. Untuk layanan asrama, periksa
            juga lokasi, jam mulai/selesai, dan kecukupan petugas pada setiap shift di roster.
          </Typography>
          <Typography component="li" variant="body2">
            Kosongkan jika belum diketahui — status baris menjadi &quot;Cakupan belum
            diketahui&quot;, bukan nol.
          </Typography>
        </Box>
        <Typography variant="subtitle2">Contoh pengisian</Typography>
        <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Pola layanan</TableCell>
                <TableCell>Isian</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {[
                {
                  pattern: 'Sekali sepekan (mis. setiap Senin)',
                  value: '1, 8, 15, 22, 29',
                },
                {
                  pattern: 'Dua kali sepekan (mis. Selasa dan Kamis)',
                  value: '2, 4, 9, 11, 16, 18, 23, 25',
                },
                { pattern: 'Setiap hari', value: `1, 2, 3, … , ${lastDay ?? 31}` },
              ].map((row) => (
                <TableRow key={row.pattern}>
                  <TableCell>{row.pattern}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{row.value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Link
          href="https://www.gov.uk/government/publications/boarding-schools-national-minimum-standards"
          target="_blank"
          rel="noopener noreferrer"
          variant="body2"
        >
          Pembanding pengawasan asrama — DfE Inggris, Standard 20
        </Link>
      </StaffingFormDialog>
    </>
  );
}
