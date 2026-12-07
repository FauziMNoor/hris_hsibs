import { useState } from 'react';

import Grid from '@mui/material/Grid';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { MONTH_LABELS } from 'src/lib/hris/staffing-scenario';

export default function StaffingFilterDialog({
  initial,
  campuses,
  divisions,
  tahunOptions,
  jobs,
  yearOnly,
  onClose,
  onApply,
}) {
  const [draft, setDraft] = useState(initial);
  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      aria-labelledby="staffing-filter-title"
      slotProps={{
        paper: {
          component: 'form',
          onSubmit: (event) => {
            event.preventDefault();
            onApply(draft);
          },
        },
      }}
    >
      <DialogTitle id="staffing-filter-title">Filter perencanaan</DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2} sx={{ pt: 0.5 }}>
          {!yearOnly && (
            <Grid size={6}>
              <TextField select fullWidth label="Bulan" {...field('month')}>
                {MONTH_LABELS.map((label, index) => (
                  <MenuItem key={label} value={String(index + 1)}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
          <Grid size={yearOnly ? 12 : 6}>
            <TextField select fullWidth label="Tahun Ajaran" {...field('year')}>
              {tahunOptions.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          {!yearOnly && (
            <>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField select fullWidth label="Cabang" {...field('campus')}>
                  {campuses.map((campus) => (
                    <MenuItem key={campus} value={campus}>
                      {campus}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField select fullWidth label="Bidang" {...field('division')}>
                  {divisions.map((division) => (
                    <MenuItem key={division} value={division}>
                      {division}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={12}>
                <TextField select fullWidth label="Jabatan" {...field('job')}>
                  <MenuItem value="">Semua jabatan</MenuItem>
                  {jobs.map((job) => (
                    <MenuItem key={job} value={job}>
                      {job}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={12}>
                <TextField fullWidth label="Cari peran atau cabang" {...field('search')} />
              </Grid>
            </>
          )}
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" variant="contained">
          Terapkan
        </Button>
      </DialogActions>
    </Dialog>
  );
}
