import { Box, Alert, Stack, MenuItem, TextField, Typography } from '@mui/material';

import { paths } from 'src/routes/paths';

import { Row, fmt, grid, money } from './ssu-shared';

const programs = {
  JKN: 'Jaminan Kesehatan Nasional',
  JHT: 'Jaminan Hari Tua',
  JP: 'Jaminan Pensiun',
  JKK: 'Jaminan Kecelakaan Kerja',
  JKM: 'Jaminan Kematian',
  JKP: 'Jaminan Kehilangan Pekerjaan',
};
const risks = {
  24: 'Sangat rendah',
  54: 'Rendah',
  89: 'Sedang',
  127: 'Tinggi',
  174: 'Sangat tinggi',
};
const limit = { htmlInput: { maxLength: 500 } };

export function BpjsGuide({ scheme }) {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { cursor: 'pointer', fontWeight: 600 } }}
    >
      <summary>Panduan iuran dan kode master</summary>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <div>
          Gunakan contoh di <a href={paths.dashboard.payrollComponents}>Master Komponen Payroll</a>.
          Simpan kode berikut dengan frekuensi Bulanan dan metode Aturan khusus. Akhiran PEG untuk
          Iuran pegawai dan HSIBS untuk Iuran lembaga.
        </div>
        <strong>
          {scheme === 'health'
            ? 'JKN_PEG · JKN_HSIBS'
            : 'JHT_PEG · JHT_HSIBS · JP_PEG · JP_HSIBS · JKK_HSIBS · JKM_HSIBS'}
        </strong>
        <div>
          Pilih satu cabang tempat keputusan pokok dan tunjangan tetap disetujui. Periksa bahwa
          semua tunjangan tetap pada versi asal ditandai Ya sebagai dasar iuran terkait. Bila nihil,
          tetapkan Rp0 di Tunjangan Tetap.
        </div>
        {scheme === 'health' ? (
          <div>
            PPU swasta standar. Pegawai 1%, lembaga 4%. Dasar mengikuti minimum wilayah SSU hingga
            Rp12 juta. Periksa kesesuaian wilayah kerja. Anggota keluarga tambahan belum termasuk.
          </div>
        ) : (
          <div>
            JHT pegawai 2% dan lembaga 3,7%. JP pegawai 1% dan lembaga 2% hingga plafon sesuai
            edaran. JKK mengikuti risiko terdaftar dan JKM 0,3%, keduanya ditanggung lembaga.
            Periksa kepesertaan JKP dan JKN sesuai dokumen.
          </div>
        )}
        <div>
          Pastikan tarif umum berlaku pada bulan tersebut. Periksa perpindahan cabang dan perubahan
          di tengah bulan secara manual. Hanya bagian pegawai yang menjadi potongan. Persetujuan ini
          tidak mendaftarkan atau membayar iuran.
        </div>
      </Stack>
    </Box>
  );
}

function Totals({ employee, employer }) {
  return (
    <Row sx={{ justifyContent: 'space-between' }}>
      <Stack>
        <Typography variant="caption">Potongan pegawai</Typography>
        <Typography variant="subtitle1">{money(employee)}</Typography>
      </Stack>
      <Stack>
        <Typography variant="caption">Biaya lembaga</Typography>
        <Typography variant="subtitle1">{money(employer)}</Typography>
      </Stack>
    </Row>
  );
}

export function BpjsSummary({ approved }) {
  const sum = (key) =>
    approved.length ? approved.reduce((n, r) => n + Math.round(r.items[key] * 100), 0) / 100 : null;
  return <Totals employee={sum('employee')} employer={sum('employer')} />;
}

export function BpjsDetails({ items }) {
  const { input, source, lines } = items;
  return (
    <Stack spacing={1.5} sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Typography variant="subtitle2">Rincian iuran · {input.date}</Typography>
      <Typography variant="body2">
        {Object.entries(input.programs)
          .map(([p, status]) => p + (status === 'yes' ? ' aktif' : ' tidak ikut'))
          .join(' · ')}
      </Typography>
      {source.salary != null && (
        <Typography variant="body2">
          Pokok {money(source.salary)} + tetap {money(source.fixed)}
          {source.region && (
            <>
              <br />
              {source.region} · Minimum {money(source.minimum)} · Batas atas {money(source.ceiling)}
            </>
          )}
          {input.cap && (
            <>
              <br />
              Plafon JP {money(Number(input.cap))}
            </>
          )}
          {input.risk && (
            <>
              <br />
              Risiko JKK · {risks[input.risk]}
            </>
          )}
        </Typography>
      )}
      {lines.map((x) => (
        <Row
          key={x.code}
          sx={{ justifyContent: 'space-between', borderTop: 1, borderColor: 'divider', pt: 1 }}
        >
          <Box>
            <Typography variant="subtitle2">{x.name}</Typography>
            <Typography variant="caption">
              {x.code} v{x.revision} · {fmt(x.rate)}% × {money(x.base)}
            </Typography>
          </Box>
          <Typography variant="subtitle2">{money(x.amount)}</Typography>
        </Row>
      ))}
      {input.programs.JKP === 'yes' && (
        <Typography variant="body2">JKP · tidak ada tambahan iuran</Typography>
      )}
      {!lines.length && (
        <Alert severity="warning">
          Seluruh program ditandai tidak ikut. Periksa dasar pengecualian.
        </Alert>
      )}
      <Totals {...items} />
      <Typography variant="body2">Rujukan · {input.reference}</Typography>
    </Stack>
  );
}

export function BpjsInputs({ input, change, busy, scheme }) {
  const list = scheme === 'health' ? ['JKN'] : ['JHT', 'JP', 'JKK', 'JKM', 'JKP'];
  return (
    <>
      {' '}
      <TextField
        required
        type="date"
        label="Tanggal acuan upah"
        value={input.date}
        disabled={busy}
        onChange={(e) => change({ date: e.target.value })}
        slotProps={{ inputLabel: { shrink: true } }}
        helperText="Gunakan keputusan pokok dan tunjangan tetap pada tanggal ini."
      />
      <Box sx={grid}>
        {list.map((p) => (
          <TextField
            key={p}
            select
            required
            label={p}
            helperText={programs[p]}
            value={input.programs[p] ?? ''}
            disabled={busy}
            onChange={(e) => change({ programs: { ...input.programs, [p]: e.target.value } })}
          >
            <MenuItem value="yes">Aktif</MenuItem>
            <MenuItem value="no">Tidak ikut</MenuItem>
          </TextField>
        ))}
      </Box>
      {input.programs.JP === 'yes' && (
        <TextField
          required
          label="Plafon upah JP (Rp)"
          value={input.cap ?? ''}
          disabled={busy}
          onChange={(e) => change({ cap: e.target.value })}
          slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 12 } }}
          helperText="Gunakan edaran yang berlaku pada bulan iuran, tanpa pemisah ribuan."
        />
      )}
      {input.programs.JKK === 'yes' && (
        <TextField
          select
          required
          label="Kelas risiko JKK"
          disabled={busy}
          value={input.risk ?? ''}
          onChange={(e) => change({ risk: e.target.value })}
        >
          {Object.entries(risks).map(([k, label]) => (
            <MenuItem key={k} value={k}>
              {label} · {fmt(Number(k) / 100)}%
            </MenuItem>
          ))}
        </TextField>
      )}
      <TextField
        required
        multiline
        disabled={busy}
        label="Rujukan kepesertaan"
        value={input.reference}
        onChange={(e) => change({ reference: e.target.value })}
        slotProps={limit}
        helperText="Cantumkan bukti, edaran dan alasan bila tidak ikut. Hindari nomor kartu dan NIK."
      />
    </>
  );
}
