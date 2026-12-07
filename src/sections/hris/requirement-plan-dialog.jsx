import { useRef, useState, useEffect } from 'react';

import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { MONTH_LABELS, BASIS_LABELS } from 'src/lib/hris/staffing-scenario';

/**
 * Form usulan kebutuhan (rencana) — draf disimpan di browser sampai RPC
 * `hris` tersedia; hasil per bulan dihitung dari baris pemetaan yang sama.
 */
export default function RequirementPlanDialog({
  open,
  onClose,
  onSubmit,
  rows,
  defaultRoleKey,
  defaultMonth,
  year,
  plan,
  operational,
}) {
  const [roleKey, setRoleKey] = useState('');
  const [tambahan, setTambahan] = useState('1');
  const [effectiveMonth, setEffectiveMonth] = useState('7');
  const [startMonth, setStartMonth] = useState('1');
  const [endMonth, setEndMonth] = useState('12');
  const [interval, setInterval] = useState('1');
  const [owner, setOwner] = useState('');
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
    const fallbackKey = plan?.roleKey ?? defaultRoleKey ?? rows?.[0]?.key ?? '';
    setRoleKey(String(fallbackKey));
    setEffectiveMonth(String(plan?.effectiveMonth ?? defaultMonth ?? 7));
    setStartMonth(String(plan?.schedule.startMonth ?? defaultMonth ?? 7));
    setEndMonth(String(plan?.schedule.endMonth ?? 12));
    const row = rows?.find((item) => item.key === fallbackKey);
    setTambahan(String(plan?.tambahan ?? Math.max(1, row?.gap ?? 1)));
    setInterval(String(plan?.schedule.interval ?? 1));
    setOwner(plan?.owner ?? '');
    setNote(plan?.note ?? '');
    setError(false);
  }, [open, defaultRoleKey, defaultMonth, rows, plan]);

  const row = rows?.find((item) => item.key === roleKey);
  const tambahanValue = Number(tambahan);
  const intervalValue = Number(interval);
  const startValue = Number(startMonth);
  const endValue = Number(endMonth);
  const effectiveValue = Number(effectiveMonth);

  const valid =
    Boolean(row) &&
    Number.isInteger(tambahanValue) &&
    tambahanValue >= 1 &&
    Number.isInteger(intervalValue) &&
    intervalValue >= 1 &&
    Number.isInteger(startValue) &&
    Number.isInteger(endValue) &&
    startValue >= 1 &&
    startValue <= 12 &&
    endValue >= 1 &&
    endValue <= 12 &&
    startValue <= endValue &&
    effectiveValue >= startValue &&
    effectiveValue <= endValue &&
    Number.isInteger(effectiveValue) &&
    Boolean(row?.method) &&
    owner.trim().length > 0;

  const handleSubmit = async () => {
    if (!valid || !row) return;
    setSaving(true);
    const saved = await onSubmit(
      {
        id: plan?.id,
        roleKey: row.key,
        role: row.role,
        campus: row.campus,
        division: row.division,
        method: row.method,
        parameters: row.parameters,
        tambahan: tambahanValue,
        effectiveMonth: effectiveValue,
        schedule: { startMonth: startValue, endMonth: endValue, interval: intervalValue },
        owner: owner.trim(),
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
      maxWidth="md"
      fullWidth
      scroll="paper"
      aria-labelledby="staffing-plan-title"
    >
      <DialogTitle id="staffing-plan-title">
        {plan ? 'Ubah usulan' : 'Buat usulan kebutuhan'}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ mt: 0.5 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="Peran / jabatan"
                value={roleKey}
                disabled={Boolean(plan)}
                onChange={(event) => {
                  const nextKey = event.target.value;
                  setRoleKey(nextKey);
                  const nextRow = rows?.find((item) => item.key === nextKey);
                  if (nextRow) setTambahan(String(Math.max(1, nextRow.gap ?? 1)));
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
                label="Dasar hitung"
                value={row ? `${BASIS_LABELS[row.method] ?? row.method} · ${row.campus}` : ''}
                slotProps={{ input: { readOnly: true } }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                fullWidth
                type="number"
                label="Tambahan orang diusulkan"
                value={tambahan}
                onChange={(event) => setTambahan(event.target.value)}
                slotProps={{ htmlInput: { min: 1, step: 1 } }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <TextField
                fullWidth
                select
                label="Bulan efektif"
                value={effectiveMonth}
                onChange={(event) => setEffectiveMonth(event.target.value)}
              >
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={index + 1}>
                    {label} {year}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4, md: 2 }}>
              <TextField
                fullWidth
                select
                label="Mulai jadwal"
                value={startMonth}
                onChange={(event) => setStartMonth(event.target.value)}
              >
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={index + 1}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4, md: 2 }}>
              <TextField
                fullWidth
                select
                label="Selesai jadwal"
                value={endMonth}
                onChange={(event) => setEndMonth(event.target.value)}
              >
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={index + 1}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4, md: 2 }}>
              <TextField
                fullWidth
                type="number"
                label="Interval (bulan)"
                value={interval}
                onChange={(event) => setInterval(event.target.value)}
                slotProps={{ htmlInput: { min: 1, step: 1 } }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                label="Penanggung jawab"
                value={owner}
                onChange={(event) => setOwner(event.target.value)}
                required
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                label="Alasan / catatan usulan"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Grid>
          </Grid>

          {row ? (
            <Stack spacing={1}>
              <Typography variant="subtitle2">Kebutuhan per bulan · {year}</Typography>
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
                {MONTH_LABELS.map((label, index) => {
                  const month = index + 1;
                  const need = row.needByMonth?.[index];
                  const inWindow =
                    month >= startValue &&
                    month <= endValue &&
                    (month - startValue) % intervalValue === 0;
                  return (
                    <Chip
                      key={label}
                      size="small"
                      variant={inWindow ? 'filled' : 'outlined'}
                      color={month === effectiveValue ? 'primary' : 'default'}
                      label={`${label}: ${need === null ? '—' : need}`}
                      sx={inWindow ? undefined : { opacity: 0.45 }}
                    />
                  );
                })}
              </Stack>
            </Stack>
          ) : (
            <Alert severity="info">Pilih peran untuk menghitung hasil per bulan.</Alert>
          )}

          {!operational && (
            <Typography variant="caption" color="text.secondary">
              Draf simulasi berlaku selama halaman dibuka.
            </Typography>
          )}
          {error && (
            <Alert severity="error">Draf gagal disimpan. Periksa mandat dan coba lagi.</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" disabled={saving} onClick={onClose}>
          Batal
        </Button>
        <Button variant="contained" disabled={!valid} loading={saving} onClick={handleSubmit}>
          Simpan draf
        </Button>
      </DialogActions>
    </Dialog>
  );
}
