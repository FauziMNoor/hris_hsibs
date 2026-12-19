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

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { statuses } from 'src/lib/hris/fixed-allowances';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { Row, Panel, DataTable } from './ssu-shared';
import { blocked, PeriodDetails } from './period-fields';
import { PayrollPreviewDialog } from './payroll-preview-dialog';

const title = 'Periode Rencana Payroll';
const config = { title: 'Validasi kelengkapan' };
const monthNow = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);
const review = (r) =>
  r.status === 'proposed' && r.ownProposal
    ? 'Tinjau usulan Anda'
    : r.canDecide
      ? 'Tinjau'
      : 'Rincian';
function CalendarEditor({ month, branch, onClose, onSaved }) {
  const c = branch.calendar;
  const [cutoff, setCutoff] = useState(c?.cutoff ?? '');
  const [date, setDate] = useState(c?.payDate ?? '');
  const [basis, setBasis] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    if (
      !validDate(cutoff) ||
      !validDate(date) ||
      cutoff < month ||
      date.slice(0, 7) !== month.slice(0, 7) ||
      date < cutoff ||
      !basis.trim()
    ) {
      setError(
        'Lengkapi dasar dan kedua tanggal dalam bulan ini. Batas data paling lambat pada tanggal rencana bayar.'
      );
      return;
    }
    setBusy(true);
    try {
      const result = await hrisRpc('hris_period_schedule', {
        p_month: month,
        p_branch: branch.id,
        p_cutoff: cutoff,
        p_pay_date: date,
        p_basis: basis.trim(),
        p_revision: c?.revision ?? 0,
      });
      onSaved(result, 'Jadwal disimpan · ' + branch.name);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={busy ? undefined : onClose}>
      <DialogTitle>
        Jadwal · {branch.name} · {month.slice(0, 7)}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {c && (
            <Alert severity="warning">
              Revisi jadwal membuat seluruh validasi cabang bulan ini perlu diperiksa ulang. Dasar
              sebelumnya · {c.basis}
            </Alert>
          )}
          <TextField
            required
            type="date"
            value={cutoff}
            label="Batas penerimaan data"
            disabled={busy}
            onChange={(e) => setCutoff(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            required
            type="date"
            value={date}
            label="Tanggal rencana bayar"
            disabled={busy}
            onChange={(e) => setDate(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <TextField
            required
            multiline
            label={c ? 'Alasan revisi' : 'Dasar jadwal'}
            value={basis}
            disabled={busy}
            onChange={(e) => setBasis(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Batal
        </Button>
        <Button disabled={busy} variant="contained" onClick={save}>
          Simpan jadwal
        </Button>
      </DialogActions>
    </Dialog>
  );
}
export default function PayrollPeriods() {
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
    hrisRpc('hris_period_workspace', { p_month: period })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active)
          setNotice({
            severity: 'error',
            text:
              e.cause?.code === 'PGRST202'
                ? 'Pasang SQL 59 setelah 58 untuk Periode Rencana Payroll.'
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
    const latest = work ?? active ?? (history[0]?.status === 'rejected' ? history[0] : null);
    const complete = active && !active.stale && !work;
    const checks =
      latest && !latest.stale && latest.status !== 'rejected' ? latest.items : person.checks;
    const blockers = checks?.lines.filter(blocked).length;
    const count = checks?.total;
    const status = !checks
      ? 'Tanpa jadwal'
      : work?.stale
        ? 'Periksa ulang'
        : work
          ? statuses[work.status]
          : active?.stale
            ? 'Periksa ulang'
            : complete
              ? 'Disetujui'
              : blockers
                ? blockers + ' kendala'
                : latest?.status === 'rejected'
                  ? 'Dikembalikan'
                  : 'Perlu konfirmasi';
    return {
      person,
      branch: branches.get(person.branch),
      active,
      latest,
      complete,
      checks,
      status,
      count,
    };
  });
  const ready = people.filter((p) => p.complete).length;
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
              Validasi kelengkapan per pegawai sebelum proyeksi THP. Persetujuan menyimpan versi
              sumber tanpa menjalankan pembayaran.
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
            <Panel
              title="Jadwal cabang"
              subtitle="Batas data menjadi acuan pemeriksaan TU. Perubahan keputusan setelah validasi memerlukan pemeriksaan ulang."
            >
              <DataTable
                alignFrom={1}
                headers={['Cabang', 'Batas data', 'Rencana bayar', 'Versi', 'Tindakan']}
                rows={data.branches
                  .filter((b) => !campus || b.id === campus)
                  .map((b) => [
                    b.name,
                    b.calendar?.cutoff ?? 'Belum diatur',
                    b.calendar?.payDate ?? '—',
                    b.calendar?.revision ?? '—',
                    b.lockId ? (
                      'THP dikunci'
                    ) : b.draft ? (
                      <Button size="small" onClick={() => setDialog({ schedule: b })}>
                        {b.calendar ? 'Revisi jadwal' : 'Atur jadwal'}
                      </Button>
                    ) : (
                      'Baca saja'
                    ),
                  ])}
              />
            </Panel>
            <Panel
              title="Validasi kelengkapan"
              subtitle="Satu pegawai dihitung sekali. Periksa kelompok wajib dan konfirmasi komponen tambahan sesuai dokumen."
              action={
                <Chip
                  color={ready && ready === people.length ? 'success' : 'default'}
                  label={ready + ' dari ' + people.length + ' pegawai disetujui'}
                />
              }
            >
              <Tabs variant="scrollable" value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
                <Tab value="people" label="Pegawai" />
                <Tab value="issues" label="Belum selesai" />
                <Tab value="pending" label={'Menunggu Direktur (' + pending.length + ')'} />
                <Tab value="history" label="Riwayat" />
              </Tabs>
              {['people', 'issues'].includes(tab) ? (
                <DataTable
                  alignFrom={2}
                  headers={['Pegawai', 'Cabang', 'Kelompok lengkap', 'Status', 'Tindakan']}
                  rows={people
                    .filter((p) => tab !== 'issues' || !p.complete)
                    .map(({ person, branch, checks, count, active, latest, status, complete }) => [
                      person.name,
                      branch.name,
                      checks ? (
                        <Button size="small" onClick={() => setDialog({ checks, person })}>
                          {count} / {checks.lines.length}
                        </Button>
                      ) : (
                        '—'
                      ),
                      <Chip
                        size="small"
                        color={
                          complete ? 'success' : status === 'Periksa ulang' ? 'warning' : 'default'
                        }
                        label={status}
                      />,
                      <Row key={person.id} sx={{ justifyContent: 'flex-end' }}>
                        {latest && (
                          <Button size="small" onClick={() => view(latest)}>
                            {latest.status === 'proposed' ? review(latest) : 'Rincian'}
                          </Button>
                        )}
                        {branch.draft && checks && latest?.status !== 'proposed' && (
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
                                : 'Periksa'}
                          </Button>
                        )}
                      </Row>,
                    ])}
                />
              ) : (
                <DataTable
                  headers={['Pegawai', 'Cabang', 'Jadwal', 'Status', 'Tindakan']}
                  alignFrom={2}
                  rows={(tab === 'pending' ? pending : records).map((r) => [
                    r.name,
                    branches.get(r.branch).name,
                    'v' + r.items.revision,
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
      {dialog?.schedule ? (
        <CalendarEditor branch={dialog.schedule} month={period} {...{ onClose, onSaved }} />
      ) : dialog?.checks ? (
        <Dialog open fullWidth onClose={onClose}>
          <DialogTitle>Sumber terkini · {dialog.person.name}</DialogTitle>
          <DialogContent dividers>
            <PeriodDetails items={dialog.checks} />
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Tutup</Button>
          </DialogActions>
        </Dialog>
      ) : (
        dialog && (
          <PayrollPreviewDialog periodCheck {...{ config, data, dialog, onClose, onSaved }} />
        )
      )}
    </DashboardContent>
  );
}
