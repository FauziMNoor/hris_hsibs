import {
  Box,
  Alert,
  Stack,
  Button,
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  FormControlLabel,
} from '@mui/material';

import { decisions } from 'src/lib/hris/payroll-components';
import { dayTypes, overtimeTiers, overtimeDuration } from 'src/lib/hris/overtime';

import { Row, fmt, grid, money, DataTable } from './ssu-shared';

const duration = (m) =>
  [Math.floor(m / 60) + ' jam', m % 60 ? (m % 60) + ' menit' : ''].join(' ').trim();
const limit = { htmlInput: { maxLength: 250 } };
const tiers = (day, minutes) =>
  overtimeTiers(day, minutes)
    .map(([m, f]) => duration(m) + ' × ' + fmt(f))
    .join(' + ');

export function OvertimeGuide() {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { cursor: 'pointer', fontWeight: 600 } }}
    >
      <summary>Panduan lembur dan dasar perhitungan</summary>
      <Stack spacing={1} sx={{ pt: 1 }}>
        <div>
          Untuk pola umum 40 jam seminggu sejak 28 Oktober 2026. Masukkan hanya jam tambahan di luar
          jadwal normal. Jaga asrama terjadwal, piket atau tambahan JP tidak otomatis menjadi
          lembur. Periksa agar tugas yang sama tidak dicatat lagi sebagai honor atau tunjangan.
        </div>
        <div>
          Upah sejam = (gaji pokok + tunjangan tetap) ÷ 173. Hari kerja memakai 1,5 kali untuk jam
          pertama dan 2 kali selanjutnya. Hari istirahat atau libur resmi memakai 2, 3 dan 4 kali
          sesuai jenjang pola kerja. Menit dihitung proporsional.
        </div>
        <div>
          Pengajuan dibatasi 4 jam sehari dan 18 jam Senin–Minggu termasuk libur, lintas cabang dan
          bulan. Periksa ketentuan khusus secara terpisah. Draf yang melampaui batas tidak
          menentukan hak atas pembayaran aktual.
        </div>
        <div>
          Rujukan{' '}
          <a
            target="_blank"
            rel="noreferrer"
            href="https://jdih.kemnaker.go.id/peraturan/detail/3126"
          >
            UU 27/2026 Pasal 115–118 dan 125
          </a>{' '}
          serta{' '}
          <a
            target="_blank"
            rel="noreferrer"
            href="https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf"
          >
            PP 35/2021 Pasal 28–29
          </a>{' '}
          sepanjang masih sesuai.
        </div>
      </Stack>
    </Box>
  );
}

export function OvertimeTable({ approved, branches, view }) {
  const rows = approved
    .flatMap((record) => record.items.map((item) => ({ record, item })))
    .sort((a, b) => a.item.date.localeCompare(b.item.date));
  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2">
        {rows.length} penugasan harian ·{' '}
        {duration(rows.reduce((sum, { item }) => sum + item.minutes, 0))}
      </Typography>
      <DataTable
        headers={['Tanggal', 'Pegawai', 'Cabang', 'Pola kerja', 'Tugas', 'Durasi', 'Upah lembur']}
        alignFrom={5}
        empty="Belum ada tanggal lembur yang disetujui."
        rows={rows.map(({ record, item }) => [
          item.date,
          record.name,
          branches.get(record.branch).name,
          dayTypes[item.day],
          <Box
            sx={{ whiteSpace: 'normal', minWidth: 160, maxWidth: 320, overflowWrap: 'anywhere' }}
          >
            {item.task}
          </Box>,
          duration(item.minutes),
          <Button size="small" onClick={() => view(record)}>
            {money(item.amount)}
          </Button>,
        ])}
      />
    </Stack>
  );
}

function Calculation({ day, result }) {
  if (result.amount == null)
    return (
      <Typography variant="body2" color="text.secondary">
        {result.error}
      </Typography>
    );
  return (
    <Box sx={{ bgcolor: 'background.neutral', borderRadius: 1.5, p: 1.5 }}>
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">{duration(result.minutes)} lembur</Typography>
        <Typography variant="subtitle1">{money(result.amount)}</Typography>
      </Row>
      <Typography variant="body2">
        Pokok {money(result.base)} + tetap {money(result.fixed)}
      </Typography>
      <Typography variant="body2">
        Per jam {money((result.base + result.fixed) / 173)} · {tiers(day, result.minutes)}
      </Typography>
    </Box>
  );
}

export function OvertimeWeeks({ weeks }) {
  if (!weeks?.size) return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="subtitle2">Jam per minggu dalam usulan ini</Typography>
      {[...weeks]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, minutes]) => (
          <Row key={date} sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2">Mulai Senin {date}</Typography>
            <Typography variant="body2" color={minutes > 1080 ? 'warning.main' : 'text.primary'}>
              {duration(minutes)}
            </Typography>
          </Row>
        ))}
      <Typography variant="caption" color="text.secondary">
        Server juga memeriksa usulan dan keputusan di bulan atau cabang lain saat pengajuan.
      </Typography>
    </Stack>
  );
}

export function OvertimeEditor({ line, month, index, catalog, result, update: patchLine, remove }) {
  // Perubahan penugasan memerlukan pemeriksaan ulang sebelum diajukan.
  const update = (fields) => patchLine({ verified: false, meal: false, ...fields });
  const selected = catalog.find((c) => c.code === line.code && c.revision === line.revision);
  const minutes = overtimeDuration(line.segments);
  const minDate = [month, selected?.effective || '', '2026-10-28'].sort().at(-1);
  const maxDate = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  const setSegment = (i, patch) =>
    update({ segments: line.segments.map((s, n) => (i === n ? { ...s, ...patch } : s)) });
  return (
    <Stack
      spacing={2}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: { xs: 1.5, sm: 2 } }}
    >
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle1">Lembur {index + 1}</Typography>
        <Button size="small" color="error" onClick={remove}>
          Hapus tanggal
        </Button>
      </Row>
      <TextField
        select
        required
        label="Komponen lembur"
        value={selected?.code || ''}
        onChange={(e) => {
          const c = catalog.find((x) => x.code === e.target.value);
          update({ code: c.code, revision: c.revision });
        }}
      >
        {catalog.map((c) => (
          <MenuItem key={c.code} value={c.code}>
            {c.code} · {c.name} · v{c.revision}
          </MenuItem>
        ))}
      </TextField>
      {line.code && !selected && (
        <Alert severity="warning">
          {line.code} v{line.revision} sudah berubah. Pilih ulang komponen.
        </Alert>
      )}
      {selected && (
        <Typography variant="body2" color="text.secondary">
          {[
            selected.eligibility,
            selected.source,
            selected.stack && 'Boleh dirangkap · ' + decisions[selected.stack],
          ]
            .filter(Boolean)
            .join(' · ')}
        </Typography>
      )}
      <TextField
        type="date"
        required
        label="Tanggal lembur"
        value={line.date}
        onChange={(e) => update({ date: e.target.value })}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minDate, max: maxDate } }}
      />
      <TextField
        select
        required
        label="Jenis hari dan pola kerja"
        value={line.day}
        onChange={(e) => update({ day: e.target.value })}
        sx={{ '& .MuiSelect-select': { whiteSpace: 'normal' } }}
      >
        {Object.entries(dayTypes).map(([key, name]) => (
          <MenuItem key={key} value={key} sx={{ whiteSpace: 'normal' }}>
            {name}
          </MenuItem>
        ))}
      </TextField>
      {['holiday5', 'holiday6', 'short6'].includes(line.day) && (
        <Alert severity="info">
          Periksa kalender libur resmi dan dasar penugasan. Pastikan pekerjaan perlu berjalan
          terus-menerus atau ada kesepakatan untuk bekerja pada hari libur tersebut.
        </Alert>
      )}
      <Typography variant="body2">
        Masukkan jam bersih tanpa istirahat. Gunakan 24:00 untuk akhir hari, lalu lanjutkan pada
        tanggal berikutnya.
      </Typography>
      {line.segments.map((segment, i) => (
        <Stack key={i} spacing={1}>
          <Box sx={{ ...grid, gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }}>
            {['start', 'end'].map((key) => (
              <TextField
                key={key}
                required
                label={key === 'start' ? 'Mulai' : 'Selesai'}
                placeholder={key === 'start' ? '17:00' : '19:30'}
                value={segment[key]}
                slotProps={{ htmlInput: { maxLength: 5 } }}
                onChange={(e) => setSegment(i, { [key]: e.target.value })}
              />
            ))}
          </Box>
          {line.segments.length > 1 && (
            <Button
              size="small"
              color="error"
              onClick={() => update({ segments: line.segments.filter((_, n) => i !== n) })}
            >
              Hapus rentang {i + 1}
            </Button>
          )}
        </Stack>
      ))}
      <Button
        size="small"
        onClick={() => update({ segments: [...line.segments, { start: '', end: '' }] })}
      >
        Tambah rentang setelah jeda
      </Button>
      <Calculation result={result} day={line.day} />
      {minutes && line.segments.some((s) => s.start < '07:00' || s.end > '23:00') && (
        <Alert severity="info">
          Ada jam antara 23.00 dan 07.00. Periksa kelayakan tugas malam, keamanan, antar-jemput dan
          konsumsi yang berlaku bagi pegawai sebelum mengajukan.
        </Alert>
      )}
      <TextField
        required
        label="Tugas lembur"
        multiline
        slotProps={limit}
        value={line.task}
        onChange={(e) => update({ task: e.target.value })}
      />
      <TextField
        required
        label="Rujukan persetujuan pegawai"
        value={line.consent}
        slotProps={limit}
        helperText="Nomor atau rujukan bukti tertulis atau digital."
        onChange={(e) => update({ consent: e.target.value })}
      />
      <FormControlLabel
        control={
          <Checkbox
            checked={line.verified}
            onChange={(e) => patchLine({ verified: e.target.checked })}
          />
        }
        label="Pola kerja umum, dasar penugasan dan waktu istirahat sudah diperiksa, termasuk jeda minimal 30 menit setelah 4 jam kerja terus-menerus."
      />
      {minutes >= 240 && (
        <FormControlLabel
          control={
            <Checkbox checked={line.meal} onChange={(e) => patchLine({ meal: e.target.checked })} />
          }
          label="Makanan dan minuman minimal 1.400 kkal disediakan tanpa penggantian uang."
        />
      )}
    </Stack>
  );
}

export function OvertimeSnapshot({ record }) {
  return (
    <>
      <Typography variant="body2">Dasar usulan · {record.basis}</Typography>
      {record.correction && (
        <Typography variant="body2">Alasan koreksi · {record.correction}</Typography>
      )}
      {!record.items.length && <Typography>Tanpa lembur bulan ini</Typography>}
      {record.items.map((item) => (
        <Stack spacing={1} key={item.date}>
          <Typography variant="subtitle1">
            {item.date} · {dayTypes[item.day]}
          </Typography>
          <Typography variant="body2">
            {item.code} v{item.revision} · {item.name} · {item.task}
          </Typography>
          {item.component && (
            <Typography variant="body2" color="text.secondary">
              {[item.component.eligibility, item.component.source].filter(Boolean).join(' · ')}
            </Typography>
          )}
          <Typography variant="body2">
            {item.segments.map((s) => s.start + '–' + s.end).join(', ')}
          </Typography>
          <Calculation result={item} day={item.day} />
          <Typography variant="body2">Persetujuan pegawai · {item.consent}</Typography>
          <Typography variant="body2">
            Syarat tugas dan istirahat diperiksa{item.meal ? ' · Konsumsi dikonfirmasi' : ''}
          </Typography>
        </Stack>
      ))}
    </>
  );
}
