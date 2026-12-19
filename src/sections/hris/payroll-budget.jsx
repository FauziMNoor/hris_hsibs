import { useState, useEffect } from 'react';

import { Box, Chip, Alert, Stack, Button, MenuItem, TextField, Typography } from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { Row, Panel, money, DataTable } from './ssu-shared';

const currentMonth = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);

function difference(row) {
  if (row.previous == null || row.total == null) return '—';
  const delta = (Math.round(row.total * 100) - Math.round(row.previous * 100)) / 100;
  return (delta > 0 ? '+' : '') + money(delta);
}

function BudgetReport({ report }) {
  const [branch, setBranch] = useState('');
  const selected = report.branches.find((b) => b.id === branch);
  const rows = selected ? [selected] : report.branches;
  const result = selected ?? report.summary;
  const partial = result.included < result.branches;
  const label = partial ? 'Subtotal biaya' : 'Total biaya';
  return (
    <>
      <Row>
        <TextField
          select
          size="small"
          label="Cabang"
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
          sx={{ minWidth: 220, maxWidth: '100%' }}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        >
          <MenuItem value="">Semua cabang sesuai mandat</MenuItem>
          {report.branches.map((b) => (
            <MenuItem key={b.id} value={b.id}>
              {b.name}
            </MenuItem>
          ))}
        </TextField>
        {selected && <Button onClick={() => setBranch('')}>Tampilkan semua cabang</Button>}
      </Row>
      {partial && (
        <Alert severity="warning">
          {result.included === 0
            ? 'Belum ada biaya yang dapat ditampilkan.'
            : 'Anggaran belum lengkap.'}{' '}
          Cabang yang belum dikunci atau datanya tidak lengkap tidak dihitung sebagai nol.
        </Alert>
      )}
      <Panel
        title={selected?.name ?? 'Ringkasan sesuai mandat'}
        subtitle="Hanya periode THP terkunci yang masuk dalam rekap."
      >
        <Row sx={{ justifyContent: 'space-between', gap: 3 }}>
          {[
            [label, money(result.total)],
            ['Cabang masuk rekap', result.included + ' dari ' + result.branches],
            ['Pegawai', result.employees ?? '—'],
            ['Biaya bulan lalu', money(result.previous)],
            ['Selisih biaya', difference(result)],
          ].map(([title, value]) => (
            <Box key={title}>
              <Typography variant="body2" color="text.secondary">
                {title}
              </Typography>
              <Typography variant="h6" color={title === label ? 'primary.main' : 'text.primary'}>
                {value}
              </Typography>
            </Box>
          ))}
        </Row>
      </Panel>
      <Panel
        title="Biaya per cabang"
        subtitle="Pilih nama cabang untuk melihat komponen biayanya. Selisih memerlukan data lengkap pada kedua bulan."
      >
        <DataTable
          sticky
          headers={[
            'Cabang',
            'Status',
            'Pegawai',
            'Bruto tunai',
            'BPJS lembaga',
            'Fasilitas nonkas',
            'Biaya lembaga',
            'Bulan lalu',
            'Selisih',
          ]}
          rows={rows.map((b) => [
            <Button size="small" onClick={() => setBranch(b.id)}>
              {b.name}
            </Button>,
            <Chip
              size="small"
              color={b.included ? 'success' : 'warning'}
              label={b.included ? 'Dikunci' : b.lockedAt ? 'Periksa data' : 'Belum dikunci'}
            />,
            b.employees ?? '—',
            money(b.gross),
            money(b.employer),
            money(b.facilities),
            <strong>{money(b.total)}</strong>,
            money(b.previous),
            difference(b),
          ])}
        />
      </Panel>
      {result.total != null && (
        <Panel
          title={'Komponen biaya · ' + (selected?.name ?? 'Semua cabang dalam rekap')}
          subtitle="Biaya lembaga dihitung dari bruto tunai ditambah BPJS porsi lembaga dan biaya fasilitas nonkas."
        >
          <DataTable
            headers={['Komponen', 'Nominal']}
            rows={[
              ['Gaji pokok dan tunjangan tetap', money(result.fixed)],
              [
                'Tunjangan tidak tetap, honor, lembur, THR, insentif dan bonus',
                money(result.extra),
              ],
              ['Tunjangan pajak', money(result.allowance)],
              ['Prorata, rapel dan koreksi bersih', money(result.adjustment)],
              [<strong>Bruto tunai</strong>, <strong>{money(result.gross)}</strong>],
              ['BPJS porsi lembaga', money(result.employer)],
              ['Biaya fasilitas nonkas', money(result.facilities)],
              [<strong>{label}</strong>, <strong>{money(result.total)}</strong>],
            ]}
            sx={{ '& td:first-of-type': { whiteSpace: 'normal' } }}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            THP bersih {money(result.thp)} ditampilkan sebagai pembanding. Potongan pegawai tidak
            menambah biaya lembaga. Penggantian biaya dinas, rencana lowongan dan biaya rekrutmen
            berada di luar rekap ini.
          </Typography>
        </Panel>
      )}
    </>
  );
}

export default function PayrollBudget() {
  const [month, setMonth] = useState(currentMonth);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const period = month + '-01';
  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    if (!validDate(period)) {
      setError('Pilih bulan anggaran yang valid.');
      return undefined;
    }
    hrisRpc('hris_payroll_budget', { p_month: period })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active)
          setError(
            e.cause?.code === 'PGRST202'
              ? 'Pasang SQL 62 setelah 61 untuk membuka rekap anggaran.'
              : e.message
          );
      });
    return () => {
      active = false;
    };
  }, [period, reload]);
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h4" component="h1">
            Anggaran Biaya Lembaga
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Rekap payroll bulanan berdasarkan cabang penggajian. Setiap pegawai dihitung satu kali.
          </Typography>
        </Box>
        <Row>
          <TextField
            size="small"
            type="month"
            label="Bulan anggaran"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Button variant="outlined" onClick={() => setReload((n) => n + 1)}>
            Muat ulang
          </Button>
          <Button href={paths.dashboard.thp}>Buka proyeksi THP</Button>
        <Button href={paths.dashboard.staffingBudget}>Anggaran upah manpower</Button>
        </Row>
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : data?.month === period ? (
          <BudgetReport report={data} />
        ) : (
          <LoadingScreen />
        )}
      </Stack>
    </DashboardContent>
  );
}
