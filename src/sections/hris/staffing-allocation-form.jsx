import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

export default function StaffingAllocationForm({ employees, period, onClose, onSave }) {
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
  const change = (field) => (event) => {
    const { value } = event.target;
    setInput((previous) => ({ ...previous, [field]: value }));
  };
  const valid =
    input.employeeId &&
    input.workDate.startsWith(`${period}-`) &&
    Number(input.capacityHours) > 0 &&
    Number(input.capacityHours) <= 24 &&
    Number(input.allocatedHours) > 0 &&
    Number(input.allocatedHours) <= Number(input.capacityHours) &&
    input.note.trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    const saved = await onSave(input);
    if (saved) onClose();
    else {
      setSaving(false);
      setError(true);
    }
  };

  return (
    <Dialog
      open
      onClose={saving ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      aria-labelledby="staffing-allocation-title"
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}
    >
      <DialogTitle id="staffing-allocation-title">Tambah alokasi harian</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            select
            fullWidth
            label="Pegawai HIBRO"
            value={input.employeeId}
            onChange={change('employeeId')}
            disabled={!employees.length}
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
          <TextField
            size="small"
            type="date"
            label="Tanggal efektif (WIB)"
            value={input.workDate}
            onChange={change('workDate')}
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: { min: `${period}-01`, max: `${period}-${lastDay}` },
            }}
          />
          <TextField
            select
            size="small"
            label="Tipe kerja"
            value={input.workType}
            onChange={change('workType')}
          >
            <MenuItem value="FT">Full-time</MenuItem>
            <MenuItem value="PT">Part-time</MenuItem>
          </TextField>
          <TextField
            size="small"
            type="number"
            label="Jam efektif kontrak/hari"
            value={input.capacityHours}
            onChange={change('capacityHours')}
            slotProps={{ htmlInput: { min: 0.01, max: 24, step: 0.01 } }}
          />
          <TextField
            size="small"
            type="number"
            label="Jam teralokasi"
            value={input.allocatedHours}
            onChange={change('allocatedHours')}
            slotProps={{ htmlInput: { min: 0.01, max: 24, step: 0.01 } }}
          />
          <TextField
            multiline
            minRows={2}
            label="Rujukan kontrak dan penugasan"
            value={input.note}
            onChange={change('note')}
            required
          />
          {error && (
            <Alert severity="error">
              Alokasi gagal disimpan. Periksa cakupan dan konflik kapasitas.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={saving}>
          Batal
        </Button>
        <Button type="submit" variant="contained" disabled={!valid} loading={saving}>
          Simpan
        </Button>
      </DialogActions>
    </Dialog>
  );
}
