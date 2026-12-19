import { Box, Link, Alert, Stack, Checkbox, Typography, FormControlLabel } from '@mui/material';

import { paths } from 'src/routes/paths';

import { Row, money } from './ssu-shared';
import { PeriodDetails } from './period-fields';

const income = {
  base: 'Gaji pokok',
  fixed: 'Tunjangan tetap',
  variable: 'Tunjangan tidak tetap',
  honor: 'Honorarium',
  overtime: 'Lembur',
  thr: 'THR keagamaan',
  bonus: 'Insentif & bonus',
};
const modes = { prorate: 'Prorata', arrears: 'Rapel', correction: 'Koreksi' };
function Amount({ label, value, strong = false }) {
  return (
    <Row
      sx={{
        justifyContent: 'space-between',
        typography: strong ? 'subtitle2' : 'body2',
        ...(strong && { borderTop: 1, borderColor: 'divider', pt: 1 }),
      }}
    >
      <span>{label}</span>
      <Box
        component="span"
        sx={{ fontVariantNumeric: 'tabular-nums', color: value < 0 ? 'error.main' : undefined }}
      >
        {money(value)}
      </Box>
    </Row>
  );
}
export function ThpDetails({ items: x, previous, printable = false }) {
  const sources = !printable && x.checks && (
    <Box component="details" sx={{ typography: 'body2' }}>
      <summary style={{ cursor: 'pointer' }}>Keputusan sumber dan status komponen</summary>
      <PeriodDetails items={x.checks} />
    </Box>
  );
  if (x.issue)
    return (
      <Stack spacing={2}>
        <Alert severity="warning">
          {x.issue} <Link href={paths.dashboard.payrollPeriods}>Buka Periode Rencana Payroll</Link>
        </Alert>
        {x.knownIncome != null && (
          <Typography variant="body2">
            Subtotal penghasilan yang sudah diketahui · {money(x.knownIncome)} sebelum tunjangan
            pajak, penyesuaian dan potongan.
          </Typography>
        )}
        {sources}
      </Stack>
    );
  const byKind = Object.fromEntries(x.checks.lines.map((l) => [l.kind, l]));
  return (
    <Stack spacing={1.25}>
      <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2 }}>
        <Typography variant="overline">Proyeksi THP</Typography>
        <Typography variant="h4" color={x.total < 0 ? 'error.main' : 'primary.main'}>
          {money(x.total)}
        </Typography>
        <Typography variant="body2">
          Rencana bayar {x.checks.payDate} · Acuan upah {x.checks.anchor}
        </Typography>
        {previous != null && (
          <Typography variant="body2">
            THP disetujui bulan lalu {money(previous)} · Selisih {money(x.total - previous)}
          </Typography>
        )}
      </Box>
      {x.total < 0 && (
        <Alert severity="error">
          THP negatif. Periksa keputusan sumber. Hasil ini hanya dapat disimpan sebagai draf.
        </Alert>
      )}
      <Typography variant="subtitle1">Penghasilan tunai</Typography>
      {Object.entries(income).map(([kind, label]) => (
        <Amount key={kind} label={label} value={byKind[kind].amount} />
      ))}
      <Amount label="Tunjangan pajak" value={x.allowance} />
      <Amount label="Prorata, rapel dan koreksi bersih" value={x.adjustment} />
      <Amount strong label="Bruto tunai setelah penyesuaian" value={x.gross} />
      <Typography variant="subtitle1">Potongan pegawai</Typography>
      <Amount label="BPJS Kesehatan" value={byKind.health.info.employee} />
      <Amount label="BPJS Ketenagakerjaan" value={byKind.employment.info.employee} />
      <Amount label="PPh 21" value={x.tax} />
      <Amount label="Potongan lain" value={x.other} />
      <Amount strong label="Total potongan" value={x.cuts} />
      <Amount label="Pengembalian PPh 21" value={x.taxReturn} />
      <Amount strong label="THP bersih" value={x.total} />
      <Typography variant="subtitle1">Di luar THP</Typography>
      <Amount label="Penggantian biaya cabang ini" value={x.refund} />
      <Amount strong label="Dana termasuk penggantian biaya" value={x.cashWithRefund} />
      <Amount label="BPJS porsi lembaga" value={x.employer} />
      <Amount label="Biaya fasilitas lembaga" value={x.benefitCost} />
      <Amount label="Nilai manfaat nonkas" value={x.noncash} />
      <Box component={printable ? 'section' : 'details'} sx={{ typography: 'body2' }}>
        {printable ? (
          <strong>Rincian komponen dan periode asal</strong>
        ) : (
          <summary style={{ cursor: 'pointer' }}>Rincian komponen dan periode asal</summary>
        )}
        <Stack spacing={1.5} mt={1}>
          {x.parts.map((p, i) => (
            <Box key={i} sx={{ breakInside: 'avoid' }}>
              <Amount
                label={[
                  modes[p.mode],
                  p.name,
                  p.side === 'employee' ? 'Pegawai' : p.side === 'employer' ? 'Lembaga' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={p.amount}
              />
              <Typography variant="caption" color="text.secondary">
                {[
                  p.code,
                  p.revision && 'v' + p.revision,
                  p.origin && 'Asal ' + p.origin.slice(0, 7),
                  p.date,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Box>
      {sources}
      <Typography variant="caption" color="text.secondary">
        Tanda — berarti tidak berlaku. Nilai {money(0)} menunjukkan nihil atau keputusan nol. Versi{' '}
        {x.formula} · Validasi {x.validationId}
      </Typography>
    </Stack>
  );
}
export function ThpInputs({ person, input, change, busy, preview }) {
  return (
    <>
      <ThpDetails items={preview ?? person.projection} previous={person.previous} />
      <FormControlLabel
        control={
          <Checkbox
            disabled={busy}
            checked={input.verified}
            onChange={(e) => change({ verified: e.target.checked })}
          />
        }
        label="Saya telah memeriksa sumber, penyesuaian, potongan dan THP bersih."
      />
    </>
  );
}
