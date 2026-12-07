import { useRef, useState, useEffect } from 'react';

import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { MONTH_LABELS } from 'src/lib/hris/staffing-scenario';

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
  open,
  onClose,
  onSubmit,
  rows,
  plans,
  defaultRoleKey,
  defaultMonth,
  year,
  operational,
}) {
  const [name, setName] = useState('');
  const [roleKey, setRoleKey] = useState('');
  const [planId, setPlanId] = useState('');
  const [stage, setStage] = useState('sourcing');
  const [startMonth, setStartMonth] = useState('7');
  const [hours, setHours] = useState('');
  const [workType, setWorkType] = useState('FT');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef(null);

  useEffect(() => {
    if (!open) {
      request.current = null;
      return;
    }
    if (request.current) return;
    request.current = crypto.randomUUID();
    const fallbackKey = defaultRoleKey ?? rows?.[0]?.key ?? '';
    setRoleKey(String(fallbackKey));
    setPlanId('');
    setStage('sourcing');
    setStartMonth('');
    setHours('');
    setWorkType('FT');
    setName('');
    setNote('');
    setError(false);
  }, [open, defaultRoleKey, defaultMonth, rows]);

  const linkedPlans = (plans ?? []).filter((plan) => plan.roleKey === roleKey);
  const valid =
    name.trim().length > 0 &&
    Boolean(roleKey) &&
    (!operational || Boolean(planId)) &&
    (!hours || (Number(hours) > 0 && Number(hours) <= 744));

  const handleSubmit = async () => {
    if (!valid) return;
    const row = rows?.find((item) => item.key === roleKey);
    setSaving(true);
    const saved = await onSubmit(
      {
        roleKey,
        role: row?.role ?? '',
        campus: row?.campus ?? '',
        name: name.trim(),
        stage,
        planId: planId || null,
        startMonth: startMonth ? Number(startMonth) : null,
        monthlyHours: hours ? Number(hours) : null,
        workType: hours ? workType : null,
        note: note.trim(),
      },
      request.current
    );
    setSaving(false);
    if (saved) onClose();
    else setError(true);
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      aria-labelledby="candidate-create-title"
    >
      <DialogTitle id="candidate-create-title">Tambah kandidat</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ mt: 0.5 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Nama kandidat"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="Peran / jabatan tujuan"
                value={roleKey}
                onChange={(event) => {
                  setRoleKey(event.target.value);
                  setPlanId('');
                }}
              >
                {(rows ?? []).map((item) => (
                  <MenuItem key={item.key} value={item.key}>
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
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="Rencana bulan mulai"
                value={startMonth}
                onChange={(event) => setStartMonth(event.target.value)}
              >
                <MenuItem value="">Belum ditetapkan</MenuItem>
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={index + 1}>
                    {label} {year}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={12}>
              <TextField
                fullWidth
                select
                label="Rencana terkait"
                value={planId}
                onChange={(event) => setPlanId(event.target.value)}
                helperText={
                  operational && !linkedPlans.length
                    ? 'Belum ada rencana untuk peran ini.'
                    : undefined
                }
              >
                <MenuItem value="">(tidak terhubung)</MenuItem>
                {linkedPlans.map((plan) => (
                  <MenuItem key={plan.id} value={plan.id}>
                    +{plan.tambahan} orang · efektif {MONTH_LABELS[plan.effectiveMonth - 1] ?? '—'}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="Jam rencana per bulan (opsional)"
                value={hours}
                onChange={(event) => setHours(event.target.value)}
              />
            </Grid>
            {hours && (
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  select
                  label="Tipe kerja kandidat"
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
                minRows={2}
                label="Catatan"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Grid>
          </Grid>
          {error && (
            <Alert severity="error">Kandidat gagal disimpan. Periksa mandat dan coba lagi.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" disabled={saving} onClick={onClose}>
          Batal
        </Button>
        <Button variant="contained" disabled={!valid} loading={saving} onClick={handleSubmit}>
          Simpan kandidat
        </Button>
      </DialogActions>
    </Dialog>
  );
}
