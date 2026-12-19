import { useSearchParams } from 'react-router';
import { useRef, useMemo, Fragment, useState, useEffect, useCallback } from 'react';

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
import { contractCheck } from 'src/lib/hris/staffing-contracts';
import { EXAMPLE_MANPOWER_POLICY } from 'src/lib/hris/calc/policy-examples';
import {
  monthLastDay,
  invalidCoverageMonths,
  previousAllocationPeriod,
} from 'src/lib/hris/staffing-parameters';
import {
  latestAllocation,
  allocationUsageByBranch,
  summarizeAllocationMonths,
} from 'src/lib/hris/allocation-pattern';
import {
  roleJobId,
  PLAN_LABELS,
  MONTH_LABELS,
  buildRowsCsv,
  monthlySeries,
  shortageLabel,
  summarizeRows,
  computeRoleRow,
  ACADEMIC_MONTHS,
  teacherCalendar,
  campusNeedMatrix,
  scopedRoleForKey,
  computeProposalRow,
  academicMonthLabel,
  staffingParameters,
  ALL_BRANCHES_CAMPUS,
  academicCalendarYear,
  proposalAppliesInMonth,
  proposalFirstMonthLabel,
} from 'src/lib/hris/staffing-scenario';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

import StaffingFormDialog from './staffing-form-dialog';
import CandidateUpdateDialog from './candidate-update-dialog';
import StaffingParameterHelp from './staffing-parameter-help';
import RequirementPlanDialog from './requirement-plan-dialog';
import StaffingAllocationForm from './staffing-allocation-form';
import StaffingParameterMonths from './staffing-parameter-months';
import StaffingTeacherCalendar from './staffing-teacher-calendar';
import CandidateDialog, { CANDIDATE_STAGES } from './candidate-dialog';
import StaffingCoverageDaysField from './staffing-coverage-days-field';
import StaffingNeedsTable, { StatusChip } from './staffing-needs-table';
import StaffingAllocationPatternForm from './staffing-allocation-pattern-form';
import StaffingAllocationMonthsDialog from './staffing-allocation-months-dialog';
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
  { id: 'anggaran', label: 'Anggaran Upah' },
];

const PLAN_COLORS = {
  draft: 'default',
  submitted: 'info',
  reviewed: 'info',
  approved: 'success',
  returned: 'warning',
};
const ALL_DIVISIONS = 'Semua bidang';
// Nilai filter cabang bawaan: semua cabang terlihat. Chip-nya tidak
// dipajang saat filter masih nilai ini (mengikuti perilaku chip bidang/
// jabatan), hanya muncul saat cabang tertentu dipilih.
const ALL_SCOPES = 'Semua cabang';
// Label cakupan usulan/kandidat jabatan lintas cabang (master tanpa cabang).
const CROSS_BRANCH_CAMPUS = 'Lintas cabang';
const MAX_DELETE_ALLOCATIONS = 200;
const SAVE_ALLOCATION_SERVICES = 'hris_save_staffing_allocation_services';
// Data HIBRO dianggap basi setelah 5 menit; halaman menyegarkannya otomatis
// saat tab kembali aktif, tanpa tombol muat ulang.
const HIBRO_STALE_MS = 5 * 60 * 1000;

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

/**
 * Sel matriks kebutuhan cabang × bulan. Angka mengikuti penjumlahan sebagian
 * (belum terhitung tidak dianggap nol); penanda hanya lewat tooltip hover,
 * tanpa simbol pada angka — mengikuti konvensi tabel kebutuhan.
 */
function MatrixCell({ cell, selected, strong = false, job = false }) {
  const value = cell.total === null ? '—' : cell.total.toLocaleString('id-ID');
  const hint = job
    ? cell.total === null
      ? 'Belum dapat dihitung bulan ini.'
      : ''
    : cell.roles === 0
      ? 'Belum ada jabatan dalam cakupan filter untuk cabang ini.'
      : cell.missing > 0
        ? `${cell.missing} jabatan belum terhitung bulan ini.`
        : '';
  return (
    <TableCell
      align="right"
      sx={{
        ...(selected ? { bgcolor: 'action.hover' } : {}),
        ...(strong ? { fontWeight: 600, borderTop: '1px solid', borderColor: 'divider' } : {}),
      }}
    >
      {hint ? (
        <Tooltip title={hint}>
          <span>{value}</span>
        </Tooltip>
      ) : (
        value
      )}
    </TableCell>
  );
}

/**
 * Chip cakupan penugasan untuk dialog rincian jabatan: lokasi kerja dan
 * cabang dalam cakupan tugas tanpa penempatan, dari alokasi bulan terpilih.
 */
function AssignmentScopeChips({ assignments, branches }) {
  const locationIds = [...new Set(assignments.map((item) => item.cabang_id))];
  const serviceBranchIds = [
    ...new Set(assignments.flatMap((item) => item.serviceBranchIds ?? [])),
  ];
  if (serviceBranchIds.length === 0 && locationIds.length <= 1) return null;

  return (
    <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center">
      <Chip
        size="small"
        color="primary"
        variant="outlined"
        icon={<Iconify icon="solar:home-2-outline" width={14} />}
        label={`Lokasi kerja: ${locationIds
          .map((id) => branchNameOf(branches, id))
          .join(', ')}`}
        sx={{ maxWidth: '100%', '& .MuiChip-label': { overflowWrap: 'anywhere' } }}
      />
      {serviceBranchIds.length > 0 && (
        <Tooltip title="Cabang dalam cakupan tugas tanpa penempatan; jam kerja tercatat di lokasi kerja.">
          <Chip
            size="small"
            color="warning"
            variant="outlined"
            icon={<Iconify icon="solar:notes-bold-duotone" width={14} />}
            label={`Cakupan tugas: ${serviceBranchIds
              .map((id) => branchNameOf(branches, id))
              .join(', ')}`}
            sx={{ maxWidth: '100%', '& .MuiChip-label': { overflowWrap: 'anywhere' } }}
          />
        </Tooltip>
      )}
    </Stack>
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
  const [parameterScope, setParameterScope] = useState('month');
  const [expandedMatrix, setExpandedMatrix] = useState(() => new Set());
  const [parameterError, setParameterError] = useState('');
  const [parameterSaved, setParameterSaved] = useState('');
  const [allocationDialog, setAllocationDialog] = useState(null);
  const [allocationSelection, setAllocationSelection] = useState(null);
  const [allocationResult, setAllocationResult] = useState(null);
  const [planDialog, setPlanDialog] = useState(null);
  const [pendingPlanSubmission, setPendingPlanSubmission] = useState(null);
  const [candidateDialog, setCandidateDialog] = useState({ open: false, roleKey: null });
  const [candidateEdit, setCandidateEdit] = useState(null);
  const [returnDialog, setReturnDialog] = useState({ open: false, planId: null, reason: '' });
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [writing, setWriting] = useState(false);
  const [returnError, setReturnError] = useState(false);
  const writeLock = useRef(false);
  const hibroRequested = useRef(null);
  const loadRequest = useRef(0);
  const loadedAt = useRef(0);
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
        const [data, savedParameters, calendar] = await Promise.all([
          hrisRpc('hris_staffing_workspace_with_contracts', args).catch((error) => {
            if (error.cause?.code !== 'PGRST202') throw error;
            return hrisRpc('hris_staffing_workspace_with_services', args).catch((legacyError) => {
              if (legacyError.cause?.code !== 'PGRST202') throw legacyError;
              return hrisRpc('hris_staffing_workspace', args);
            });
          }),
          hrisRpc('hris_get_staffing_parameters', args).catch((error) => {
            if (error.cause?.code === 'PGRST202') return null;
            throw error;
          }),
          hrisRpc('hris_staffing_calendar', args).catch((error) => ({
            retry: error.cause?.code !== 'PGRST202',
            issue: error.cause?.code === 'PGRST202'
              ? 'Pasang SQL 65 setelah 64 untuk menggunakan kalender guru HIBRO.'
              : 'Kalender guru tidak dapat dimuat. Periksa koneksi dan mandat.',
          })),
        ]);
        if (request !== loadRequest.current) return;
        if (!data.branches.length) throw new Error('Akun ini belum memiliki mandat manpower.');
        const branchList = data.branches.map((branch) => ({ ...branch, name: branch.cabang }));
        const branchById = new Map(branchList.map((branch) => [branch.id, branch]));
        const parametersByRole = new Map(savedParameters?.map((item) => [item.roleKey, item]));
        setScopeFilter((previous) => ({
          ...previous,
          campus: branchList.some((branch) => branch.name === previous.campus)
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
            plan.branchId === null ? { ...plan, campus: CROSS_BRANCH_CAMPUS } : plan
          )
        );
        setCandidates(
          data.candidates.map((candidate) => ({
            ...candidate,
            campus: candidate.roleKey?.startsWith('null:')
              ? CROSS_BRANCH_CAMPUS
              : candidate.campus,
            year: requestedYear,
          }))
        );
        setHibro({
          loading: false,
          loaded: true,
          year: requestedYear,
          error: '',
          calendar,
          contracts: data.contracts,
          employees: data.employees.map((employee) => ({
            ...employee,
            contract: data.contracts?.[employee.id],
          })),
          students: data.students,
          allocations: data.allocations.map((allocation) => ({
            ...allocation,
            contractCheck: contractCheck(data.contracts?.[allocation.employee_id], [allocation.work_date]),
            serviceBranchIds: data.allocationServices?.[allocation.id] ?? [],
          })),
          allocationServicesAvailable: data.allocationServices != null,
          divisions: data.divisions,
          lembaga: data.lembaga ?? null,
          parametersAvailable: savedParameters !== null,
        });
        loadedAt.current = Date.now();
      } catch (error) {
        if (request !== loadRequest.current) return;
        const message = `Gagal memuat data HIBRO: ${error?.message ?? 'kesalahan tidak diketahui'}`;
        if (hibro.loaded && hibro.year === requestedYear) {
          // Penyegaran gagal: data terakhir tetap dipajang. Perbarui stempel
          // waktu agar percobaan berikutnya menunggu ambang basi, bukan
          // berulang setiap kali tab kembali aktif.
          loadedAt.current = Date.now();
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
          setPendingPlanSubmission(null);
          setCandidateDialog({ open: false, roleKey: null });
          setReturnDialog({ open: false, planId: null, reason: '' });
          setDeleteDialog(null);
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

  // Pemulihan tanpa tombol: bila pemuatan sebelumnya gagal, coba lagi
  // otomatis saat jaringan kembali atau tab ini kembali aktif. Data yang
  // sudah termuat disegarkan saat sudah basi (HIBRO_STALE_MS) selama tidak
  // ada draf/dialog yang sedang dibuka, supaya tidak menimpa pekerjaan
  // yang belum disimpan.
  useEffect(() => {
    const editing =
      writing ||
      Boolean(roleDraft) ||
      Boolean(allocationDialog) ||
      Boolean(planDialog) ||
      Boolean(pendingPlanSubmission) ||
      candidateDialog.open ||
      Boolean(candidateEdit) ||
      returnDialog.open;
    const attempt = () => {
      if (document.visibilityState !== 'visible' || hibro.loading || editing) return;
      if (!hibro.loaded || hibro.calendar?.retry || Date.now() - loadedAt.current >= HIBRO_STALE_MS) {
        loadHibro(year);
      }
    };
    const onOnline = () => {
      if (!hibro.loading && (!hibro.loaded || (!editing && hibro.calendar?.retry))) loadHibro(year);
    };
    document.addEventListener('visibilitychange', attempt);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', attempt);
      window.removeEventListener('online', onOnline);
    };
  }, [
    hibro.loading,
    hibro.loaded,
    hibro.calendar?.retry,
    year,
    loadHibro,
    writing,
    roleDraft,
    allocationDialog,
    planDialog,
    pendingPlanSubmission,
    candidateDialog.open,
    candidateEdit,
    returnDialog.open,
  ]);

  // ------------------------------------------------------------------
  // Filter inline: tahun & bulan tersimpan di URL, cakupan (cabang/bidang/
  // jabatan/cari) di state. Semua diterapkan langsung tanpa dialog.
  // ------------------------------------------------------------------
  const resetTransientState = () => {
    setDetailKey(null);
    setRoleDraft(null);
    setParameterScope('month');
    setAllocationDialog(null);
  };
  const setUrlParam = (key, value) => {
    const next = new URLSearchParams(window.location.search);
    next.set(key, value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  const changeYear = (event) => {
    if (event.target.value === String(year)) return;
    resetTransientState();
    setUrlParam('tahun', event.target.value);
  };
  const changeMonth = (event) => {
    if (event.target.value === String(monthValue)) return;
    resetTransientState();
    setUrlParam('bulan', event.target.value);
  };
  const applyScope = (patch) => {
    resetTransientState();
    setScopeFilter((previous) => ({ ...previous, ...patch }));
  };

  // Perluas ciutkan baris cabang pada matriks Pemetaan Kebutuhan.
  const toggleMatrixCampus = (campus) => {
    setExpandedMatrix((previous) => {
      const next = new Set(previous);
      if (next.has(campus)) next.delete(campus);
      else next.add(campus);
      return next;
    });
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
        calendar: hibro.calendar,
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

  // Kampus tampilan mengikuti tempat pegawai bertugas DAN cabang dalam
  // cakupan tugasnya: jabatan tanpa cabang master muncul di kedua sisi —
  // cabang lokasi kerja maupun cabang yang dilayani tanpa penempatan —
  // dengan keterangan chip pada rinciannya. Tanpa alokasi, jabatan belum
  // terpetakan ke cabang mana pun.
  const displayedRows = useMemo(
    () =>
      allRows.map((row) => {
        if (row.campus !== ALL_BRANCHES_CAMPUS) return { ...row, campusNames: [row.campus] };
        const campusNames = [
          ...new Set(
            (row.availableByMonth ?? [])
              .flat()
              .flatMap((item) => [
                branchNameOf(branches, item.cabang_id),
                ...(item.serviceBranchIds ?? []).map((id) => branchNameOf(branches, id)),
              ])
          ),
        ].filter((name) => name !== '—');
        return {
          ...row,
          campusNames,
          campus: campusNames.length
            ? campusNames.join(', ')
            : 'Belum ada lokasi kerja',
        };
      }),
    [allRows, branches]
  );

  const searchLower = filter.search.trim().toLowerCase();
  const scopeMatchedRows = useMemo(
    () =>
      displayedRows.filter(
        (row) =>
          (filter.division === ALL_DIVISIONS || row.division === filter.division) &&
          (!filter.job || row.role === filter.job) &&
          (searchLower === '' || `${row.role} ${row.campus}`.toLowerCase().includes(searchLower))
      ),
    [displayedRows, filter.division, filter.job, searchLower]
  );
  const filteredRows = useMemo(
    () =>
      scopeMatchedRows.filter(
        (row) => filter.campus === ALL_SCOPES || row.campusNames.includes(filter.campus)
      ),
    [scopeMatchedRows, filter.campus]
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

  // Opsi filter cabang: default "Semua cabang" + daftar cabang.
  const campusOptions = useMemo(
    () => [
      ALL_SCOPES,
      ...(branches.length > 0
        ? branches.map((branch) => branch.name)
        : Array.from(
            new Set(
              roles
                .map((role) => role.campus)
                .filter((campus) => campus !== ALL_BRANCHES_CAMPUS)
            )
          )),
    ],
    [branches, roles]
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

  // Opsi tahun & jabatan untuk filter inline: nilai aktif tetap tampil
  // meski tidak ada di daftar (mis. tahun URL belum ada di tahunAjaran).
  const inlineYearOptions = yearOptions.some((option) => option.value === filter.year)
    ? yearOptions
    : [{ value: filter.year, label: academicYear }, ...yearOptions];
  const jobOptions = useMemo(
    () => [...new Set(roles.map((role) => role.role))].sort((a, b) => a.localeCompare(b, 'id')),
    [roles]
  );
  const jobChoices = jobOptions.includes(filter.job) || !filter.job
    ? jobOptions
    : [filter.job, ...jobOptions];

  // Matriks kebutuhan per cabang × bulan untuk tab Ringkasan: jabatan tanpa
  // cabang master menempel pada cabang lokasi kerjanya; total menghitung
  // setiap jabatan sekali.
  const needMatrix = useMemo(() => {
    if (filter.campus !== ALL_SCOPES) {
      return campusNeedMatrix(filteredRows, [filter.campus]);
    }
    return campusNeedMatrix(filteredRows, campusOptions.filter((campus) => campus !== ALL_SCOPES));
  }, [campusOptions, filter.campus, filteredRows]);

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
    // Key usulan cabang untuk jabatan global diturunkan dari baris lembaga
    // (`null:<jobId>`) agar mandat dan jobId mengikuti jabatan tersebut.
    const role = scopedRoleForKey(roles, branches, payload.roleKey);
    // Cabang tujuan dipilih di dialog: lembaga (null) untuk jabatan tanpa
    // cabang, atau cabang tertentu termasuk untuk jabatan global HIBRO.
    const branchId =
      payload.branchId === undefined
        ? role?.branchId ?? null
        : payload.branchId;
    const branch = branchId == null ? null : branches.find((item) => item.id === branchId);
    const manages =
      Boolean(role) &&
      (branchId == null
        ? role.branchId == null && Boolean(role.canManage) && Boolean(hibro.lembaga?.can_manage)
        : (role.branchId == null || role.branchId === branchId) &&
          Boolean(branch?.can_manage));
    if (!manages || sourceUnavailable || hibro.loading || writing || role.year !== year) {
      throw new Error('Data atau mandat jabatan belum siap. Muat ulang halaman lalu coba lagi.');
    }
    const id = payload.id ?? requestId;
    return runAction(
      payload.id ? 'edit' : 'create',
      id,
      { ...payload, branchId, jobId: role.jobId, year },
      'hris_staffing_action',
      true
    );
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

  // Hapus usulan draft beserta kandidatnya. Server menolak status selain draft
  // dan memeriksa mandat manpower.manage pada cakupan cabang usulan.
  const deletePlan = async (id) => {
    if (sourceUnavailable || hibro.loading || writing || writeLock.current) return false;
    if (!plans.some((plan) => plan.id === id && plan.status === 'draft')) return false;
    writeLock.current = true;
    setWriting(true);
    try {
      await hrisRpc('hris_staffing_delete_proposal', { p_id: id });
      await loadHibro(year);
      return true;
    } catch (error) {
      if (error.cause?.code === 'PGRST202') {
        setDeleteDialog((previous) => ({
          ...previous,
          error:
            'Hapus usulan belum aktif: migrasi 22 (22_staffing_delete_draft_proposal.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.',
        }));
      } else {
        setDeleteDialog((previous) => ({
          ...previous,
          error: 'Usulan gagal dihapus. Pastikan usulan masih berstatus draft dan Anda memiliki mandat kelola.',
        }));
      }
      return false;
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };

  const submitCandidate = async (payload, id) => {
    if (sourceUnavailable) return false;
    if (hibro.loaded) return runAction('candidate-create', payload.planId, { ...payload, id });
    setCandidates((prev) => [...prev, { ...payload, id, year }]);
    return true;
  };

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

  const detailRow = detailKey ? displayedRows.find((row) => row.key === detailKey) : null;
  const detailRole = detailKey ? roles.find((role) => role.key === detailKey) : null;
  const canManageAllocation =
    detailRow && detailRole?.canManage && hibro.loaded && !sourceUnavailable;
  const selectedAllocation = allocationDialog?.item;
  const allocationPeriod = `${calendarYear}-${String(monthValue).padStart(2, '0')}`;
  const serviceBranches = hibro.allocationServicesAvailable ? branches : undefined;
  const previousPeriod = previousAllocationPeriod(year, monthValue);
  const copySourceAllocations =
    previousPeriod && detailRole
      ? hibro.allocations.filter(
          (item) =>
            item.jabatan_id === detailRole.jobId &&
            (detailRole.branchId == null || item.cabang_id === detailRole.branchId) &&
            String(item.work_date).slice(0, 7) === previousPeriod.key
        )
      : [];
  const copySourceEmployeeCount = new Set(
    copySourceAllocations.map((item) => item.employee_id)
  ).size;
  const selectionScope = `${detailKey}:${allocationPeriod}`;
  const selectableAllocations = canManageAllocation
    ? detailRow.recordedAssignments.filter((item) => item.revision != null)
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
  // Hapus seluruh alokasi pegawai/jabatan/cabang pada bulan-bulan terpilih
  // dari dialog "Bulan bertugas" (bisa lintas bulan dalam satu tahun ajaran).
  const deleteAllocationMonths = async (items) => {
    if (writeLock.current || hibro.loading || !canManageAllocation) {
      throw new Error('Data HIBRO belum siap. Muat ulang halaman lalu coba lagi.');
    }
    writeLock.current = true;
    setWriting(true);
    try {
      let result;
      try {
        result = await hrisRpc('hris_staffing_bulk_delete_allocation_range', {
          p_data: {
            year,
            jobId: detailRole.jobId,
            branchId: detailRole.branchId,
            items: items.map(({ id, revision }) => ({ id, revision })),
          },
        });
      } catch (error) {
        if (error.cause?.code === 'PGRST202') {
          throw new Error(
            'Penghapusan alokasi lintas bulan belum aktif: migrasi 20 (20_staffing_cross_month_allocations.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.'
          );
        }
        throw error;
      }
      await loadHibro(year);
      setAllocationSelection(null);
      setAllocationDialog(null);
      setAllocationResult({ ...result, roleKey: detailRole.key, year, month: monthValue });
      return true;
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };
  const copyPreviousAllocations = async (event) => {
    event.preventDefault();
    if (writeLock.current || hibro.loading || !canManageAllocation || !previousPeriod) return;
    writeLock.current = true;
    setWriting(true);
    try {
      const result = await hrisRpc('hris_staffing_copy_month_allocations', {
        p_data: {
          year,
          jobId: detailRole.jobId,
          branchId: detailRole.branchId,
          fromPeriod: previousPeriod.key,
          toPeriod: allocationPeriod,
        },
      });
      await loadHibro(year);
      setAllocationDialog(null);
      setAllocationResult({
        ...result,
        roleKey: detailRole.key,
        year,
        month: monthValue,
        copiedFrom: { period: previousPeriod.key, label: previousPeriod.label },
      });
    } catch (error) {
      if (error.cause?.code === 'PGRST202') {
        setAllocationDialog((previous) => ({
          ...previous,
          error:
            'Fitur salin bulan sebelumnya belum aktif: migrasi 20 (20_staffing_cross_month_allocations.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.',
        }));
      } else {
        setAllocationDialog((previous) => ({ ...previous, error: error.message }));
      }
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
      action === 'edit' && serviceBranches
        ? SAVE_ALLOCATION_SERVICES
        : 'hris_staffing_change_allocation',
      action === 'edit'
    );
  const saveAllocationPattern = async (payload) => {
    if (writeLock.current || hibro.loading || !hibro.loaded || hibro.year !== year) {
      throw new Error('Data HIBRO belum siap. Muat ulang halaman lalu coba lagi.');
    }
    writeLock.current = true;
    setWriting(true);
    try {
      const branchId = detailRole.branchId ?? payload.branchId;
      const crossMonth = payload.dates.some((date) => date.slice(0, 7) !== allocationPeriod);
      const data = { ...payload, branchId, jobId: detailRole.jobId, year };
      let result;
      try {
        result = serviceBranches
          ? await hrisRpc(SAVE_ALLOCATION_SERVICES, {
              p_action: crossMonth ? 'range' : 'pattern',
              p_id: null,
              p_data: data,
            })
          : await hrisRpc(
              crossMonth ? 'hris_staffing_bulk_allocation_range' : 'hris_staffing_bulk_allocation',
              { p_data: data }
            );
      } catch (error) {
        if (crossMonth && error.cause?.code === 'PGRST202') {
          throw new Error(
            'Penyimpanan alokasi lintas bulan belum aktif: migrasi 20 (20_staffing_cross_month_allocations.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.'
          );
        }
        throw error;
      }
      await loadHibro(year);
      setAllocationResult({
        ...result,
        roleKey: detailRole.key,
        year,
        month: monthValue,
        monthly: summarizeAllocationMonths(payload.dates, result.skippedDates ?? []),
      });
    } finally {
      writeLock.current = false;
      setWriting(false);
    }
  };
  // Menyimpan satu nilai alokasi ke beberapa bulan sekaligus dari form
  // Tambah/Ubah alokasi harian. Tambah memakai RPC rentang; Ubah memakai RPC
  // yang mengubah baris saat ini lalu membuat alokasi baru di bulan lain.
  const saveAllocationMonths = async (action, payload) => {
    if (writeLock.current || hibro.loading || !hibro.loaded || hibro.year !== year) {
      throw new Error('Data HIBRO belum siap. Muat ulang halaman lalu coba lagi.');
    }
    writeLock.current = true;
    setWriting(true);
    try {
      const branchId = detailRole.branchId ?? payload.branchId;
      const common = {
        year,
        branchId,
        jobId: detailRole.jobId,
        employeeId: payload.employeeId,
        workType: payload.workType,
        capacityHours: payload.capacityHours,
        allocatedHours: payload.allocatedHours,
        serviceBranchIds: payload.serviceBranchIds,
        note: payload.note,
      };
      let result;
      try {
        const editing = action === 'edit';
        const data = {
          ...common,
          dates: payload.dates,
          ...(editing && {
            currentId: selectedAllocation.id,
            revision: selectedAllocation.revision,
            workDate: payload.workDate,
          }),
        };
        result = serviceBranches
          ? await hrisRpc(SAVE_ALLOCATION_SERVICES, {
              p_action: editing ? 'edit-range' : 'range',
              p_id: editing ? selectedAllocation.id : null,
              p_data: data,
            })
          : await hrisRpc(
              editing ? 'hris_staffing_apply_allocation_range' : 'hris_staffing_bulk_allocation_range',
              { p_data: data }
            );
      } catch (error) {
        if (error.cause?.code === 'PGRST202') {
          throw new Error(
            'Penyimpanan alokasi lintas bulan belum aktif: migrasi 20 (20_staffing_cross_month_allocations.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.'
          );
        }
        throw error;
      }
      await loadHibro(year);
      setAllocationResult({
        ...result,
        roleKey: detailRole.key,
        year,
        month: monthValue,
        monthly: summarizeAllocationMonths(payload.dates, result.skippedDates ?? []),
      });
      return true;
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
  // Baris yang boleh diubah akun ini: hanya jabatan pada cabang (atau
  // lembaga) dengan mandat manpower.manage dan data HIBRO sudah termuat.
  // Akun tanpa mandat tulis mendapat tampilan baca saja (server tetap
  // menolak semua RPC tulis).
  const manageableRows = allRows.filter((row) => {
    if (sourceUnavailable) return false;
    const role = roles.find((item) => item.key === row.key);
    if (role?.canManage) return true;
    // Jabatan global (tanpa cabang) boleh diusulkan untuk cabang tertentu
    // selama akun memegang mandat kelola pada cabang tersebut.
    return Boolean(role && role.branchId == null && branches.some((branch) => branch.can_manage));
  });
  // Pilihan kandidat: jabatan global dapat direkrut untuk cabang mana pun
  // yang akun berwenang mengelola, memakai key cabang (sama dengan usulan
  // cabangnya) agar tautan usulan dan kandidat cocok.
  const candidateRows = (() => {
    const list = [];
    for (const row of manageableRows) {
      const role = roles.find((item) => item.key === row.key);
      if (!role) continue;
      if (role.branchId != null) {
        list.push(row);
        continue;
      }
      if (role.canManage) list.push(row);
      for (const branch of branches) {
        if (!branch.can_manage || !role.jobId) continue;
        list.push({
          ...row,
          key: `${branch.id}:${role.jobId}`,
          branchId: branch.id,
          campus: branch.name ?? branch.cabang ?? '',
        });
      }
    }
    return list.sort(
      (a, b) =>
        (a.role ?? '').localeCompare(b.role ?? '', 'id') ||
        (a.campus ?? '').localeCompare(b.campus ?? '', 'id') ||
        (a.key ?? '').localeCompare(b.key ?? '', 'id')
    );
  })();
  const planActionsFor = (plan) => {
    const scope = scopedRoleForKey(roles, branches, plan.roleKey);
    const own = hibro.loaded && Boolean(scope?.canManage) && plan.createdByMe;
    const editable = ['draft', 'returned'].includes(plan.status);
    // Mandat hapus mengikuti cakupan cabang usulan (server memeriksa
    // hris_has_permission('manpower.manage', cabang_id)). Jangan bergantung
    // hanya pada pencocokan roleKey karena usulan lama untuk jabatan master
    // tanpa cabang bisa memakai roleKey cabang yang tidak lagi ada di daftar
    // jabatan setelah migrasi 16.
    const canManageScope =
      plan.branchId == null
        ? Boolean(hibro.lembaga?.can_manage)
        : Boolean(branches.find((branch) => branch.id === plan.branchId)?.can_manage);
    return {
      canEdit: own && editable,
      canSubmit: own && editable,
      canDelete: hibro.loaded && plan.status === 'draft' && canManageScope,
      canReview:
        hibro.loaded && plan.status === 'submitted' && Boolean(scope?.canReview) && !plan.createdByMe,
      canApprove:
        hibro.loaded && plan.status === 'reviewed' && Boolean(scope?.canApprove) && !plan.createdByMe,
    };
  };
  const hasPlanActions = plans.some((plan) =>
    Object.values(planActionsFor(plan)).some(Boolean)
  );
  const candidateActionsFor = (candidate) => {
    const scope = scopedRoleForKey(roles, branches, candidate.roleKey);
    const canEdit =
      hibro.loaded && !candidate.employeeId && Boolean(scope?.canManage);
    return {
      canEdit,
      canLink:
        canEdit &&
        candidate.stage === 'accepted' &&
        plans.some((plan) => plan.id === candidate.planId && plan.status === 'approved'),
    };
  };
  const hasCandidateActions = candidates.some((candidate) =>
    Object.values(candidateActionsFor(candidate)).some(Boolean)
  );
  const hasScopedWriteRole =
    roles.some((role) => role.canManage || role.canReview || role.canApprove) ||
    branches.some(
      (branch) => branch.can_manage || branch.can_review || branch.can_approve
    ) ||
    Boolean(
      hibro.lembaga?.can_manage || hibro.lembaga?.can_review || hibro.lembaga?.can_approve
    );
  const readOnlyViewer =
    hibro.loaded && !sourceUnavailable && roles.length > 0 && !hasScopedWriteRole;
  const needsKeys = new Set(needsRows.map((row) => row.key));
  // Usulan mengikuti cabang master jabatan. Label lokasi kerja di tabel
  // kebutuhan dapat berubah mengikuti alokasi jabatan lintas cabang.
  const filteredPlanRows = manageableRows.filter((row) => needsKeys.has(row.key));
  const editingPlan = planDialog?.plan;
  // Usulan cabang untuk jabatan global memakai baris peran lembaga
  // (`null:<jobId>`) sebagai dasar dialog, dengan cabang dari usulan.
  const editingRow = editingPlan
    ? (() => {
        const direct = manageableRows.find((row) => row.key === editingPlan.roleKey);
        if (direct) return direct;
        const jobId = roleJobId(editingPlan.roleKey);
        const base = roles.find((role) => role.branchId == null && role.jobId === jobId);
        return base ? manageableRows.find((row) => row.key === base.key) ?? null : null;
      })()
    : null;
  const planRows = editingPlan
    ? editingRow
      ? [editingRow]
      : []
    : planDialog?.fromNeeds
      ? filteredPlanRows
      : manageableRows;
  const planReferenceMonth =
    planDialog?.fromNeeds || requestedMonth === monthValue
      ? monthValue
      : academicCalendarYear(year, nowMonth) === nowYear
        ? nowMonth
        : monthValue;
  const getPlanMonthRows = useCallback(
    (key, snapshot, months) => {
      // Key cabang untuk jabatan global diturunkan dari peran lembaga agar
      // kebutuhan dan ketersediaan dihitung untuk cabang pilihan.
      const role = scopedRoleForKey(roles, branches, key);
      if (!role) return [];
      return months.map((month) => ({
        month,
        ...(snapshot
          ? computeProposalRow(role, snapshot, month, context)
          : computeRoleRow(role, month, context)),
      }));
    },
    [roles, branches, context]
  );
  const planToSubmit = pendingPlanSubmission
    ? plans.find((plan) => plan.id === pendingPlanSubmission.id && planActionsFor(plan).canSubmit)
    : null;
  const requestPlanSubmission = (plan) => {
    const months = ACADEMIC_MONTHS.filter((month) => proposalAppliesInMonth(plan, month));
    const missing = getPlanMonthRows(plan.roleKey, plan, months).filter((row) => row.need == null);
    if (!months.length || missing.length) {
      const labels = plan.schedule.academic ? months : [...months].sort((a, b) => a - b);
      setPendingPlanSubmission({
        id: plan.id,
        noActiveMonth: !months.length,
        months: labels
          .filter((month) => missing.some((row) => row.month === month))
          .map((month) => academicMonthLabel(year, month, Boolean(plan.schedule.academic))),
      });
      return;
    }
    setPlanStatus(plan.id, 'submitted');
  };
  const roleCandidates = detailRow
    ? candidates.filter((candidate) => candidate.roleKey === detailRow.key)
    : [];
  const planLabel = (planId) => {
    const plan = plans.find((item) => item.id === planId);
    if (!plan) return '—';
    return `+${plan.tambahan} · mulai ${proposalFirstMonthLabel(year, plan)}`;
  };
  const candidateUsesAcademicSchedule = (candidate) => {
    const plan = plans.find((item) => item.id === candidate.planId);
    return plan ? Boolean(plan.schedule?.academic) : true;
  };
  const deletingPlan = deleteDialog
    ? plans.find((plan) => plan.id === deleteDialog.planId && plan.status === 'draft')
    : null;
  const deletingPlanCandidateCount = deletingPlan
    ? candidates.filter((candidate) => candidate.planId === deletingPlan.id).length
    : 0;

  const parseEditableNumber = (value) =>
    value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const lastDay = monthLastDay(year, monthValue);
  const invalidCoverageMonthList =
    hibro.loaded && roleDraft ? invalidCoverageMonths(roleDraft.coverageDaysByMonth, year) : [];
  const invalidCoverageDays = invalidCoverageMonthList.includes(monthValue);
  const firstInvalidCoverageMonth = invalidCoverageMonthList[0] ?? null;
  const calendarDraft = roleDraft && teacherCalendar(roleDraft, hibro.calendar);
  const invalidRoleDraft =
    !roleDraft?.method ||
    Boolean(calendarDraft?.issue) ||
    invalidCoverageMonthList.length > 0 ||
    (roleDraft.method === 'workload' && roleDraft.activities?.some(isActivityScheduleReversed)) ||
    sourceUnavailable;

  const saveRoleParameters = async (event) => {
    event.preventDefault();
    if (writeLock.current) return;
    if (calendarDraft?.issue) {
      setParameterError(calendarDraft.issue);
      return;
    }
    // Setiap kondisi yang memblokir penyimpanan wajib dilaporkan: guard senyap
    // atau tombol nonaktif tanpa pesan menimbulkan kesan "tidak tersimpan".
    const blockReason = !roleDraft?.method
      ? 'Pilih metode kebutuhan (rasio, beban kerja, atau posisi struktural) sebelum menyimpan.'
      : !hibro.parametersAvailable
        ? 'Penyimpanan belum aktif: migrasi 17 (17_staffing_parameters.sql) belum terpasang di database HRIS. Jalankan berkas itu lewat SQL Editor Supabase, lalu muat ulang halaman.'
        : hibro.loading
          ? 'Selesaikan pemuatan data HIBRO terlebih dahulu, lalu simpan lagi.'
          : sourceUnavailable || roleDraft.year !== year
            ? 'Data HIBRO untuk tahun ajaran ini belum termuat. Tunggu pemuatan ulang otomatis selesai atau buka ulang halaman, lalu simpan lagi.'
            : !roleDraft.canManage
              ? 'Mandat Anda tidak mengizinkan perubahan parameter untuk jabatan ini.'
              : firstInvalidCoverageMonth
                ? `Perbaiki Tanggal layanan ${academicMonthLabel(year, firstInvalidCoverageMonth)}: isi angka tanggal 1–${monthLastDay(year, firstInvalidCoverageMonth)}, dipisah koma.`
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
      policy: calendarDraft ? { ...roleDraft.policy, teacherCalendar: calendarDraft } : roleDraft.policy,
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
        <Stack spacing={1} alignItems="flex-start" sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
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
            {readOnlyViewer && (
              <Chip size="small" variant="outlined" color="default" label="Hanya lihat" />
            )}
          </Stack>
          <Typography variant="h4" component="h1">
            Man Power Planning
          </Typography>
        </Stack>

        {hibro.loaded && !hibro.contracts && (
          <Alert severity="warning">Pasang SQL 66 untuk memeriksa periode kontrak pegawai.</Alert>
        )}
        {hibro.loaded && Object.values(hibro.contracts ?? {}).some((c) => c.provisional) && (
          <Alert severity="info">
            Sebagian pegawai belum memiliki data kontrak. Alokasi mereka memakai tanggal masuk HIBRO sementara.
          </Alert>
        )}
        {hibro.allocations?.some((a) => a.contractCheck.blocked) && (
          <Alert severity="warning">
            Ada alokasi di luar periode kerja pada tahun ajaran ini. Jam dan orangnya tidak dihitung.
            Periksa rincian alokasi pada tab Kebutuhan.
          </Alert>
        )}

        {hibro.error ? (
          <Alert severity="warning">
            {hibro.error}
            {!hibro.loaded
              ? ' Halaman akan mencoba memuat ulang otomatis saat jaringan atau tab ini aktif kembali.'
              : ''}
          </Alert>
        ) : null}

        <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center">
          <TextField
            select
            size="small"
            label="Tahun Ajaran"
            value={String(year)}
            onChange={changeYear}
            disabled={hibro.loading || writing}
            sx={{ minWidth: 160 }}
          >
            {inlineYearOptions.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
                {option.status === 'aktif' ? ' (Aktif)' : ''}
              </MenuItem>
            ))}
          </TextField>
          {!yearOnly && (
            <>
              <TextField
                select
                size="small"
                label="Bulan"
                value={String(monthValue)}
                onChange={changeMonth}
                disabled={hibro.loading || writing}
                sx={{ minWidth: 110 }}
              >
                {ACADEMIC_MONTHS.map((month) => (
                  <MenuItem key={month} value={String(month)}>
                    {academicMonthLabel(year, month)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Cabang"
                value={filter.campus}
                onChange={(event) => applyScope({ campus: event.target.value })}
                disabled={hibro.loading || writing}
                sx={{ minWidth: 150 }}
              >
                {campusOptions.map((campus) => (
                  <MenuItem key={campus} value={campus}>
                    {campus}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Bidang"
                value={filter.division}
                onChange={(event) => applyScope({ division: event.target.value })}
                disabled={hibro.loading || writing}
                sx={{ minWidth: 160 }}
              >
                {divisionOptions.map((division) => (
                  <MenuItem key={division} value={division}>
                    {division}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Jabatan"
                value={filter.job}
                onChange={(event) => applyScope({ job: event.target.value })}
                disabled={hibro.loading || writing}
                sx={{ minWidth: 180 }}
              >
                <MenuItem value="">Semua jabatan</MenuItem>
                {jobChoices.map((job) => (
                  <MenuItem key={job} value={job}>
                    {job}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="Cari jabatan atau cabang"
                value={filter.search}
                onChange={(event) => applyScope({ search: event.target.value })}
                disabled={hibro.loading || writing}
                sx={{ width: 230 }}
              />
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

            <Box sx={{ mt: 3 }}>
              <SectionHeading title="Pemetaan Kebutuhan" />
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small" aria-label="Kebutuhan bulanan per cabang">
                  <TableHead>
                    <TableRow>
                      <TableCell
                        component="th"
                        scope="col"
                        sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 2 }}
                      >
                        Cabang
                      </TableCell>
                      {needMatrix.months.map((month) => (
                        <TableCell
                          key={month}
                          component="th"
                          scope="col"
                          align="right"
                          sx={month === monthValue ? { bgcolor: 'action.hover' } : undefined}
                        >
                          {MONTH_LABELS[month - 1]}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {needMatrix.rows.map(({ campus, cells, jobs }) => {
                      const expanded = expandedMatrix.has(campus);
                      return (
                        <Fragment key={campus}>
                          <TableRow
                            hover
                            onClick={() => toggleMatrixCampus(campus)}
                            sx={{ cursor: 'pointer' }}
                          >
                            <TableCell
                              component="th"
                              scope="row"
                              sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper' }}
                            >
                              <Button
                                size="small"
                                color="inherit"
                                aria-expanded={expanded}
                                aria-label={`${expanded ? 'Sembunyikan' : 'Tampilkan'} rincian jabatan ${campus}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  toggleMatrixCampus(campus);
                                }}
                                startIcon={
                                  <Iconify
                                    icon={expanded ? 'eva:chevron-down-fill' : 'carbon:chevron-right'}
                                  />
                                }
                                sx={{
                                  px: 0.5,
                                  minWidth: 0,
                                  justifyContent: 'flex-start',
                                  textAlign: 'left',
                                  overflowWrap: 'anywhere',
                                  fontWeight: 600,
                                }}
                              >
                                {campus}
                              </Button>
                            </TableCell>
                            {cells.map((cell, index) => (
                              <MatrixCell
                                key={needMatrix.months[index]}
                                cell={cell}
                                selected={needMatrix.months[index] === monthValue}
                              />
                            ))}
                          </TableRow>
                          {expanded && jobs.length === 0 && (
                            <TableRow>
                              <TableCell
                                colSpan={needMatrix.months.length + 1}
                                sx={{ pl: 4, color: 'text.secondary' }}
                              >
                                <Typography variant="body2" color="text.secondary">
                                   Belum ada formasi jabatan untuk cabang ini dalam cakupan filter.
                                </Typography>
                              </TableCell>
                            </TableRow>
                          )}
                          {expanded &&
                            jobs.map((job) => (
                              <TableRow key={job.key} hover>
                                <TableCell
                                  component="th"
                                  scope="row"
                                  sx={{
                                    position: 'sticky',
                                    left: 0,
                                    bgcolor: 'background.paper',
                                    pl: 4,
                                    maxWidth: { xs: 180, sm: 260 },
                                  }}
                                >
                                  <Button
                                    size="small"
                                    color="inherit"
                                    aria-label={`Rincian ${job.role} · ${campus}`}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setAllocationResult(null);
                                      setAllocationSelection(null);
                                      setDetailKey(job.key);
                                    }}
                                    sx={{
                                      p: 0,
                                      minWidth: 0,
                                      justifyContent: 'flex-start',
                                      textAlign: 'left',
                                      overflowWrap: 'anywhere',
                                    }}
                                  >
                                    {job.role}
                                  </Button>
                                </TableCell>
                                {job.cells.map((cell, index) => (
                                  <MatrixCell
                                    key={needMatrix.months[index]}
                                    cell={cell}
                                    selected={needMatrix.months[index] === monthValue}
                                    job
                                  />
                                ))}
                              </TableRow>
                            ))}
                        </Fragment>
                      );
                    })}
                    <TableRow>
                      <TableCell
                        component="th"
                        scope="row"
                        sx={{
                          position: 'sticky',
                          left: 0,
                          bgcolor: 'background.paper',
                          fontWeight: 600,
                          borderTop: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        Total
                      </TableCell>
                      {needMatrix.total.map((cell, index) => (
                        <MatrixCell
                          key={needMatrix.months[index]}
                          cell={cell}
                          selected={needMatrix.months[index] === monthValue}
                          strong
                        />
                      ))}
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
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
                {filteredPlanRows.length > 0 && (
                  <Button
                    variant="contained"
                    disabled={hibro.loading || writing}
                    onClick={() => setPlanDialog({ fromNeeds: true })}
                  >
                    Buat usulan
                  </Button>
                )}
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
              </Stack>
            )}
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
              {manageableRows.length > 0 && (
                <Button
                  variant="contained"
                  disabled={hibro.loading || writing}
                  onClick={() => setPlanDialog({})}
                  startIcon={<Iconify icon="solar:add-circle-bold" />}
                >
                  Buat usulan
                </Button>
              )}
            </SectionHeading>
            {plans.length === 0 ? (
              <Typography color="text.secondary">Belum ada usulan.</Typography>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small" sx={{ tableLayout: 'fixed', minWidth: 1080 }}>
                  <colgroup>
                    <col style={{ width: hasPlanActions ? '19%' : '22%' }} />
                    <col style={{ width: hasPlanActions ? '6%' : '7%' }} />
                    <col style={{ width: hasPlanActions ? '9%' : '11%' }} />
                    <col style={{ width: hasPlanActions ? '9%' : '11%' }} />
                    <col style={{ width: hasPlanActions ? '11%' : '13%' }} />
                    <col style={{ width: hasPlanActions ? '8%' : '9%' }} />
                    <col style={{ width: hasPlanActions ? '24%' : '27%' }} />
                    {hasPlanActions && <col style={{ width: '14%' }} />}
                  </colgroup>
                  <TableHead>
                    <TableRow>
                      <TableCell>Usulan</TableCell>
                      <TableCell align="right">Tambahan</TableCell>
                      <TableCell>Periode usulan</TableCell>
                      <TableCell>Bulan pertama</TableCell>
                      <TableCell>Penanggung jawab</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Alasan / catatan</TableCell>
                      {hasPlanActions && <TableCell align="right">Tindakan</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {plans.map((plan) => {
                      const actions = planActionsFor(plan);
                      const { startMonth, endMonth, interval, academic } = plan.schedule;
                      const monthLabel = (month) => academicMonthLabel(year, month, Boolean(academic));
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
                            {monthLabel(startMonth)}–{monthLabel(endMonth)}
                            {interval > 1 ? ` · tiap ${interval} bln` : ''}
                          </TableCell>
                          <TableCell>
                            {proposalFirstMonthLabel(year, plan)}
                          </TableCell>
                          <TableCell>{plan.owner}</TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              color={PLAN_COLORS[plan.status]}
                              label={PLAN_LABELS[plan.status]}
                            />
                          </TableCell>
                          <TableCell sx={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                            {plan.status === 'returned' && plan.reason
                              ? plan.reason
                              : plan.note || '—'}
                          </TableCell>
                          {hasPlanActions && (
                            <TableCell align="right">
                              <Stack
                                direction="row"
                                spacing={1}
                                useFlexGap
                                flexWrap="wrap"
                                rowGap={0.5}
                                justifyContent="flex-end"
                              >
                                {actions.canEdit && (
                                  <Button
                                    size="small"
                                    disabled={hibro.loading || writing}
                                    onClick={() => setPlanDialog({ roleKey: plan.roleKey, plan })}
                                  >
                                    Edit
                                  </Button>
                                )}
                                {actions.canSubmit && (
                                  <Button
                                    size="small"
                                    disabled={hibro.loading || writing}
                                    onClick={() => requestPlanSubmission(plan)}
                                  >
                                    Ajukan
                                  </Button>
                                )}
                                {actions.canDelete && (
                                  <Button
                                    size="small"
                                    color="error"
                                    disabled={hibro.loading || writing}
                                    onClick={() => setDeleteDialog({ planId: plan.id, error: '' })}
                                  >
                                    Hapus
                                  </Button>
                                )}
                                {actions.canReview && (
                                  <>
                                    <Button
                                      size="small"
                                      color="success"
                                      disabled={hibro.loading || writing}
                                      onClick={() => setPlanStatus(plan.id, 'reviewed')}
                                    >
                                      Tandai ditinjau
                                    </Button>
                                    <Button
                                      size="small"
                                      color="warning"
                                      disabled={hibro.loading || writing}
                                      onClick={() => {
                                        setReturnError(false);
                                        setReturnDialog({
                                          open: true,
                                          planId: plan.id,
                                          reason: '',
                                        });
                                      }}
                                    >
                                      Kembalikan
                                    </Button>
                                  </>
                                )}
                                {actions.canApprove && (
                                  <Button
                                    size="small"
                                    color="success"
                                    disabled={hibro.loading || writing}
                                    onClick={() => setPlanStatus(plan.id, 'approved')}
                                  >
                                    Setujui
                                  </Button>
                                )}
                              </Stack>
                            </TableCell>
                          )}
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
              {candidateRows.length > 0 && (
                <Button
                  variant="contained"
                  disabled={hibro.loading || writing}
                  onClick={() => setCandidateDialog({ open: true, roleKey: null })}
                  startIcon={<Iconify icon="solar:user-plus-bold" />}
                >
                  Tambah kandidat
                </Button>
              )}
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
                      {hasCandidateActions && <TableCell align="right">Tindakan</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {candidates.map((candidate) => {
                      const actions = candidateActionsFor(candidate);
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
                          {hasCandidateActions && (
                            <TableCell align="right">
                              <Stack direction="row" spacing={1} justifyContent="flex-end">
                                {actions.canEdit && (
                                  <Button
                                    size="small"
                                    disabled={writing || hibro.loading}
                                    onClick={() => setCandidateEdit({ candidate, linking: false })}
                                  >
                                    Ubah
                                  </Button>
                                )}
                                {actions.canLink && (
                                  <Button
                                    size="small"
                                    disabled={writing || hibro.loading}
                                    onClick={() => setCandidateEdit({ candidate, linking: true })}
                                  >
                                    Tautkan HIBRO
                                  </Button>
                                )}
                              </Stack>
                            </TableCell>
                          )}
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

      {candidateEdit?.candidate.year === year && (
        <CandidateUpdateDialog
          candidate={candidateEdit.candidate}
          linking={candidateEdit.linking}
          academic={candidateUsesAcademicSchedule(candidateEdit.candidate)}
          employees={employeesForRole(
            scopedRoleForKey(roles, branches, candidateEdit.candidate.roleKey)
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
              {detailRole && hibro.loaded && detailRole.canManage && (
                <Button
                  variant="outlined"
                  onClick={() => {
                    setParameterError('');
                    setParameterSaved('');
                    setParameterScope('month');
                    setRoleDraft(detailRole);
                  }}
                  disabled={hibro.loading || writing || sourceUnavailable}
                >
                  Ubah parameter
                </Button>
              )}
              {hibro.loaded &&
                detailRow &&
                filteredPlanRows.some((row) => row.key === detailKey) && (
                  <Button
                    variant="contained"
                    disabled={hibro.loading || writing}
                    onClick={() => {
                      const key = detailKey;
                      setDetailKey(null);
                      setPlanDialog({ fromNeeds: true, roleKey: key });
                    }}
                  >
                    Buat usulan
                  </Button>
                )}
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
                  {detailRole.branchId == null && detailRow.assignments.length > 0 && (
                    <AssignmentScopeChips
                      assignments={detailRow.assignments}
                      branches={branches}
                    />
                  )}
                  {detailRow.note && (
                    <Typography variant="body2" color="text.secondary">
                      {detailRow.note}
                    </Typography>
                  )}
                </Stack>

                <StaffingTeacherCalendar role={detailRole} data={hibro.calendar} month={monthValue} />
                {!roleDraft && parameterSaved && (
                  <Alert severity="success" onClose={() => setParameterSaved('')}>
                    {parameterSaved}
                  </Alert>
                )}

                <Stack spacing={1.5}>
                  <Stack direction="row" alignItems="center" flexWrap="wrap" useFlexGap spacing={1}>
                    <Typography variant="subtitle2">Ringkasan Kebutuhan</Typography>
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
                      ...(detailRow.assignments.length
                        ? [
                            {
                              label: 'Jam teralokasi bulan ini',
                              value: `${detailRow.allocatedHours.toLocaleString('id-ID', {
                                maximumFractionDigits: 2,
                              })} jam`,
                            },
                            {
                              label: 'Rata-rata jam/hari tercatat',
                              value: `${(
                                detailRow.allocatedHours /
                                new Set(detailRow.assignments.map((item) => item.work_date)).size
                              ).toLocaleString('id-ID', {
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
                          {previousPeriod && (
                            <Tooltip
                              title={
                                copySourceAllocations.length
                                  ? `Salin ${copySourceAllocations.length} alokasi ${previousPeriod.label} ke ${selectedMonthLabel} (angka tanggal sama; bentrok dilewati)`
                                  : `Belum ada alokasi tercatat pada ${previousPeriod.label}.`
                              }
                            >
                              <span>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  disabled={
                                    writing || hibro.loading || !copySourceAllocations.length
                                  }
                                  onClick={() => {
                                    setAllocationResult(null);
                                    setAllocationDialog({ action: 'copy' });
                                  }}
                                >
                                  Salin bulan sebelumnya
                                </Button>
                              </span>
                            </Tooltip>
                          )}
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
                          {allocationResult.copiedFrom
                            ? `${allocationResult.created} alokasi disalin dari ${allocationResult.copiedFrom.label}.`
                            : allocationResult.deleted !== undefined
                              ? `${allocationResult.deleted} alokasi dihapus.`
                              : allocationResult.updated !== undefined
                                ? `${allocationResult.updated} alokasi diubah${
                                    allocationResult.created
                                      ? `; ${allocationResult.created} alokasi ditambahkan di bulan lain`
                                      : ''
                                  }.`
                                : `${allocationResult.created} alokasi tersimpan.`}
                          {allocationResult.monthly && allocationResult.monthly.length > 1 && (
                            <>
                              {' '}
                              Rincian:{' '}
                              {allocationResult.monthly
                                .map(
                                  (entry) =>
                                    `${entry.label}: ${entry.created} dibuat${entry.skipped ? `, ${entry.skipped} dilewati` : ''}`
                                )
                                .join('; ')}
                              .
                            </>
                          )}
                          {allocationResult.skipped > 0 && (
                            <>
                              {' '}
                              {allocationResult.deleted !== undefined
                                ? `${allocationResult.skipped} alokasi dilewati karena sudah berubah, tidak tersedia, atau di luar izin.`
                                : allocationResult.copiedFrom
                                  ? `${allocationResult.skipped} alokasi dilewati karena sudah tercatat, konflik kapasitas, atau tanggal tidak ada di bulan tujuan.`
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
                    {detailRow.recordedAssignments.length ? (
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
                              {detailRole.branchId == null && <TableCell>Lokasi kerja</TableCell>}
                              <TableCell>Pegawai</TableCell>
                              <TableCell>Jam alokasi</TableCell>
                              {serviceBranches && <TableCell>Cabang yang dilayani</TableCell>}
                              <TableCell>Sumber</TableCell>
                              {canManageAllocation && <TableCell align="right">Aksi</TableCell>}
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {detailRow.recordedAssignments.map((item) => (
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
                                  <Typography variant="caption" display="block"
                                    color={item.contractCheck.blocked ? 'error.main' : 'text.secondary'}>
                                    {item.contractCheck.blocked && 'Tidak dihitung. '}
                                    {item.contractCheck.label}
                                  </Typography>
                                </TableCell>
                                <TableCell>
                                  {item.allocated_hours} · {item.work_type}
                                </TableCell>
                                {serviceBranches && (
                                  <TableCell>
                                    {item.serviceBranchIds
                                      ?.map((id) => branchNameOf(branches, id))
                                      .join(', ') || '—'}
                                  </TableCell>
                                )}
                                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                                  {item.source_note}
                                </TableCell>
                                {canManageAllocation && (
                                  <TableCell align="right">
                                    <Stack direction="row" justifyContent="flex-end" spacing={0.5}>
                                      <Tooltip title="Bulan bertugas">
                                        <IconButton
                                          size="small"
                                          aria-label={`Lihat bulan bertugas ${item.name ?? item.employee_id}`}
                                          disabled={writing || hibro.loading || item.revision == null}
                                          onClick={() =>
                                            setAllocationDialog({
                                              action: 'months',
                                              employeeId: item.employee_id,
                                              employeeName: item.name ?? item.employee_id,
                                            })
                                          }
                                        >
                                          <Iconify icon="mingcute:calendar-month-line" />
                                        </IconButton>
                                      </Tooltip>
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
                      detailRow.recordedAssignments.some((item) => item.revision == null) && (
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
                <Tabs
                  value={parameterScope}
                  onChange={(event, value) => setParameterScope(value)}
                  aria-label="Cakupan bulan parameter kebutuhan"
                  variant="scrollable"
                  allowScrollButtonsMobile
                >
                  <Tab value="month" label={`Bulan terpilih (${selectedMonthLabel})`} />
                  <Tab value="all" label={`Semua bulan (${academicYear})`} />
                </Tabs>
                <StaffingParameterHelp
                  method={roleDraft.method}
                  hibro={hibro.loaded}
                  lastDay={lastDay}
                />
                {hibro.loaded && roleDraft.method === 'workload' && (
                  <StaffingTeacherCalendar role={roleDraft} data={hibro.calendar} month={monthValue}
                    all={parameterScope === 'all'} onChange={updateRoleDraft} />
                )}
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
                      {parameterScope === 'month' && (
                        <Grid size={{ xs: 12, sm: 6 }}>
                          <TextField
                            fullWidth
                            type="number"
                            label="Proyeksi jumlah santri"
                            helperText={`Berlaku untuk ${selectedMonthLabel}; isi bulan lain lewat tab "Semua bulan". Kosongkan untuk memakai jumlah aktual bila bulan ini bulan berjalan.`}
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
                      )}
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
                      >
                        <MenuItem value="service-days">Per tanggal layanan</MenuItem>
                        <MenuItem value="monthly">Ketersediaan bulanan</MenuItem>
                      </TextField>
                    </Grid>
                  )}
                  {parameterScope === 'month' &&
                    hibro.loaded &&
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
                  {parameterScope === 'month' && roleDraft.method === 'workload' && !calendarDraft && (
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
                {parameterScope === 'all' && (
                  <StaffingParameterMonths
                    year={year}
                    selectedMonth={monthValue}
                    roleDraft={roleDraft}
                    hibroLoaded={hibro.loaded}
                    academicYearLabel={academicYear}
                    invalidMonths={invalidCoverageMonthList}
                    onChange={updateRoleDraft}
                    disabled={writing}
                  />
                )}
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
          academicYear={year}
          context={`${detailRole.role} · ${detailRole.campus} · ${selectedMonthLabel}`}
          // Baris lembaga memilih cabang penugasan per tanggal; baris cabang
          // memakai cabangnya sendiri. Pegawai pemegang jabatan tidak disaring
          // per cabang (dinas lintas cabang).
          branches={detailRole.branchId == null ? branches : null}
          fixedLocationId={detailRole.branchId}
          serviceBranches={serviceBranches}
          employees={employeesForRole(detailRole)}
          allocation={selectedAllocation}
          latest={latestAssignment}
          onClose={() => setAllocationDialog(null)}
          onSave={(data) => {
            if (selectedAllocation) {
              return data.dates?.length
                ? saveAllocationMonths('edit', data)
                : changeAllocation('edit', data);
            }
            const { dates, ...single } = data;
            // Satu tanggal yang sama dengan tanggal form tetap memakai jalur
            // lama; selain itu alokasi dibuat untuk seluruh bulan terpilih.
            return dates?.length && !(dates.length === 1 && dates[0] === data.workDate)
              ? saveAllocationMonths('add', data)
              : runAction(
                  'allocation-save',
                  crypto.randomUUID(),
                  {
                    ...single,
                    branchId: detailRole.branchId ?? single.branchId,
                    jobId: detailRole.jobId,
                  },
                   serviceBranches ? SAVE_ALLOCATION_SERVICES : 'hris_staffing_action',
                  true
                );
          }}
        />
      )}

      {allocationDialog?.action === 'pattern' && canManageAllocation && (
        <StaffingAllocationPatternForm
          key={`${detailRole.key}-${calendarYear}-${monthValue}`}
          period={`${calendarYear}-${String(monthValue).padStart(2, '0')}`}
          academicYear={year}
          context={`${detailRole.role} · ${detailRole.campus} · ${selectedMonthLabel}`}
          branches={detailRole.branchId == null ? branches : null}
          fixedLocationId={detailRole.branchId}
          serviceBranches={serviceBranches}
          employees={employeesForRole(detailRole)}
          latest={latestAssignment}
          onClose={() => setAllocationDialog(null)}
          onSave={saveAllocationPattern}
        />
      )}

      {allocationDialog?.action === 'months' && canManageAllocation && (
        <StaffingAllocationMonthsDialog
          year={year}
          allocations={(hibro.allocations ?? []).filter(
            (item) =>
              item.employee_id === allocationDialog.employeeId &&
              item.jabatan_id === detailRole.jobId &&
              (detailRole.branchId == null || item.cabang_id === detailRole.branchId)
          )}
          context={`${allocationDialog.employeeName} · ${detailRole.role} · ${detailRole.campus}`}
          saving={writing}
          onClose={() => setAllocationDialog(null)}
          onDelete={deleteAllocationMonths}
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

      {allocationDialog?.action === 'copy' && canManageAllocation && previousPeriod && (
        <StaffingFormDialog
          title="Salin alokasi bulan sebelumnya?"
          titleId="staffing-copy-allocation-title"
          onClose={() => setAllocationDialog(null)}
          onSubmit={copyPreviousAllocations}
          submitLabel="Salin alokasi"
          saving={writing}
          disabled={hibro.loading}
          error={allocationDialog.error ?? ''}
        >
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {copySourceAllocations.length} alokasi untuk {detailRole.role} · {detailRole.campus}{' '}
            dari {previousPeriod.label} ({copySourceEmployeeCount} pegawai) akan disalin ke{' '}
            {selectedMonthLabel}.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Angka tanggal yang sama dipakai di bulan tujuan. Tanggal yang tidak ada di bulan tujuan,
            sudah tercatat, atau berkonflik kapasitas dilewati dan dilaporkan setelah simpan.
            Alokasi yang dibuat tetap dapat diubah atau dihapus.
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

      {deletingPlan && deleteDialog && (
        <StaffingFormDialog
          title="Hapus usulan draft?"
          titleId="staffing-delete-plan-title"
          onClose={() => setDeleteDialog(null)}
          submitLabel="Hapus usulan"
          submitColor="error"
          disabled={hibro.loading || writing || sourceUnavailable}
          saving={writing}
          error={deleteDialog.error ?? ''}
          onSubmit={async (event) => {
            event.preventDefault();
            if (writing || writeLock.current) return;
            if (await deletePlan(deletingPlan.id)) setDeleteDialog(null);
          }}
        >
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            Usulan {deletingPlan.role} · {deletingPlan.campus} (+{deletingPlan.tambahan} orang)
            berstatus draft akan dihapus permanen.
          </Typography>
          {deletingPlanCandidateCount > 0 && (
            <Typography variant="body2" color="error">
              {deletingPlanCandidateCount} kandidat pada usulan ini juga akan dihapus.
            </Typography>
          )}
        </StaffingFormDialog>
      )}

      {returnDialog.open && hibro.loaded && plans.some((plan) => plan.id === returnDialog.planId) && (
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

      {planDialog &&
        manageableRows.length > 0 &&
        (!editingPlan || editingPlan.year === year) && (
          <RequirementPlanDialog
          key={`${year}-${editingPlan?.id ?? planReferenceMonth}`}
          onClose={() => setPlanDialog(null)}
          onSubmit={submitPlan}
          rows={planRows}
          branches={branches}
          canManageLembaga={Boolean(hibro.lembaga?.can_manage)}
          plan={editingPlan}
          employees={hibro.employees}
          defaultRoleKey={planDialog.roleKey}
          defaultBranchId={
            branches.find((branch) => branch.name === filter.campus)?.id ?? null
          }
          referenceMonth={planReferenceMonth}
          getMonthRows={getPlanMonthRows}
          plans={plans}
          year={year}
          academicYear={academicYear}
        />
      )}

      {planToSubmit && (
        <StaffingFormDialog
          title="Periksa dasar hitung usulan"
          titleId="staffing-plan-submit-warning-title"
          onClose={() => setPendingPlanSubmission(null)}
          submitLabel="Ajukan draf"
          saving={writing}
          disabled={pendingPlanSubmission.noActiveMonth || hibro.loading || sourceUnavailable}
          error={pendingPlanSubmission.error}
          onSubmit={async (event) => {
            event.preventDefault();
            if (pendingPlanSubmission.noActiveMonth || writing) return;
            try {
              const submitted = await runAction(
                'submit', planToSubmit.id, {}, 'hris_staffing_action', true
              );
              if (submitted) setPendingPlanSubmission(null);
            } catch (error) {
              setPendingPlanSubmission((previous) => ({ ...previous, error: error.message }));
            }
          }}
        >
          <Alert severity="warning">
            {pendingPlanSubmission.noActiveMonth
              ? 'Pola usulan ini tidak menghasilkan bulan aktif. Ubah periode usulan sebelum mengajukan.'
              : `Kebutuhan belum dapat dihitung untuk ${pendingPlanSubmission.months.join(', ')}. Anda dapat kembali untuk memperbarui parameter draf atau mengajukannya dengan data yang tersedia.`}
          </Alert>
        </StaffingFormDialog>
      )}

      {candidateDialog.open && candidateRows.length > 0 && (
        <CandidateDialog
          key={year}
          onClose={() => setCandidateDialog({ open: false, roleKey: null })}
          onSubmit={submitCandidate}
          rows={candidateRows}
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
