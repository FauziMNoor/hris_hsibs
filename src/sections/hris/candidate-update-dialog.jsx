import { useState } from 'react';

import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { MONTH_LABELS } from 'src/lib/hris/staffing-scenario';

import { CANDIDATE_STAGES } from './candidate-dialog';

export default function CandidateUpdateDialog({ candidate, linking, employees, onClose, onSave }) {
  const [stage, setStage] = useState(candidate.stage);
  const [startMonth, setStartMonth] = useState(candidate.startMonth ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (saving || (linking && !employeeId)) return;
    setSaving(true);
    const saved = await onSave(
      linking ? { employeeId } : { stage, startMonth: startMonth || null }
    );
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
      aria-labelledby="candidate-update-title"
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}
    >
      <DialogTitle id="candidate-update-title">
        {linking ? 'Tautkan ke pegawai HIBRO' : 'Ubah kandidat'}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {linking ? (
            <TextField
              select
              fullWidth
              label="Pegawai HIBRO"
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              disabled={!employees.length}
              helperText={
                !employees.length
                  ? 'Belum ada pegawai HIBRO pada jabatan dan cabang ini.'
                  : undefined
              }
            >
              {employees.map((employee) => (
                <MenuItem key={employee.id} value={employee.id}>
                  {employee.name}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <>
              <TextField
                select
                fullWidth
                label="Tahap"
                value={stage}
                onChange={(event) => setStage(event.target.value)}
              >
                {CANDIDATE_STAGES.map((item) => (
                  <MenuItem key={item.value} value={item.value}>
                    {item.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                fullWidth
                label="Bulan mulai"
                value={startMonth}
                onChange={(event) => setStartMonth(event.target.value)}
              >
                <MenuItem value="">Belum ditetapkan</MenuItem>
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={index + 1}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </>
          )}
          {error && <Alert severity="error">Perubahan gagal disimpan.</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" disabled={saving} onClick={onClose}>
          Batal
        </Button>
        <Button
          type="submit"
          variant="contained"
          loading={saving}
          disabled={linking && !employeeId}
        >
          {linking ? 'Tautkan' : 'Simpan'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
