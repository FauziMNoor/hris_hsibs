import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

import {
  MONTH_LABELS,
  ACADEMIC_MONTHS,
  academicMonthIndex,
  academicMonthLabel,
} from 'src/lib/hris/staffing-scenario';

export function isActivityScheduleReversed(activity) {
  const position = activity.academic ? academicMonthIndex : Number;
  return (
    activity.startMonth &&
    activity.endMonth &&
    position(activity.startMonth) > position(activity.endMonth)
  );
}

const activityNumbers = [
  ['hoursPerCycle', 'Jam per siklus', { min: 0, step: 'any' }],
  ['frequencyPerMonth', 'Frekuensi per bulan', { min: 0, step: 'any' }],
  ['interval', 'Interval (bulan)', { min: 1, step: 1 }],
];

const policyNumbers = [
  ['hoursPerDayFT', 'Jam kerja/hari FT', 1],
  ['hoursPerDayPT', 'Jam kerja/hari PT', 1],
  ['effectiveDaysPerMonth', 'Hari kerja efektif', 1],
  ['availability', 'Target pemakaian (%)', 100],
  ['bufferRate', 'Cadangan (%)', 100],
];

const levels = ['Senior/Specialist', 'Junior/Supporting', 'Operator/New'];
const fieldsLayout = {
  display: 'grid',
  gap: 2.5,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
};

export default function StaffingWorkloadFields({ role, onChange, demo, year }) {
  const activities = role.activities ?? [];
  const setActivity = (index, patch) =>
    onChange({
      activities: activities.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  const readNumber = (event) => (event.target.value === '' ? null : Number(event.target.value));

  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2">Parameter kapasitas standar</Typography>
      <Box sx={fieldsLayout}>
        {policyNumbers.filter(([key])=>key!=='effectiveDaysPerMonth'||!role.policy?.teacherCalendar).map(([key, label, scale]) => (
          <TextField
            key={key}
            label={label}
            type="number"
            slotProps={{
              htmlInput: { min: 0, step: 'any', max: key === 'availability' ? 100 : undefined },
            }}
            value={role.policy?.[key] == null ? '' : role.policy[key] * scale}
            onChange={(event) => {
              const value = readNumber(event);
              onChange({
                policy: { ...role.policy, [key]: value === null ? null : value / scale },
              });
            }}
          />
        ))}
        {levels.map((level) => (
          <TextField
            key={level}
            label={`Produktivitas ${level}`}
            type="number"
            slotProps={{ htmlInput: { min: 0, step: 'any' } }}
            value={role.policy?.productivityFactors?.[level] ?? ''}
            onChange={(event) =>
              onChange({
                policy: {
                  ...role.policy,
                  productivityFactors: {
                    ...role.policy?.productivityFactors,
                    [level]: readNumber(event),
                  },
                },
              })
            }
          />
        ))}
      </Box>
      {activities.map((activity, index) => (
        <Stack
          key={activity.id ?? index}
          spacing={2.5}
          sx={{ pt: 2.5, borderTop: 1, borderColor: 'divider' }}
        >
          <Typography variant="subtitle2">Aktivitas {index + 1}</Typography>
          <Box sx={fieldsLayout}>
            <TextField
              label="Nama aktivitas"
              value={activity.name ?? ''}
              onChange={(event) => setActivity(index, { name: event.target.value })}
            />
            <TextField
              select
              label="Jenis kerja"
              value={activity.workType ?? ''}
              onChange={(event) => setActivity(index, { workType: event.target.value })}
            >
              <MenuItem value="FT">Full-time</MenuItem>
              <MenuItem value="PT">Part-time</MenuItem>
            </TextField>
            <TextField
              select
              label="Produktivitas"
              value={activity.level ?? ''}
              onChange={(event) => setActivity(index, { level: event.target.value })}
            >
              {levels.map((level) => (
                <MenuItem key={level} value={level}>
                  {level}
                </MenuItem>
              ))}
            </TextField>
            {activityNumbers.map(([key, label, htmlInput]) => (
              <TextField
                key={key}
                label={label}
                type="number"
                slotProps={{ htmlInput }}
                value={activity[key] ?? ''}
                onChange={(event) => setActivity(index, { [key]: readNumber(event) })}
              />
            ))}
            {[
              ['startMonth', 'Bulan mulai'],
              ['endMonth', 'Bulan selesai'],
            ].map(([key, label]) => (
              <TextField
                key={key}
                select
                label={label}
                value={activity[key] ?? ''}
                error={key === 'endMonth' && Boolean(isActivityScheduleReversed(activity))}
                helperText={
                  key === 'endMonth' && isActivityScheduleReversed(activity)
                    ? 'Bulan selesai mendahului bulan mulai.'
                    : undefined
                }
                onChange={(event) => setActivity(index, { [key]: event.target.value })}
              >
                {(activity.academic ? ACADEMIC_MONTHS : MONTH_LABELS.map((_, i) => i + 1)).map(
                  (month) => (
                    <MenuItem key={month} value={month}>
                      {academicMonthLabel(year, month, Boolean(activity.academic))}
                    </MenuItem>
                  )
                )}
              </TextField>
            ))}
            <FormControlLabel
              label="Pakai cadangan"
              control={
                <Checkbox
                  checked={Boolean(activity.useBuffer)}
                  onChange={(event) => setActivity(index, { useBuffer: event.target.checked })}
                />
              }
            />
          </Box>
          <Button
            type="button"
            color="error"
            sx={{ alignSelf: 'flex-start' }}
            onClick={() => onChange({ activities: activities.filter((_, i) => i !== index) })}
          >
            Hapus aktivitas
          </Button>
        </Stack>
      ))}
      <Button
        type="button"
        variant="outlined"
        sx={{ alignSelf: 'flex-start' }}
        onClick={() =>
          onChange({
            activities: [
              ...activities,
              {
                id: crypto.randomUUID(),
                name: '',
                workType: 'FT',
                level: levels[0],
                useBuffer: false,
                startMonth: 7,
                endMonth: 6,
                interval: 1,
                academic: true,
              },
            ],
          })
        }
      >
        Tambah aktivitas
      </Button>
      {demo && (
        <Typography variant="caption">
          Parameter yang kosong memakai nilai contoh bawaan.
        </Typography>
      )}
    </Stack>
  );
}
