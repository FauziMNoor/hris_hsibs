import {
  Box,
  Alert,
  Stack,
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  FormControlLabel,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { Row, fmt, money } from './ssu-shared';

const methods = { gross: 'Dipotong dari pegawai', fixed: 'Tunjangan nominal', grossup: 'Gross-up' };
const months = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const keys = {
  openingGross: 'Bruto termasuk tunjangan pajak',
  openingDeduction: 'Iuran dan zakat pengurang',
  openingTax: 'PPh 21 sebelumnya',
};
export function initialTax(kind, month, profile, old) {
  const input = {
    ...(old ??
      (kind === 'tax_profile'
        ? { status: '', start: 1, first: 1, end: 12, method: '' }
        : { date: month, zakat: '' })),
    verified: false,
  };
  if (kind === 'pph21' && profile?.method !== 'fixed') delete input.allowance;
  return input;
}

export function TaxGuide({ profile }) {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { cursor: 'pointer', fontWeight: 600 } }}
    >
      <summary>Panduan {profile ? 'profil tahunan' : 'PPh 21 dan kode master'}</summary>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <div>
          Untuk pegawai tetap dalam negeri dengan kewajiban subjektif sepanjang tahun dan satu
          pemberi kerja. Periksa klasifikasi pajak, status PTKP serta dasar dokumennya. Kasus
          khusus, fasilitas pajak dan penghasilan dari beberapa pemberi kerja memerlukan pemeriksaan
          terpisah.
        </div>
        <div>
          Di <a href={paths.dashboard.payrollComponents}>Master Komponen Payroll</a> simpan contoh
          PPH21. Jika memakai tunjangan, simpan T_PAJAK dengan Objek PPh 21 Ya. Gunakan metode
          Aturan khusus dan frekuensi Bulanan. Tunjangan pajak dihitung di sini saja.
        </div>
        {profile ? (
          <div>
            Mulai dari bulan bekerja dalam tahun ini. Jika HRIS mulai lebih lambat, isi akumulasi
            sejak awal bekerja sampai bulan sebelum HRIS sesuai rekap HSIBS. Pengurang awal tidak
            mencakup biaya jabatan. Revisi profil memerlukan pemeriksaan ulang keputusan bulanan.
          </div>
        ) : (
          <div>
            Setujui profil, pokok, tunjangan tetap dan kedua BPJS terlebih dahulu. Periksa
            kelengkapan penghasilan tambahan dan penyesuaian. Hitung bulan terakhir setelah seluruh
            bulan terdahulu disetujui. Hasil negatif menunjukkan rencana pengembalian.
          </div>
        )}
        <a
          href="https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023/view"
          target="_blank"
          rel="noreferrer"
        >
          PMK 168 Tahun 2023
        </a>
      </Stack>
    </Box>
  );
}

export function TaxSummary({ profile, approved }) {
  const sum = (fn) => money(approved.length ? approved.reduce((n, r) => n + fn(r), 0) : null);
  return profile ? (
    <Typography variant="subtitle2">{approved.length} profil disetujui</Typography>
  ) : (
    <Stack>
      <Typography variant="subtitle2">Potongan · {sum((r) => Math.max(0, r.total))}</Typography>
      <Typography variant="body2">Pengembalian · {sum((r) => Math.max(0, -r.total))}</Typography>
      <Typography variant="body2">Tunjangan · {sum((r) => r.items.allowance)}</Typography>
    </Stack>
  );
}

export function TaxInputs({ input, change, busy, profile, person }) {
  const field = (key) => ({
    required: true,
    disabled: busy,
    value: input[key] ?? '',
    onChange: (e) => change({ [key]: e.target.value }),
  });
  const rupiah = (key, label) => (
    <TextField
      key={key}
      {...field(key)}
      label={label + ' (Rp)'}
      slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 12 } }}
      helperText="Rupiah penuh tanpa pemisah. Isi 0 bila nihil."
    />
  );
  return (
    <>
      {profile ? (
        <>
          <TextField select label="Status PTKP" {...field('status')}>
            {['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </TextField>
          <TextField select label="Metode PPh 21" {...field('method')}>
            {Object.entries(methods).map(([k, label]) => (
              <MenuItem key={k} value={k}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          {Object.entries({
            start: 'Awal bekerja tahun ini',
            first: 'Bulan pertama dihitung HRIS',
            end: 'Masa terakhir (Desember atau berhenti)',
          }).map(([k, label]) => (
            <TextField key={k} select label={label} {...field(k)}>
              {months.map((m, i) => (
                <MenuItem key={m} value={i + 1}>
                  {m}
                </MenuItem>
              ))}
            </TextField>
          ))}
          {Number(input.first) > Number(input.start) && (
            <>
              <Alert severity="info">
                Saldo awal HSIBS hingga {months[input.first - 2]}. Kecualikan biaya jabatan dari
                pengurang.
              </Alert>
              {Object.entries(keys).map(([k, label]) => rupiah(k, label))}
            </>
          )}
        </>
      ) : (
        <>
          {person.profile ? (
            <Alert severity="info">
              {person.profile.status} · TER {person.profile.category} ·{' '}
              {methods[person.profile.method]} · Masa terakhir {months[person.profile.end - 1]}
            </Alert>
          ) : (
            <Alert severity="warning">
              Setujui <a href={paths.dashboard.taxProfile}>Profil Pajak</a> terlebih dahulu.
            </Alert>
          )}
          <TextField
            type="date"
            label="Tanggal acuan penghasilan"
            {...field('date')}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          {person.profile?.method === 'fixed' && rupiah('allowance', 'Tunjangan pajak')}
          {rupiah('zakat', 'Zakat wajib melalui pemberi kerja')}
          <Typography variant="caption">
            Hanya setoran melalui HSIBS ke lembaga yang memenuhi syarat. Periksa bukti penyaluran.
          </Typography>
        </>
      )}
      <TextField
        multiline
        label="Rujukan verifikasi pajak"
        {...field('reference')}
        slotProps={{ htmlInput: { maxLength: 500 } }}
        helperText="Gunakan referensi dokumen internal tanpa NIK atau NPWP."
      />
      <FormControlLabel
        control={
          <Checkbox
            disabled={busy}
            checked={input.verified}
            onChange={(e) => change({ verified: e.target.checked })}
          />
        }
        label={
          profile
            ? 'Saya telah memeriksa PTKP dan cakupan pegawai tetap dalam negeri dengan satu pemberi kerja.'
            : 'Saya sudah memeriksa seluruh penghasilan dan pengurang. Komponen tambahan tanpa keputusan memang nihil.'
        }
      />
    </>
  );
}

export function TaxDetails({ items: x }) {
  const v = x.input;
  const amount = (label, n) => (
    <Row key={label} sx={{ justifyContent: 'space-between' }}>
      <Typography variant="body2">{label}</Typography>
      <Typography variant="subtitle2">{money(n)}</Typography>
    </Row>
  );
  return (
    <Stack spacing={1.25} sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Typography variant="subtitle1">
        {x.status ?? v.status} · TER {x.category} · {methods[x.method ?? v.method]}
      </Typography>
      {!x.source ? (
        <>
          {amount('PTKP setahun', x.total)}
          <Typography variant="body2">
            Bekerja {months[v.start - 1]}–{months[v.end - 1]} · HRIS sejak {months[v.first - 1]}
          </Typography>
          {Number(v.first) > Number(v.start) &&
            Object.entries(keys).map(([k, label]) => amount(label, Number(v[k])))}
        </>
      ) : (
        <>
          <Typography variant="caption">
            {v.date} · {x.masters.map((c) => c.code + ' v' + c.revision).join(' · ')}
          </Typography>
          {x.source.lines.map((l, i) => (
            <Box key={i}>
              {amount(l.name, l.amount)}
              <Typography variant="caption">
                {l.code} ·{' '}
                {l.pension
                  ? 'Pengurang masa terakhir'
                  : l.taxable
                    ? 'Masuk bruto'
                    : 'Di luar bruto'}{' '}
                {l.origin?.slice(0, 7)}
                {l.benefitValue != null &&
                  ' · Nilai manfaat ' +
                    money(l.benefitValue) +
                    ' · Hanya bagian kena pajak masuk bruto'}
              </Typography>
            </Box>
          ))}
          {amount('Tunjangan pajak', x.allowance)}
          {amount('Bruto bulan ini', x.gross)}
          {amount('Zakat melalui HSIBS', Number(v.zakat))}
          {amount('Iuran dan zakat bulan ini', x.deduction)}
          {x.last ? (
            <>
              <Typography variant="subtitle2">Rekonsiliasi masa terakhir</Typography>
              {amount('Bruto sebelumnya', x.priorGross)}
              {amount('Pengurang sebelumnya', x.priorDeduction)}
              {amount('Biaya jabatan', x.job)}
              {amount('PTKP', x.ptkp)}
              {amount('Penghasilan kena pajak', x.pkp)}
              {amount('Pajak progresif Pasal 17', x.annual)}
              {amount('PPh 21 sebelumnya', x.priorTax)}
            </>
          ) : (
            <Typography variant="body2">Tarif efektif bulanan · {fmt(x.rate)}%</Typography>
          )}
          {amount(x.total < 0 ? 'Rencana pengembalian' : 'Potongan PPh 21', Math.abs(x.total))}
        </>
      )}
      <Typography variant="caption">Bukti · {v.reference}</Typography>
    </Stack>
  );
}
