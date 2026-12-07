import { useState } from 'react';

import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import StaffingFormDialog from './staffing-form-dialog';

export default function StaffingAllocationForm({ employees, period, context, onClose, onSave }) {
  const [input, setInput] = useState({
    employeeId: '',
    workDate: `${period}-01`,
    workType: 'FT',
    capacityHours: '',
    allocatedHours: '',
    note: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [year, month] = period.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const minDate = `${period}-01`;
  const maxDate = `${period}-${lastDay}`;
  const change = (field) => (event) => {
    const { value } = event.target;
    setInput((previous) => ({ ...previous, [field]: value }));
  };
  const valid =
    employees.some((employee) => employee.id === input.employeeId) &&
    input.workDate >= minDate &&
    input.workDate <= maxDate &&
    Number(input.capacityHours) > 0 &&
    Number(input.capacityHours) <= 24 &&
    Number(input.allocatedHours) > 0 &&
    Number(input.allocatedHours) <= Number(input.capacityHours) &&
    input.note.trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setError(false);
    setSaving(true);
    try {
      const saved = await onSave({
        ...input,
        capacityHours: Number(input.capacityHours),
        allocatedHours: Number(input.allocatedHours),
        note: input.note.trim(),
      });
      if (saved) onClose();
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <StaffingFormDialog
      title="Tambah alokasi harian"
      titleId="staffing-allocation-title"
      onClose={onClose}
      onSubmit={submit}
      disabled={!valid}
      saving={saving}
      error={error ? 'Alokasi gagal disimpan. Periksa cakupan dan konflik kapasitas.' : ''}
    >
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {context}
      </Typography>
      <TextField
        select
        fullWidth
        required
        label="Pegawai HIBRO"
        value={
          employees.some((employee) => employee.id === input.employeeId) ? input.employeeId : ''
        }
        onChange={change('employeeId')}
        disabled={saving || !employees.length}
        helperText={
          !employees.length ? 'Belum ada pegawai HIBRO pada jabatan dan cabang ini.' : undefined
        }
      >
        {employees.map((employee) => (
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
            helperText="Maksimal sebesar kapasitas kontrak."
            slotProps={{
              htmlInput: { min: 0.01, max: Number(input.capacityHours) || 24, step: 0.01 },
            }}
          />
        </Grid>
      </Grid>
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
