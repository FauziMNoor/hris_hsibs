import { useSearchParams } from 'react-router';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Tabs from '@mui/material/Tabs';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import TableContainer from '@mui/material/TableContainer';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { EXAMPLE_MANPOWER_POLICY } from 'src/lib/hris/calc/policy-examples';
import {
  MONTH_LABELS,
  buildRowsCsv,
  monthlySeries,
  summarizeRows,
  computeRoleRow,
  EXAMPLE_STAFFING_ROLES,
  EXAMPLE_STUDENT_COUNTS,
} from 'src/lib/hris/staffing-scenario';

import { Iconify } from 'src/components/iconify';

import StaffingFilterDialog from './staffing-filter-dialog';
import CandidateUpdateDialog from './candidate-update-dialog';
import RequirementPlanDialog from './requirement-plan-dialog';
import StaffingAllocationForm from './staffing-allocation-form';
import StaffingWorkloadFields from './staffing-workload-fields';
import CandidateDialog, { CANDIDATE_STAGES } from './candidate-dialog';

// ----------------------------------------------------------------------
// Perencanaan & Pemetaan Pegawai — mengikuti template referensi
// (pemetaan-pegawai-hsibS.html + Spesifikasi §3 dan §5).
// Semua kebutuhan dihitung mesin (rasio / beban kerja / posisi struktural);
// populasi santri dan pegawai aktif dimuat read-only dari HIBRO.
// ----------------------------------------------------------------------

const TABS = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'kebutuhan', label: 'Kebutuhan' },
  { id: 'usulan', label: 'Usulan' },
  { id: 'kandidat', label: 'Kandidat' },
];

const PLAN_LABELS = {
  draft: 'Draf',
  submitted: 'Diajukan',
  reviewed: 'Ditinjau',
  approved: 'Disetujui',
  returned: 'Dikembalikan',
};
const PLAN_COLORS = {
  draft: 'default',
  submitted: 'info',
  reviewed: 'info',
  approved: 'success',
  returned: 'warning',
};
const STATUS_COLORS = { gap: 'error', covered: 'info', ok: 'success', incomplete: 'warning' };
const ALL_DIVISIONS = 'Semua bidang';

const divisiOptions = (roles) => [
  ALL_DIVISIONS,
  ...Array.from(new Set(roles.map((role) => role.division))),
];
const stageLabel = (value) =>
  CANDIDATE_STAGES.find((stage) => stage.value === value)?.label ?? value;

function KpiCard({ title, value, unit, delta, deltaColor }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{ display: 'block', lineHeight: 1.4 }}
      >
        {title}
      </Typography>
      <Typography variant="h6" component="p" sx={{ mt: 0.5, mb: 0.25 }}>
        {value ?? '—'}
        {unit ? (
          <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 0.75 }}>
            {unit}
          </Typography>
        ) : null}
      </Typography>
      <Typography
        variant="caption"
        color={deltaColor ?? 'text.secondary'}
        sx={{ display: 'block' }}
      >
        {delta}
      </Typography>
    </Box>
  );
}

function StaffingPanel({ id, active, children }) {
  return (
    <Box
      role="tabpanel"
      id={`staffing-panel-${id}`}
      aria-labelledby={`staffing-tab-${id}`}
      hidden={!active}
    >
      {active && <CardContent sx={{ p: { xs: 2, sm: 3 } }}>{children}</CardContent>}
    </Box>
  );
}

function SectionHeading({ title, children }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      justifyContent="space-between"
      spacing={1.5}
      sx={{ mb: 2 }}
    >
      <Typography variant="h6" component="h2">
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

function MonthlyChart({ series, selectedMonth }) {
  const max = Math.max(1, ...series.need, ...series.available);
  const barHeight = (value) => `${(value / max) * 100}%`;

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: { xs: 0.5, sm: 1 },
          height: 210,
          px: 1,
          pb: 3,
          position: 'relative',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {series.labels.map((label, index) => {
          const isSel = index + 1 === selectedMonth;
          return (
            <Box
              key={label}
              title={`${label}: butuh ${series.need[index] ?? 'belum lengkap'}, tersedia ${series.available[index] ?? 'belum lengkap'}`}
              sx={{
                flex: 1,
                minWidth: 0,
                height: 1,
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: 0.5,
                position: 'relative',
                px: 0.5,
                borderRadius: 1,
                bgcolor: isSel ? 'action.hover' : 'transparent',
              }}
            >
              <Box
                sx={{
                  width: { xs: 8, sm: 16 },
                  borderRadius: '4px 4px 0 0',
                  bgcolor: '#d8e2e8',
                  height: barHeight(series.need[index]),
                }}
              />
              <Box
                sx={{
                  width: { xs: 8, sm: 16 },
                  borderRadius: '4px 4px 0 0',
                  bgcolor: '#12877d',
                  height: barHeight(series.available[index]),
                }}
              />
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  whiteSpace: 'nowrap',
                }}
              >
                {label}
              </Typography>
            </Box>
          );
        })}
      </Box>
      <Stack
        direction="row"
        spacing={2}
        useFlexGap
        flexWrap="wrap"
        alignItems="center"
        sx={{ mt: 4.5 }}
      >
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Box sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: '#d8e2e8' }} />
          <Typography variant="caption" color="text.secondary">
            Kebutuhan
          </Typography>
        </Stack>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Box sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: '#12877d' }} />
          <Typography variant="caption" color="text.secondary">
            Tersedia
          </Typography>
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
          Skala maksimum {max} orang
        </Typography>
      </Stack>
    </Box>
  );
}

function StatusChip({ row }) {
  const color = STATUS_COLORS[row.status] ?? 'default';
  return (
    <Chip
      size="small"
      color={color}
      label={row.statusLabel}
      title={row.reasons?.[0]?.message ?? row.statusLabel}
      variant={row.status === 'ok' ? 'outlined' : 'filled'}
    />
  );
}

export default function StaffingMap() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = TABS.find(({ id }) => id === requestedTab)?.id ?? 'ringkasan';
  const yearOnly = tab === 'usulan' || tab === 'kandidat';
  const yearParam = searchParams.get('tahun') ?? '';
  const requestedMonth = Number(searchParams.get('bulan'));
  const year = /^\d{4}$/.test(yearParam) && Number(yearParam) >= 1900 ? Number(yearParam) : 2027;
  const monthValue = MONTH_LABELS[requestedMonth - 1] ? requestedMonth : 7;
  const [scopeFilter, setScopeFilter] = useState({
    campus: 'Semua cabang',
    division: ALL_DIVISIONS,
    job: '',
    search: '',
  });
  const filter = { ...scopeFilter, year: String(year), month: String(monthValue) };
  const [filterOpen, setFilterOpen] = useState(false);
  const [roles, setRoles] = useState(EXAMPLE_STAFFING_ROLES);
  const [studentCounts, setStudentCounts] = useState(EXAMPLE_STUDENT_COUNTS);
  const [branches, setBranches] = useState([]);
  const [hibro, setHibro] = useState({
    loading: false,
    error: '',
    loaded: false,
    employees: [],
  });
  const [tahunAjaran, setTahunAjaran] = useState([]);
  const [allPlans, setPlans] = useState([]);
  const [allCandidates, setCandidates] = useState([]);
  const [detailKey, setDetailKey] = useState(null);
  const [roleDraft, setRoleDraft] = useState(null);
  const [allocationOpen, setAllocationOpen] = useState(false);
  const [planDialog, setPlanDialog] = useState(null);
  const [candidateDialog, setCandidateDialog] = useState({ open: false, roleKey: null });
  const [candidateEdit, setCandidateEdit] = useState(null);
  const [returnDialog, setReturnDialog] = useState({ open: false, planId: null, reason: '' });
  const [writing, setWriting] = useState(false);
  const writeLock = useRef(false);
  const hibroRequested = useRef(null);
  const loadRequest = useRef(0);

  const [nowYear, nowMonth] = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  })
    .format(new Date())
    .split('-')
    .map(Number);
  const plans = useMemo(() => allPlans.filter((plan) => plan.year === year), [allPlans, year]);
  const candidates = useMemo(
    () => allCandidates.filter((candidate) => candidate.year === year),
    [allCandidates, year]
  );

  // ------------------------------------------------------------------
  // Muat data HIBRO (read-only): cabang, santri aktif, pegawai aktif.
  // ------------------------------------------------------------------
  const loadHibro = useCallback(
    async (requestedYear) => {
      hibroRequested.current = requestedYear;
      const request = ++loadRequest.current;
      setHibro((prev) => ({ ...prev, loading: true, error: '' }));
      try {
        const data = await hrisRpc('hris_staffing_workspace', { p_year: requestedYear });
        if (request !== loadRequest.current) return;
        if (!data.branches.length) throw new Error('Akun ini belum memiliki mandat manpower.');
        const branchList = data.branches.map((branch) => ({ ...branch, name: branch.cabang }));
        const branchById = new Map(branchList.map((branch) => [branch.id, branch]));
        setScopeFilter((previous) => ({
          ...previous,
          campus: branchList.some((branch) => branch.name === previous.campus)
            ? previous.campus
            : 'Semua cabang',
          division: [...data.divisions, 'Belum dipetakan'].includes(previous.division)
            ? previous.division
            : ALL_DIVISIONS,
          job: data.jobs.some((job) => job.name === previous.job) ? previous.job : '',
        }));
        setBranches(branchList);
        setTahunAjaran(data.tahunAjaran ?? []);
        setStudentCounts({});
        setRoles((previous) =>
          data.jobs.map((job) => {
            const key = `${job.branchId}:${job.id}`;
            const branch = branchById.get(job.branchId);
            const approved = data.plans.findLast(
              (plan) => plan.roleKey === key && plan.status === 'approved'
            );
            return {
              ...approved?.parameters,
              method: approved?.method,
              ...previous.find((role) => role.key === key && role.year === requestedYear),
              year: requestedYear,
              key,
              branchId: job.branchId,
              jobId: job.id,
              campus: branch.name,
              division:
                previous.find((role) => role.key === key && role.year === requestedYear)
                  ?.division ??
                approved?.division ??
                'Belum dipetakan',
              role: job.name,
              canManage: branch.can_manage,
              canReview: branch.can_review,
              canApprove: branch.can_approve,
            };
          })
        );
        setPlans(data.plans);
        setCandidates(data.candidates.map((candidate) => ({ ...candidate, year: requestedYear })));
        setHibro({
          loading: false,
          loaded: true,
          year: requestedYear,
          error: '',
          employees: data.employees,
          students: data.students,
          allocations: data.allocations,
          divisions: data.divisions,
        });
      } catch (error) {
        if (request !== loadRequest.current) return;
        const message = `Gagal memuat data HIBRO: ${error?.message ?? 'kesalahan tidak diketahui'}`;
        if (hibro.loaded && hibro.year === requestedYear) {
          setHibro((previous) => ({
            ...previous,
            loading: false,
            error: `${message}. Data terakhir masih ditampilkan.`,
          }));
          return;
        }
        if (hibro.loaded) {
          setRoles(EXAMPLE_STAFFING_ROLES);
          setBranches([]);
          setTahunAjaran([]);
          setStudentCounts(EXAMPLE_STUDENT_COUNTS);
          setPlans([]);
          setCandidates([]);
          setDetailKey(null);
          setRoleDraft(null);
          setAllocationOpen(false);
          setCandidateEdit(null);
          setPlanDialog(null);
          setCandidateDialog({ open: false, roleKey: null });
          setReturnDialog({ open: false, planId: null, reason: '' });
          setScopeFilter((previous) => ({
            ...previous,
            campus: 'Semua cabang',
            division: ALL_DIVISIONS,
            job: '',
          }));
        }
        setHibro((prev) => ({
          ...prev,
          loading: false,
          loaded: false,
          employees: [],
          students: [],
          allocations: [],
          error: message,
        }));
      }
    },
    [hibro.loaded, hibro.year]
  );

  useEffect(() => {
    if (
      hibroRequested.current !== year &&
      (searchParams.get('sumber') === 'hibro' || hibroRequested.current !== null)
    ) {
      loadHibro(year);
    }
  }, [searchParams, year, loadHibro]);

  const selectTab = (value) => {
    const next = new URLSearchParams(window.location.search);
    if (value === 'ringkasan') next.delete('tab');
    else next.set('tab', value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const requestHibro = () => {
    const next = new URLSearchParams(window.location.search);
    next.set('sumber', 'hibro');
    setSearchParams(next, { replace: true, preventScrollReset: true });
    loadHibro(year);
  };

  const applyFilter = (draft) => {
    setFilterOpen(false);
    const { year: nextYear, month: nextMonth, ...scope } = draft;
    setScopeFilter(scope);
    const next = new URLSearchParams(window.location.search);
    next.set('tahun', nextYear);
    next.set('bulan', nextMonth);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  // ------------------------------------------------------------------
  // Perakit baris (mesin) + filter
  // ------------------------------------------------------------------
  const context = useMemo(
    () => ({
      studentCounts,
      studentSnapshot: year === nowYear ? { month: nowMonth, rows: hibro.students } : null,
      policy: hibro.loaded ? {} : EXAMPLE_MANPOWER_POLICY,
      hibro: {
        loaded: hibro.loaded,
        allocations: hibro.allocations ?? [],
      },
      plans,
      candidates,
    }),
    [studentCounts, hibro, plans, candidates, year, nowYear, nowMonth]
  );

  const allRows = useMemo(
    () =>
      roles
        .filter((role) => !hibro.loaded || role.year === year)
        .map((role) => computeRoleRow(role, monthValue, context)),
    [roles, monthValue, context, year, hibro.loaded]
  );

  const searchLower = filter.search.trim().toLowerCase();
  const filteredRows = useMemo(
    () =>
      allRows.filter(
        (row) =>
          (filter.campus === 'Semua cabang' || row.campus === filter.campus) &&
          (filter.division === ALL_DIVISIONS || row.division === filter.division) &&
          (!filter.job || row.role === filter.job) &&
          (searchLower === '' || `${row.role} ${row.campus}`.toLowerCase().includes(searchLower))
      ),
    [allRows, filter.campus, filter.division, filter.job, searchLower]
  );

  const summary = useMemo(() => summarizeRows(filteredRows), [filteredRows]);
  const series = useMemo(() => monthlySeries(filteredRows), [filteredRows]);

  const campusOptions = useMemo(() => {
    const names =
      branches.length > 0
        ? branches.map((branch) => branch.name)
        : Array.from(new Set(roles.map((role) => role.campus)));
    return ['Semua cabang', ...names];
  }, [branches, roles]);
  const divisionOptions = [...new Set([...divisiOptions(roles), ...(hibro.divisions ?? [])])];

  const yearOptions = useMemo(() =>
    tahunAjaran.map((ta) => ({
      value: String(Number(ta.tahun_ajaran.slice(0, 4))),
      label: ta.tahun_ajaran,
      status: ta.status,
    })),
    [tahunAjaran]
  );

  // ------------------------------------------------------------------
  // Aksi state (sesi browser) — RPC resmi menyusul
  // ------------------------------------------------------------------
  const updateRole = (key, patch) =>
    setRoles((prev) => prev.map((role) => (role.key === key ? { ...role, ...patch } : role)));

  const runAction = async (action, id, data = {}) => {
    if (writeLock.current || hibro.loading) return false;
    writeLock.current = true;
    setWriting(true);
    try {
      await hrisRpc('hris_staffing_action', { p_action: action, p_id: id, p_data: data });
      await loadHibro(year);
      return true;
    } catch (error) {
      setHibro((prev) => ({ ...prev, error: error.message }));
      return false;
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };

  const submitPlan = async (payload, requestId) => {
    const role = roles.find((item) => item.key === payload.roleKey);
    if (!role || hibro.loading || writing || (hibro.loaded && role.year !== year)) return false;
    const id = payload.id ?? requestId;
    if (hibro.loaded) {
      return runAction(payload.id ? 'edit' : 'create', id, {
        ...payload,
        branchId: role.branchId,
        jobId: role.jobId,
        year,
      });
    }
    setPlans((prev) => [
      ...prev.filter((plan) => plan.id !== id),
      { status: 'draft', ...prev.find((plan) => plan.id === id), ...payload, id, year },
    ]);
    return true;
  };

  const setPlanStatus = async (id, status, reason) => {
    if (hibro.loaded) {
      return runAction(
        { submitted: 'submit', reviewed: 'review', approved: 'approve', returned: 'return' }[
          status
        ],
        id,
        { reason }
      );
    }
    setPlans((prev) =>
      prev.map((plan) =>
        plan.id === id ? { ...plan, status, reason: reason ?? plan.reason } : plan
      )
    );
    return true;
  };

  const removePlan = (id) => setPlans((prev) => prev.filter((plan) => plan.id !== id));

  const submitCandidate = async (payload, id) => {
    if (hibro.loaded) return runAction('candidate-create', payload.planId, { ...payload, id });
    setCandidates((prev) => [...prev, { ...payload, id, year }]);
    return true;
  };

  const removeCandidate = (id) =>
    setCandidates((prev) => prev.filter((candidate) => candidate.id !== id));

  const saveCandidateEdit = async (data) => {
    const { candidate, linking } = candidateEdit;
    if (hibro.loaded) {
      return runAction(linking ? 'candidate-link' : 'candidate-stage', candidate.id, data);
    }
    setCandidates((previous) =>
      previous.map((item) => (item.id === candidate.id ? { ...item, ...data } : item))
    );
    return true;
  };

  const downloadReport = () => {
    const csv = buildRowsCsv(filteredRows, {
      year: filter.year,
      monthLabel: MONTH_LABELS[monthValue - 1],
      campus: filter.campus,
      division: filter.division,
      job: filter.job,
      exportedAt: new Date().toISOString(),
      availableSource: hibro.loaded ? 'hibro' : 'contoh',
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `pemetaan-pegawai-${filter.year}-${String(monthValue).padStart(2, '0')}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const detailRow = detailKey ? allRows.find((row) => row.key === detailKey) : null;
  const detailRole = detailKey ? roles.find((role) => role.key === detailKey) : null;
  const updateRoleDraft = (patch) => setRoleDraft((previous) => ({ ...previous, ...patch }));
  const closeDetail = () => {
    if (roleDraft) setRoleDraft(null);
    else setDetailKey(null);
  };
  const employeesForRole = (role) =>
    hibro.employees.filter(
      (employee) => employee.branch_id === role?.branchId && employee.jabatan_id === role?.jobId
    );
  const manageableRows = allRows.filter(
    (row) => !hibro.loaded || roles.find((role) => role.key === row.key)?.canManage
  );
  const manageableKeys = new Set(manageableRows.map((row) => row.key));
  const filteredPlanRows = filteredRows.filter((row) => manageableKeys.has(row.key));
  const editingPlan = planDialog?.plan;
  let planRows = planDialog?.fromNeeds ? filteredPlanRows : manageableRows;
  if (editingPlan) {
    const role = roles.find((item) => item.key === editingPlan.roleKey);
    planRows =
      role && manageableKeys.has(role.key)
        ? [
            computeRoleRow(
              {
                ...editingPlan.parameters,
                year,
                key: role.key,
                campus: role.campus,
                division: editingPlan.division,
                role: role.role,
                method: editingPlan.method,
                branchId: role.branchId,
                jobId: role.jobId,
              },
              monthValue,
              context
            ),
          ]
        : [];
  }
  const roleCandidates = detailRow
    ? candidates.filter((candidate) => candidate.roleKey === detailRow.key)
    : [];
  const planLabel = (planId) => {
    const plan = plans.find((item) => item.id === planId);
    if (!plan) return '—';
    return `+${plan.tambahan} · efektif ${MONTH_LABELS[plan.effectiveMonth - 1] ?? '—'}`;
  };

  const parseEditableNumber = (value) =>
    value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
          spacing={2}
        >
          <Stack spacing={1} alignItems="flex-start" sx={{ minWidth: 0 }}>
            <Chip
              size="small"
              variant="outlined"
              color={hibro.loaded ? 'success' : 'info'}
              label={
                hibro.loading
                  ? 'Memuat HIBRO…'
                  : hibro.loaded
                    ? 'Data HIBRO'
                    : 'Simulasi · data contoh'
              }
            />
            <Typography variant="h4" component="h1">
              Man Power Planning
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
            <Button
              variant="outlined"
              onClick={requestHibro}
              loading={hibro.loading}
              disabled={writing}
              startIcon={<Iconify icon="solar:users-group-rounded-bold" />}
            >
              {hibro.loaded ? 'Muat ulang HIBRO' : 'Muat data HIBRO'}
            </Button>
            <Button
              variant="contained"
              onClick={() => setFilterOpen(true)}
              disabled={hibro.loading || writing}
              startIcon={<Iconify icon="solar:settings-bold" />}
            >
              {yearOnly ? 'Filter tahun' : 'Filter'}
            </Button>
          </Stack>
        </Stack>

        {hibro.error ? <Alert severity="warning">{hibro.error}</Alert> : null}

        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Chip
            size="small"
            color="primary"
            variant="outlined"
            label={yearOnly ? `Tahun ${year}` : `${MONTH_LABELS[monthValue - 1]} ${year}`}
          />
          {!yearOnly && (
            <>
              <Chip size="small" label={filter.campus} />
              {filter.division !== ALL_DIVISIONS && <Chip size="small" label={filter.division} />}
              {filter.job && <Chip size="small" label={filter.job} />}
              {filter.search.trim() && (
                <Chip size="small" label={`Cari: ${filter.search.trim()}`} sx={{ maxWidth: 220 }} />
              )}
            </>
          )}
        </Stack>

        <Card>
          <Tabs
            value={tab}
            onChange={(_, value) => selectTab(value)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            aria-label="Bagian perencanaan pegawai"
            sx={{ px: { xs: 1, sm: 3 } }}
          >
            {TABS.map(({ id, label }) => (
              <Tab
                key={id}
                value={id}
                label={label}
                id={`staffing-tab-${id}`}
                aria-controls={`staffing-panel-${id}`}
              />
            ))}
          </Tabs>
          <Divider />
          <StaffingPanel id="ringkasan" active={tab === 'ringkasan'}>
            <SectionHeading title="Ringkasan kebutuhan" />

            <Box
              sx={{
                display: 'grid',
                gap: { xs: 1.5, sm: 2.5 },
                p: { xs: 2, sm: 2.5 },
                borderRadius: 2,
                bgcolor: 'background.neutral',
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  sm: 'repeat(4, minmax(0, 1fr))',
                },
              }}
            >
              <KpiCard
                title="Kebutuhan pegawai"
                value={summary.need}
                unit="orang"
                delta={`${summary.count} peran`}
              />
              <KpiCard
                title="Pegawai tersedia"
                value={summary.available}
                unit="orang"
                delta={hibro.loaded ? 'Dari alokasi tercatat' : undefined}
              />
              <KpiCard
                title="Kekurangan"
                value={summary.gap}
                unit="orang"
                delta={
                  summary.incomplete
                    ? `${summary.incomplete} peran belum lengkap`
                    : `${summary.projectedGap} setelah proyeksi`
                }
                deltaColor={summary.gap > 0 ? 'error.main' : 'text.secondary'}
              />
              <KpiCard
                title="Santri dalam cakupan"
                value={summary.students}
                unit="santri"
                delta={
                  summary.ratioCombined ? `Rasio gabungan 1 : ${summary.ratioCombined}` : undefined
                }
              />
            </Box>

            <Box sx={{ mt: 3 }}>
              <SectionHeading title="Tren bulanan" />
              <MonthlyChart series={series} selectedMonth={monthValue} />
            </Box>
          </StaffingPanel>

          <StaffingPanel id="kebutuhan" active={tab === 'kebutuhan'}>
            <SectionHeading title="Kebutuhan per jabatan">
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                <Button
                  variant="outlined"
                  onClick={downloadReport}
                  disabled={hibro.loading}
                  startIcon={<Iconify icon="solar:download-bold" />}
                >
                  Unduh CSV
                </Button>
                <Button
                  variant="contained"
                  disabled={hibro.loading || writing || !filteredPlanRows.length}
                  onClick={() => setPlanDialog({ fromNeeds: true })}
                >
                  Buat usulan
                </Button>
              </Stack>
            </SectionHeading>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Jabatan</TableCell>
                    <TableCell align="right">Butuh</TableCell>
                    <TableCell align="right">Tersedia</TableCell>
                    <TableCell align="right">Selisih</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <Typography color="text.secondary" sx={{ py: 2 }}>
                          Tidak ada peran dalam cakupan filter.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRows.map((row) => (
                      <TableRow key={row.key} hover>
                        <TableCell component="th" scope="row" sx={{ minWidth: 130 }}>
                          <Button
                            size="small"
                            onClick={() => setDetailKey(row.key)}
                            aria-label={`Rincian ${row.role} · ${row.campus}`}
                            sx={{ p: 0, textAlign: 'left', overflowWrap: 'anywhere' }}
                          >
                            {row.role}
                          </Button>
                          <Typography display="block" variant="caption" color="text.secondary">
                            {row.campus} · {row.division}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {row.need === null ? (
                            <Tooltip title={row.reasons[0]?.message ?? 'Parameter belum lengkap'}>
                              <span>—</span>
                            </Tooltip>
                          ) : (
                            row.need
                          )}
                        </TableCell>
                        <TableCell align="right">{row.available ?? '—'}</TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            color: (row.gap ?? 0) > 0 ? 'error.main' : 'success.main',
                            fontWeight: 600,
                          }}
                        >
                          {row.gapsHours === null
                            ? (row.gap ?? '—')
                            : `${row.gapsHours.toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`}
                        </TableCell>
                        <TableCell>
                          <StatusChip row={row} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </StaffingPanel>

          <StaffingPanel id="usulan" active={tab === 'usulan'}>
            <SectionHeading title="Usulan kebutuhan">
              <Button
                variant="contained"
                disabled={hibro.loading || writing || !manageableRows.length}
                onClick={() => setPlanDialog({})}
                startIcon={<Iconify icon="solar:add-circle-bold" />}
              >
                Buat usulan
              </Button>
            </SectionHeading>
            {plans.length === 0 ? (
              <Typography color="text.secondary">Belum ada usulan.</Typography>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Usulan</TableCell>
                      <TableCell align="right">Tambahan</TableCell>
                      <TableCell>Jadwal</TableCell>
                      <TableCell>Bulan efektif</TableCell>
                      <TableCell>Penanggung jawab</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Alasan / catatan</TableCell>
                      <TableCell align="right">Tindakan</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {plans.map((plan) => {
                      const scope = roles.find((role) => role.key === plan.roleKey);
                      const own = !hibro.loaded || (scope?.canManage && plan.createdByMe);
                      return (
                        <TableRow key={plan.id}>
                          <TableCell>
                            <Typography
                              variant="subtitle2"
                              sx={{ minWidth: 0, wordBreak: 'break-word' }}
                            >
                              {plan.role}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {plan.campus}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">+{plan.tambahan}</TableCell>
                          <TableCell>
                            {MONTH_LABELS[plan.schedule.startMonth - 1]}–
                            {MONTH_LABELS[plan.schedule.endMonth - 1]}
                            {plan.schedule.interval > 1
                              ? ` · tiap ${plan.schedule.interval} bln`
                              : ''}
                          </TableCell>
                          <TableCell>
                            {MONTH_LABELS[plan.effectiveMonth - 1]} {filter.year}
                          </TableCell>
                          <TableCell>{plan.owner}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              color={PLAN_COLORS[plan.status]}
                              label={PLAN_LABELS[plan.status]}
                            />
                          </TableCell>
                          <TableCell sx={{ maxWidth: 220, minWidth: 0, wordBreak: 'break-word' }}>
                            {plan.status === 'returned' && plan.reason
                              ? plan.reason
                              : plan.note || '—'}
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={1} justifyContent="flex-end">
                              {own && ['draft', 'returned'].includes(plan.status) ? (
                                <>
                                  <Button
                                    size="small"
                                    disabled={
                                      hibro.loading || writing || !manageableKeys.has(plan.roleKey)
                                    }
                                    onClick={() => setPlanDialog({ roleKey: plan.roleKey, plan })}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="small"
                                    onClick={() => setPlanStatus(plan.id, 'submitted')}
                                  >
                                    Ajukan
                                  </Button>
                                </>
                              ) : null}
                              {plan.status === 'submitted' &&
                              (!hibro.loaded || (scope?.canReview && !plan.createdByMe)) ? (
                                <>
                                  <Button
                                    size="small"
                                    color="success"
                                    onClick={() => setPlanStatus(plan.id, 'reviewed')}
                                  >
                                    Tandai ditinjau
                                  </Button>
                                  <Button
                                    size="small"
                                    color="warning"
                                    onClick={() =>
                                      setReturnDialog({ open: true, planId: plan.id, reason: '' })
                                    }
                                  >
                                    Kembalikan
                                  </Button>
                                </>
                              ) : null}
                              {plan.status === 'reviewed' &&
                              (!hibro.loaded || (scope?.canApprove && !plan.createdByMe)) ? (
                                <Button
                                  size="small"
                                  color="success"
                                  onClick={() => setPlanStatus(plan.id, 'approved')}
                                >
                                  Setujui
                                </Button>
                              ) : null}
                              {!hibro.loaded && ['draft', 'returned'].includes(plan.status) && (
                                <Button
                                  size="small"
                                  color="error"
                                  onClick={() => {
                                    if (window.confirm('Hapus usulan ini?')) removePlan(plan.id);
                                  }}
                                >
                                  Hapus
                                </Button>
                              )}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </StaffingPanel>

          <StaffingPanel id="kandidat" active={tab === 'kandidat'}>
            <SectionHeading title="Kandidat rekrutmen">
              <Button
                variant="contained"
                disabled={hibro.loading || writing || !manageableRows.length}
                onClick={() => setCandidateDialog({ open: true, roleKey: null })}
                startIcon={<Iconify icon="solar:user-plus-bold" />}
              >
                Tambah kandidat
              </Button>
            </SectionHeading>
            {candidates.length === 0 ? (
              <Typography color="text.secondary">Belum ada kandidat.</Typography>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Nama</TableCell>
                      <TableCell>Peran</TableCell>
                      <TableCell>Tahap</TableCell>
                      <TableCell>Rencana terkait</TableCell>
                      <TableCell>Rencana mulai</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Tindakan</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {candidates.map((candidate) => {
                      const scope = roles.find((role) => role.key === candidate.roleKey);
                      const canEdit = !candidate.employeeId && (!hibro.loaded || scope?.canManage);
                      const canLink =
                        hibro.loaded &&
                        canEdit &&
                        candidate.stage === 'accepted' &&
                        plans.some(
                          (plan) => plan.id === candidate.planId && plan.status === 'approved'
                        );
                      return (
                        <TableRow key={candidate.id}>
                          <TableCell>{candidate.name}</TableCell>
                          <TableCell>
                            <Typography
                              variant="subtitle2"
                              sx={{ minWidth: 0, wordBreak: 'break-word' }}
                            >
                              {candidate.role}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {candidate.campus}
                            </Typography>
                          </TableCell>
                          <TableCell>{stageLabel(candidate.stage)}</TableCell>
                          <TableCell>{planLabel(candidate.planId)}</TableCell>
                          <TableCell>{MONTH_LABELS[candidate.startMonth - 1] ?? '—'}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              color={candidate.employeeId ? 'success' : 'default'}
                              label={candidate.employeeId ? 'Tertaut ke HIBRO' : 'Pipeline'}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={1} justifyContent="flex-end">
                              {canEdit && (
                                <Button
                                  size="small"
                                  disabled={writing || hibro.loading}
                                  onClick={() => setCandidateEdit({ candidate, linking: false })}
                                >
                                  Ubah
                                </Button>
                              )}
                              {canLink && (
                                <Button
                                  size="small"
                                  disabled={writing || hibro.loading}
                                  onClick={() => setCandidateEdit({ candidate, linking: true })}
                                >
                                  Tautkan HIBRO
                                </Button>
                              )}
                              {!hibro.loaded && (
                                <Button
                                  size="small"
                                  color="error"
                                  onClick={() => {
                                    if (window.confirm('Hapus kandidat ini?'))
                                      removeCandidate(candidate.id);
                                  }}
                                >
                                  Hapus
                                </Button>
                              )}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </StaffingPanel>
        </Card>
      </Stack>

      {filterOpen && (
        <StaffingFilterDialog
          initial={filter}
          campuses={campusOptions}
          divisions={divisionOptions}
          tahunOptions={
            yearOptions.some((option) => option.value === filter.year)
              ? yearOptions
              : [{ value: filter.year, label: filter.year }, ...yearOptions]
          }
          jobs={[...new Set(roles.map((role) => role.role))].sort()}
          yearOnly={yearOnly}
          onClose={() => setFilterOpen(false)}
          onApply={applyFilter}
        />
      )}
      {candidateEdit && (
        <CandidateUpdateDialog
          candidate={candidateEdit.candidate}
          linking={candidateEdit.linking}
          employees={employeesForRole(
            roles.find((role) => role.key === candidateEdit.candidate.roleKey)
          )}
          onClose={() => setCandidateEdit(null)}
          onSave={saveCandidateEdit}
        />
      )}

      <Dialog
        open={Boolean(detailKey)}
        onClose={closeDetail}
        maxWidth="md"
        fullWidth
        scroll="paper"
        aria-labelledby="staffing-detail-title"
      >
        <DialogTitle id="staffing-detail-title">
          {roleDraft
            ? 'Parameter peran'
            : detailRow
              ? `${detailRow.role} · ${detailRow.campus}`
              : 'Rincian peran'}
        </DialogTitle>
        <DialogContent dividers>
          {detailRow && detailRole ? (
            <Stack spacing={2.5}>
              {!roleDraft && (
                <>
                  {detailRow.note && (
                    <Typography variant="body2" color="text.secondary">
                      {detailRow.note}
                    </Typography>
                  )}

                  <Box
                    sx={{
                      display: 'grid',
                      gap: 1.5,
                      gridTemplateColumns: {
                        xs: 'repeat(2, minmax(0, 1fr))',
                        sm: 'repeat(3, minmax(0, 1fr))',
                      },
                    }}
                  >
                    {[
                      { label: 'Dasar hitung', value: detailRow.basisLabel },
                      { label: 'Metode', value: detailRow.methodText || '—' },
                      {
                        label: 'Santri dalam cakupan',
                        value: detailRow.students === null ? '—' : `${detailRow.students} santri`,
                      },
                      {
                        label: 'Standar rasio',
                        value: detailRow.ratio
                          ? `1 : ${detailRow.ratio}`
                          : detailRow.formation !== null && detailRow.formation !== undefined
                            ? `formasi ${detailRow.formation}`
                            : 'tidak memakai rasio',
                      },
                      {
                        label: 'Kebutuhan',
                        value: detailRow.need === null ? '—' : `${detailRow.need} orang`,
                      },
                      {
                        label: 'Tersedia / kekurangan',
                        value: `${detailRow.available ?? '—'} / ${detailRow.gapsHours !== null ? `${detailRow.gapsHours.toFixed(2)} jam` : (detailRow.gap ?? '—')}`,
                      },
                      {
                        label: 'Tambahan proyeksi',
                        value: `+${detailRow.projected.total} (${detailRow.projected.represented} kandidat)`,
                      },
                      {
                        label: 'Kekurangan proyeksi',
                        value:
                          detailRow.projectedGapsHours !== null
                            ? `${detailRow.projectedGapsHours.toFixed(2)} jam`
                            : detailRow.projectedGap === null
                              ? '—'
                              : `${detailRow.projectedGap} orang`,
                      },
                      {
                        label: 'Sumber ketersediaan',
                        value: detailRow.availableSource,
                      },
                    ].map((stat) => (
                      <Box
                        key={stat.label}
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          p: 1.5,
                          minWidth: 0,
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">
                          {stat.label}
                        </Typography>
                        <Typography
                          variant="body1"
                          fontWeight={600}
                          sx={{ wordBreak: 'break-word' }}
                        >
                          {stat.value}
                        </Typography>
                      </Box>
                    ))}
                  </Box>

                  {hibro.loaded && (
                    <Stack spacing={1.5}>
                      <Typography variant="subtitle2">Alokasi aktual tercatat</Typography>
                      {detailRow.uncoveredDays !== null && (
                        <Typography color="text.secondary">
                          {detailRow.uncoveredDays} tanggal layanan belum tertutup; kekurangan orang
                          pada tabel adalah kekurangan tertinggi dalam sehari untuk jabatan ini.
                        </Typography>
                      )}
                      {detailRow.assignments.length ? (
                        <TableContainer>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell>Tanggal</TableCell>
                                <TableCell>Pegawai</TableCell>
                                <TableCell>Jam alokasi</TableCell>
                                <TableCell>Sumber</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {detailRow.assignments.map((item) => (
                                <TableRow key={item.id}>
                                  <TableCell>{item.work_date}</TableCell>
                                  <TableCell>{item.name ?? item.employee_id}</TableCell>
                                  <TableCell>
                                    {item.allocated_hours} · {item.work_type}
                                  </TableCell>
                                  <TableCell>{item.source_note}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      ) : (
                        <Typography color="text.secondary">
                          Belum ada alokasi efektif yang dicatat.
                        </Typography>
                      )}
                      {detailRole.canManage && (
                        <Button
                          variant="outlined"
                          disabled={writing || hibro.loading}
                          onClick={() => setAllocationOpen(true)}
                          sx={{ alignSelf: 'flex-start' }}
                        >
                          Tambah alokasi
                        </Button>
                      )}
                    </Stack>
                  )}

                  {detailRow.status === 'incomplete' && detailRow.reasons.length > 0 ? (
                    <Alert severity="warning">
                      {detailRow.reasons.map((reason) => reason.message).join(' ')}
                    </Alert>
                  ) : null}
                </>
              )}

              {roleDraft && (
                <Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    {detailRow.role} · {detailRow.campus} · perubahan sementara
                  </Typography>
                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                      <TextField
                        fullWidth
                        size="small"
                        select
                        label="Metode kebutuhan"
                        value={roleDraft.method ?? ''}
                        onChange={(event) => updateRoleDraft({ method: event.target.value })}
                      >
                        <MenuItem value="ratio">Rasio santri</MenuItem>
                        <MenuItem value="workload">Beban kerja</MenuItem>
                        <MenuItem value="structural">Posisi struktural</MenuItem>
                      </TextField>
                    </Grid>
                    {hibro.loaded && (
                      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Bidang"
                          value={roleDraft.division}
                          onChange={(event) => updateRoleDraft({ division: event.target.value })}
                        >
                          <MenuItem value="Belum dipetakan">Belum dipetakan</MenuItem>
                          {hibro.divisions.map((division) => (
                            <MenuItem key={division} value={division}>
                              {division}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                    )}
                    {roleDraft.method === 'ratio' ? (
                      <>
                        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label="Standar rasio (santri per petugas)"
                            value={roleDraft.studentsPerStaff ?? ''}
                            onChange={(event) =>
                              updateRoleDraft({
                                studentsPerStaff: parseEditableNumber(event.target.value),
                              })
                            }
                            slotProps={{ htmlInput: { min: 1, step: 1 } }}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Kelompok santri"
                            value={roleDraft.genderGroup ?? ''}
                            onChange={(event) =>
                              updateRoleDraft({ genderGroup: event.target.value })
                            }
                          >
                            <MenuItem value="">Semua</MenuItem>
                            <MenuItem value="ikhwan">Ikhwan</MenuItem>
                            <MenuItem value="akhwat">Akhwat</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                          <TextField
                            fullWidth
                            size="small"
                            type="number"
                            label={`Proyeksi santri ${MONTH_LABELS[monthValue - 1]}`}
                            value={roleDraft.populationByMonth?.[monthValue] ?? ''}
                            onChange={(event) =>
                              updateRoleDraft({
                                populationByMonth: {
                                  ...roleDraft.populationByMonth,
                                  [monthValue]: parseEditableNumber(event.target.value),
                                },
                              })
                            }
                          />
                        </Grid>
                      </>
                    ) : null}
                    {roleDraft.method === 'structural' ? (
                      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Jumlah formasi"
                          value={roleDraft.formation ?? ''}
                          onChange={(event) =>
                            updateRoleDraft({
                              formation: parseEditableNumber(event.target.value),
                            })
                          }
                          slotProps={{ htmlInput: { min: 0, step: 1 } }}
                        />
                      </Grid>
                    ) : null}
                    {hibro.loaded && ['ratio', 'structural'].includes(roleDraft.method) && (
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          size="small"
                          label={`Tanggal layanan ${MONTH_LABELS[monthValue - 1]} (pisah koma)`}
                          placeholder="1, 2, 3"
                          value={roleDraft.coverageDaysByMonth?.[monthValue] ?? ''}
                          helperText="Cakupan harian memakai penugasan penuh yang tercatat. Shift belum dinilai."
                          onChange={(event) =>
                            updateRoleDraft({
                              coverageDaysByMonth: {
                                ...roleDraft.coverageDaysByMonth,
                                [monthValue]: event.target.value,
                              },
                            })
                          }
                        />
                      </Grid>
                    )}
                    {!hibro.loaded && (
                      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <TextField
                          fullWidth
                          size="small"
                          type="number"
                          label="Koreksi manual tersedia"
                          value={roleDraft.manualAdjust ?? 0}
                          onChange={(event) =>
                            updateRoleDraft({
                              manualAdjust: parseEditableNumber(event.target.value),
                            })
                          }
                          slotProps={{ htmlInput: { min: -99, step: 1 } }}
                        />
                      </Grid>
                    )}
                  </Grid>
                  {roleDraft.method === 'workload' && (
                    <Box sx={{ mt: 2 }}>
                      <TextField
                        size="small"
                        type="number"
                        label={`Hari efektif ${MONTH_LABELS[monthValue - 1]}`}
                        value={roleDraft.daysByMonth?.[monthValue] ?? ''}
                        onChange={(event) =>
                          updateRoleDraft({
                            daysByMonth: {
                              ...roleDraft.daysByMonth,
                              [monthValue]: parseEditableNumber(event.target.value),
                            },
                          })
                        }
                        sx={{ mb: 2 }}
                      />
                      <StaffingWorkloadFields
                        role={roleDraft}
                        demo={!hibro.loaded}
                        onChange={updateRoleDraft}
                      />
                    </Box>
                  )}
                </Box>
              )}

              {!roleDraft && roleCandidates.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Kandidat terkait
                  </Typography>
                  <Stack spacing={0.75}>
                    {roleCandidates.map((candidate) => (
                      <Stack
                        key={candidate.id}
                        direction="row"
                        spacing={1}
                        flexWrap="wrap"
                        useFlexGap
                        alignItems="center"
                        sx={{
                          border: '1px solid',
                          borderColor: 'divider',
                          borderRadius: 1,
                          px: 1.5,
                          py: 0.75,
                          minWidth: 0,
                        }}
                      >
                        <Typography variant="body2" sx={{ minWidth: 0, wordBreak: 'break-word' }}>
                          {candidate.name}
                        </Typography>
                        <Chip size="small" label={stageLabel(candidate.stage)} />
                        <Chip
                          size="small"
                          color={candidate.employeeId ? 'success' : 'default'}
                          label={candidate.employeeId ? 'pegawai' : 'seleksi'}
                        />
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                          {candidate.startMonth
                            ? `Mulai ${MONTH_LABELS[candidate.startMonth - 1]} ${year}`
                            : 'Jadwal belum ada'}
                        </Typography>
                      </Stack>
                    ))}
                  </Stack>
                </Box>
              )}
            </Stack>
          ) : (
            <Typography color="text.secondary">Pilih baris peran untuk melihat rincian.</Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', rowGap: 1 }}>
          <Button variant="outlined" onClick={closeDetail}>
            {roleDraft ? 'Batal' : 'Tutup'}
          </Button>
          {roleDraft ? (
            <Button
              variant="contained"
              onClick={() => {
                updateRole(detailKey, roleDraft);
                setRoleDraft(null);
              }}
            >
              Terapkan
            </Button>
          ) : (
            <>
              {detailRole && (
                <Button
                  onClick={() => setRoleDraft(detailRole)}
                  disabled={hibro.loading || writing}
                >
                  Ubah parameter
                </Button>
              )}
              <Button
                variant="contained"
                disabled={
                  hibro.loading ||
                  writing ||
                  !detailRow ||
                  !filteredPlanRows.some((row) => row.key === detailKey)
                }
                onClick={() => {
                  const key = detailKey;
                  setDetailKey(null);
                  setPlanDialog({ fromNeeds: true, roleKey: key });
                }}
              >
                Buat usulan
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {allocationOpen && detailRole && (
        <StaffingAllocationForm
          period={`${year}-${String(monthValue).padStart(2, '0')}`}
          employees={employeesForRole(detailRole)}
          onClose={() => setAllocationOpen(false)}
          onSave={(data) =>
            runAction('allocation-save', crypto.randomUUID(), {
              ...data,
              branchId: detailRole.branchId,
              jobId: detailRole.jobId,
            })
          }
        />
      )}

      <Dialog
        open={returnDialog.open}
        onClose={() => setReturnDialog({ open: false, planId: null, reason: '' })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Kembalikan usulan</DialogTitle>
        <DialogContent dividers>
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={2}
            label="Alasan pengembalian (wajib)"
            value={returnDialog.reason}
            onChange={(event) =>
              setReturnDialog((prev) => ({ ...prev, reason: event.target.value }))
            }
            sx={{ mt: 0.5 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReturnDialog({ open: false, planId: null, reason: '' })}>
            Batal
          </Button>
          <Button
            variant="contained"
            disabled={!returnDialog.reason.trim()}
            onClick={async () => {
              if (
                await setPlanStatus(returnDialog.planId, 'returned', returnDialog.reason.trim())
              ) {
                setReturnDialog({ open: false, planId: null, reason: '' });
              }
            }}
          >
            Kembalikan
          </Button>
        </DialogActions>
      </Dialog>

      {planDialog && (!editingPlan || editingPlan.year === year) && (
        <RequirementPlanDialog
          key={`${year}-${planDialog.fromNeeds ? monthValue : ''}`}
          onClose={() => setPlanDialog(null)}
          onSubmit={submitPlan}
          rows={planRows}
          plan={editingPlan}
          operational={hibro.loaded}
          defaultRoleKey={planDialog.roleKey}
          referenceMonth={planDialog.fromNeeds ? monthValue : undefined}
          year={year}
        />
      )}

      <CandidateDialog
        open={candidateDialog.open}
        onClose={() => setCandidateDialog({ open: false, roleKey: null })}
        onSubmit={submitCandidate}
        rows={manageableRows}
        plans={plans}
        operational={hibro.loaded}
        defaultRoleKey={candidateDialog.roleKey}
        defaultMonth={monthValue}
        year={filter.year}
      />
    </DashboardContent>
  );
}
