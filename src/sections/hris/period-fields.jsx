import {
  Box,
  Link,
  Stack,
  Alert,
  MenuItem,
  Checkbox,
  TextField,
  Typography,
  FormControlLabel,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { Row, money } from './ssu-shared';

const components = {
  base: ['Gaji pokok', 'wageScale'],
  fixed: ['Tunjangan tetap', 'fixedAllowances'],
  variable: ['Tunjangan tidak tetap', 'variableAllowances'],
  honor: ['Honorarium', 'honoraria'],
  overtime: ['Lembur', 'overtime'],
  thr: ['THR keagamaan', 'thr'],
  bonus: ['Insentif & bonus', 'bonuses'],
  adjustment: ['Prorata, rapel & koreksi', 'adjustments'],
  health: ['BPJS Kesehatan', 'bpjsHealth'],
  employment: ['BPJS Ketenagakerjaan', 'bpjsEmployment'],
  tax_profile: ['Profil pajak', 'taxProfile'],
  pph21: ['PPh 21', 'pph21'],
  deduction: ['Potongan lain', 'deductions'],
  refund: ['Penggantian biaya dinas', 'refunds'],
  benefit: ['Fasilitas & manfaat nonkas', 'benefits'],
};
const states = {
  approved: 'Disetujui',
  missing: 'Keputusan wajib belum ada',
  unknown: 'Belum dikonfirmasi',
  stale: 'Periksa masa berlaku atau sumber',
  branch: 'Rekonsiliasi lintas cabang',
  pending: 'Ada draf atau usulan terbuka',
  duplicate: 'Keputusan tumpang tindih',
  none: 'Nihil dikonfirmasi',
  na: 'Tidak berlaku',
};
export const blocked = (line) => !['approved', 'none', 'na', 'unknown'].includes(line.state);
export function initialPeriod(record, person) {
  const absent = {};
  if (record && !record.stale)
    for (const l of person.checks?.lines ?? []) {
      const key = l.kind;
      if (l.state === 'unknown' && record.items.input.absent[key])
        absent[key] = record.items.input.absent[key];
    }
  return { absent, verified: false };
}
function value(l) {
  if (l.state !== 'approved') return states[l.state];
  const i = l.info;
  if (l.kind === 'tax_profile') return i.status + ' · PTKP tahunan ' + money(l.amount);
  if (i.employee != null) return 'Pegawai ' + money(i.employee) + ' · Lembaga ' + money(i.employer);
  if (l.kind === 'pph21')
    return 'Pajak ' + money(l.amount) + ' · Tunjangan pajak ' + money(i.allowance);
  if (l.kind === 'benefit')
    return (
      'Biaya ' +
      money(l.amount) +
      ' · Nilai ' +
      money(i.value) +
      ' · Kena pajak ' +
      money(i.taxable)
    );
  return money(l.amount);
}
export function PeriodDetails({ items, input, change, busy }) {
  return (
    <Stack spacing={1.5}>
      <Typography variant="body2">
        Jadwal v{items.revision} · Batas data {items.cutoff} · Rencana bayar {items.payDate} · Acuan
        upah {items.anchor}
      </Typography>
      {!input && (
        <Typography variant="subtitle1">
          {items.total} dari {items.lines.length} kelompok lengkap
        </Typography>
      )}
      {items.lines.map((l) => {
        const [label, route] = components[l.kind];
        const choose = input && l.state === 'unknown';
        return (
          <Box key={l.kind} sx={{ borderTop: 1, borderColor: 'divider', pt: 1 }}>
            <Row sx={{ justifyContent: 'space-between' }}>
              <Link
                variant="subtitle2"
                href={paths.dashboard[route]}
                target="_blank"
                rel="noreferrer"
              >
                {label}
              </Link>
              {choose ? (
                <TextField
                  select
                  size="small"
                  label="Pernyataan TU"
                  disabled={busy}
                  sx={{ width: 200, maxWidth: '100%' }}
                  value={input.absent[l.kind] ?? ''}
                  onChange={(e) => {
                    const absent = { ...input.absent };
                    if (e.target.value) absent[l.kind] = e.target.value;
                    else delete absent[l.kind];
                    change({ absent, verified: false });
                  }}
                >
                  <MenuItem value="">Belum dikonfirmasi</MenuItem>
                  <MenuItem value="none">Nihil (Rp0)</MenuItem>
                  <MenuItem value="na">Tidak berlaku</MenuItem>
                </TextField>
              ) : (
                <Typography
                  variant="body2"
                  color={
                    blocked(l)
                      ? 'error.main'
                      : l.state === 'unknown'
                        ? 'warning.main'
                        : 'text.primary'
                  }
                >
                  {value(l)}
                </Typography>
              )}
            </Row>
            {l.sources.length > 0 && (
              <Box
                component="details"
                sx={{ typography: 'caption', color: 'text.secondary', overflowWrap: 'anywhere' }}
              >
                <summary style={{ cursor: 'pointer' }}>
                  {l.sources.length} keputusan sumber
                  {l.sources.length > 1 && ['base', 'fixed'].includes(l.kind)
                    ? ' · Periksa prorata perubahan hak'
                    : ''}
                </summary>
                {l.sources.map((s) => (
                  <div key={s.id}>
                    {s.id} · {money(s.amount)}
                  </div>
                ))}
              </Box>
            )}
          </Box>
        );
      })}
      <Typography variant="caption">
        Penggantian biaya hanya mencakup cabang ini. Periksa klaim di cabang lain secara terpisah.
      </Typography>
    </Stack>
  );
}
export function PeriodInputs({ input, change, busy, person }) {
  return (
    <>
      <Alert severity="info">
        Periksa bulan yang sama di modul sumber. Pilih nihil atau tidak berlaku hanya setelah
        memeriksa bukti. Nominal ditampilkan terpisah dan belum dijumlahkan menjadi THP.
      </Alert>
      <PeriodDetails items={person.checks} {...{ input, change, busy }} />
      <FormControlLabel
        control={
          <Checkbox
            disabled={busy}
            checked={input.verified}
            onChange={(e) => change({ verified: e.target.checked })}
          />
        }
        label="Saya telah memeriksa seluruh hak, prorata, potongan, batas data dan kemungkinan rangkap transaksi."
      />
    </>
  );
}
