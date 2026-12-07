import { useState } from 'react';

import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';

import { ACADEMIC_MONTHS, academicMonthLabel } from 'src/lib/hris/staffing-scenario';

import StaffingFormDialog from './staffing-form-dialog';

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
  const validYear = tahunOptions.some((option) => option.value === draft.year);
  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft((previous) => ({ ...previous, [key]: event.target.value })),
  });

  return (
    <StaffingFormDialog
      title="Filter perencanaan"
      titleId="staffing-filter-title"
      onClose={onClose}
      submitLabel="Terapkan"
      disabled={!validYear}
      onSubmit={(event) => {
        event.preventDefault();
        if (validYear) onApply({ ...draft, search: draft.search.trim() });
      }}
    >
      <Grid container spacing={2.5}>
        {!yearOnly && (
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField select fullWidth label="Bulan" {...field('month')}>
              {ACADEMIC_MONTHS.map((month) => (
                <MenuItem key={month} value={String(month)}>
                  {academicMonthLabel(draft.year, month)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
        )}
        <Grid size={{ xs: 12, sm: yearOnly ? 12 : 6 }}>
          <TextField select fullWidth required label="Tahun Ajaran" {...field('year')}>
            {tahunOptions.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
                {option.status === 'aktif' ? ' (Aktif)' : ''}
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
              <TextField fullWidth label="Cari jabatan atau cabang" {...field('search')} />
            </Grid>
          </>
        )}
      </Grid>
    </StaffingFormDialog>
  );
}
