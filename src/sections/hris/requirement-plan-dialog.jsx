import { useState } from 'react';

import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';

import {
  MONTH_LABELS,
  BASIS_LABELS,
  ACADEMIC_MONTHS,
  academicMonthIndex,
  academicMonthLabel,
} from 'src/lib/hris/staffing-scenario';

import StaffingFormDialog from './staffing-form-dialog';

export default function RequirementPlanDialog({
  onClose,
  onSubmit,
  rows,
  defaultRoleKey,
  referenceMonth,
  year,
  academicYear,
  plan,
  operational,
  employees,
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
  const academic = plan ? Boolean(plan.schedule?.academic) : true;
  const monthOrder = academic ? ACADEMIC_MONTHS : MONTH_LABELS.map((_, index) => index + 1);
  const position = academic ? academicMonthIndex : Number;
  const [startMonth, setStartMonth] = useState(plan?.schedule?.startMonth ?? referenceMonth ?? '');
  const [endMonth, setEndMonth] = useState(plan?.schedule?.endMonth ?? 6);
  const [interval, setInterval] = useState(String(plan?.schedule?.interval ?? 1));
  const [owner, setOwner] = useState(plan?.owner ?? '');
  const [note, setNote] = useState(plan?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());

  const employeeNames = [
    ...new Set(employees.map((employee) => employee.name?.trim()).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'id'));
  const savedOwner = plan?.owner?.trim();
  const hasUnlistedOwner = Boolean(savedOwner && !employeeNames.includes(savedOwner));
  const ownerOptions = hasUnlistedOwner ? [savedOwner, ...employeeNames] : employeeNames;
  let ownerHelp = 'Cari dan pilih nama pegawai HIBRO.';
  if (!ownerOptions.length) ownerHelp = 'Tidak ada pegawai HIBRO dalam cakupan akses Anda.';
  else if (hasUnlistedOwner && owner.trim() === savedOwner) {
    ownerHelp =
      'Nama tersimpan tidak ada di daftar HIBRO. Anda dapat mempertahankan atau menggantinya.';
  }

  const tambahanValue = Number(tambahan);
  const intervalValue = Number(interval);
  const start = position(startMonth);
  const end = position(endMonth);
  const effective = position(effectiveMonth);
  const reversedSchedule = Boolean(startMonth && start > end);
  const outsideSchedule = Boolean(
    effectiveMonth && startMonth && !reversedSchedule && (effective < start || effective > end)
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
          schedule: { startMonth, endMonth, interval: intervalValue, academic },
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

  const monthLabel = (month) =>
    academic ? academicMonthLabel(year, month) : `${MONTH_LABELS[month - 1]} ${year}`;
  const monthOptions = monthOrder.map((month) => (
    <MenuItem key={month} value={month}>
      {monthLabel(month)}
    </MenuItem>
  ));

  return (
    <StaffingFormDialog
      title={plan ? 'Ubah usulan' : 'Buat usulan kebutuhan'}
      titleId="staffing-plan-title"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitLabel="Simpan draf"
      disabled={!valid}
      saving={saving}
      error={error ? 'Draf gagal disimpan. Coba lagi.' : ''}
    >
      <Typography variant="body2" color="text.secondary">
        Tahun Ajaran {academicYear}
        {referenceMonth ? ` · ${monthLabel(referenceMonth)}` : ''}
      </Typography>
      <Grid container spacing={2.5}>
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
          {operational ? (
            <Autocomplete
              fullWidth
              options={ownerOptions}
              value={owner.trim() || null}
              disabled={saving || !ownerOptions.length}
              onChange={(_event, selected) => setOwner(selected ?? '')}
              noOptionsText="Pegawai tidak ditemukan"
              renderInput={(params) => (
                <TextField {...params} required label="Penanggung jawab" helperText={ownerHelp} />
              )}
            />
          ) : (
            <TextField
              fullWidth
              label="Penanggung jawab"
              value={owner}
              disabled={saving}
              onChange={(event) => setOwner(event.target.value)}
              required
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
          )}
        </Grid>
        <Grid size={12}>
          <TextField
            fullWidth
            multiline
            minRows={3}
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
          <Typography variant="subtitle2">Kebutuhan per bulan · {academicYear}</Typography>
          <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.75}>
            {monthOrder.map((month) => {
              const need = row.needByMonth?.[month - 1];
              const current = position(month);
              const inWindow =
                startMonth &&
                effectiveMonth &&
                current >= start &&
                current >= effective &&
                current <= end &&
                (current - start) % intervalValue === 0;
              return (
                <Chip
                  key={month}
                  size="small"
                  variant={inWindow ? 'filled' : 'outlined'}
                  color={month === effectiveMonth ? 'primary' : 'default'}
                  label={`${monthLabel(month)}: ${need ?? '—'}`}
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
    </StaffingFormDialog>
  );
}
