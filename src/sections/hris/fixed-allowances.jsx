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
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  FormControlLabel,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { DashboardContent } from 'src/layouts/dashboard';
import { methods } from 'src/lib/hris/payroll-components';
import {
  statuses,
  fixedIssue,
  allowanceAt,
  amountAtLine,
  allowanceTotal,
} from 'src/lib/hris/fixed-allowances';

import { LoadingScreen } from 'src/components/loading-screen';

import { Row, money, Panel, DataTable } from './ssu-shared';
import { AllowanceActions, PayrollApprovalNotice } from './allowance-actions';

const verbs = {
  save: 'Draf disimpan',
  submit: 'Usulan dikirim ke Direktur',
  approve: 'Tunjangan tetap disetujui',
  return: 'Usulan dikembalikan',
  discard: 'Draf dihapus',
};
const emptyLine = () => ({ code: '', amount: '', revision: null });
const available = (c, from) => !c.effective || c.effective <= from;

function FixedDialog({ dialog, data, onClose, onSaved }) {
  const { record, person, branch, edit, date } = dialog;
  const draft = record?.status === 'draft';
  const [from, setFrom] = useState(draft ? record.from : date);
  const [basis, setBasis] = useState(record?.basis ?? '');
  const [none, setNone] = useState(record?.total === 0);
  const [lines, setLines] = useState(() =>
    record?.items.length
      ? record.items.map((x) => ({ ...x, amount: String(x.amount) }))
      : [emptyLine()]
  );
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState('');
  const total = allowanceTotal(lines, none);
  const { catalog } = data;
  const focus = edit ? person.name : record.name;
  const close = () => {
    if (!busy) onClose();
  };
  const update = (i, fields) => setLines(lines.map((v, n) => (n === i ? { ...v, ...fields } : v)));
  async function act(action) {
    if (busy) return;
    const writing = ['save', 'submit'].includes(action);
    const issue = writing
      ? fixedIssue({ lines, none, from, basis }, catalog)
      : action === 'return' && !reason.trim()
        ? 'Isi alasan pengembalian.'
        : '';
    if (issue) {
      setError(issue);
      return;
    }
    setError('');
    setBusy(true);
    const target = edit && !draft ? null : record;
    try {
      const result = await hrisRpc('hris_fixed_action', {
        p_employee: person.id,
        p_branch: branch.id,
        p_action: action,
        ...(action === 'approve_personal' ? { p_items: { grantId: record.personalGrantId } } : {}),
        p_id: target?.id ?? null,
        p_revision: target?.revision ?? 0,
        ...(writing
          ? {
              p_from: from,
              p_none: none,
              p_basis: basis.trim(),
              p_items: none
                ? []
                : lines.map(({ code, amount, revision }) => ({
                    code,
                    revision,
                    amount: amountAtLine(amount),
                  })),
            }
          : {}),
        ...(['return', 'approve_self', 'approve_personal'].includes(action)
          ? { p_reason: reason.trim() }
          : {}),
      });
      onSaved(
        result,
        verbs[['approve_self', 'approve_personal'].includes(action) ? 'approve' : action] +
          ' · ' +
          focus
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onClose={close} maxWidth="sm" fullWidth scroll="paper">
      <DialogTitle sx={{ wordBreak: 'break-word' }}>
        {edit ? 'Usulan tunjangan tetap' : statuses[record.status]} · {focus}
        <Typography variant="body2" color="text.secondary">
          {branch.name}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ wordBreak: 'break-word' }}>
          {edit && confirm !== 'discard' ? (
            <>
              <Typography variant="body2">
                Isi seluruh hak bulanan pada tanggal ini. Setelah disetujui, rincian ini
                menggantikan penetapan sebelumnya.
              </Typography>
              {record?.rejection && (
                <Alert severity="warning">Dikembalikan · {record.rejection}</Alert>
              )}
              <TextField
                type="date"
                label="Mulai berlaku"
                slotProps={{ inputLabel: { shrink: true } }}
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
              <FormControlLabel
                control={<Checkbox checked={none} onChange={(e) => setNone(e.target.checked)} />}
                label="Saya memastikan pegawai tidak mendapat tunjangan tetap (Rp0)"
              />
              {!none && (
                <>
                  {!catalog.length && (
                    <Alert severity="warning">
                      Belum ada komponen tunjangan tetap. Hubungi pengelola{' '}
                      <a href={paths.dashboard.payrollComponents} target="_blank" rel="noreferrer">
                        Master Komponen Payroll
                      </a>
                      .
                    </Alert>
                  )}
                  {lines.map((line, i) => {
                    const current = catalog.find(
                      (c) =>
                        c.code === line.code && c.revision === line.revision && available(c, from)
                    );
                    return (
                      <Stack
                        key={i}
                        spacing={1.5}
                        sx={{
                          p: 2,
                          border: 1,
                          borderRadius: 2,
                          borderColor: 'divider',
                          minWidth: 0,
                        }}
                      >
                        <TextField
                          select
                          label={'Komponen ' + (i + 1)}
                          value={current?.code ?? ''}
                          onChange={(e) => {
                            const selected = catalog.find((c) => c.code === e.target.value);
                            update(i, {
                              code: selected.code,
                              revision: selected.revision,
                              amount: '',
                            });
                          }}
                          error={!!line.code && !current}
                          helperText={
                            line.code && !current
                              ? line.code +
                                ' tidak tersedia pada tanggal ini atau versinya berubah. Pilih ulang.'
                              : current &&
                                [methods[current.method], current.eligibility, current.source]
                                  .filter(Boolean)
                                  .join(' · ')
                          }
                        >
                          {catalog.map((c) => (
                            <MenuItem
                              key={c.code}
                              value={c.code}
                              disabled={
                                !available(c, from) ||
                                lines.some((x, n) => n !== i && x.code === c.code)
                              }
                              sx={{ whiteSpace: 'normal' }}
                            >
                              {c.name} · {c.code}
                              {!available(c, from) ? ' (mulai ' + c.effective + ')' : ''}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          label="Nominal per bulan (Rp)"
                          value={line.amount}
                          onChange={(e) => update(i, { amount: e.target.value })}
                          slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 15 } }}
                          helperText={
                            current && current.method !== 'amount'
                              ? 'Masukkan nominal akhir dari perhitungan sesuai dokumen.'
                              : 'Tanpa pemisah ribuan.'
                          }
                        />
                        <Button
                          size="small"
                          color="error"
                          sx={{ alignSelf: 'flex-end' }}
                          onClick={() => setLines(lines.filter((x, n) => n !== i))}
                        >
                          Hapus baris
                        </Button>
                      </Stack>
                    );
                  })}
                  <Button
                    variant="outlined"
                    disabled={lines.length >= catalog.length}
                    onClick={() => setLines([...lines, emptyLine()])}
                  >
                    Tambah komponen
                  </Button>
                </>
              )}
              <TextField
                label="Dasar penetapan"
                required
                multiline
                minRows={2}
                value={basis}
                onChange={(e) => setBasis(e.target.value)}
                helperText="Cantumkan SK, dokumen atau rujukan perhitungan."
                slotProps={{ htmlInput: { maxLength: 500 } }}
              />
            </>
          ) : (
            <>
              <Typography variant="body2">
                Berlaku {record.from}
                {record.to ? ' sampai ' + record.to : ''}
              </Typography>
              {record.items.map((x) => (
                <Box key={x.code}>
                  <Typography variant="subtitle2">
                    {x.name} · {money(x.amount)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {x.code} · v{x.revision} · {methods[x.method]}
                  </Typography>
                </Box>
              ))}
              {!record.items.length && <Typography>Tanpa tunjangan tetap</Typography>}
              <Typography variant="body2">Dasar penetapan · {record.basis}</Typography>
              {record.rejection && (
                <Alert severity="warning">Alasan pengembalian · {record.rejection}</Alert>
              )}
              <PayrollApprovalNotice {...{ record, confirm, reason, setReason, busy }} />
              {confirm === 'return' && (
                <TextField
                  label="Alasan pengembalian"
                  multiline
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  slotProps={{ htmlInput: { maxLength: 500 } }}
                />
              )}
              {confirm === 'approve' && (
                <Alert severity="info">
                  Persetujuan menetapkan total ini di HRIS mulai {record.from}. Riwayat lama tetap
                  tersimpan.
                </Alert>
              )}
              {confirm === 'discard' && (
                <Alert severity="warning">Hapus draf tersimpan beserta perubahannya?</Alert>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <Box sx={{ px: 3, pt: 1.5 }}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Typography variant="subtitle2">Total per bulan</Typography>
          <Typography variant="h6">{money(edit && !confirm ? total : record?.total)}</Typography>
        </Row>
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <AllowanceActions
        {...{ busy, confirm, setConfirm, setError, close, act, edit, draft, record, reason }}
      />
    </Dialog>
  );
}

export default function FixedAllowances() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [branchId, setBranchId] = useState('');
  const [search, setSearch] = useState('');
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date())
  );
  const [tab, setTab] = useState('staff');
  const [dialog, setDialog] = useState(null);
  async function load() {
    setLoading(true);
    setMessage(null);
    try {
      setData(await hrisRpc('hris_fixed_workspace'));
    } catch (e) {
      setData(null);
      setMessage({
        severity: 'error',
        text:
          e.cause?.code === 'PGRST202'
            ? 'Tunjangan Tetap belum tersedia. Periksa pemasangan migrasi 40 setelah 39.'
            : e.message,
      });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  if (loading) return <LoadingScreen />;
  const branches = new Map(data?.branches.map((b) => [b.id, b]));
  const match = (id, name) =>
    (!branchId || id === branchId) && name.toLowerCase().includes(search.trim().toLowerCase());
  const records = data?.records.filter((r) => match(r.branch, r.name)) ?? [];
  const pending = records.filter((r) => r.status === 'proposed');
  const view = (r) =>
    setDialog({ record: r, person: { id: r.employee }, branch: branches.get(r.branch) });
  const table =
    tab === 'staff' ? (
      <DataTable
        alignFrom={2}
        headers={['Pegawai', 'Cabang', 'Disetujui / bulan', 'Pengajuan', 'Tindakan']}
        empty="Tidak ada pegawai yang cocok."
        rows={
          data?.employees
            .filter((p) => match(p.branch, p.name))
            .map((person) => {
              const branch = branches.get(person.branch);
              const history = data.records.filter(
                (r) => r.employee === person.id && r.branch === person.branch
              );
              const active = validDate(date) ? allowanceAt(history, date) : null;
              const open = history.find((r) => r.status === 'draft' || r.status === 'proposed');
              const latest = history.find(
                (r) => r.status === 'approved' || r.status === 'rejected'
              );
              const working = open ?? (latest?.status === 'rejected' ? latest : null);
              const source = working ?? latest;
              return [
                person.name,
                branch.name,
                active ? (
                  <Button size="small" onClick={() => view(active)}>
                    {money(active.total)}
                  </Button>
                ) : (
                  'Belum ditetapkan'
                ),
                working ? (
                  <Button
                    size="small"
                    color={working.status === 'rejected' ? 'warning' : 'primary'}
                    onClick={() => view(working)}
                  >
                    {statuses[working.status]}
                  </Button>
                ) : latest && latest.from > date ? (
                  'Mulai ' + latest.from
                ) : (
                  '—'
                ),
                branch.draft && open?.status !== 'proposed' ? (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => setDialog({ person, branch, record: source, edit: true, date })}
                  >
                    {working ? 'Lanjutkan' : latest ? 'Revisi' : 'Buat usulan'}
                  </Button>
                ) : open || active ? (
                  <Button size="small" onClick={() => view(open ?? active)}>
                    {open?.canApproveOwn || open?.personalGrantId
                      ? 'Tinjau usulan Anda'
                      : 'Rincian'}
                  </Button>
                ) : (
                  '—'
                ),
              ];
            }) ?? []
        }
      />
    ) : (
      <DataTable
        alignFrom={2}
        headers={['Pegawai', 'Cabang', 'Mulai', 'Total bulanan', 'Status', 'Tindakan']}
        empty={tab === 'queue' ? 'Tidak ada usulan menunggu keputusan.' : 'Riwayat belum tersedia.'}
        rows={(tab === 'queue' ? pending : records).map((r) => [
          r.name,
          branches.get(r.branch).name,
          r.from,
          money(r.total),
          <Chip size="small" label={statuses[r.status]} />,
          <Button size="small" onClick={() => view(r)}>
            {r.canApproveOwn || r.personalGrantId
              ? 'Tinjau usulan Anda'
              : r.canDecide
                ? 'Tinjau'
                : 'Rincian'}
          </Button>,
        ])}
      />
    );
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography component="h1" variant="h4">
              Tunjangan Tetap
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Total yang disetujui mengikuti tanggal berlaku dan otomatis masuk ke formulir Gaji
              Pokok.
            </Typography>
          </Box>
          <Button variant="outlined" onClick={load}>
            Muat ulang
          </Button>
        </Row>
        {message && <Alert severity={message.severity}>{message.text}</Alert>}
        {data && (
          <>
            <Row>
              <TextField
                size="small"
                select
                label="Cabang"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="">Semua cabang</MenuItem>
                {data.branches.map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="Cari pegawai"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {tab === 'staff' && (
                <TextField
                  size="small"
                  type="date"
                  label="Tanggal acuan"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  error={!validDate(date)}
                />
              )}
            </Row>
            <Panel title="Penetapan per pegawai">
              <Tabs
                value={tab}
                onChange={(_, value) => setTab(value)}
                variant="scrollable"
                sx={{ mb: 2 }}
              >
                <Tab value="staff" label="Pegawai" />
                <Tab value="queue" label={'Menunggu Direktur (' + pending.length + ')'} />
                <Tab value="history" label="Riwayat" />
              </Tabs>
              {table}
            </Panel>
          </>
        )}
      </Stack>
      {dialog && (
        <FixedDialog
          dialog={dialog}
          data={data}
          onClose={() => setDialog(null)}
          onSaved={(result, text) => {
            setData(result);
            setMessage({ severity: 'success', text });
            setDialog(null);
          }}
        />
      )}
    </DashboardContent>
  );
}
