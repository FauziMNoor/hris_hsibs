import { useState } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

import { contractCheck } from 'src/lib/hris/staffing-contracts';
import { academicMonthLabel } from 'src/lib/hris/staffing-scenario';
import { academicYearBounds } from 'src/lib/hris/staffing-parameters';
import {
  groupDatesByMonth,
  parseExcludedDates,
  expandAllocationDateRange,
  MAX_ALLOCATION_RANGE_DATES,
} from 'src/lib/hris/allocation-pattern';

import StaffingFormDialog from './staffing-form-dialog';
import StaffingServiceBranchesField from './staffing-service-branches-field';

const WEEKDAYS = [
  [1, 'Senin'],
  [2, 'Selasa'],
  [3, 'Rabu'],
  [4, 'Kamis'],
  [5, 'Jumat'],
  [6, 'Sabtu'],
  [7, 'Minggu'],
];

export default function StaffingAllocationPatternForm({
  employees,
  branches,
  serviceBranches,
  fixedLocationId,
  period,
  academicYear,
  context,
  latest,
  onClose,
  onSave,
}) {
  const [calendarYear, month] = period.split('-').map(Number);
  const minMonthDate = `${period}-01`;
  const maxMonthDate = `${period}-${new Date(calendarYear, month, 0).getDate()}`;
  const monthLabel = academicMonthLabel(academicYear, month);
  const { startDate: academicStart, endDate: academicEnd } = academicYearBounds(academicYear);
  const scopeOptions = [
    { value: 'month', label: `Bulan ini (${monthLabel})` },
    { value: 'rest', label: `Sampai akhir TA (${monthLabel}–Jun ${academicYear + 1})` },
    {
      value: 'academic',
      label: `Seluruh TA (Jul ${academicYear}–Jun ${academicYear + 1})`,
    },
  ];
  // Prakisi dari alokasi terakhir jabatan ini: pegawai, cabang, jenis kerja,
  // jam, dan catatan. Tanggal tetap rentang yang dipilih karena pola tanggal
  // dan pengecualian adalah parameter baru setiap pengisian.
  const [input, setInput] = useState(() => ({
    employeeId: latest?.employee_id ?? '',
    branchId:
      !serviceBranches && latest && branches?.some((branch) => branch.id === latest.cabang_id)
        ? latest.cabang_id
        : '',
    scope: 'month',
    dateFrom: minMonthDate,
    dateTo: maxMonthDate,
    workType: latest?.work_type ?? 'FT',
    capacityHours: latest?.capacity_hours ?? '',
    allocatedHours: latest?.allocated_hours ?? '',
    excludeDates: '',
    note: latest?.source_note ?? '',
    serviceBranchIds: [],
  }));
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const change = (field) => (event) => {
    const { value } = event.target;
    setInput((previous) => ({
      ...previous,
      [field]: value,
      serviceBranchIds:
        field === 'branchId'
          ? previous.serviceBranchIds.filter((id) => id !== value)
          : previous.serviceBranchIds,
    }));
  };
  const changeScope = (event) => {
    const scope = event.target.value;
    setInput((previous) => ({
      ...previous,
      scope,
      dateFrom: scope === 'academic' ? academicStart : minMonthDate,
      dateTo: scope === 'month' ? maxMonthDate : academicEnd,
    }));
  };

  const selectedEmployee = employees.some((employee) => employee.id === input.employeeId);
  const excludes = parseExcludedDates(input.excludeDates);
  const rangeMin = input.scope === 'academic' ? academicStart : minMonthDate;
  const rangeMax = input.scope === 'month' ? maxMonthDate : academicEnd;
  const dates =
    excludes &&
    expandAllocationDateRange({
      from: input.dateFrom,
      to: input.dateTo,
      weekdays,
      excludeDates: excludes,
    });
  const monthGroups = dates ? groupDatesByMonth(dates) : [];
  const datesWithinBounds =
    Boolean(dates) && dates.every((date) => date >= rangeMin && date <= rangeMax);
  const tooManyDates = Boolean(dates) && dates.length > MAX_ALLOCATION_RANGE_DATES;

  const check = contractCheck(
    employees.find((employee) => employee.id === input.employeeId)?.contract,
    dates ?? []
  );
  const valid =
    !check.blocked &&
    (!branches || input.branchId) &&
    selectedEmployee &&
    input.dateFrom >= rangeMin &&
    input.dateFrom <= rangeMax &&
    input.dateTo >= rangeMin &&
    input.dateTo <= rangeMax &&
    input.dateFrom <= input.dateTo &&
    excludes !== null &&
    dates !== null &&
    datesWithinBounds &&
    !tooManyDates &&
    Number(input.capacityHours) > 0 &&
    Number(input.capacityHours) <= 24 &&
    Number(input.allocatedHours) > 0 &&
    Number(input.allocatedHours) <= Number(input.capacityHours) &&
    input.note.trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setError('');
    setSaving(true);
    try {
      await onSave({
        employeeId: input.employeeId,
        branchId: input.branchId || null,
        serviceBranchIds: input.serviceBranchIds,
        workType: input.workType,
        capacityHours: Number(input.capacityHours),
        allocatedHours: Number(input.allocatedHours),
        note: input.note.trim(),
        period,
        dates,
      });
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StaffingFormDialog
      title="Isi alokasi berpola"
      titleId="staffing-allocation-pattern-title"
      onClose={onClose}
      onSubmit={submit}
      disabled={!valid}
      saving={saving}
      submitLabel="Simpan alokasi berpola"
      error={error}
    >
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {context}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Isi banyak tanggal sekaligus dengan jam yang sama, untuk bulan ini atau lintas bulan dalam
        satu tahun ajaran. Alokasi yang sudah ada untuk pegawai, cabang, dan jabatan yang sama serta
        tanggal dengan konflik kapasitas akan dilewati.
      </Typography>
      {branches && (
        <TextField
          select
          fullWidth
          required
          label="Lokasi kerja"
          value={input.branchId}
          onChange={change('branchId')}
          disabled={saving}
        >
          {branches.map((branch) => (
            <MenuItem key={branch.id} value={branch.id}>
              {branch.name}
            </MenuItem>
          ))}
        </TextField>
      )}
      {serviceBranches && (
        <StaffingServiceBranchesField
          branches={serviceBranches}
          locationId={fixedLocationId ?? input.branchId}
          value={input.serviceBranchIds}
          onChange={(serviceBranchIds) => setInput((previous) => ({ ...previous, serviceBranchIds }))}
          disabled={saving}
        />
      )}
      <TextField
        select
        fullWidth
        required
        label="Pegawai HIBRO"
        value={selectedEmployee ? input.employeeId : ''}
        onChange={change('employeeId')}
        disabled={saving || !employees.length}
        error={check.blocked}
        helperText={
          !employees.length
            ? branches
              ? 'Belum ada pegawai HIBRO aktif pada jabatan ini.'
              : 'Belum ada pegawai HIBRO pada jabatan dan cabang ini.'
            : check.label
        }
      >
        {employees.map((employee) => (
          <MenuItem key={employee.id} value={employee.id}>
            {employee.name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        fullWidth
        required
        disabled={saving}
        label="Cakupan bulan"
        value={input.scope}
        onChange={changeScope}
        helperText="Pilih lintas bulan untuk mengisi beberapa bulan sekaligus dalam tahun ajaran ini."
      >
        {scopeOptions.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            required
            disabled={saving}
            type="date"
            label="Tanggal mulai"
            value={input.dateFrom}
            onChange={change('dateFrom')}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: rangeMin, max: rangeMax },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            required
            disabled={saving}
            type="date"
            label="Tanggal selesai"
            value={input.dateTo}
            onChange={change('dateTo')}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: rangeMin, max: rangeMax },
            }}
          />
        </Grid>
      </Grid>
      <Stack spacing={0.5}>
        <Typography variant="subtitle2">Hari dalam sepekan</Typography>
        <Box
          component="div"
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            bgcolor: 'background.neutral',
            borderRadius: 2,
            p: 1.5,
          }}
        >
          {WEEKDAYS.map(([day, label]) => (
            <FormControlLabel
              key={day}
              sx={{ m: 0 }}
              control={
                <Checkbox
                  size="small"
                  disabled={saving}
                  checked={weekdays.includes(day)}
                  onChange={(event) =>
                    setWeekdays((previous) =>
                      event.target.checked
                        ? [...previous, day]
                        : previous.filter((item) => item !== day)
                    )
                  }
                />
              }
              label={label}
            />
          ))}
        </Box>
      </Stack>
      <TextField
        fullWidth
        label="Kecualikan tanggal"
        placeholder="2027-12-24, 2027-12-25"
        value={input.excludeDates}
        onChange={change('excludeDates')}
        disabled={saving}
        error={excludes === null}
        helperText={
          excludes === null
            ? 'Format tanggal tidak valid (YYYY-MM-DD, dipisah koma).'
            : 'Tanggal libur/pengecualian dalam rentang, format YYYY-MM-DD, dipisah koma.'
        }
      />
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            select
            fullWidth
            required
            disabled={saving}
            label="Jenis kerja"
            value={input.workType}
            onChange={change('workType')}
          >
            <MenuItem value="FT">Full-time</MenuItem>
            <MenuItem value="PT">Part-time</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            required
            disabled={saving}
            type="number"
            label="Kapasitas kontrak (jam/hari)"
            value={input.capacityHours}
            onChange={change('capacityHours')}
            helperText="Total batas kapasitas pegawai per tanggal, termasuk penugasan di cabang lain."
            slotProps={{ htmlInput: { min: 0.01, max: 24, step: 0.01 } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            required
            disabled={saving}
            type="number"
            label="Jam teralokasi per tanggal"
            value={input.allocatedHours}
            onChange={change('allocatedHours')}
            helperText="Maksimal sebesar kapasitas kontrak."
            slotProps={{
              htmlInput: { min: 0.01, max: Number(input.capacityHours) || 24, step: 0.01 },
            }}
          />
        </Grid>
      </Grid>
      <TextField
        fullWidth
        required
        multiline
        minRows={3}
        disabled={saving}
        label="Rujukan kontrak dan penugasan"
        value={input.note}
        onChange={change('note')}
        slotProps={{ htmlInput: { maxLength: 4000 } }}
      />
      {dates && datesWithinBounds && !tooManyDates ? (
        <Alert severity="info">
          Akan mengisi {dates.length} tanggal
          {monthGroups.length > 1
            ? ` pada ${monthGroups.map((entry) => `${entry.label} (${entry.count})`).join(', ')}.`
            : ` pada ${monthGroups[0]?.label ?? monthLabel}.`}
        </Alert>
      ) : (
        <Alert severity="warning">
          {tooManyDates
            ? `Terlalu banyak tanggal (${dates.length}); maksimal ${MAX_ALLOCATION_RANGE_DATES} tanggal dalam satu tahun ajaran. Persempit rentang atau kurangi hari sepekan.`
            : dates && !datesWithinBounds
              ? `Rentang tanggal harus berada dalam ${
                  input.scope === 'month'
                    ? `bulan ${monthLabel}`
                    : `tahun ajaran ${academicYear}/${academicYear + 1}`
                }.`
              : 'Pilih rentang dan hari sepekan yang menghasilkan minimal satu tanggal dalam cakupan.'}
        </Alert>
      )}
    </StaffingFormDialog>
  );
}
