import { useState, useEffect } from 'react';

import {
  Box,
  Tab,
  Chip,
  Tabs,
  Alert,
  Stack,
  Button,
  Dialog,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { statuses } from 'src/lib/hris/fixed-allowances';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { ThpDetails } from './thp-fields';
import { ThpLock, ThpPrint } from './thp-finalization';
import { Row, Panel, money, DataTable } from './ssu-shared';
import { PayrollPreviewDialog } from './payroll-preview-dialog';

const title = 'Proyeksi Take Home Pay';
const config = { title: 'Proyeksi THP' };
const monthNow = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);
const review = (r) =>
  r.status === 'proposed' && r.ownProposal
    ? 'Tinjau usulan Anda'
    : r.canDecide
      ? 'Tinjau'
      : 'Rincian';
export default function ThpProjections() {
  const [month, setMonth] = useState(monthNow);
  const [campus, setCampus] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('people');
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const period = month + '-01';
  useEffect(() => {
    let active = true;
    setData(null);
    setNotice(null);
    if (!validDate(period)) {
      setNotice({ severity: 'warning', text: 'Pilih bulan yang valid.' });
      return undefined;
    }
    hrisRpc('hris_thp_workspace', { p_month: period })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active)
          setNotice({
            severity: 'error',
            text:
              e.cause?.code === 'PGRST202'
                ? 'Pasang SQL 60 setelah 59 untuk Proyeksi THP.'
                : e.message,
          });
      });
    return () => {
      active = false;
    };
  }, [period, reload]);
  const match = (x) =>
    (!campus || campus === x.branch) && x.name.toLowerCase().includes(query.trim().toLowerCase());
  const branches = new Map(data?.branches.map((b) => [b.id, b]));
  const records = data?.records.filter(match) ?? [];
  const pending = records.filter((x) => x.status === 'proposed');
  const byPerson = new Map();
  for (const r of records) {
    const key = r.employee + ':' + r.branch;
    if (!byPerson.has(key)) byPerson.set(key, []);
    byPerson.get(key).push(r);
  }
  const people = (data?.employees.filter(match) ?? []).map((person) => {
    const history = byPerson.get(person.id + ':' + person.branch) ?? [];
    const active = history.find((r) => r.status === 'approved');
    const work = history.find((r) => ['draft', 'proposed'].includes(r.status));
    const latest = work ?? (history[0]?.status === 'rejected' ? history[0] : active);
    const x = person.projection;
    const status = x.issue
      ? 'Belum lengkap'
      : !x.ready
        ? 'THP negatif'
        : work?.stale
          ? 'Periksa ulang'
          : work
            ? statuses[work.status]
            : active?.stale
              ? 'Periksa ulang'
              : active
                ? 'Disetujui'
                : latest?.status === 'rejected'
                  ? 'Dikembalikan'
                  : 'Siap diajukan';
    return {
      person,
      branch: branches.get(person.branch),
      active,
      latest,
      x,
      status: branches.get(person.branch)?.lockId ? 'Dikunci' : status,
      needsReview: !!x.issue || !x.ready || !!work?.stale || !!active?.stale,
    };
  });
  const approved = records.filter((r) => r.status === 'approved' && !r.stale);
  const sum = (values) =>
    values.length ? money(values.reduce((n, v) => n + Math.round(v * 100), 0) / 100) : '—';
  const eligible = people.filter((p) => p.x.ready);
  const issues = people.filter((p) => p.needsReview);
  const view = (record) =>
    setDialog({
      record,
      branch: branches.get(record.branch),
      person: { id: record.employee, name: record.name },
    });
  const onClose = () => setDialog(null);
  const onSaved = (result, text) => {
    setData(result);
    setNotice({ severity: 'success', text });
    onClose();
  };
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h4" component="h1">
              {title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Proyeksi bulanan per pegawai berdasarkan validasi periode yang disetujui. Tidak
              menjalankan pembayaran.
            </Typography>
          </Box>
          <Button variant="outlined" onClick={() => setReload(reload + 1)}>
            Muat ulang
          </Button>
        </Row>
        <Row>
          <TextField
            size="small"
            type="month"
            label="Bulan rencana"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setCampus('');
            }}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            size="small"
            select
            label="Cabang"
            value={branches.has(campus) ? campus : ''}
            onChange={(e) => setCampus(e.target.value)}
            sx={{ minWidth: 185 }}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          >
            <MenuItem value="">Semua cabang</MenuItem>
            {data?.branches.map((b) => (
              <MenuItem value={b.id} key={b.id}>
                {b.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Cari pegawai"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Row>
        {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}
        {!data && !notice && <LoadingScreen />}
        {data?.month === period && (
          <>
            {data.branches.some((b) => 'lockId' in b) ? (
              <ThpLock
                key={campus + period}
                data={data}
                branch={branches.get(campus)}
                onSaved={onSaved}
              />
            ) : (
              <Alert severity="info">
                Pasang SQL 61 setelah 60 untuk mengunci periode dan mencetak rincian THP.
              </Alert>
            )}
            <Panel
              title="Ringkasan bulan ini"
              subtitle="Sesuai filter. THP negatif dan data belum lengkap tidak masuk subtotal."
            >
              <Row sx={{ justifyContent: 'space-between', gap: 3 }}>
                {[
                  ['Pegawai', people.length],
                  ['Perlu tinjauan', issues.length],
                  [
                    'Proyeksi · ' + eligible.length + ' pegawai',
                    sum(eligible.map((p) => p.x.total)),
                  ],
                  [
                    'Disetujui · ' + approved.length + ' pegawai',
                    sum(approved.map((r) => r.total)),
                  ],
                ].map(([label, n]) => (
                  <Box key={label}>
                    <Typography variant="body2" color="text.secondary">
                      {label}
                    </Typography>
                    <Typography variant="h6">{n}</Typography>
                  </Box>
                ))}
              </Row>
            </Panel>
            {issues.length > 0 && (
              <Alert
                severity="warning"
                action={
                  <Button href={paths.dashboard.payrollPeriods} color="inherit">
                    Buka periode
                  </Button>
                }
              >
                Periksa rincian sumber untuk {issues.length} pegawai. Proyeksi lama yang sumbernya
                berubah perlu dikoreksi.
              </Alert>
            )}
            <Panel
              title="Proyeksi per pegawai"
              subtitle="Selisih dihitung terhadap THP disetujui yang masih berlaku di cabang yang sama pada bulan sebelumnya."
            >
              <Tabs variant="scrollable" value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
                <Tab value="people" label="Pegawai" />
                <Tab value="issues" label="Perlu tinjauan" />
                <Tab value="pending" label={'Menunggu Direktur (' + pending.length + ')'} />
                <Tab value="history" label="Riwayat" />
              </Tabs>
              {['people', 'issues'].includes(tab) ? (
                <DataTable
                  alignFrom={2}
                  headers={[
                    'Pegawai',
                    'Cabang',
                    'Bruto tunai',
                    'Potongan',
                    'PPh dikembalikan',
                    'THP',
                    'Bulan lalu',
                    'Selisih',
                    'Status',
                    'Tindakan',
                  ]}
                  rows={(tab === 'people' ? people : issues).map(
                    ({ person, branch, x, active, latest, status, needsReview }) => [
                      person.name,
                      branch.name,
                      money(x.gross),
                      money(x.cuts),
                      money(x.taxReturn),
                      <Button size="small" onClick={() => setDialog({ detail: person })}>
                        {x.issue ? 'Lihat kendala' : money(x.total)}
                      </Button>,
                      money(person.previous),
                      money(
                        person.previous != null && x.total != null
                          ? x.total - person.previous
                          : null
                      ),
                      <Chip
                        size="small"
                        label={status}
                        color={
                          needsReview ? 'warning' : status === 'Disetujui' ? 'success' : 'default'
                        }
                      />,
                      <Row key={person.id} sx={{ justifyContent: 'flex-end' }}>
                        {branch.lockId && (
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() =>
                              setDialog({
                                print: {
                                  lockId: branch.lockId,
                                  employee: person.id,
                                  name: person.name,
                                  month: period,
                                },
                              })
                            }
                          >
                            Cetak rincian
                          </Button>
                        )}
                        {latest && (
                          <Button size="small" onClick={() => view(latest)}>
                            {latest.status === 'proposed' ? review(latest) : 'Rincian'}
                          </Button>
                        )}
                        {branch.draft &&
                          (!x.issue || latest?.status === 'draft') &&
                          latest?.status !== 'proposed' && (
                            <Button
                              variant="outlined"
                              size="small"
                              onClick={() =>
                                setDialog({ edit: true, person, branch, active, record: latest })
                              }
                            >
                              {latest?.status === 'draft'
                                ? 'Lanjutkan'
                                : active
                                  ? 'Koreksi'
                                  : 'Buat usulan'}
                            </Button>
                          )}
                      </Row>,
                    ]
                  )}
                />
              ) : (
                <DataTable
                  headers={['Pegawai', 'Cabang', 'Jadwal', 'THP', 'Status', 'Tindakan']}
                  alignFrom={2}
                  rows={(tab === 'pending' ? pending : records).map((r) => [
                    r.name,
                    branches.get(r.branch).name,
                    'v' + r.items.checks.revision,
                    money(r.total),
                    (r.rejection?.startsWith('Ditarik pengusul')
                      ? 'Ditarik'
                      : (statuses[r.status] ?? 'Digantikan')) + (r.stale ? ' · Periksa ulang' : ''),
                    <Button size="small" onClick={() => view(r)}>
                      {review(r)}
                    </Button>,
                  ])}
                />
              )}
            </Panel>
          </>
        )}
      </Stack>
      {dialog?.print ? (
        <ThpPrint target={dialog.print} onClose={onClose} />
      ) : dialog?.detail ? (
        <Dialog open fullWidth onClose={onClose}>
          <DialogTitle>
            Proyeksi THP · {dialog.detail.name} · {month}
          </DialogTitle>
          <DialogContent dividers sx={{ overflowWrap: 'anywhere' }}>
            <ThpDetails items={dialog.detail.projection} previous={dialog.detail.previous} />
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Tutup</Button>
          </DialogActions>
        </Dialog>
      ) : (
        dialog && <PayrollPreviewDialog thp {...{ config, data, dialog, onClose, onSaved }} />
      )}
    </DashboardContent>
  );
}
