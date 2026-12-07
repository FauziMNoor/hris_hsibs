import { useState } from 'react';

import Box from '@mui/material/Box';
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

import { Iconify } from 'src/components/iconify';

export default function RequirementPlanDialog({
  onClose,
  onSubmit,
  rows,
  defaultRoleKey,
  referenceMonth,
  year,
  plan,
  operational,
}) {
  const [roleKey, setRoleKey] = useState(
    plan?.roleKey ?? defaultRoleKey ?? (rows.length === 1 ? rows[0].key : '')
  );
  const row = rows.find((item) => item.key === roleKey);
  const suggestedCount = (item) => (referenceMonth && item?.gap > 0 ? String(item.gap) : '');
  const [tambahan, setTambahan] = useState(() => String(plan?.tambahan ?? suggestedCount(row)));
  const [effectiveMonth, setEffectiveMonth] = useState(
    plan?.effectiveMonth ?? referenceMonth ?? ''
  );
  const [startMonth, setStartMonth] = useState(plan?.schedule.startMonth ?? referenceMonth ?? '');
  const [endMonth, setEndMonth] = useState(plan?.schedule.endMonth ?? 12);
  const [interval, setInterval] = useState(String(plan?.schedule.interval ?? 1));
  const [owner, setOwner] = useState(plan?.owner ?? '');
  const [note, setNote] = useState(plan?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());

  const tambahanValue = Number(tambahan);
  const intervalValue = Number(interval);
  const reversedSchedule = Boolean(startMonth && startMonth > endMonth);
  const outsideSchedule = Boolean(
    effectiveMonth &&
    startMonth &&
    !reversedSchedule &&
    (effectiveMonth < startMonth || effectiveMonth > endMonth)
  );

  const valid =
    Boolean(row?.method && startMonth && effectiveMonth) &&
    Number.isInteger(tambahanValue) &&
    tambahanValue >= 1 &&
    Number.isInteger(intervalValue) &&
    intervalValue >= 1 &&
    !reversedSchedule &&
    !outsideSchedule &&
    owner.trim().length > 0;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!valid || saving) return;
    setError(false);
    setSaving(true);
    try {
      const saved = await onSubmit(
        {
          id: plan?.id,
          roleKey: row.key,
          role: row.role,
          campus: row.campus,
          division: row.division,
          method: row.method,
          parameters: plan ? plan.parameters : row.parameters,
          tambahan: tambahanValue,
          effectiveMonth,
          schedule: { startMonth, endMonth, interval: intervalValue },
          owner: owner.trim(),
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

  const monthOptions = MONTH_LABELS.map((label, index) => (
    <MenuItem key={label} value={index + 1}>
      {label}
    </MenuItem>
  ));

  return (
    <Dialog
      open
      onClose={saving ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      aria-labelledby="staffing-plan-title"
      aria-describedby="staffing-plan-period"
      slotProps={{ paper: { component: 'form', onSubmit: handleSubmit, noValidate: true } }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        <Iconify
          icon={plan ? 'solar:pen-bold' : 'mingcute:add-line'}
          width={22}
          sx={{ color: 'primary.main' }}
        />
        <Box sx={{ minWidth: 0 }}>
          <Typography id="staffing-plan-title" variant="h6" component="span" display="block">
            {plan ? 'Ubah usulan' : 'Buat usulan kebutuhan'}
          </Typography>
          <Typography
            id="staffing-plan-period"
            variant="caption"
            color="text.secondary"
            display="block"
          >
            {referenceMonth
              ? `Periode filter: ${MONTH_LABELS[referenceMonth - 1]} ${year}`
              : `Tahun perencanaan: ${year}`}
          </Typography>
        </Box>
      </DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Stack spacing={2.5}>
          <Grid container spacing={2}>
            <Grid size={12}>
              <TextField
                fullWidth
                select
                label="Jabatan"
                value={row?.key ?? ''}
                disabled={Boolean(plan) || saving || !rows.length}
                required
                onChange={(event) => {
                  const nextKey = event.target.value;
                  setRoleKey(nextKey);
                  setTambahan(suggestedCount(rows.find((item) => item.key === nextKey)));
                }}
              >
                {rows.map((item) => (
                  <MenuItem key={item.key} value={item.key} sx={{ whiteSpace: 'normal' }}>
                    {item.role} · {item.campus} · {item.division}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={12}>
              <TextField
                fullWidth
                label="Dasar hitung"
                value={row ? (BASIS_LABELS[row.method] ?? 'Belum ditetapkan') : ''}
                slotProps={{ input: { readOnly: true } }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                type="number"
                label="Tambahan orang diusulkan"
                value={tambahan}
                disabled={saving}
                required
                onChange={(event) => setTambahan(event.target.value)}
                slotProps={{ htmlInput: { min: 1, step: 1 } }}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                fullWidth
                select
                label="Bulan efektif"
                value={effectiveMonth}
                disabled={saving}
                required
                error={outsideSchedule}
                helperText={
                  outsideSchedule ? 'Pilih bulan di antara awal dan akhir jadwal.' : undefined
                }
                onChange={(event) => setEffectiveMonth(event.target.value)}
              >
                {monthOptions}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                select
                label="Mulai jadwal"
                value={startMonth}
                disabled={saving}
                required
                onChange={(event) => setStartMonth(event.target.value)}
              >
                {monthOptions}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                select
                label="Selesai jadwal"
                value={endMonth}
                disabled={saving}
                required
                error={reversedSchedule}
                helperText={reversedSchedule ? 'Akhir jadwal mendahului awal jadwal.' : undefined}
                onChange={(event) => setEndMonth(event.target.value)}
              >
                {monthOptions}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                fullWidth
                type="number"
                label="Interval (bulan)"
                value={interval}
                disabled={saving}
                required
                onChange={(event) => setInterval(event.target.value)}
                slotProps={{ htmlInput: { min: 1, step: 1 } }}
              />
            </Grid>
            <Grid size={12}>
              <TextField
                fullWidth
                label="Penanggung jawab"
                value={owner}
                disabled={saving}
                onChange={(event) => setOwner(event.target.value)}
                required
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
            </Grid>
            <Grid size={12}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                label="Alasan / catatan usulan"
                value={note}
                disabled={saving}
                onChange={(event) => setNote(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 4000 } }}
              />
            </Grid>
          </Grid>

          {!rows.length && (
            <Alert severity="info">Tidak ada jabatan yang dapat diusulkan dalam cakupan ini.</Alert>
          )}
          {row && !row.method && (
            <Alert severity="warning">
              Tetapkan dasar hitung di rincian jabatan sebelum menyimpan usulan.
            </Alert>
          )}
          {row?.method && (
            <Stack spacing={1}>
              <Typography variant="subtitle2">Kebutuhan per bulan · {year}</Typography>
              <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
                {MONTH_LABELS.map((label, index) => {
                  const month = index + 1;
                  const need = row.needByMonth?.[index];
                  const inWindow =
                    startMonth &&
                    effectiveMonth &&
                    month >= startMonth &&
                    month >= effectiveMonth &&
                    month <= endMonth &&
                    (month - startMonth) % intervalValue === 0;
                  return (
                    <Chip
                      key={label}
                      size="small"
                      variant={inWindow ? 'filled' : 'outlined'}
                      color={month === effectiveMonth ? 'primary' : 'default'}
                      label={`${label}: ${need ?? '—'}`}
                      sx={inWindow ? undefined : { opacity: 0.45 }}
                    />
                  );
                })}
              </Stack>
            </Stack>
          )}

          {!operational && (
            <Typography variant="caption" color="text.secondary">
              Draf simulasi berlaku selama halaman dibuka.
            </Typography>
          )}
          {error && <Alert severity="error">Draf gagal disimpan. Coba lagi.</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" disabled={saving} onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" variant="contained" disabled={!valid} loading={saving}>
          Simpan draf
        </Button>
      </DialogActions>
    </Dialog>
  );
}
