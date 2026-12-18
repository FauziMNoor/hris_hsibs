import { useState, useEffect } from 'react';

import {
  Box,
  Tab,
  Chip,
  Tabs,
  Alert,
  Stack,
  Button,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { awardNames } from 'src/lib/hris/bonuses';
import { validDate } from 'src/lib/hris/calc/ssu';
import { statuses } from 'src/lib/hris/fixed-allowances';
import { units } from 'src/lib/hris/variable-allowances';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

import { BpjsGuide, BpjsSummary } from './bpjs';
import { TaxGuide, TaxSummary } from './tax-fields';
import { BonusGuide, AwardSummary } from './bonus-fields';
import { monthlyPayroll } from './monthly-payroll-config';
import { RefundGuide, RefundTable } from './refund-fields';
import { BenefitGuide, BenefitTable } from './benefit-fields';
import { PayrollPreviewDialog } from './payroll-preview-dialog';
import { Row, fmt, Panel, money, DataTable } from './ssu-shared';
import { OvertimeTable, OvertimeGuide } from './overtime-fields';
import { DeductionGuide, DeductionTable } from './deduction-fields';
import { VariableAllowanceDialog } from './variable-allowance-dialog';
import { AdjustmentGuide, AdjustmentTable } from './adjustment-fields';

const statusNames = { ...statuses, replaced: 'Digantikan' };
const monthNow = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);
const labelMonth = (month) =>
  new Date(month + 'T00:00:00').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

function StaffTable({ people, branches, records, open, view, scheme, profile }) {
  const grouped = new Map();
  for (const r of records) {
    const key = r.employee + ':' + r.branch;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  return (
    <DataTable
      alignFrom={2}
      headers={[
        'Pegawai',
        'Cabang',
        ...(scheme
          ? ['Potongan pegawai', 'Biaya lembaga', 'Total iuran']
          : profile
            ? ['PTKP tahun lalu', 'PTKP disetujui']
            : ['Bulan lalu', 'Disetujui']),
        ...(!scheme ? ['Selisih'] : []),
        'Usulan',
        'Tindakan',
      ]}
      empty="Tidak ada pegawai yang cocok."
      rows={people.map((person) => {
        const branch = branches.get(person.branch);
        const history = grouped.get(person.id + ':' + person.branch) ?? [];
        const active = history.find((r) => r.status === 'approved');
        const latest = history[0];
        const working =
          latest && ['draft', 'proposed', 'rejected'].includes(latest.status) ? latest : null;
        const delta =
          active && !active.stale && !person.previousStale && person.previous != null
            ? Math.round((active.total - person.previous) * 100) / 100
            : null;
        return [
          person.name,
          branch.name,
          ...(scheme
            ? [
                money(active?.stale ? null : active?.items.employee),
                money(active?.stale ? null : active?.items.employer),
              ]
            : [person.previousStale ? 'Perlu tinjauan' : money(person.previous)]),
          active ? (
            <Button size="small" onClick={() => view(active)}>
              {active.stale ? 'Perlu tinjauan' : money(active.total)}
            </Button>
          ) : (
            'Belum ditetapkan'
          ),
          ...(scheme ? [] : [delta == null ? '—' : (delta > 0 ? '+' : '') + money(delta)]),
          working ? (
            <Button
              size="small"
              color={working.status === 'rejected' ? 'warning' : 'primary'}
              onClick={() => view(working)}
            >
              {statusNames[working.status]}
            </Button>
          ) : (
            '—'
          ),
          branch.draft && working?.status !== 'proposed' ? (
            <Button
              size="small"
              variant="outlined"
              onClick={() =>
                open({ person, branch, record: working ?? active, active, edit: true })
              }
            >
              {working ? 'Lanjutkan' : active ? 'Koreksi' : 'Buat usulan'}
            </Button>
          ) : working || active ? (
            <Button size="small" onClick={() => view(working ?? active)}>
              {working?.canApproveOwn || working?.personalGrantId
                ? 'Tinjau usulan Anda'
                : working?.canDecide
                  ? 'Tinjau'
                  : 'Rincian'}
            </Button>
          ) : (
            '—'
          ),
        ];
      })}
    />
  );
}

function AssignmentTable({ approved, branches, view, bonus }) {
  const [search, setSearch] = useState('');
  const rows = approved
    .flatMap((record) => record.items.map((item) => ({ item, record })))
    .filter(({ item }) =>
      [item.event, item.name, item.code, item.task, item.evidence, awardNames[item.award]]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .sort(
      (a, b) => a.item.date.localeCompare(b.item.date) || a.item.event.localeCompare(b.item.event)
    );
  return (
    <Stack spacing={2}>
      <Row sx={{ justifyContent: 'space-between' }}>
        <TextField
          size="small"
          label={bonus ? 'Cari program, bukti, atau kode' : 'Cari kegiatan, tugas, atau kode'}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Typography variant="subtitle2">
          {rows.length} {bonus ? 'rincian' : 'penugasan'} ·{' '}
          {money(
            rows.length
              ? rows.reduce((sum, { item }) => sum + Math.round(item.amount * 100), 0) / 100
              : null
          )}
        </Typography>
      </Row>
      {bonus && <AwardSummary rows={rows} />}
      <DataTable
        headers={
          bonus
            ? ['Tanggal', 'Referensi', 'Pegawai', 'Program dan periode', 'Hitungan', 'Jumlah']
            : ['Tanggal', 'Referensi', 'Pegawai', 'Tugas', 'Hitungan', 'Honor']
        }
        alignFrom={4}
        empty={
          bonus
            ? 'Belum ada insentif atau bonus disetujui yang cocok.'
            : 'Belum ada penugasan disetujui yang cocok.'
        }
        rows={rows.map(({ record, item }) => [
          item.date,
          item.event,
          <Box>
            {record.name}
            <Typography variant="body2" color="text.secondary">
              {branches.get(record.branch).name}
            </Typography>
          </Box>,
          <Box
            sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere', minWidth: 180, maxWidth: 360 }}
          >
            {bonus && (
              <Typography variant="caption">
                {awardNames[item.award]} · {item.periodFrom} – {item.periodTo}
              </Typography>
            )}
            <Typography variant="subtitle2">{item.name}</Typography>
            <Typography variant="body2">{item.task}</Typography>
          </Box>,
          units[item.method]
            ? fmt(item.qty) + ' ' + units[item.method] + ' × ' + money(item.rate)
            : item.method === 'basePercent'
              ? fmt(item.rate) + '% × ' + money(item.base)
              : money(item.rate),
          <Button size="small" onClick={() => view(record)}>
            {money(item.amount)}
          </Button>,
        ])}
      />
    </Stack>
  );
}

export default function MonthlyPayroll({
  benefit = false,
  refund = false,
  deduction = false,
  tax,
  scheme,
  honor = false,
  overtime = false,
  bonus = false,
  adjustment = false,
}) {
  const kind = adjustment
    ? 'adjustment'
    : bonus
      ? 'bonus'
      : overtime
        ? 'overtime'
        : honor
          ? 'honor'
          : 'variable';
  const profile = tax === 'tax_profile';
  const config =
    monthlyPayroll[
      benefit ? 'benefit' : refund ? 'refund' : deduction ? 'deduction' : (tax ?? scheme ?? kind)
    ];
  const PlanDialog =
    scheme || tax || benefit || refund || deduction
      ? PayrollPreviewDialog
      : VariableAllowanceDialog;
  const [month, setMonth] = useState(monthNow);
  const [query, setQuery] = useState('');
  const [branchId, setBranchId] = useState('');
  const [tab, setTab] = useState('staff');
  const [data, setData] = useState(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [dialog, setDialog] = useState(null);
  const period = profile ? month.slice(0, 4) + '-01-01' : month + '-01';
  useEffect(() => {
    let active = true;
    setNotice(null);
    setData(null);
    if (!validDate(period)) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    hrisRpc(config.workspace, {
      p_month: period,
      ...(scheme || tax ? { p_scheme: tax ?? scheme } : {}),
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active)
          setNotice({
            severity: 'error',
            text: e.cause?.code === 'PGRST202' ? config.missing : e.message,
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, reload, config, scheme, tax]);
  if (loading) return <LoadingScreen />;
  const match = (r) =>
    (!branchId || branchId === r.branch) &&
    r.name.toLowerCase().includes(query.toLowerCase().trim());
  const branches = new Map(data?.branches.map((b) => [b.id, b]));
  const people = data?.employees.filter(match) ?? [];
  const records = data?.records.filter(match) ?? [];
  const pending = records.filter((r) => r.status === 'proposed');
  const approved = records.filter((r) => r.status === 'approved' && !r.stale);
  const stale = records.filter((r) => r.status === 'approved' && r.stale);
  const subtotal = approved.length
    ? approved.reduce((total, r) => total + Math.round(r.total * 100), 0) / 100
    : null;
  const view = (record) =>
    setDialog({
      record,
      branch: branches.get(record.branch),
      person: { id: record.employee, name: record.name },
    });
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h4" component="h1">
              {config.title}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {config.description}
            </Typography>
          </Box>
          <Button variant="outlined" onClick={() => setReload(reload + 1)}>
            Muat ulang
          </Button>
        </Row>
        <Row>
          <TextField
            size="small"
            type={profile ? 'number' : 'month'}
            label={
              benefit
                ? 'Bulan manfaat'
                : refund
                  ? 'Bulan penggantian'
                  : deduction
                    ? 'Bulan potongan'
                    : profile
                      ? 'Tahun pajak'
                      : tax
                        ? 'Masa pajak'
                        : scheme
                          ? 'Bulan iuran'
                          : adjustment
                            ? 'Bulan rencana'
                            : 'Bulan hak'
            }
            value={profile ? month.slice(0, 4) : month}
            onChange={(e) => setMonth(e.target.value)}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: profile
                ? { min: 2024, max: 2100 }
                : { min: tax ? '2024-01' : '1950-01', max: '2100-12' },
            }}
            error={!validDate(period)}
            helperText={!validDate(period) ? 'Pilih bulan yang valid.' : ''}
          />
          {data && (
            <>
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
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </>
          )}
        </Row>
        {benefit && <BenefitGuide />}
        {refund && <RefundGuide />}
        {deduction && <DeductionGuide />}
        {tax && <TaxGuide profile={profile} />}
        {scheme && <BpjsGuide scheme={scheme} />}
        {adjustment && <AdjustmentGuide />}
        {stale.length > 0 && (
          <Alert severity="warning">
            {stale.length} keputusan perlu ditinjau karena sumber berubah. Subtotal dan rekap belum
            mencakup keputusan tersebut.
          </Alert>
        )}
        {bonus && <BonusGuide />}
        {overtime && <OvertimeGuide />}
        {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}
        {data && data.month === period && (
          <Panel
            title={profile ? 'Tahun ' + period.slice(0, 4) : labelMonth(period)}
            subtitle={
              profile
                ? 'Nilai PTKP per tahun'
                : tax
                  ? 'Nilai negatif menunjukkan rencana pengembalian.'
                  : 'Subtotal hanya mencakup keputusan yang disetujui sesuai filter.'
            }
            action={
              tax ? (
                <TaxSummary profile={profile} approved={approved} />
              ) : scheme ? (
                <BpjsSummary approved={approved} />
              ) : (
                <Typography variant="h6">{money(subtotal)}</Typography>
              )
            }
          >
            <Tabs variant="scrollable" value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
              <Tab value="staff" label="Pegawai" />
              <Tab value="queue" label={'Menunggu Direktur (' + pending.length + ')'} />
              {(honor || bonus || adjustment) && (
                <Tab
                  value="assignments"
                  label={bonus || adjustment ? 'Rekap disetujui' : 'Penugasan disetujui'}
                />
              )}
              {benefit && <Tab value="benefits" label="Rekap manfaat" />}
              {refund && <Tab value="receipts" label="Rekap bukti" />}
              {deduction && <Tab value="balances" label="Saldo dan jadwal" />}
              {overtime && <Tab value="days" label="Rincian lembur disetujui" />}
              <Tab value="history" label="Riwayat" />
            </Tabs>
            {benefit && tab === 'benefits' ? (
              <BenefitTable {...{ approved, branches, view }} />
            ) : refund && tab === 'receipts' ? (
              <RefundTable {...{ approved, branches, view }} />
            ) : deduction && tab === 'balances' ? (
              <DeductionTable {...{ approved, branches, view }} />
            ) : adjustment && tab === 'assignments' ? (
              <AdjustmentTable approved={approved} branches={branches} view={view} />
            ) : overtime && tab === 'days' ? (
              <OvertimeTable approved={approved} branches={branches} view={view} />
            ) : (honor || bonus) && tab === 'assignments' ? (
              <AssignmentTable bonus={bonus} approved={approved} branches={branches} view={view} />
            ) : tab === 'staff' ? (
              <StaffTable
                profile={profile}
                scheme={scheme}
                people={people}
                branches={branches}
                records={data.records}
                open={setDialog}
                view={view}
              />
            ) : (
              <DataTable
                alignFrom={2}
                headers={[
                  'Pegawai',
                  'Cabang',
                  ...(scheme
                    ? ['Potongan pegawai', 'Biaya lembaga']
                    : [profile ? 'PTKP' : 'Total']),
                  'Status',
                  'Tindakan',
                ]}
                empty={
                  tab === 'queue'
                    ? 'Tidak ada pengajuan menunggu keputusan.'
                    : 'Belum ada riwayat untuk bulan ini.'
                }
                rows={(tab === 'queue' ? pending : records).map((r) => [
                  r.name,
                  branches.get(r.branch).name,
                  ...(scheme
                    ? [money(r.items.employee), money(r.items.employer)]
                    : [money(r.total)]),
                  <Chip
                    size="small"
                    label={statusNames[r.status] + (r.stale ? ' · Sumber berubah' : '')}
                  />,
                  <Button size="small" onClick={() => view(r)}>
                    {r.canApproveOwn || r.personalGrantId
                      ? 'Tinjau usulan Anda'
                      : r.canDecide
                        ? 'Tinjau'
                        : 'Rincian'}
                  </Button>,
                ])}
              />
            )}
          </Panel>
        )}
      </Stack>
      {dialog && (
        <PlanDialog
          benefit={benefit}
          refund={refund}
          deduction={deduction}
          scheme={scheme}
          tax={tax}
          kind={kind}
          config={config}
          data={data}
          dialog={dialog}
          onClose={() => setDialog(null)}
          onSaved={(result, text) => {
            setDialog(null);
            setData(result);
            setNotice({ severity: 'success', text });
          }}
        />
      )}
    </DashboardContent>
  );
}
