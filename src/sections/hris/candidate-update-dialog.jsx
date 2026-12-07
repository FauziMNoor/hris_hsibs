import { useState } from 'react';

import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { MONTH_LABELS, ACADEMIC_MONTHS, academicMonthLabel } from 'src/lib/hris/staffing-scenario';

import { CANDIDATE_STAGES } from './candidate-dialog';
import StaffingFormDialog from './staffing-form-dialog';

export default function CandidateUpdateDialog({
  candidate,
  linking,
  employees,
  academic,
  onClose,
  onSave,
}) {
  const [stage, setStage] = useState(candidate.stage);
  const [startMonth, setStartMonth] = useState(candidate.startMonth ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const selectedEmployee = employees.find((item) => item.id === employeeId);
  const months = academic ? ACADEMIC_MONTHS : MONTH_LABELS.map((_, index) => index + 1);

  const submit = async (event) => {
    event.preventDefault();
    if (saving || (linking && !selectedEmployee)) return;
    setError(false);
    setSaving(true);
    try {
      const saved = await onSave(
        linking
          ? { employeeId: selectedEmployee.id }
          : { stage, startMonth: startMonth ? Number(startMonth) : null }
      );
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
      title={linking ? 'Tautkan ke pegawai HIBRO' : 'Ubah kandidat'}
      titleId="candidate-update-title"
      onClose={onClose}
      onSubmit={submit}
      submitLabel={linking ? 'Tautkan' : 'Simpan'}
      disabled={linking && !selectedEmployee}
      saving={saving}
      error={error ? 'Perubahan gagal disimpan.' : ''}
    >
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {candidate.name} · {candidate.role} · {candidate.campus}
      </Typography>
      {linking ? (
        <TextField
          select
          fullWidth
          label="Pegawai HIBRO"
          required
          value={selectedEmployee?.id ?? ''}
          onChange={(event) => setEmployeeId(event.target.value)}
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
      ) : (
        <>
          <TextField
            select
            fullWidth
            label="Tahap seleksi"
            required
            disabled={saving}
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
            label="Rencana bulan mulai"
            disabled={saving}
            value={startMonth}
            onChange={(event) => setStartMonth(event.target.value)}
          >
            <MenuItem value="">Belum ditetapkan</MenuItem>
            {months.map((month) => (
              <MenuItem key={month} value={month}>
                {academicMonthLabel(candidate.year, month, academic)}
              </MenuItem>
            ))}
          </TextField>
        </>
      )}
    </StaffingFormDialog>
  );
}
