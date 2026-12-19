import { useState } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

import { contractCheck } from 'src/lib/hris/staffing-contracts';
import { ACADEMIC_MONTHS, academicMonthLabel } from 'src/lib/hris/staffing-scenario';
import { monthLastDay, allocationDatesForMonths } from 'src/lib/hris/staffing-parameters';

import StaffingFormDialog from './staffing-form-dialog';
import StaffingServiceBranchesField from './staffing-service-branches-field';

export default function StaffingAllocationForm({
  employees,
  branches,
  serviceBranches,
  fixedLocationId,
  period,
  academicYear,
  context,
  allocation,
  latest,
  onClose,
  onSave,
}) {
  // Mode Ubah prakisi dari baris yang diedit; mode Tambah prakisi dari
  // alokasi terakhir jabatan ini. Tanggal tetap awal bulan yang dibuka
  // supaya tidak langsung menabrak duplikat catatan lama.
  const [input, setInput] = useState(() => ({
    employeeId: allocation?.employee_id ?? latest?.employee_id ?? '',
    // Baris lembaga memilih cabang penugasan; baris cabang memakai cabangnya.
    branchId:
      allocation?.cabang_id ??
      (!serviceBranches && latest && branches?.some((branch) => branch.id === latest.cabang_id)
        ? latest.cabang_id
        : ''),
    workDate: allocation?.work_date ?? `${period}-01`,
    workType: allocation?.work_type ?? latest?.work_type ?? 'FT',
    capacityHours: allocation?.capacity_hours ?? latest?.capacity_hours ?? '',
    allocatedHours: allocation?.allocated_hours ?? latest?.allocated_hours ?? '',
    note: allocation?.source_note ?? latest?.source_note ?? '',
    serviceBranchIds: allocation?.serviceBranchIds ?? [],
  }));
  const [selectedMonths, setSelectedMonths] = useState(() => [Number(period.slice(5, 7))]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [, month] = period.split('-').map(Number);
  const lastDay = monthLastDay(academicYear, month);
  const minDate = allocation ? undefined : `${period}-01`;
  const maxDate = allocation ? undefined : `${period}-${lastDay}`;
  const day = Number(String(input.workDate).slice(8, 10));
  // Satu tanggal acuan (hari ke-N) diterapkan ke setiap bulan terpilih.
  const { dates: monthDates } = allocationDatesForMonths(academicYear, selectedMonths, day);
  // Mode Ubah: baris yang diedit tetap di tanggalnya; bulan lain hanya dibuatkan
  // alokasi baru bila belum ada. Mode Tambah: seluruh tanggal terpilih dibuat.
  const otherDates = allocation ? monthDates.filter((date) => date !== input.workDate) : monthDates;
  // Pegawai pemegang jabatan, unik per orang. Baris lembaga (cabang dipilih
  // per tanggal) tidak menyaring pegawai menurut cabang terpilih.
  const employeeOptions =
    allocation && !employees.some((employee) => employee.id === allocation.employee_id)
      ? [
          ...employees,
          { id: allocation.employee_id, name: allocation.name ?? allocation.employee_id },
        ]
      : employees;
  const selectedEmployee = employeeOptions.some((employee) => employee.id === input.employeeId);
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
  const toggleMonth = (value) => (event) => {
    setSelectedMonths((previous) =>
      event.target.checked
        ? ACADEMIC_MONTHS.filter((item) => item === value || previous.includes(item))
        : previous.filter((item) => item !== value)
    );
  };
  const check = contractCheck(
    employeeOptions.find((employee) => employee.id === input.employeeId)?.contract,
    [input.workDate, ...monthDates]
  );
  const valid =
    !check.blocked &&
    (!branches || input.branchId) &&
    selectedEmployee &&
    input.workDate &&
    (!minDate || input.workDate >= minDate) &&
    (!maxDate || input.workDate <= maxDate) &&
    monthDates.length > 0 &&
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
      const saved = await onSave({
        ...input,
        branchId: input.branchId || null,
        capacityHours: Number(input.capacityHours),
        allocatedHours: Number(input.allocatedHours),
        note: input.note.trim(),
        dates: otherDates,
      });
      if (saved) onClose();
      else setError('Alokasi gagal disimpan. Muat ulang data lalu coba lagi.');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StaffingFormDialog
      title={allocation ? 'Ubah alokasi harian' : 'Tambah alokasi harian'}
      titleId="staffing-allocation-title"
      onClose={onClose}
      onSubmit={submit}
      disabled={!valid}
      saving={saving}
      error={error}
    >
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {context}
      </Typography>
      {branches && (
        <TextField
          select
          fullWidth
          required
          label="Lokasi kerja"
          value={input.branchId}
          onChange={change('branchId')}
          disabled={saving || Boolean(allocation)}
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
        disabled={saving || !employeeOptions.length}
        error={check.blocked}
        helperText={
          !employeeOptions.length
            ? branches
              ? 'Belum ada pegawai HIBRO aktif pada jabatan ini.'
              : 'Belum ada pegawai HIBRO pada jabatan dan cabang ini.'
            : check.label
        }
      >
        {employeeOptions.map((employee) => (
          <MenuItem key={employee.id} value={employee.id}>
            {employee.name}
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
            label="Tanggal efektif (WIB)"
            value={input.workDate}
            onChange={change('workDate')}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: minDate, max: maxDate },
            }}
          />
        </Grid>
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
            slotProps={{ htmlInput: { min: 0.01, max: 24, step: 0.01 } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            required
            disabled={saving}
            type="number"
            label="Jam teralokasi"
            value={input.allocatedHours}
            onChange={change('allocatedHours')}
            error={
              Number(input.allocatedHours) > Number(input.capacityHours) &&
              input.capacityHours !== ''
            }
            slotProps={{
              htmlInput: { min: 0.01, max: Number(input.capacityHours) || 24, step: 0.01 },
            }}
          />
        </Grid>
      </Grid>
      <Stack
        spacing={1}
        sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5 }}
      >
        <Typography variant="subtitle2">Bulan tujuan</Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'repeat(2, minmax(0, 1fr))',
              sm: 'repeat(3, minmax(0, 1fr))',
            },
            columnGap: 1,
          }}
        >
          {ACADEMIC_MONTHS.map((value) => (
            <FormControlLabel
              key={value}
              sx={{ m: 0, minWidth: 0 }}
              control={
                <Checkbox
                  size="small"
                  checked={selectedMonths.includes(value)}
                  onChange={toggleMonth(value)}
                  disabled={saving}
                />
              }
              label={<Typography variant="body2">{academicMonthLabel(academicYear, value)}</Typography>}
            />
          ))}
        </Box>
      </Stack>
      <TextField
        fullWidth
        multiline
        minRows={3}
        disabled={saving}
        label="Rujukan kontrak dan penugasan"
        value={input.note}
        onChange={change('note')}
        required
        slotProps={{ htmlInput: { maxLength: 4000 } }}
      />
    </StaffingFormDialog>
  );
}
