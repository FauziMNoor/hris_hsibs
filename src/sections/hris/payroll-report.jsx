import { useState, useEffect } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { ThpDetails } from './thp-fields';
import ReportPrint from './payroll-report-print';
import { Row, Panel, money, DataTable } from './ssu-shared';

const currentMonth = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);
const message = (e) =>
  e.cause?.code === 'PGRST202'
    ? 'Pasang SQL 63 setelah 62 untuk membuka laporan payroll.'
    : e.message;
const readReport = (period, id) =>
  hrisRpc('hris_payroll_report', { p_month: period, p_branch: id });

function BranchReport({ period, branch }) {
  const [report, setReport] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    readReport(period, branch)
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [period, branch]);

  async function open(person) {
    setBusy(true);
    setError('');
    try {
      if (person) {
        const sheet = await hrisRpc('hris_thp_print', {
          p_lock: report.lockId,
          p_employee: person.employee,
        });
        setDialog({ sheet, previous: person.previous });
      } else {
        // Periksa ulang akses dan ambil seluruh cabang sebelum membuka cetakan resmi.
        setDialog({ print: await readReport(period, branch) });
      }
    } catch (e) {
      setReport(null);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (error) return <Alert severity="error">{error}</Alert>;
  if (!report) return <LoadingScreen />;
  const filter = query.trim().toLowerCase();
  const rows = report.rows.filter((x) => x.name.toLowerCase().includes(filter));
  const close = () => setDialog(null);
  return (
    <>
      <Panel
        title={report.name + ' · ' + period.slice(0, 7)}
        subtitle={
          'Seluruh cabang penggajian ini · Dikunci ' +
          new Date(report.lockedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) +
          ' WIB'
        }
      >
        <Row sx={{ justifyContent: 'space-between', gap: 2 }}>
          {[
            ['Pegawai', report.rows.length],
            ['Bruto tunai', money(report.gross)],
            ['Potongan', money(report.cuts)],
            ['PPh 21 dikembalikan', money(report.taxReturn)],
            ['THP bersih', money(report.thp)],
            ['Biaya lembaga', money(report.cost)],
          ].map(([label, value]) => (
            <Box key={label}>
              <Typography variant="body2" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="h6">{value}</Typography>
            </Box>
          ))}
        </Row>
      </Panel>
      <Panel
        title="Rincian per pegawai"
        subtitle="Pilih nama untuk melihat komponen THP. Pencarian hanya menyaring tabel."
      >
        <Row sx={{ mb: 2, justifyContent: 'space-between' }}>
          <TextField
            label="Cari pegawai"
            size="small"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {filter ? (
            <Button onClick={() => setQuery('')}>
              Hapus pencarian untuk mencetak seluruh cabang
            </Button>
          ) : (
            <Button variant="contained" disabled={busy} onClick={() => open(null)}>
              Cetak laporan resmi
            </Button>
          )}
        </Row>
        <DataTable
          sticky
          headers={[
            'Pegawai',
            'Bruto tunai',
            'Potongan',
            'PPh 21 kembali',
            'THP bersih',
            'THP bulan lalu',
            'Selisih THP',
            'BPJS lembaga',
            'Fasilitas nonkas',
            'Biaya lembaga',
            'Penggantian dinas',
          ]}
          empty="Pegawai tidak ditemukan."
          rows={rows.map((x) => [
            <Button disabled={busy} size="small" onClick={() => open(x)}>
              {x.name}
            </Button>,
            money(x.gross),
            money(x.cuts),
            money(x.taxReturn),
            <strong>{money(x.thp)}</strong>,
            money(x.previous),
            money(x.previous == null ? null : x.thp - x.previous),
            money(x.employer),
            money(x.facilities),
            money(x.cost),
            money(x.refund),
          ])}
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Biaya lembaga mencakup bruto tunai, BPJS porsi lembaga dan biaya fasilitas nonkas.
          Penggantian dinas cabang ini terpisah dari THP dan biaya payroll. Tanda — berarti
          pembanding tidak tersedia.
        </Typography>
      </Panel>
      {dialog?.print && <ReportPrint report={dialog.print} onClose={close} />}
      {dialog?.sheet && (
        <Dialog open fullWidth onClose={close}>
          <DialogTitle>
            {dialog.sheet.name} · {period.slice(0, 7)}
          </DialogTitle>
          <DialogContent dividers sx={{ overflowWrap: 'anywhere' }}>
            <ThpDetails printable items={dialog.sheet.items} previous={dialog.previous} />
          </DialogContent>
          <DialogActions>
            <Button onClick={close}>Tutup</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}

export default function PayrollReport() {
  const [month, setMonth] = useState(currentMonth);
  const [branch, setBranch] = useState('');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const period = month + '-01';
  useEffect(() => {
    let active = true;
    setError('');
    setData(null);
    if (!validDate(period)) {
      setError('Pilih bulan laporan yang valid.');
      return undefined;
    }
    hrisRpc('hris_payroll_budget', { p_month: period })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [period, reload]);
  const branches = data?.month === period ? data.branches : [];
  const choice = branches.find((x) => x.id === branch);
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h4" component="h1">
            Laporan Rincian Proyeksi Payroll
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Pilih satu cabang untuk melihat keputusan THP terkunci. Jaga kerahasiaan laporan dan
            hasil cetak.
          </Typography>
        </Box>
        <Row>
          <TextField
            type="month"
            size="small"
            label="Bulan laporan"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            select
            size="small"
            label="Cabang"
            value={choice?.id ?? ''}
            onChange={(e) => setBranch(e.target.value)}
            sx={{ minWidth: 210, maxWidth: '100%' }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">Pilih cabang</MenuItem>
            {branches.map((b) => (
              <MenuItem key={b.id} value={b.id}>
                {b.name}
              </MenuItem>
            ))}
          </TextField>
          <Button variant="outlined" onClick={() => setReload((n) => n + 1)}>
            Muat ulang
          </Button>
          <Button href={paths.dashboard.payrollBudget}>Buka rekap anggaran</Button>
        </Row>
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : !data ? (
          <LoadingScreen />
        ) : (
          choice &&
          (choice.included ? (
            <BranchReport key={period + choice.id} period={period} branch={choice.id} />
          ) : (
            <Alert severity="warning">
              {choice.lockedAt
                ? 'Data terkunci belum lengkap. Periksa rekap anggaran.'
                : 'Periode THP cabang ini belum dikunci.'}
            </Alert>
          ))
        )}
      </Stack>
    </DashboardContent>
  );
}
