import { useState } from 'react';

import Grid from '@mui/material/Grid';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import StaffingFormDialog from './staffing-form-dialog';

export default function StaffingAllocationForm({
  employees,
  branches,
  period,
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
      (latest && branches?.some((branch) => branch.id === latest.cabang_id)
        ? latest.cabang_id
        : ''),
    workDate: allocation?.work_date ?? `${period}-01`,
    workType: allocation?.work_type ?? latest?.work_type ?? 'FT',
    capacityHours: allocation?.capacity_hours ?? latest?.capacity_hours ?? '',
    allocatedHours: allocation?.allocated_hours ?? latest?.allocated_hours ?? '',
    note: allocation?.source_note ?? latest?.source_note ?? '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [year, month] = period.split('-').map(Number);
  const lastDay = new Date(year, month, 0).getDate();
  const minDate = allocation ? undefined : `${period}-01`;
  const maxDate = allocation ? undefined : `${period}-${lastDay}`;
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
    setInput((previous) => ({ ...previous, [field]: value }));
  };
  const valid =
    (!branches || input.branchId) &&
    selectedEmployee &&
    input.workDate &&
    (!minDate || input.workDate >= minDate) &&
    (!maxDate || input.workDate <= maxDate) &&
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
      <Typography variant="body2" color="text.secondary">
        Catat jam yang direncanakan untuk jabatan dan tanggal ini. Untuk Beban kerja, gunakan jam
        efektif yang bisa dipakai pada aktivitas tersebut dan pilih jenis kerja yang sesuai.
      </Typography>
      {branches && (
        <TextField
          select
          fullWidth
          required
          label="Cabang penugasan"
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
      <TextField
        select
        fullWidth
        required
        label="Pegawai HIBRO"
        value={selectedEmployee ? input.employeeId : ''}
        onChange={change('employeeId')}
        disabled={saving || !employeeOptions.length}
        helperText={
          !employeeOptions.length
            ? branches
              ? 'Belum ada pegawai HIBRO aktif pada jabatan ini.'
              : 'Belum ada pegawai HIBRO pada jabatan dan cabang ini.'
            : undefined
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
            helperText="Total batas kapasitas pegawai pada tanggal ini, termasuk penugasan di cabang lain."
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
            helperText="Bagian kapasitas untuk penugasan ini. Contoh: dari kapasitas 8 jam, alokasikan 3 jam ke tugas ini."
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
      <Link
        href="https://www.cipd.org/en/knowledge/factsheets/workforce-planning-factsheet/"
        target="_blank"
        rel="noopener noreferrer"
        variant="body2"
      >
        Rujukan kebutuhan, ketersediaan, dan selisih tenaga — CIPD
      </Link>
    </StaffingFormDialog>
  );
}
