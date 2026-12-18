import { useMemo, useState } from 'react';

import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import TableContainer from '@mui/material/TableContainer';
import FormControlLabel from '@mui/material/FormControlLabel';

import {
  roleJobId,
  MONTH_LABELS,
  shortageLabel,
  ACADEMIC_MONTHS,
  academicMonthIndex,
  academicMonthLabel,
  ALL_BRANCHES_CAMPUS,
  proposalAppliesInMonth,
} from 'src/lib/hris/staffing-scenario';

import StaffingFormDialog from './staffing-form-dialog';

const CALENDAR_MONTHS = MONTH_LABELS.map((_, index) => index + 1);
const nativeSelect = { select: { native: true }, inputLabel: { shrink: true } };

function CalculationSummary({ row, monthLabel, parameters }) {
  const isPeople = ['ratio', 'structural'].includes(row.method);
  const group = { ikhwan: 'Ikhwan', akhwat: 'Akhwat' }[row.genderGroup] ?? 'Semua';
  const source = parameters.populationByMonth?.[row.month] != null ? 'proyeksi' : 'aktual HIBRO';
  const serviceDays = parameters.coverageDaysByMonth?.[row.month]?.trim();
  const activities = parameters.activities ?? [];
  const policy = parameters.policy;
  const effectiveDays = parameters.daysByMonth?.[row.month] ?? policy?.effectiveDaysPerMonth;

  return (
    <Stack spacing={0.5}>
      <Typography variant="subtitle2">Dasar perhitungan · {monthLabel}</Typography>
      <Typography variant="body2">{row.basisLabel} · {row.division} · {row.campus}</Typography>
      {row.method === 'ratio' && (
        <Typography variant="body2" color="text.secondary">
          Standar rasio: {row.ratio ?? '—'} santri per petugas · {group} ·{' '}
          {row.students == null ? 'Jumlah santri belum tersedia' : `${row.students} santri (${source})`}
        </Typography>
      )}
      {row.method === 'structural' && (
        <Typography variant="body2" color="text.secondary">
          Jumlah formasi: {row.formation ?? '—'}
        </Typography>
      )}
      {isPeople && (
        <Typography variant="body2" color="text.secondary">
          Basis selisih:{' '}
          {row.coverageBasis === 'monthly'
            ? 'Ketersediaan bulanan (pegawai unik teralokasi)'
            : `Per tanggal layanan · ${serviceDays || 'Tanggal belum diisi'}`}
        </Typography>
      )}
      {row.method === 'workload' && (
        <>
          <Typography variant="body2" color="text.secondary">
            Hari kerja efektif: {effectiveDays ?? '—'} · Jam per hari FT/PT:{' '}
            {policy?.hoursPerDayFT ?? '—'}/{policy?.hoursPerDayPT ?? '—'}
            {row.needHours != null && ` · Kebutuhan: ${shortageLabel({ gapHours: row.needHours })}`}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {activities.length
              ? `Aktivitas dalam parameter: ${activities.map((item) => item.name || 'Tanpa nama').join(', ')}`
              : 'Aktivitas belum diisi'}
          </Typography>
        </>
      )}
    </Stack>
  );
}

export default function RequirementPlanDialog({
  onClose,
  onSubmit,
  rows,
  branches = [],
  canManageLembaga = false,
  defaultRoleKey,
  defaultBranchId = null,
  referenceMonth,
  year,
  academicYear,
  plan,
  plans,
  employees,
  getMonthRows,
}) {
  const branchIdOf = (row) => {
    if (row.branchId != null) return row.branchId;
    if (row.campus === ALL_BRANCHES_CAMPUS) return null;
    const prefix = row.key?.includes(':') ? row.key.slice(0, row.key.indexOf(':')) : '';
    if (prefix === 'null') return null;
    if (prefix) return prefix;
    return branches.find((branch) => branch.name === row.campus)?.id ?? null;
  };
  const jobIdOf = (row) => roleJobId(row?.key);
  // Opsi cabang dari workspace; hanya cabang ber-mandat kelola yang
  // ditawarkan. Jabatan global HIBRO (tanpa cabang) dapat diusulkan untuk
  // cabang tertentu, atau seluruh lembaga bila akun bermandat lembaga.
  const branchOptions = branches.length
    ? branches
        .filter(
          (branch, index) => branches.findIndex((item) => item.id === branch.id) === index
        )
        .filter((branch) => branch.can_manage !== false)
        .map((branch) => ({ key: branch.id, label: branch.name }))
    : rows.reduce((options, row) => {
        const branchId = branchIdOf(row);
        if (branchId != null && !options.some((option) => option.key === branchId)) {
          options.push({ key: branchId, label: row.campus });
        }
        return options;
      }, []);
  const branchLabel = (id) =>
    branchOptions.find((option) => option.key === id)?.label ??
    branches.find((branch) => branch.id === id)?.name ??
    'cabang terpilih';
  const hasBranchRows = rows.some((row) => branchIdOf(row) != null);
  const hasLembagaRows = rows.some((row) => branchIdOf(row) == null);
  const lembagaAllowed =
    hasLembagaRows && (canManageLembaga || Boolean(plan && plan.branchId == null));
  const destinationChoices = [
    ...(lembagaAllowed ? [{ key: 'lembaga', label: 'Seluruh lembaga (tanpa cabang)' }] : []),
    ...branchOptions,
  ];
  const canDestination = (row, value) => {
    if (!value) return false;
    if (value === 'lembaga') return branchIdOf(row) == null;
    const branchId = branchIdOf(row);
    return branchId === value || branchId == null;
  };
  const initialRole =
    rows.find((row) => row.key === (plan?.roleKey ?? defaultRoleKey)) ??
    (plan ? rows.find((row) => jobIdOf(row) === roleJobId(plan.roleKey)) : null) ??
    (rows.length === 1 ? rows[0] : null);
  const defaultBranchAllowed =
    Boolean(defaultBranchId) && branchOptions.some((option) => option.key === defaultBranchId);
  const initialDestination = plan
    ? (plan.branchId ?? 'lembaga')
    : defaultBranchAllowed
      ? defaultBranchId
      : initialRole && branchIdOf(initialRole) != null
        ? branchIdOf(initialRole)
        : branchOptions.length === 1
          ? branchOptions[0].key
          : !hasBranchRows && hasLembagaRows && branchOptions.length === 0
            ? 'lembaga'
            : '';
  const initialRoleKey =
    initialRole?.key ??
    (() => {
      const matching = rows.filter((row) => canDestination(row, initialDestination));
      return matching.length === 1 ? matching[0].key : '';
    })();
  const [roleKey, setRoleKey] = useState(initialRoleKey);
  const [destination, setDestination] = useState(initialDestination);
  const academic = plan ? Boolean(plan.schedule?.academic) : true;
  const legacyPattern = Boolean(
    plan && (plan.schedule.interval !== 1 || plan.schedule.startMonth !== plan.effectiveMonth)
  );
  const monthOrder = academic ? ACADEMIC_MONTHS : CALENDAR_MONTHS;
  const position = academic ? academicMonthIndex : Number;
  const lastMonth = monthOrder.at(-1);
  const [effectiveMonth, setEffectiveMonth] = useState(
    plan?.effectiveMonth ?? referenceMonth
  );
  const [legacyStart, setLegacyStart] = useState(plan?.schedule?.startMonth);
  const [endMonth, setEndMonth] = useState(
    plan?.schedule?.endMonth === lastMonth && !legacyPattern ? '' : (plan?.schedule?.endMonth ?? '')
  );
  const [interval, setInterval] = useState(String(plan?.schedule?.interval ?? 1));
  const [additional, setAdditional] = useState(plan ? String(plan.tambahan) : null);
  const [owner, setOwner] = useState(plan?.owner ?? '');
  const [note, setNote] = useState(plan?.note ?? '');
  const [refreshParameters, setRefreshParameters] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());

  const destinationRows = rows.filter((row) => {
    if (!destination) return false;
    if (destination === 'lembaga') return branchIdOf(row) == null;
    const rowBranch = branchIdOf(row);
    // Jabatan global HIBRO (tanpa cabang) dapat ditujukan ke cabang pilihan.
    return rowBranch === destination || rowBranch == null;
  });
  const currentRole = destinationRows.find((item) => item.key === roleKey);
  const lembagaScope = destination === 'lembaga';
  const currentBranchId = currentRole ? branchIdOf(currentRole) : null;
  const effectiveRoleKey = !currentRole || !destination
    ? ''
    : currentBranchId != null
      ? currentRole.key
      : destination === 'lembaga'
        ? currentRole.key
        : `${destination}:${jobIdOf(currentRole)}`;
  const snapshot = refreshParameters ? null : plan;
  const monthLabel = (month) => academicMonthLabel(year, month, academic);
  const schedule = {
    startMonth: legacyPattern ? legacyStart : effectiveMonth,
    endMonth: endMonth || lastMonth,
    interval: Number(interval),
    academic,
  };
  const monthRows = useMemo(
    () => (effectiveRoleKey ? getMonthRows(effectiveRoleKey, snapshot, monthOrder) : []),
    [getMonthRows, effectiveRoleKey, snapshot, monthOrder]
  );
  const activeRows = monthRows.filter(({ month }) =>
    proposalAppliesInMonth({ schedule, effectiveMonth }, month)
  );
  const first = activeRows[0];
  const reference = first ?? monthRows.find(({ month }) => month === effectiveMonth);
  const parameters =
    (snapshot ? snapshot.parameters : (reference?.parameters ?? currentRole?.parameters)) ?? {};
  const approved = plans.filter(
    (item) => item.roleKey === effectiveRoleKey && item.status === 'approved'
  );
  const approvedFor = (month) =>
    approved
      .filter((item) => proposalAppliesInMonth(item, month))
      .reduce((sum, item) => sum + item.tambahan, 0);
  const overlapsApproved = activeRows.some(({ month }) => approvedFor(month) > 0);
  const suggested = first?.gap > 0 && !overlapsApproved ? String(first.gap) : '';
  const tambahan = additional ?? suggested;
  const count = Number(tambahan);
  const countValid = Number.isInteger(count) && count >= 1;
  const uncalculated = activeRows.filter((row) => row.need == null);
  const reversed = position(schedule.startMonth) > position(schedule.endMonth);
  const outside = position(effectiveMonth) < position(schedule.startMonth);
  const noActiveMonth = legacyPattern && !reversed && !outside && activeRows.length === 0;

  const employeeNames = [
    ...new Set(employees.map((employee) => employee.name?.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'id'));
  const savedOwner = plan?.owner?.trim();
  const hasUnlistedOwner = Boolean(savedOwner && !employeeNames.includes(savedOwner));
  const ownerOptions = hasUnlistedOwner ? [savedOwner, ...employeeNames] : employeeNames;
  let ownerHelp = 'Cari dan pilih nama pegawai HIBRO.';
  if (!ownerOptions.length) ownerHelp = 'Tidak ada pegawai HIBRO dalam cakupan akses Anda.';
  else if (hasUnlistedOwner && owner.trim() === savedOwner) {
    ownerHelp = 'Nama tersimpan tidak ada di daftar HIBRO dan masih dapat dipertahankan.';
  }

  const valid =
    Boolean(first?.method) &&
    !outside &&
    Number.isInteger(schedule.interval) &&
    schedule.interval >= 1 &&
    countValid &&
    owner.trim().length > 0 &&
    owner.trim().length <= 200;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setError('');
    setSaving(true);
    try {
      const savedParameters =
        !snapshot && first.method === 'ratio'
          ? {
              ...parameters,
              proposalPopulationByMonth: Object.fromEntries(
                monthRows.map(({ month, students }) => [month, students ?? null])
              ),
            }
          : parameters;
      const saved = await onSubmit(
        {
          id: plan?.id,
          roleKey: effectiveRoleKey,
          branchId: destination === 'lembaga' ? null : destination,
          division: first.division,
          method: first.method,
          parameters: savedParameters,
          tambahan: count,
          effectiveMonth,
          schedule,
          owner: owner.trim(),
          note: note.trim(),
        },
        requestId
      );
      if (saved) onClose();
      else setError('Draf belum disimpan. Tunggu pemuatan data selesai, lalu coba lagi.');
    } catch (failure) {
      setError(failure.message || 'Draf gagal disimpan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const monthOptions = monthOrder.map((month) => (
    <option key={month} value={month}>{monthLabel(month)}</option>
  ));
  const additionalHelp = overlapsApproved
    ? 'Ada usulan disetujui pada periode ini. Periksa cakupannya sebelum mengisi tambahan.'
    : first?.method === 'workload'
      ? 'Selisih dinyatakan dalam jam. Isi orang berdasarkan kapasitas dan jenis kerja yang dibutuhkan.'
      : suggested
        ? `Saran dari selisih ${monthLabel(first.month)}. Sesuaikan bila diperlukan.`
        : 'Isi jumlah tambahan sesuai selisih dan kebutuhan penugasan.';

  return (
    <StaffingFormDialog
      title={plan ? 'Ubah usulan' : 'Buat usulan kebutuhan'}
      titleId="staffing-plan-title"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="Simpan draf"
      disabled={!valid}
      saving={saving}
      error={error}
      maxWidth="md"
    >
      <Typography variant="body2" color="text.secondary">
        Tahun Ajaran {academicYear}{!academic && ` · Jadwal lama memakai kalender ${year}`}
      </Typography>
      {branchOptions.length > 0 ? (
        <TextField
          id="staffing-plan-branch"
          fullWidth
          select
          label="Cabang tujuan"
          value={destination}
          disabled={Boolean(plan) || saving}
          required
          helperText={
            plan
              ? 'Cabang tujuan mengikuti jabatan usulan yang sudah tersimpan.'
              : !destination
                ? 'Pilih cabang tujuan dari daftar.'
                : destination === 'lembaga'
                  ? 'Usulan berlaku untuk seluruh lembaga (jabatan tanpa cabang).'
                  : destinationRows.length
                    ? `Daftar jabatan untuk ${branchLabel(destination)}.`
                    : 'Belum ada jabatan yang dapat diusulkan pada cabang ini.'
          }
          slotProps={nativeSelect}
          onChange={(event) => {
            const value = event.target.value;
            const matching = rows.filter((row) => canDestination(row, value));
            setDestination(value);
            setRoleKey((previous) =>
              previous && matching.some((row) => row.key === previous)
                ? previous
                : matching.length === 1
                  ? matching[0].key
                  : ''
            );
            setAdditional(null);
          }}
        >
          <option value="" disabled hidden />
          {destinationChoices.map((option) => (
            <option key={option.key} value={option.key}>{option.label}</option>
          ))}
        </TextField>
      ) : (
        lembagaScope && (
          <Typography variant="body2" color="text.secondary">
            Cakupan usulan: seluruh lembaga (jabatan tanpa cabang).
          </Typography>
        )
      )}
      <TextField
        id="staffing-plan-role"
        fullWidth
        select
        label="Jabatan"
        value={currentRole?.key ?? ''}
        disabled={Boolean(plan) || saving || !destinationRows.length}
        required
        slotProps={nativeSelect}
        onChange={(event) => {
          setRoleKey(event.target.value);
          setAdditional(null);
        }}
      >
        <option value="">
          {!destination
            ? 'Pilih cabang dulu'
            : destinationRows.length
              ? 'Pilih jabatan'
              : 'Belum ada jabatan'}
        </option>
        {destinationRows.map((item) => (
          <option key={item.key} value={item.key}>
            {item.role} · {item.division}
          </option>
        ))}
      </TextField>
      {plan && (
        <Stack spacing={0.5}>
          <Typography variant="body2" color="text.secondary">
            {refreshParameters
              ? 'Draf akan menyimpan dasar hitung terkini saat disimpan.'
              : 'Draf memakai parameter yang tersimpan dalam usulan. Selisih memakai alokasi saat ini.'}
            {snapshot && reference?.method === 'ratio' && !parameters.proposalPopulationByMonth &&
              ' Untuk draf lama, jumlah aktual yang tidak tersimpan mengikuti data yang tersedia saat ini.'}
          </Typography>
          <FormControlLabel
            label="Gunakan parameter terkini dari tab Kebutuhan"
            control={
              <Checkbox
                checked={refreshParameters}
                disabled={saving || !currentRole?.method}
                onChange={(event) => setRefreshParameters(event.target.checked)}
              />
            }
          />
        </Stack>
      )}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            id="staffing-plan-effective"
            fullWidth
            select
            required
            label={legacyPattern ? 'Batas awal perhitungan' : 'Tambahan dibutuhkan mulai bulan'}
            value={effectiveMonth}
            disabled={saving}
            error={outside}
            helperText={outside ? 'Batas awal tidak boleh mendahului awal pola.' : undefined}
            slotProps={nativeSelect}
            onChange={(event) => setEffectiveMonth(Number(event.target.value))}
          >
            {monthOptions}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            id="staffing-plan-end"
            fullWidth
            select
            label="Sampai bulan"
            value={endMonth}
            disabled={saving}
            error={reversed}
            helperText={reversed ? 'Bulan selesai mendahului bulan mulai.' : 'Kosongkan jika berlanjut sampai akhir periode.'}
            slotProps={nativeSelect}
            onChange={(event) => setEndMonth(event.target.value ? Number(event.target.value) : '')}
          >
            <option value="">{`Akhir periode (${monthLabel(lastMonth)})`}</option>
            {monthOptions}
          </TextField>
        </Grid>
        {legacyPattern && (
          <>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                id="staffing-plan-legacy-start"
                fullWidth
                select
                label="Awal pola usulan lama"
                value={legacyStart}
                disabled={saving}
                slotProps={nativeSelect}
                onChange={(event) => setLegacyStart(Number(event.target.value))}
              >
                {monthOptions}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="Interval pola usulan lama (bulan)"
                value={interval}
                disabled={saving}
                onChange={(event) => setInterval(event.target.value)}
                slotProps={{ htmlInput: { min: 1, step: 1 } }}
              />
            </Grid>
          </>
        )}
      </Grid>
      {legacyPattern && (
        <Alert severity={noActiveMonth ? 'warning' : 'info'}>
          {first && !outside
            ? `Pola lama dihitung dari awal pola. Bulan pertama yang berlaku: ${monthLabel(first.month)}.`
            : 'Tidak ada bulan yang cocok dengan pola usulan lama. Periksa batas awal, periode, dan interval.'}
        </Alert>
      )}
      {reference && (
        <CalculationSummary row={reference} monthLabel={monthLabel(reference.month)} parameters={parameters} />
      )}
      {reference && !reference.method && (
        <Alert severity="warning">
          Tetapkan metode kebutuhan lewat Ubah parameter di rincian jabatan.
        </Alert>
      )}
      {reference?.method && uncalculated.length > 0 && (
        <Alert severity="warning">
          Kebutuhan belum dapat dihitung untuk {uncalculated.length} bulan dalam periode usulan.
          Periksa parameter sebelum mengajukan draf.
        </Alert>
      )}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            type="number"
            label="Tambahan orang diusulkan"
            value={tambahan}
            disabled={saving}
            required
            onChange={(event) => setAdditional(event.target.value)}
            helperText={additionalHelp}
            slotProps={{ htmlInput: { min: 1, step: 1 } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Autocomplete
            fullWidth
            options={ownerOptions}
            value={owner.trim() || null}
            disabled={saving || !ownerOptions.length}
            onChange={(_event, selected) => setOwner(selected ?? '')}
            noOptionsText="Pegawai tidak ditemukan"
            renderInput={(params) => (
              <TextField {...params} required label="Penanggung jawab" helperText={ownerHelp} />
            )}
          />
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            multiline
            minRows={3}
            label="Alasan / catatan usulan"
            value={note}
            disabled={saving}
            onChange={(event) => setNote(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
        </Grid>
      </Grid>
      {reference?.method && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">Kebutuhan dan usulan per bulan</Typography>
          <Typography variant="caption" color="text.secondary">
            Butuh = kebutuhan total. Selisih = kekurangan terhadap alokasi tercatat.
            Tambahan berlaku pada bulan dalam periode usulan. Tanda — pada Butuh atau Selisih berarti belum terhitung.
          </Typography>
          {overlapsApproved && (
            <Alert severity="warning">
              Kolom Disetujui menunjukkan jumlah orang dalam usulan lain. Angka ini belum tentu
              menutup selisih; periksa kandidat dan penugasan agar tidak mengusulkan dua kali.
            </Alert>
          )}
          <TableContainer>
            <Table size="small" aria-label="Kebutuhan dan usulan per bulan" sx={{ minWidth: 400 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Bulan</TableCell>
                  <TableCell align="right">Butuh (orang)</TableCell>
                  <TableCell align="right">Selisih</TableCell>
                  <TableCell align="right">Tambahan</TableCell>
                  {approved.length > 0 && <TableCell align="right">Disetujui</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {monthRows.map((row) => {
                  const active = activeRows.includes(row);
                  const gap = shortageLabel({ gap: row.gap, gapHours: row.gapsHours });
                  const approvedCount = approvedFor(row.month);
                  const reason = row.reasons[0]?.message ?? 'Data perhitungan belum lengkap.';
                  return (
                    <TableRow key={row.month} selected={row.month === first?.month}>
                      <TableCell component="th" scope="row">{monthLabel(row.month)}</TableCell>
                      <TableCell align="right">
                        {row.need ?? <Tooltip title={reason}><span tabIndex={0}>—</span></Tooltip>}
                      </TableCell>
                      <TableCell align="right">
                        {gap ?? <Tooltip title={reason}><span tabIndex={0}>—</span></Tooltip>}
                      </TableCell>
                      <TableCell align="right">{active && countValid ? `+${count}` : '—'}</TableCell>
                      {approved.length > 0 && (
                        <TableCell align="right">{approvedCount ? `+${approvedCount}` : '—'}</TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}
    </StaffingFormDialog>
  );
}
