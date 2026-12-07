import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import InputAdornment from '@mui/material/InputAdornment';

export const GRADES = ['I', 'II', 'III', 'IV', 'V'];

const FACTORS = ['Pendidikan', 'Pengalaman', 'Tanggung jawab', 'Kompleksitas', 'Kondisi kerja'];
const EDUCATION_OPTIONS = ['SMA', 'D3', 'S1'];
const EDUCATION_FIELDS = [
  { label: 'Tambahan SMA', key: 'eduSma' },
  { label: 'Tambahan D3', key: 'eduD3' },
  { label: 'Tambahan S1', key: 'eduS1' },
];

function WageDialog({ title, onClose, onSubmit, onRemove, submitLabel = 'Simpan', children }) {
  const titleId = useId();

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      aria-labelledby={titleId}
      slotProps={{ paper: { component: 'form', onSubmit } }}
    >
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5} sx={{ pt: 0.5 }}>
          {children}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', rowGap: 1 }}>
        {onRemove && (
          <Button color="error" onClick={onRemove} sx={{ mr: 'auto' }}>
            Keluarkan
          </Button>
        )}
        <Button variant="outlined" onClick={onClose}>Batal</Button>
        <Button type="submit" variant="contained">{submitLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}

function NumberField({ unit, min = 0, max, step = 'any', required = true, ...props }) {
  return (
    <TextField
      fullWidth
      required={required}
      type="number"
      slotProps={{
        htmlInput: { min, max, step },
        input: unit ? {
          startAdornment: unit === 'Rp' ? <InputAdornment position="start">Rp</InputAdornment> : undefined,
          endAdornment: unit !== 'Rp' ? <InputAdornment position="end">{unit}</InputAdornment> : undefined,
        } : undefined,
      }}
      {...props}
    />
  );
}

export function ParametersDialog({ initial, onClose, onSave }) {
  const [draft, setDraft] = useState(initial);
  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
  });

  return (
    <WageDialog
      title="Pengaturan upah"
      onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); onSave(draft); }}
    >
      <Typography variant="body2" color="text.secondary">
        Nilai awal adalah contoh. Perubahan berlaku untuk simulasi ini.
      </Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}><NumberField label="UMK dasar" unit="Rp" min={1} {...field('umk')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><NumberField label="UMK simulasi" unit="Rp" min={1} {...field('umkSimulation')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><NumberField label="Jarak antargolongan" unit="%" {...field('gradeGap')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><NumberField label="Lebar rentang" unit="%" {...field('rangeWidth')} /></Grid>
        <Grid size={12}><NumberField label="Kenaikan per tahun masa kerja" unit="%" {...field('tenureRate')} /></Grid>
        {EDUCATION_FIELDS.map(({ key, label }) => (
          <Grid key={key} size={{ xs: 12, sm: 4 }}>
            <NumberField label={label} unit="%" {...field(key)} />
          </Grid>
        ))}
      </Grid>
    </WageDialog>
  );
}

export function EvaluationDialog({ initial, onClose, onSave }) {
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const weightTotal = draft.weights.reduce((sum, value) => sum + Number(value), 0);
  const validWeightTotal = Math.abs(weightTotal - 100) <= 1e-7;

  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
  });
  const factorField = (key, index) => ({
    value: draft[key][index],
    onChange: (event) => setDraft((previous) => ({
      ...previous,
      [key]: previous[key].map((value, i) => (i === index ? event.target.value : value)),
    })),
  });

  return (
    <WageDialog
      title="Evaluasi jabatan"
      onClose={onClose}
      submitLabel="Hitung"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (validWeightTotal) onSave(draft);
      }}
    >
      <Grid container spacing={2}>
        <Grid size={12}><TextField fullWidth label="Nama jabatan" {...field('jabatan')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}><NumberField label="Masa kerja" unit="tahun" step={1} {...field('years')} /></Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField fullWidth select label="Pendidikan terakhir" {...field('education')}>
            {EDUCATION_OPTIONS.map((level) => <MenuItem key={level} value={level}>{level}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid size={12}><NumberField label="Gaji pokok aktual" unit="Rp" {...field('currentSalary')} /></Grid>
      </Grid>
      <Stack spacing={1.5}>
        <Typography variant="subtitle2">Faktor jabatan</Typography>
        {FACTORS.map((label, index) => (
          <Box
            key={label}
            role="group"
            aria-label={label}
            sx={{ display: 'grid', gap: 1.5, alignItems: 'center', gridTemplateColumns: { xs: '1fr 1fr', sm: '1.35fr 1fr 1fr' } }}
          >
            <Typography variant="body2" sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}>{label}</Typography>
            <NumberField
              size="small"
              label="Bobot"
              unit="%"
              max={100}
              {...factorField('weights', index)}
            />
            <TextField select fullWidth size="small" label="Level" {...factorField('levels', index)}>
              {[1, 2, 3, 4, 5].map((level) => <MenuItem key={level} value={String(level)}>{level}</MenuItem>)}
            </TextField>
          </Box>
        ))}
        <Typography variant="body2" color={validWeightTotal ? 'text.secondary' : 'error'} role={submitted && !validWeightTotal ? 'alert' : undefined}>
          Total bobot: {Number(weightTotal.toFixed(4))}%{validWeightTotal ? '' : ' · Harus 100%'}
        </Typography>
      </Stack>
    </WageDialog>
  );
}

export function RosterDialog({ initial, editing, projectedMidpoint, onClose, onSave, onRemove }) {
  const [draft, setDraft] = useState({
    name: initial.name,
    code: initial.code,
    grade: initial.grade,
    salary: initial.salary,
  });
  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
  });
  const education = initial.education
    ? `${initial.education}${initial.educationKey ? '' : ' (belum terpetakan)'}`
    : null;
  const details = [
    initial.years !== null && `Masa kerja ${initial.years} tahun`,
    education,
  ].filter(Boolean).join(' · ');

  return (
    <WageDialog
      title={editing ? 'Ubah gaji pegawai' : 'Tambah pegawai manual'}
      onClose={onClose}
      onRemove={onRemove}
      submitLabel={editing ? 'Simpan' : 'Tambah'}
      onSubmit={(event) => { event.preventDefault(); onSave(draft); }}
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 7 }}><TextField fullWidth label="Nama pegawai" required={!editing} {...field('name')} /></Grid>
        <Grid size={{ xs: 12, sm: 5 }}><TextField fullWidth label="Kode pegawai" {...field('code')} /></Grid>
        <Grid size={{ xs: 12, sm: 5 }}>
          <TextField fullWidth select label="Golongan" {...field('grade')}>
            {GRADES.map((grade) => <MenuItem key={grade} value={grade}>{grade}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 7 }}>
          <NumberField label="Gaji pokok" unit="Rp" required={false} {...field('salary')} />
        </Grid>
      </Grid>
      {details && <Typography variant="body2" color="text.secondary">{details}</Typography>}
      <Typography variant="body2" color="text.secondary">
        Nilai tengah simulasi: <strong>{projectedMidpoint(draft.grade)}</strong>
      </Typography>
    </WageDialog>
  );
}

export function BudgetDialog({ initial, rosterSize, onClose, onSave }) {
  const [draft, setDraft] = useState(initial);

  return (
    <WageDialog
      title="Atur jumlah pegawai"
      onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); onSave(draft); }}
    >
      <TextField
        select
        fullWidth
        label="Sumber jumlah pegawai"
        value={draft.source}
        onChange={(event) => setDraft((previous) => ({ ...previous, source: event.target.value }))}
      >
        <MenuItem value="manual">Isi manual</MenuItem>
        <MenuItem value="roster">Dari tabel pegawai ({rosterSize} orang)</MenuItem>
      </TextField>
      {draft.source === 'manual' && (
        <Grid container spacing={2}>
          {GRADES.map((grade) => (
            <Grid key={grade} size={{ xs: 6, sm: 4 }}>
              <NumberField
                label={`Golongan ${grade}`}
                step={1}
                value={draft.counts[grade]}
                onChange={(event) => setDraft((previous) => ({
                  ...previous,
                  counts: { ...previous.counts, [grade]: event.target.value },
                }))}
              />
            </Grid>
          ))}
        </Grid>
      )}
    </WageDialog>
  );
}
