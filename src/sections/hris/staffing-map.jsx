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
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';
import FormControlLabel from '@mui/material/FormControlLabel';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { EXAMPLE_MANPOWER_POLICY } from 'src/lib/hris/calc/policy-examples';
import { latestAllocation, allocationUsageByBranch } from 'src/lib/hris/allocation-pattern';
import {
  PLAN_LABELS,
  MONTH_LABELS,
  buildRowsCsv,
  monthlySeries,
  shortageLabel,
  summarizeRows,
  computeRoleRow,
  ACADEMIC_MONTHS,
  academicMonthLabel,
  staffingParameters,
  ALL_BRANCHES_CAMPUS,
  academicCalendarYear,
} from 'src/lib/hris/staffing-scenario';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

import StaffingFormDialog from './staffing-form-dialog';
import StaffingFilterDialog from './staffing-filter-dialog';
import CandidateUpdateDialog from './candidate-update-dialog';
import StaffingParameterHelp from './staffing-parameter-help';
import RequirementPlanDialog from './requirement-plan-dialog';
import StaffingAllocationForm from './staffing-allocation-form';
import CandidateDialog, { CANDIDATE_STAGES } from './candidate-dialog';
import StaffingCoverageDaysField from './staffing-coverage-days-field';
import StaffingNeedsTable, { StatusChip } from './staffing-needs-table';
import StaffingAllocationPatternForm from './staffing-allocation-pattern-form';
import StaffingWorkloadFields, { isActivityScheduleReversed } from './staffing-workload-fields';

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

const PLAN_COLORS = {
  draft: 'default',
  submitted: 'info',
  reviewed: 'info',
  approved: 'success',
  returned: 'warning',
};
const ALL_DIVISIONS = 'Semua bidang';
const ALL_SCOPES = 'Semua cakupan';
const MAX_DELETE_ALLOCATIONS = 200;

// 'Semua bidang' adalah nilai filter sekaligus nilai bidang jabatan lintas
// bidang (mis. Direktur Pendidikan); jangan duplikat di daftar opsi filter.
const divisiOptions = (roles) => [
  ALL_DIVISIONS,
  ...Array.from(new Set(roles.map((role) => role.division))).filter(
    (division) => division !== ALL_DIVISIONS
  ),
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

function allocationDate(date) {
  return new Date(`${date}T00:00:00+07:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  });
}

/** Nama cabang alokasi untuk baris lembaga (a.l. rincian alokasi harian). */
const branchNameOf = (branches, id) => branches.find((branch) => branch.id === id)?.name ?? '—';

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
        {ACADEMIC_MONTHS.map((month) => {
          const index = month - 1;
          const label = series.labels[index];
          const isSel = month === selectedMonth;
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

export default function StaffingMap() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = TABS.find(({ id }) => id === requestedTab)?.id ?? 'ringkasan';
  const yearOnly = tab === 'usulan' || tab === 'kandidat';
  const yearParam = searchParams.get('tahun') ?? '';
  const requestedMonth = Number(searchParams.get('bulan'));
  const year =
    /^\d{4}$/.test(yearParam) && Number(yearParam) >= 1900 && Number(yearParam) < 9999
      ? Number(yearParam)
      : 2027;
  const monthValue = MONTH_LABELS[requestedMonth - 1] ? requestedMonth : 7;
  const [scopeFilter, setScopeFilter] = useState({
    campus: ALL_SCOPES,
    division: ALL_DIVISIONS,
    job: '',
    search: '',
  });
  const filter = { ...scopeFilter, year: String(year), month: String(monthValue) };
  const [filterOpen, setFilterOpen] = useState(false);
  const [onlyShortages, setOnlyShortages] = useState(false);
  // Data contoh tidak lagi dipakai sebagai state awal: HIBRO adalah sumber
  // resmi modul ini dan dimuat otomatis saat halaman dibuka. Kalau HIBRO
  // gagal dimuat, tabel kosong + pesan error (fail-closed), bukan angka contoh.
  const [roles, setRoles] = useState([]);
  const [studentCounts, setStudentCounts] = useState({});
  const [branches, setBranches] = useState([]);
  const [hibro, setHibro] = useState({
    loading: true,
    error: '',
    loaded: false,
    employees: [],
  });
  const [tahunAjaran, setTahunAjaran] = useState([]);
  const [allPlans, setPlans] = useState([]);
  const [allCandidates, setCandidates] = useState([]);
  const [detailKey, setDetailKey] = useState(null);
  const [roleDraft, setRoleDraft] = useState(null);
  const [parameterError, setParameterError] = useState('');
  const [parameterSaved, setParameterSaved] = useState('');
  const [allocationDialog, setAllocationDialog] = useState(null);
  const [allocationSelection, setAllocationSelection] = useState(null);
  const [allocationResult, setAllocationResult] = useState(null);
  const [planDialog, setPlanDialog] = useState(null);
  const [candidateDialog, setCandidateDialog] = useState({ open: false, roleKey: null });
  const [candidateEdit, setCandidateEdit] = useState(null);
  const [returnDialog, setReturnDialog] = useState({ open: false, planId: null, reason: '' });
  const [writing, setWriting] = useState(false);
  const [returnError, setReturnError] = useState(false);
  const writeLock = useRef(false);
  const hibroRequested = useRef(null);
  const loadRequest = useRef(0);
  const calendarYear = academicCalendarYear(year, monthValue);
  const selectedMonthLabel = academicMonthLabel(year, monthValue);
  const sourceUnavailable = !hibro.loaded || hibro.year !== year;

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
        const args = { p_year: requestedYear };
        const [data, savedParameters] = await Promise.all([
          hrisRpc('hris_staffing_workspace', args),
          hrisRpc('hris_get_staffing_parameters', args).catch((error) => {
            if (error.cause?.code === 'PGRST202') return null;
            throw error;
          }),
        ]);
        if (request !== loadRequest.current) return;
        if (!data.branches.length) throw new Error('Akun ini belum memiliki mandat manpower.');
        const branchList = data.branches.map((branch) => ({ ...branch, name: branch.cabang }));
        const branchById = new Map(branchList.map((branch) => [branch.id, branch]));
        const parametersByRole = new Map(savedParameters?.map((item) => [item.roleKey, item]));
        setScopeFilter((previous) => ({
          ...previous,
          campus:
            previous.campus === ALL_BRANCHES_CAMPUS && data.jobs.some((job) => job.branchId == null)
              ? previous.campus
              : branchList.some((branch) => branch.name === previous.campus)
                ? previous.campus
                : ALL_SCOPES,
          division: [ALL_DIVISIONS, ...data.divisions, 'Belum dipetakan'].includes(
            previous.division
          )
            ? previous.division
            : ALL_DIVISIONS,
          job: data.jobs.some((job) => job.name === previous.job) ? previous.job : '',
        }));
        setBranches(branchList);
        setTahunAjaran(data.tahunAjaran ?? []);
        setStudentCounts({});
        setRoles(
          data.jobs.map((job) => {
            const key = `${job.branchId}:${job.id}`;
            const branch = branchById.get(job.branchId);
            const lembaga = job.branchId == null;
            const approved = data.plans.findLast(
              (plan) => plan.roleKey === key && plan.status === 'approved'
            );
            const saved = parametersByRole.get(key) ?? approved;
            return {
              ...saved?.parameters,
              method: saved?.method,
              parameterRevision: parametersByRole.get(key)?.revision ?? 0,
              year: requestedYear,
              key,
              branchId: job.branchId,
              jobId: job.id,
              campus: lembaga ? ALL_BRANCHES_CAMPUS : branch.name,
              division: saved?.division ?? 'Belum dipetakan',
              role: job.name,
              canManage: lembaga ? Boolean(data.lembaga?.can_manage) : Boolean(branch?.can_manage),
              canReview: lembaga ? Boolean(data.lembaga?.can_review) : Boolean(branch?.can_review),
              canApprove: lembaga
                ? Boolean(data.lembaga?.can_approve)
                : Boolean(branch?.can_approve),
            };
          })
        );
        setPlans(
          data.plans.map((plan) =>
            plan.branchId === null ? { ...plan, campus: ALL_BRANCHES_CAMPUS } : plan
          )
        );
        setCandidates(
          data.candidates.map((candidate) => ({
            ...candidate,
            campus: candidate.roleKey?.startsWith('null:') ? ALL_BRANCHES_CAMPUS : candidate.campus,
            year: requestedYear,
          }))
        );
        setHibro({
          loading: false,
          loaded: true,
          year: requestedYear,
          error: '',
          employees: data.employees,
          students: data.students,
          allocations: data.allocations,
          divisions: data.divisions,
          parametersAvailable: savedParameters !== null,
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
          setRoles([]);
          setBranches([]);
          setTahunAjaran([]);
          setStudentCounts({});
          setPlans([]);
          setCandidates([]);
          setDetailKey(null);
          setRoleDraft(null);
          setAllocationDialog(null);
          setCandidateEdit(null);
          setPlanDialog(null);
          setCandidateDialog({ open: false, roleKey: null });
          setReturnDialog({ open: false, planId: null, reason: '' });
          setScopeFilter((previous) => ({
            ...previous,
            campus: ALL_SCOPES,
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

  // Muat data HIBRO otomatis setiap kali halaman dibuka dan saat tahun
  // ajaran berubah. Sebelumnya pemuatan hanya terjadi bila URL memuat
  // `sumber=hibro` atau user sudah memuatnya sekali di sesi yang sama,
  // sehingga setelah logout/login halaman kembali menampilkan data contoh.
  useEffect(() => {
    if (hibroRequested.current !== year) {
      loadHibro(year);
    }
  }, [year, loadHibro]);

  const selectTab = (value) => {
    const next = new URLSearchParams(window.location.search);
    if (value === 'ringkasan') next.delete('tab');
    else next.set('tab', value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const requestHibro = () => loadHibro(year);

  const applyFilter = (draft) => {
    setFilterOpen(false);
    setDetailKey(null);
    setRoleDraft(null);
    setAllocationDialog(null);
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
      studentSnapshot:
        academicCalendarYear(year, nowMonth) === nowYear && hibro.year === year
          ? { month: nowMonth, rows: hibro.students }
          : null,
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
        .map((role) => computeRoleRow(role, monthValue, context))
        // Urutan jabatan dari RPC tidak berurutan tetap; sortir agar tabel,
        // CSV, dan dialog selalu menampilkan urutan yang sama.
        .sort(
          (a, b) =>
            a.role.localeCompare(b.role, 'id') ||
            a.campus.localeCompare(b.campus, 'id') ||
            a.key.localeCompare(b.key)
        ),
    [roles, monthValue, context, year, hibro.loaded]
  );

  const searchLower = filter.search.trim().toLowerCase();
  const filteredRows = useMemo(
    () =>
      allRows.filter(
        (row) =>
          (filter.campus === ALL_SCOPES || row.campus === filter.campus) &&
          (filter.division === ALL_DIVISIONS || row.division === filter.division) &&
          (!filter.job || row.role === filter.job) &&
          (searchLower === '' || `${row.role} ${row.campus}`.toLowerCase().includes(searchLower))
      ),
    [allRows, filter.campus, filter.division, filter.job, searchLower]
  );

  const summary = useMemo(() => summarizeRows(filteredRows), [filteredRows]);
  const shortagePositive =
    (summary.gap !== null && summary.gap > 0) ||
    (summary.gapHours !== null && summary.gapHours > 0);
  const projectedShortage = [
    summary.projectedGap !== null ? `${summary.projectedGap} orang` : null,
    summary.projectedGapHours !== null
      ? `${summary.projectedGapHours.toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const series = useMemo(() => monthlySeries(filteredRows), [filteredRows]);
  const needsRows = onlyShortages
    ? filteredRows.filter((row) => row.status === 'gap' || row.status === 'covered')
    : filteredRows;

  const campusOptions = useMemo(() => {
    const names =
      branches.length > 0
        ? branches.map((branch) => branch.name)
        : Array.from(new Set(roles.map((role) => role.campus)));
    const lembaga = roles.some((role) => role.branchId == null) ? [ALL_BRANCHES_CAMPUS] : [];
    return [ALL_SCOPES, ...lembaga, ...names];
  }, [branches, roles]);
  const hasVisibleBranchJobs = needsRows.some((row) => row.campus !== ALL_BRANCHES_CAMPUS);
  const hasJobsInBranchScope = roles.some(
    (role) =>
      role.year === year &&
      role.branchId != null &&
      (filter.campus === ALL_SCOPES || role.campus === filter.campus)
  );
  const divisionOptions = [...new Set([...divisiOptions(roles), ...(hibro.divisions ?? [])])];

  const yearOptions = useMemo(
    () =>
      tahunAjaran
        .filter((ta) => /^\d{4}\s*[/–-]\s*\d{4}$/.test(ta.tahun_ajaran))
        .map((ta) => ({
          value: ta.tahun_ajaran.slice(0, 4),
          label: ta.tahun_ajaran,
          status: ta.status,
        }))
        .filter(
          (option, index, options) =>
            options.findIndex((item) => item.value === option.value) === index
        ),
    [tahunAjaran]
  );
  const academicYear =
    yearOptions.find((option) => option.value === filter.year)?.label ?? `${year}/${year + 1}`;

  // ------------------------------------------------------------------
  // Aksi penulisan HRIS
  // ------------------------------------------------------------------
  const runAction = async (
    action,
    id,
    data = {},
    rpc = 'hris_staffing_action',
    reportInForm = false
  ) => {
    if (writeLock.current || hibro.loading || !hibro.loaded || hibro.year !== year) return false;
    writeLock.current = true;
    setWriting(true);
    try {
      await hrisRpc(rpc, { p_action: action, p_id: id, p_data: data });
      await loadHibro(year);
      return true;
    } catch (error) {
      if (reportInForm) throw error;
      setHibro((prev) => ({ ...prev, error: error.message }));
      return false;
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };

  const submitPlan = async (payload, requestId) => {
    const role = roles.find((item) => item.key === payload.roleKey);
    if (
      !role ||
      sourceUnavailable ||
      hibro.loading ||
      writing ||
      (hibro.loaded && role.year !== year)
    )
      return false;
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
    if (sourceUnavailable || !plans.some((plan) => plan.id === id)) return false;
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
    if (sourceUnavailable) return false;
    if (hibro.loaded) return runAction('candidate-create', payload.planId, { ...payload, id });
    setCandidates((prev) => [...prev, { ...payload, id, year }]);
    return true;
  };

  const removeCandidate = (id) =>
    setCandidates((prev) => prev.filter((candidate) => candidate.id !== id));

  const saveCandidateEdit = async (data) => {
    const { candidate, linking } = candidateEdit;
    if (sourceUnavailable || candidate.year !== year) return false;
    if (hibro.loaded) {
      return runAction(linking ? 'candidate-link' : 'candidate-stage', candidate.id, data);
    }
    setCandidates((previous) =>
      previous.map((item) => (item.id === candidate.id ? { ...item, ...data } : item))
    );
    return true;
  };

  const downloadReport = () => {
    const csv = buildRowsCsv(needsRows, {
      year: filter.year,
      monthLabel: MONTH_LABELS[monthValue - 1],
      campus: filter.campus,
      division: filter.division,
      job: filter.job,
      exportedAt: new Date().toISOString(),
      availableSource: hibro.loaded ? 'hibro' : 'tidak tersedia',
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
  const canManageAllocation =
    detailRow && detailRole?.canManage && hibro.loaded && !sourceUnavailable;
  const selectedAllocation = allocationDialog?.item;
  const allocationPeriod = `${calendarYear}-${String(monthValue).padStart(2, '0')}`;
  const selectionScope = `${detailKey}:${allocationPeriod}`;
  const selectableAllocations = canManageAllocation
    ? detailRow.assignments.filter((item) => item.revision != null)
    : [];
  const selectedAllocations = selectableAllocations.filter(
    (item) =>
      allocationSelection?.scope === selectionScope &&
      allocationSelection.revisions.get(item.id) === item.revision
  );
  const setSelectedAllocations = (items) => {
    setAllocationSelection({
      scope: selectionScope,
      revisions: new Map(items.map((item) => [item.id, item.revision])),
    });
  };
  const openBulkDelete = () => {
    setAllocationDialog({
      action: 'bulk-delete',
      scope: selectionScope,
      items: selectedAllocations.map(({ id, revision }) => ({ id, revision })),
    });
  };
  const deleteSelectedAllocations = async (event) => {
    event.preventDefault();
    if (writeLock.current || hibro.loading || !canManageAllocation) return;
    writeLock.current = true;
    setWriting(true);
    try {
      const result = await hrisRpc('hris_staffing_bulk_delete_allocation', {
        p_data: {
          items: allocationDialog.items,
          jobId: detailRole.jobId,
          branchId: detailRole.branchId,
          period: allocationPeriod,
        },
      });
      await loadHibro(year);
      setAllocationSelection(null);
      setAllocationDialog(null);
      setAllocationResult({ ...result, roleKey: detailRole.key, year, month: monthValue });
    } catch (error) {
      setAllocationDialog((previous) => ({ ...previous, error: error.message }));
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };
  // Prakisi form Tambah/Isi berpola dari alokasi terbaru jabatan ini agar
  // pengisian berulang tidak selalu mulai dari kosong.
  const latestAssignment = latestAllocation(hibro.allocations, {
    jobId: detailRole?.jobId,
    branchId: detailRole?.branchId,
  });
  const changeAllocation = (action, data = {}) =>
    runAction(
      action,
      selectedAllocation.id,
      { ...data, revision: selectedAllocation.revision },
      'hris_staffing_change_allocation',
      action === 'edit'
    );
  const saveAllocationPattern = async (payload) => {
    if (writeLock.current || hibro.loading || !hibro.loaded || hibro.year !== year) {
      throw new Error('Data HIBRO belum siap. Muat ulang halaman lalu coba lagi.');
    }
    writeLock.current = true;
    setWriting(true);
    try {
      const result = await hrisRpc('hris_staffing_bulk_allocation', {
        p_data: {
          ...payload,
          branchId: detailRole.branchId ?? payload.branchId,
          jobId: detailRole.jobId,
        },
      });
      await loadHibro(year);
      setAllocationResult({ ...result, roleKey: detailRole.key, year, month: monthValue });
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };
  const updateRoleDraft = (patch) => setRoleDraft((previous) => ({ ...previous, ...patch }));
  const closeDetail = () => {
    if (roleDraft) setRoleDraft(null);
    else setDetailKey(null);
  };
  // Pegawai pemegang jabatan, unik per orang. Baris lembaga menerima pegawai
  // tertaut ke cabang mana pun (dinas lintas cabang, mis. direktur berkunjung);
  // baris cabang tetap mencocokkan cabangnya sendiri.
  const employeesForRole = (role) =>
    [
      ...new Map(
        hibro.employees
          .filter(
            (employee) =>
              employee.jabatan_id === role?.jobId &&
              (role?.branchId == null || employee.branch_id === role?.branchId)
          )
          .map((employee) => [employee.id, employee])
      ).values(),
    ].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'id') || a.id.localeCompare(b.id));
  const manageableRows = allRows.filter(
    (row) =>
      !sourceUnavailable && (!hibro.loaded || roles.find((role) => role.key === row.key)?.canManage)
  );
  const manageableKeys = new Set(manageableRows.map((row) => row.key));
  const filteredPlanRows = needsRows.filter((row) => manageableKeys.has(row.key));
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
    return `+${plan.tambahan} · efektif ${academicMonthLabel(year, plan.effectiveMonth, Boolean(plan.schedule?.academic))}`;
  };
  const candidateUsesAcademicSchedule = (candidate) => {
    const plan = plans.find((item) => item.id === candidate.planId);
    return plan ? Boolean(plan.schedule?.academic) : true;
  };

  const parseEditableNumber = (value) =>
    value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const lastDay = new Date(calendarYear, monthValue, 0).getDate();
  const coverageDays = roleDraft?.coverageDaysByMonth?.[monthValue]?.trim();
  const invalidCoverageDays =
    hibro.loaded &&
    roleDraft?.coverageBasis !== 'monthly' &&
    ['ratio', 'structural'].includes(roleDraft?.method) &&
    Boolean(coverageDays) &&
    !coverageDays
      .split(',')
      .every(
        (part) => /^\d{1,2}$/.test(part.trim()) && Number(part) >= 1 && Number(part) <= lastDay
      );
  const invalidRoleDraft =
    !roleDraft?.method ||
    invalidCoverageDays ||
    (roleDraft.method === 'workload' && roleDraft.activities?.some(isActivityScheduleReversed)) ||
    sourceUnavailable;

  const saveRoleParameters = async (event) => {
    event.preventDefault();
    if (writeLock.current) return;
    // Setiap kondisi yang memblokir penyimpanan wajib dilaporkan: guard senyap
    // atau tombol nonaktif tanpa pesan menimbulkan kesan "tidak tersimpan".
    const blockReason = !roleDraft?.method
      ? 'Pilih metode kebutuhan (rasio, beban kerja, atau posisi struktural) sebelum menyimpan.'
      : !hibro.parametersAvailable
        ? 'Penyimpanan belum aktif: migrasi 17 (17_staffing_parameters.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.'
        : hibro.loading
          ? 'Selesaikan pemuatan data HIBRO terlebih dahulu, lalu simpan lagi.'
          : sourceUnavailable || roleDraft.year !== year
            ? 'Data HIBRO untuk tahun ajaran ini belum termuat. Klik Muat ulang HIBRO, lalu simpan lagi.'
            : !roleDraft.canManage
              ? 'Mandat Anda tidak mengizinkan perubahan parameter untuk jabatan ini.'
              : invalidCoverageDays
                ? `Perbaiki Tanggal layanan: isi angka tanggal 1–${lastDay} bulan ini, dipisah koma.`
                : roleDraft.method === 'workload' &&
                    roleDraft.activities?.some(isActivityScheduleReversed)
                  ? 'Perbaiki aktivitas yang bulan selesainya mendahului bulan mulai.'
                  : '';
    if (blockReason) {
      setParameterError(blockReason);
      return;
    }

    const { key, jobId, branchId, parameterRevision, method, division, activities } = roleDraft;
    const parameters = staffingParameters({
      ...roleDraft,
      activities: activities?.map((activity) => ({
        ...activity,
        name: activity.name?.trim() ?? '',
      })),
    });
    setParameterError('');
    writeLock.current = true;
    setWriting(true);
    try {
      const revision = await hrisRpc('hris_save_staffing_parameters', {
        p_year: year,
        p_job: jobId,
        p_branch: branchId,
        p_revision: parameterRevision,
        p_method: method,
        p_division: division,
        p_parameters: parameters,
      });
      setRoles((previous) =>
        previous.map((role) =>
          role.key === key && role.year === year
            ? { ...role, ...parameters, method, division, parameterRevision: revision }
            : role
        )
      );
      setParameterError('');
      setParameterSaved(
        `Parameter tersimpan (revisi ${revision}) untuk tahun ajaran ${academicYear}.`
      );
      setRoleDraft(null);
      // Muat ulang dari server supaya layar menampilkan data yang benar-benar
      // tersimpan, bukan hanya pembaruan state lokal.
      await loadHibro(year);
    } catch (error) {
      setParameterError(error.message);
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };

  // Gate loading tunggal untuk pemuatan pertama; pergantian tahun tetap
  // menampilkan data terakhir sambil memuat.
  if (hibro.loading && !hibro.loaded) return <LoadingScreen />;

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
              color={hibro.loading ? 'info' : hibro.loaded ? 'success' : 'warning'}
              label={
                hibro.loading
                  ? 'Memuat HIBRO…'
                  : hibro.loaded
                    ? 'Data HIBRO'
                    : 'Data HIBRO tidak tersedia'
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
            label={
              yearOnly
                ? `Tahun Ajaran ${academicYear}`
                : `${selectedMonthLabel} · TA ${academicYear}`
            }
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
                delta={`${summary.count} peran${
                  summary.needMissing ? ` · ${summary.needMissing} belum terhitung` : ''
                }`}
              />
              <KpiCard
                title="Pegawai tersedia"
                value={summary.available}
                unit="orang"
                delta={
                  hibro.loaded
                    ? summary.availableMissing
                      ? `${summary.availableMissing} cabang tanpa alokasi tercatat`
                      : 'Dari alokasi tercatat'
                    : undefined
                }
              />
              <KpiCard
                title="Kekurangan"
                value={shortageLabel(summary)}
                delta={
                  summary.incomplete
                    ? `${summary.incomplete} peran belum lengkap`
                    : `${projectedShortage || '—'} setelah proyeksi`
                }
                deltaColor={shortagePositive ? 'error.main' : 'text.secondary'}
              />
              <KpiCard
                title="Santri dalam cakupan"
                value={summary.students}
                unit="santri"
                delta={
                  [
                    summary.ratioCombined ? `Rasio gabungan 1 : ${summary.ratioCombined}` : null,
                    summary.studentsMissing
                      ? `${summary.studentsMissing} kampus belum tercatat`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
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
                <FormControlLabel
                  sx={{ m: 0 }}
                  control={
                    <Checkbox
                      size="small"
                      checked={onlyShortages}
                      onChange={(event) => setOnlyShortages(event.target.checked)}
                    />
                  }
                  label="Hanya yang kekurangan"
                />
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
            {!sourceUnavailable && (
              <Stack spacing={1} sx={{ mb: 2 }}>
                <Stack
                  direction="row"
                  spacing={1}
                  useFlexGap
                  flexWrap="wrap"
                  role="group"
                  aria-label="Cakupan cabang"
                >
                  {campusOptions.map((campus) => (
                    <Chip
                      key={campus}
                      label={campus}
                      color={filter.campus === campus ? 'primary' : 'default'}
                      variant={filter.campus === campus ? 'filled' : 'outlined'}
                      aria-pressed={filter.campus === campus}
                      disabled={hibro.loading || writing}
                      onClick={() => setScopeFilter((previous) => ({ ...previous, campus }))}
                    />
                  ))}
                </Stack>
                {!hibro.loading && !hasVisibleBranchJobs && (
                  <Alert severity="info">
                    {filter.campus === ALL_BRANCHES_CAMPUS
                      ? 'Seluruh Cabang menampilkan jabatan bersama, seperti Direktur Pendidikan. Pilih Semua cakupan untuk melihat juga jabatan masing-masing cabang.'
                      : hasJobsInBranchScope
                        ? 'Jabatan cabang tersedia, tetapi tidak ada yang cocok dengan filter saat ini. Periksa filter jabatan, bidang, pencarian, atau Hanya yang kekurangan.'
                        : 'Belum ada jabatan yang dipetakan ke cabang dalam cakupan ini. Angka kebutuhan cabang belum tersedia.'}
                  </Alert>
                )}
              </Stack>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Butuh 0 berarti tidak ada kebutuhan pada bulan ini; tanda — berarti angka belum dapat
              dihitung. Tersedia menghitung pegawai unik dengan alokasi tercatat. Selisih mengikuti
              basis yang dipilih pada tiap jabatan. Untuk jabatan dengan beberapa cabang, baris
              utama menampilkan total; klik panah untuk membuka atau menutup rinciannya.
            </Typography>
            <StaffingNeedsTable
              rows={needsRows}
              onlyShortages={onlyShortages}
              onDetail={(key) => {
                setAllocationResult(null);
                setAllocationSelection(null);
                setDetailKey(key);
              }}
            />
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
                            {academicMonthLabel(
                              year,
                              plan.effectiveMonth,
                              Boolean(plan.schedule?.academic)
                            )}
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
                                    onClick={() => {
                                      setReturnError(false);
                                      setReturnDialog({ open: true, planId: plan.id, reason: '' });
                                    }}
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
                          <TableCell>
                            {academicMonthLabel(
                              year,
                              candidate.startMonth,
                              candidateUsesAcademicSchedule(candidate)
                            )}
                          </TableCell>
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
              : [{ value: filter.year, label: academicYear }, ...yearOptions]
          }
          jobs={[...new Set(roles.map((role) => role.role))].sort()}
          yearOnly={yearOnly}
          onClose={() => setFilterOpen(false)}
          onApply={applyFilter}
        />
      )}
      {candidateEdit?.candidate.year === year && (
        <CandidateUpdateDialog
          candidate={candidateEdit.candidate}
          linking={candidateEdit.linking}
          academic={candidateUsesAcademicSchedule(candidateEdit.candidate)}
          employees={employeesForRole(
            roles.find((role) => role.key === candidateEdit.candidate.roleKey)
          )}
          onClose={() => setCandidateEdit(null)}
          onSave={saveCandidateEdit}
        />
      )}

      <StaffingFormDialog
        open={Boolean(detailRow)}
        title={roleDraft ? 'Ubah parameter kebutuhan' : (detailRow?.role ?? 'Rincian jabatan')}
        titleId="staffing-detail-title"
        onClose={closeDetail}
        submitLabel="Simpan parameter"
        disabled={invalidRoleDraft || !hibro.parametersAvailable || hibro.loading}
        saving={Boolean(roleDraft) && writing}
        error={roleDraft ? parameterError : ''}
        onSubmit={roleDraft ? saveRoleParameters : undefined}
        actions={
          roleDraft ? undefined : (
            <>
              <Button type="button" color="inherit" onClick={closeDetail}>
                Tutup
              </Button>
              {detailRole && (!hibro.loaded || detailRole.canManage) && (
                <Button
                  variant="outlined"
                  onClick={() => {
                    setParameterError('');
                    setParameterSaved('');
                    setRoleDraft(detailRole);
                  }}
                  disabled={hibro.loading || writing || sourceUnavailable}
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
          )
        }
      >
        {detailRow && detailRole ? (
          <Stack spacing={2.5}>
            {!roleDraft && (
              <>
                <Stack spacing={0.5}>
                  <Typography variant="body2" color="text.secondary">
                    {detailRow.campus} · {selectedMonthLabel}
                  </Typography>
                  {detailRow.note && (
                    <Typography variant="body2" color="text.secondary">
                      {detailRow.note}
                    </Typography>
                  )}
                </Stack>

                {!roleDraft && parameterSaved && (
                  <Alert severity="success" onClose={() => setParameterSaved('')}>
                    {parameterSaved}
                  </Alert>
                )}

                <Stack spacing={1.5}>
                  <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
                    <Typography variant="subtitle2">Ringkasan kebutuhan</Typography>
                    <StatusChip row={detailRow} />
                  </Stack>

                  <Box
                    sx={{
                      display: 'grid',
                      gap: 1.5,
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    }}
                  >
                    {[
                      {
                        label: 'Kebutuhan',
                        value: detailRow.need === null ? '—' : `${detailRow.need} orang`,
                      },
                      {
                        label: 'Tersedia',
                        value: detailRow.available === null ? '—' : `${detailRow.available} orang`,
                      },
                      {
                        label: 'Kekurangan saat ini',
                        value:
                          detailRow.gapsHours !== null
                            ? `${detailRow.gapsHours.toFixed(2)} jam`
                            : detailRow.gap === null
                              ? '—'
                              : `${detailRow.gap} orang`,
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
                      ...(detailRow.coverageBasis === 'monthly' && detailRow.assignments.length
                        ? [
                            {
                              label: 'Jam teralokasi bulan ini',
                              value: `${detailRow.allocatedHours.toLocaleString('id-ID', {
                                maximumFractionDigits: 2,
                              })} jam`,
                            },
                          ]
                        : []),
                    ].map((stat) => (
                      <Box
                        key={stat.label}
                        sx={{
                          bgcolor: 'background.neutral',
                          borderRadius: 2,
                          p: 1.5,
                          minWidth: 0,
                        }}
                      >
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          display="block"
                          sx={{ overflowWrap: 'anywhere' }}
                        >
                          {stat.label}
                        </Typography>
                        <Typography variant="subtitle1" sx={{ overflowWrap: 'anywhere' }}>
                          {stat.value}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Stack>

                {detailRow.status === 'incomplete' && detailRow.reasons.length > 0 && (
                  <Alert severity="warning">
                    {detailRow.reasons.map((reason) => reason.message).join(' ')}
                  </Alert>
                )}

                <Stack spacing={1.5}>
                  <Divider />
                  <Typography variant="subtitle2">Dasar perhitungan</Typography>
                  <Box
                    component="dl"
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: 'minmax(0, 1fr)',
                        sm: 'repeat(3, minmax(0, 1fr))',
                      },
                      gap: 1.5,
                      m: 0,
                    }}
                  >
                    {[
                      { label: 'Dasar hitung', value: detailRow.basisLabel },
                      ...(['ratio', 'structural'].includes(detailRow.method)
                        ? [
                            {
                              label: 'Basis selisih',
                              value:
                                detailRow.coverageBasis === 'monthly'
                                  ? 'Ketersediaan bulanan'
                                  : 'Per tanggal layanan',
                            },
                          ]
                        : []),
                      { label: 'Metode', value: detailRow.methodText || '—' },
                      {
                        label: 'Santri dalam cakupan',
                        value: detailRow.students === null ? '—' : `${detailRow.students} santri`,
                      },
                      {
                        label: 'Standar rasio / formasi',
                        value: detailRow.ratio
                          ? `1 : ${detailRow.ratio}`
                          : detailRow.formation != null
                            ? `Formasi ${detailRow.formation}`
                            : '—',
                      },
                      {
                        label: 'Tambahan proyeksi',
                        value: `+${detailRow.projected.total} (${detailRow.projected.represented} kandidat)`,
                      },
                      {
                        label: 'Sumber ketersediaan',
                        value:
                          {
                            'alokasi-hris': 'Alokasi HRIS',
                            'belum-terverifikasi': 'Belum terverifikasi',
                            contoh: 'Data contoh',
                          }[detailRow.availableSource] ?? detailRow.availableSource,
                      },
                    ].map(({ label, value }) => (
                      <Box key={label} sx={{ overflowWrap: 'anywhere' }}>
                        <Typography component="dt" variant="caption" color="text.secondary">
                          {label}
                        </Typography>
                        <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                          {value}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Stack>

                {hibro.loaded && (
                  <Stack spacing={1.5}>
                    <Divider />
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      flexWrap="wrap"
                      useFlexGap
                      spacing={1}
                    >
                      <Typography variant="subtitle2">Alokasi harian tercatat</Typography>
                      {canManageAllocation && (
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={writing || hibro.loading}
                            onClick={() => {
                              setAllocationResult(null);
                              setAllocationDialog({ action: 'add' });
                            }}
                          >
                            Tambah alokasi
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={writing || hibro.loading}
                            onClick={() => {
                              setAllocationResult(null);
                              setAllocationDialog({ action: 'pattern' });
                            }}
                          >
                            Isi berpola
                          </Button>
                          <Tooltip title={`Hapus alokasi terpilih (${selectedAllocations.length})`}>
                            <span>
                              <IconButton
                                size="small"
                                color="error"
                                aria-label={`Hapus alokasi terpilih (${selectedAllocations.length})`}
                                disabled={writing || hibro.loading || !selectedAllocations.length}
                                onClick={openBulkDelete}
                              >
                                <Iconify icon="solar:trash-bin-trash-bold" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Stack>
                      )}
                    </Stack>
                    {allocationResult?.roleKey === detailRole.key &&
                      allocationResult.year === year &&
                      allocationResult.month === monthValue && (
                        <Alert
                          severity={allocationResult.skipped ? 'warning' : 'success'}
                          onClose={() => setAllocationResult(null)}
                        >
                          {allocationResult.deleted !== undefined
                            ? `${allocationResult.deleted} alokasi dihapus.`
                            : `${allocationResult.created} alokasi tersimpan.`}
                          {allocationResult.skipped > 0 && (
                            <>
                              {' '}
                              {allocationResult.deleted !== undefined
                                ? `${allocationResult.skipped} alokasi dilewati karena sudah berubah, tidak tersedia, atau di luar izin.`
                                : `${allocationResult.skipped} tanggal dilewati karena sudah tercatat atau ada konflik kapasitas: ${allocationResult.skippedDates.map(allocationDate).join(', ')}.`}
                            </>
                          )}
                        </Alert>
                      )}
                    {detailRow.uncoveredDays !== null && (
                      <Typography variant="body2" color="text.secondary">
                        {detailRow.uncoveredDays} tanggal layanan belum tertutup; kekurangan orang
                        pada tabel adalah kekurangan tertinggi dalam sehari untuk jabatan ini.
                      </Typography>
                    )}
                    {detailRole.branchId == null && detailRow.assignments.length > 0 && (
                      <>
                        <Typography variant="subtitle2">Distribusi alokasi per cabang</Typography>
                        <Typography variant="caption" color="text.secondary">
                          Pegawai yang sama dapat muncul di beberapa cabang dan tetap dihitung satu
                          kali pada total jabatan.
                        </Typography>
                        <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
                          <Table size="small" aria-label="Distribusi alokasi per cabang">
                            <TableHead>
                              <TableRow>
                                <TableCell>Cabang</TableCell>
                                <TableCell align="right">Jam teralokasi</TableCell>
                                <TableCell align="right">Hari tercatat</TableCell>
                                <TableCell align="right">Pegawai unik</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {allocationUsageByBranch(detailRow.assignments).map((entry) => (
                                <TableRow key={entry.cabangId ?? 'lembaga'}>
                                  <TableCell>{branchNameOf(branches, entry.cabangId)}</TableCell>
                                  <TableCell align="right">
                                    {entry.hours.toLocaleString('id-ID', {
                                      maximumFractionDigits: 2,
                                    })}
                                  </TableCell>
                                  <TableCell align="right">{entry.days}</TableCell>
                                  <TableCell align="right">{entry.employees}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </>
                    )}
                    {detailRow.assignments.length ? (
                      <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
                        <Table size="small" sx={{ minWidth: 480 }}>
                          <TableHead>
                            <TableRow>
                              {canManageAllocation && (
                                <TableCell padding="checkbox">
                                  <Checkbox
                                    size="small"
                                    checked={
                                      selectedAllocations.length > 0 &&
                                      selectedAllocations.length === selectableAllocations.length
                                    }
                                    indeterminate={
                                      selectedAllocations.length > 0 &&
                                      selectedAllocations.length < selectableAllocations.length
                                    }
                                    disabled={
                                      writing ||
                                      hibro.loading ||
                                      !selectableAllocations.length ||
                                      selectableAllocations.length > MAX_DELETE_ALLOCATIONS
                                    }
                                    onChange={(event) =>
                                      setSelectedAllocations(
                                        event.target.checked ? selectableAllocations : []
                                      )
                                    }
                                    slotProps={{ input: { 'aria-label': 'Pilih semua alokasi' } }}
                                  />
                                </TableCell>
                              )}
                              <TableCell>Tanggal</TableCell>
                              {detailRole.branchId == null && <TableCell>Cabang</TableCell>}
                              <TableCell>Pegawai</TableCell>
                              <TableCell>Jam alokasi</TableCell>
                              <TableCell>Sumber</TableCell>
                              {canManageAllocation && <TableCell align="right">Aksi</TableCell>}
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {detailRow.assignments.map((item) => (
                              <TableRow key={item.id} selected={selectedAllocations.includes(item)}>
                                {canManageAllocation && (
                                  <TableCell padding="checkbox">
                                    <Checkbox
                                      size="small"
                                      checked={selectedAllocations.includes(item)}
                                      disabled={
                                        writing ||
                                        hibro.loading ||
                                        item.revision == null ||
                                        (!selectedAllocations.includes(item) &&
                                          selectedAllocations.length >= MAX_DELETE_ALLOCATIONS)
                                      }
                                      onChange={(event) =>
                                        setSelectedAllocations(
                                          event.target.checked
                                            ? [...selectedAllocations, item]
                                            : selectedAllocations.filter((row) => row !== item)
                                        )
                                      }
                                      slotProps={{
                                        input: {
                                          'aria-label': `Pilih alokasi ${item.name ?? item.employee_id}, ${allocationDate(item.work_date)}, ${branchNameOf(branches, item.cabang_id)}`,
                                        },
                                      }}
                                    />
                                  </TableCell>
                                )}
                                <TableCell>{allocationDate(item.work_date)}</TableCell>
                                {detailRole.branchId == null && (
                                  <TableCell>{branchNameOf(branches, item.cabang_id)}</TableCell>
                                )}
                                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                                  {item.name ?? item.employee_id}
                                </TableCell>
                                <TableCell>
                                  {item.allocated_hours} · {item.work_type}
                                </TableCell>
                                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                                  {item.source_note}
                                </TableCell>
                                {canManageAllocation && (
                                  <TableCell align="right">
                                    <Stack direction="row" justifyContent="flex-end" spacing={0.5}>
                                      <Button
                                        size="small"
                                        disabled={writing || hibro.loading || item.revision == null}
                                        onClick={() =>
                                          setAllocationDialog({ action: 'edit', item })
                                        }
                                      >
                                        Ubah
                                      </Button>
                                      <IconButton
                                        size="small"
                                        color="error"
                                        title="Hapus alokasi"
                                        aria-label={`Hapus alokasi ${item.name ?? item.employee_id}, ${allocationDate(item.work_date)}, ${branchNameOf(branches, item.cabang_id)}`}
                                        disabled={writing || hibro.loading || item.revision == null}
                                        onClick={() =>
                                          setAllocationDialog({ action: 'delete', item })
                                        }
                                      >
                                        <Iconify icon="solar:trash-bin-trash-bold" />
                                      </IconButton>
                                    </Stack>
                                  </TableCell>
                                )}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Belum ada alokasi efektif yang dicatat.
                      </Typography>
                    )}
                    {canManageAllocation &&
                      detailRow.assignments.some((item) => item.revision == null) && (
                        <Typography variant="caption" color="text.secondary">
                          Ubah dan hapus alokasi memerlukan pembaruan basis data HRIS.
                        </Typography>
                      )}
                  </Stack>
                )}
              </>
            )}

            {roleDraft && (
              <Stack
                component="fieldset"
                disabled={writing}
                spacing={2.5}
                sx={{ border: 0, m: 0, p: 0, minWidth: 0 }}
              >
                <Stack spacing={0.5} sx={{ overflowWrap: 'anywhere' }}>
                  <Typography variant="subtitle2">{detailRow.role}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {detailRow.campus} · {selectedMonthLabel}
                  </Typography>
                </Stack>
                {!hibro.parametersAvailable && (
                  <Alert severity="warning">
                    Simpan parameter belum aktif: migrasi 17 (hris_save_staffing_parameters) belum
                    terpasang di database HRIS. Jalankan berkas db/hris/17_staffing_parameters.sql
                    lewat SQL Editor Supabase, lalu muat ulang halaman ini.
                  </Alert>
                )}
                <Grid container spacing={2.5}>
                  <Grid size={{ xs: 12, sm: hibro.loaded ? 6 : 12 }}>
                    <TextField
                      fullWidth
                      required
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
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        select
                        label="Bidang"
                        value={roleDraft.division}
                        onChange={(event) => updateRoleDraft({ division: event.target.value })}
                      >
                        <MenuItem value="Belum dipetakan">Belum dipetakan</MenuItem>
                        <MenuItem value={ALL_DIVISIONS}>Semua bidang</MenuItem>
                        {[...new Set([...hibro.divisions, roleDraft.division])]
                          .filter(
                            (division) =>
                              division &&
                              division !== 'Belum dipetakan' &&
                              division !== ALL_DIVISIONS
                          )
                          .map((division) => (
                            <MenuItem key={division} value={division}>
                              {division}
                            </MenuItem>
                          ))}
                      </TextField>
                    </Grid>
                  )}
                </Grid>
                <Divider />
                <StaffingParameterHelp
                  method={roleDraft.method}
                  hibro={hibro.loaded}
                  lastDay={lastDay}
                />
                <Grid container spacing={2.5}>
                  {roleDraft.method === 'ratio' ? (
                    <>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          type="number"
                          label="Standar rasio"
                          helperText="Jumlah santri per petugas."
                          value={roleDraft.studentsPerStaff ?? ''}
                          onChange={(event) =>
                            updateRoleDraft({
                              studentsPerStaff: parseEditableNumber(event.target.value),
                            })
                          }
                          slotProps={{ htmlInput: { min: 0.01, step: 'any' } }}
                        />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          select
                          fullWidth
                          label="Kelompok santri"
                          value={roleDraft.genderGroup ?? ''}
                          onChange={(event) => updateRoleDraft({ genderGroup: event.target.value })}
                        >
                          <MenuItem value="">Semua</MenuItem>
                          <MenuItem value="ikhwan">Ikhwan</MenuItem>
                          <MenuItem value="akhwat">Akhwat</MenuItem>
                        </TextField>
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField
                          fullWidth
                          type="number"
                          label="Proyeksi jumlah santri"
                          helperText={`Berlaku untuk ${selectedMonthLabel}; bulan lain diisi saat dibuka. Kosongkan untuk memakai jumlah aktual bila bulan ini bulan berjalan.`}
                          slotProps={{ htmlInput: { min: 0, step: 1 } }}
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
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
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
                        select
                        label="Basis selisih"
                        value={roleDraft.coverageBasis ?? 'service-days'}
                        onChange={(event) => updateRoleDraft({ coverageBasis: event.target.value })}
                        helperText={
                          roleDraft.coverageBasis === 'monthly'
                            ? 'Selisih = kebutuhan − pegawai unik teralokasi bulan ini.'
                            : 'Selisih = kekurangan pada tanggal layanan tersulit.'
                        }
                      >
                        <MenuItem value="service-days">Per tanggal layanan</MenuItem>
                        <MenuItem value="monthly">Ketersediaan bulanan</MenuItem>
                      </TextField>
                    </Grid>
                  )}
                  {hibro.loaded &&
                    ['ratio', 'structural'].includes(roleDraft.method) &&
                    roleDraft.coverageBasis !== 'monthly' && (
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <StaffingCoverageDaysField
                          value={roleDraft.coverageDaysByMonth?.[monthValue] ?? ''}
                          onChange={(value) =>
                            updateRoleDraft({
                              coverageDaysByMonth: {
                                ...roleDraft.coverageDaysByMonth,
                                [monthValue]: value,
                              },
                            })
                          }
                          error={invalidCoverageDays}
                          lastDay={lastDay}
                          monthLabel={selectedMonthLabel}
                        />
                      </Grid>
                    )}
                  {!hibro.loaded && (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Koreksi manual tersedia"
                        value={roleDraft.manualAdjust ?? ''}
                        onChange={(event) =>
                          updateRoleDraft({
                            manualAdjust: parseEditableNumber(event.target.value),
                          })
                        }
                        slotProps={{ htmlInput: { min: -99, step: 1 } }}
                      />
                    </Grid>
                  )}
                  {roleDraft.method === 'workload' && (
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Hari efektif bulan ini"
                        slotProps={{ htmlInput: { min: 0, max: lastDay, step: 1 } }}
                        value={roleDraft.daysByMonth?.[monthValue] ?? ''}
                        onChange={(event) =>
                          updateRoleDraft({
                            daysByMonth: {
                              ...roleDraft.daysByMonth,
                              [monthValue]: parseEditableNumber(event.target.value),
                            },
                          })
                        }
                      />
                    </Grid>
                  )}
                </Grid>
                {roleDraft.method === 'workload' && (
                  <StaffingWorkloadFields
                    role={roleDraft}
                    demo={!hibro.loaded}
                    onChange={updateRoleDraft}
                    year={year}
                  />
                )}
              </Stack>
            )}

            {!roleDraft && roleCandidates.length > 0 && (
              <Stack spacing={1.5}>
                <Divider />
                <Typography variant="subtitle2">Kandidat terkait</Typography>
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
                          ? `Mulai ${academicMonthLabel(year, candidate.startMonth, candidateUsesAcademicSchedule(candidate))}`
                          : 'Jadwal belum ada'}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Stack>
            )}
          </Stack>
        ) : (
          <Typography color="text.secondary">Pilih baris peran untuk melihat rincian.</Typography>
        )}
      </StaffingFormDialog>

      {['add', 'edit'].includes(allocationDialog?.action) && canManageAllocation && (
        <StaffingAllocationForm
          key={selectedAllocation?.id ?? `${detailRole.key}-${calendarYear}-${monthValue}`}
          period={`${calendarYear}-${String(monthValue).padStart(2, '0')}`}
          context={`${detailRole.role} · ${detailRole.campus} · ${selectedMonthLabel}`}
          // Baris lembaga memilih cabang penugasan per tanggal; baris cabang
          // memakai cabangnya sendiri. Pegawai pemegang jabatan tidak disaring
          // per cabang (dinas lintas cabang).
          branches={detailRole.branchId == null ? branches : null}
          employees={employeesForRole(detailRole)}
          allocation={selectedAllocation}
          latest={latestAssignment}
          onClose={() => setAllocationDialog(null)}
          onSave={(data) =>
            selectedAllocation
              ? changeAllocation('edit', data)
              : runAction(
                  'allocation-save',
                  crypto.randomUUID(),
                  {
                    ...data,
                    branchId: detailRole.branchId ?? data.branchId,
                    jobId: detailRole.jobId,
                  },
                  'hris_staffing_action',
                  true
                )
          }
        />
      )}

      {allocationDialog?.action === 'pattern' && canManageAllocation && (
        <StaffingAllocationPatternForm
          key={`${detailRole.key}-${calendarYear}-${monthValue}`}
          period={`${calendarYear}-${String(monthValue).padStart(2, '0')}`}
          context={`${detailRole.role} · ${detailRole.campus} · ${selectedMonthLabel}`}
          branches={detailRole.branchId == null ? branches : null}
          employees={employeesForRole(detailRole)}
          latest={latestAssignment}
          onClose={() => setAllocationDialog(null)}
          onSave={saveAllocationPattern}
        />
      )}

      {allocationDialog?.action === 'bulk-delete' &&
        allocationDialog.scope === selectionScope &&
        canManageAllocation && (
          <StaffingFormDialog
            title="Hapus alokasi terpilih?"
            titleId="staffing-bulk-delete-allocation-title"
            onClose={() => setAllocationDialog(null)}
            onSubmit={deleteSelectedAllocations}
            submitLabel="Hapus yang dipilih"
            submitColor="error"
            saving={writing}
            disabled={hibro.loading}
            error={allocationDialog.error}
          >
            <Typography variant="body2">
              {allocationDialog.items.length} alokasi untuk {detailRole.role} · {detailRole.campus}{' '}
              · {selectedMonthLabel} akan dihapus dari perhitungan ketersediaan.
            </Typography>
          </StaffingFormDialog>
        )}

      {allocationDialog?.action === 'delete' && canManageAllocation && (
        <StaffingFormDialog
          title="Hapus alokasi harian?"
          titleId="staffing-delete-allocation-title"
          onClose={() => setAllocationDialog(null)}
          submitLabel="Hapus alokasi"
          submitColor="error"
          saving={writing}
          disabled={hibro.loading}
          error={
            allocationDialog.error
              ? 'Alokasi gagal dihapus. Periksa izin atau muat ulang jika data telah berubah.'
              : ''
          }
          onSubmit={async (event) => {
            event.preventDefault();
            if (writing || hibro.loading) return;
            if (await changeAllocation('delete')) setAllocationDialog(null);
            else setAllocationDialog((previous) => ({ ...previous, error: true }));
          }}
        >
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            Alokasi {selectedAllocation.name ?? selectedAllocation.employee_id} pada{' '}
            {allocationDate(selectedAllocation.work_date)} untuk {detailRole.role} ·{' '}
            {detailRole.campus} akan dihapus dari perhitungan ketersediaan.
          </Typography>
        </StaffingFormDialog>
      )}

      {returnDialog.open && plans.some((plan) => plan.id === returnDialog.planId) && (
        <StaffingFormDialog
          title="Kembalikan usulan"
          titleId="staffing-return-title"
          onClose={() => setReturnDialog({ open: false, planId: null, reason: '' })}
          submitLabel="Kembalikan"
          disabled={!returnDialog.reason.trim() || sourceUnavailable || hibro.loading}
          saving={writing}
          error={
            returnError ? 'Usulan gagal dikembalikan. Periksa status usulan dan coba lagi.' : ''
          }
          onSubmit={async (event) => {
            event.preventDefault();
            if (!returnDialog.reason.trim() || writing) return;
            setReturnError(false);
            if (await setPlanStatus(returnDialog.planId, 'returned', returnDialog.reason.trim())) {
              setReturnDialog({ open: false, planId: null, reason: '' });
            } else setReturnError(true);
          }}
        >
          <TextField
            autoFocus
            fullWidth
            multiline
            minRows={3}
            required
            disabled={writing}
            label="Alasan pengembalian"
            value={returnDialog.reason}
            onChange={(event) =>
              setReturnDialog((prev) => ({ ...prev, reason: event.target.value }))
            }
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
        </StaffingFormDialog>
      )}

      {planDialog && (!editingPlan || editingPlan.year === year) && (
        <RequirementPlanDialog
          key={`${year}-${planDialog.fromNeeds ? monthValue : ''}`}
          onClose={() => setPlanDialog(null)}
          onSubmit={submitPlan}
          rows={planRows}
          plan={editingPlan}
          operational={hibro.loaded}
          employees={hibro.employees}
          defaultRoleKey={planDialog.roleKey}
          referenceMonth={planDialog.fromNeeds ? monthValue : undefined}
          year={year}
          academicYear={academicYear}
        />
      )}

      {candidateDialog.open && (
        <CandidateDialog
          key={year}
          onClose={() => setCandidateDialog({ open: false, roleKey: null })}
          onSubmit={submitCandidate}
          rows={manageableRows}
          plans={plans}
          operational={hibro.loaded}
          defaultRoleKey={candidateDialog.roleKey}
          year={year}
          academicYear={academicYear}
        />
      )}
    </DashboardContent>
  );
}
