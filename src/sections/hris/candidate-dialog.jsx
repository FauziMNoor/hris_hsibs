import { useState } from 'react';

import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import {
  PLAN_LABELS,
  MONTH_LABELS,
  ACADEMIC_MONTHS,
  academicMonthLabel,
} from 'src/lib/hris/staffing-scenario';

import StaffingFormDialog from './staffing-form-dialog';

export const CANDIDATE_STAGES = [
  { value: 'sourcing', label: 'Sourcing' },
  { value: 'screening', label: 'Seleksi administrasi' },
  { value: 'interview', label: 'Wawancara' },
  { value: 'offer', label: 'Penawaran' },
  { value: 'accepted', label: 'Diterima' },
];

/**
 * Form kandidat rekrutmen. Kandidat masuk proyeksi hanya bila terhubung ke
 * rencana yang disetujui (spesifikasi §3.3.5).
 */
export default function CandidateDialog({
  onClose,
  onSubmit,
  rows,
  plans,
  defaultRoleKey,
  year,
  academicYear,
  operational,
}) {
  const [name, setName] = useState('');
  const [roleKey, setRoleKey] = useState(defaultRoleKey ?? (rows.length === 1 ? rows[0].key : ''));
  const [planId, setPlanId] = useState('');
  const [stage, setStage] = useState('sourcing');
  const [startMonth, setStartMonth] = useState('');
  const [hours, setHours] = useState('');
  const [workType, setWorkType] = useState('FT');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());

  const row = rows.find((item) => item.key === roleKey);
  const linkedPlans = row ? plans.filter((plan) => plan.roleKey === row.key) : [];
  const linkedPlan = linkedPlans.find((plan) => plan.id === planId);
  const academic = linkedPlan ? Boolean(linkedPlan.schedule?.academic) : true;
  const months = academic ? ACADEMIC_MONTHS : MONTH_LABELS.map((_, index) => index + 1);
  const valid =
    name.trim().length > 0 &&
    Boolean(row) &&
    (!operational || Boolean(linkedPlan)) &&
    (!hours || (Number(hours) > 0 && Number(hours) <= 744));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setError(false);
    setSaving(true);
    try {
      const saved = await onSubmit(
        {
          roleKey: row.key,
          role: row.role,
          campus: row.campus,
          name: name.trim(),
          stage,
          planId: linkedPlan?.id ?? null,
          startMonth: startMonth ? Number(startMonth) : null,
          monthlyHours: hours ? Number(hours) : null,
          workType: hours ? workType : null,
          note: note.trim(),
        },
        requestId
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
      title="Tambah kandidat"
      titleId="candidate-create-title"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="Simpan kandidat"
      disabled={!valid}
      saving={saving}
      error={error ? 'Kandidat gagal disimpan. Periksa mandat dan coba lagi.' : ''}
    >
      <Typography variant="body2" color="text.secondary">
        Tahun Ajaran {academicYear}
      </Typography>
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            label="Nama kandidat"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            disabled={saving}
            slotProps={{ htmlInput: { maxLength: 200 } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            select
            label="Jabatan tujuan"
            required
            disabled={saving || !rows.length}
            helperText={!rows.length ? 'Tidak ada jabatan dalam cakupan pengelolaan.' : undefined}
            value={row?.key ?? ''}
            onChange={(event) => {
              setRoleKey(event.target.value);
              setPlanId('');
            }}
          >
            {rows.map((item) => (
              <MenuItem key={item.key} value={item.key} sx={{ whiteSpace: 'normal' }}>
                {item.role} · {item.campus}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            select
            label="Tahap seleksi"
            required
            disabled={saving}
            value={stage}
            onChange={(event) => setStage(event.target.value)}
          >
            {CANDIDATE_STAGES.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            select
            label="Usulan terkait"
            required={operational}
            disabled={saving || !row || (operational && !linkedPlans.length)}
            value={linkedPlan?.id ?? ''}
            onChange={(event) => {
              setPlanId(event.target.value);
              setStartMonth('');
            }}
            helperText={
              operational && !linkedPlans.length
                ? row
                  ? 'Belum ada usulan untuk jabatan ini.'
                  : 'Pilih jabatan tujuan terlebih dahulu.'
                : undefined
            }
          >
            {!operational && <MenuItem value="">Tidak ditautkan</MenuItem>}
            {linkedPlans.map((plan) => (
              <MenuItem key={plan.id} value={plan.id} sx={{ whiteSpace: 'normal' }}>
                +{plan.tambahan} orang · efektif{' '}
                {academicMonthLabel(year, plan.effectiveMonth, Boolean(plan.schedule?.academic))} ·{' '}
                {PLAN_LABELS[plan.status]} · {plan.owner}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            select
            label="Rencana bulan mulai"
            disabled={saving || (operational && !linkedPlan)}
            value={startMonth}
            onChange={(event) => setStartMonth(event.target.value)}
          >
            <MenuItem value="">Belum ditetapkan</MenuItem>
            {months.map((month) => (
              <MenuItem key={month} value={month}>
                {academicMonthLabel(year, month, academic)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            fullWidth
            type="number"
            label="Jam rencana per bulan (opsional)"
            disabled={saving}
            value={hours}
            onChange={(event) => setHours(event.target.value)}
            slotProps={{ htmlInput: { min: 0.01, max: 744, step: 0.01 } }}
          />
        </Grid>
        {hours && (
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              fullWidth
              select
              label="Jenis kerja"
              required
              disabled={saving}
              value={workType}
              onChange={(event) => setWorkType(event.target.value)}
            >
              <MenuItem value="FT">Full-time</MenuItem>
              <MenuItem value="PT">Part-time</MenuItem>
            </TextField>
          </Grid>
        )}
        <Grid size={12}>
          <TextField
            fullWidth
            multiline
            minRows={3}
            label="Catatan"
            disabled={saving}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
          />
        </Grid>
      </Grid>
    </StaffingFormDialog>
  );
}
