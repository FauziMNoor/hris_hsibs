import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Checkbox from '@mui/material/Checkbox';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import FormControlLabel from '@mui/material/FormControlLabel';

const activityNumbers = [
  ['hoursPerCycle', 'Jam per siklus'],
  ['frequencyPerMonth', 'Frekuensi per bulan'],
  ['startMonth', 'Bulan mulai (1–12)'],
  ['endMonth', 'Bulan selesai (1–12)'],
  ['interval', 'Interval (bulan)'],
];

const policyNumbers = [
  ['hoursPerDayFT', 'Jam kerja/hari FT', 1],
  ['hoursPerDayPT', 'Jam kerja/hari PT', 1],
  ['effectiveDaysPerMonth', 'Hari kerja efektif', 1],
  ['availability', 'Target pemakaian (%)', 100],
  ['bufferRate', 'Cadangan (%)', 100],
];

const levels = ['Senior/Specialist', 'Junior/Supporting', 'Operator/New'];

export default function StaffingWorkloadFields({ role, onChange, demo }) {
  const activities = role.activities ?? [];
  const setActivity = (index, patch) =>
    onChange({
      activities: activities.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });
  const readNumber = (event) => (event.target.value === '' ? null : Number(event.target.value));

  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2">Parameter kapasitas standar</Typography>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        {policyNumbers.map(([key, label, scale]) => (
          <TextField
            key={key}
            label={label}
            type="number"
            size="small"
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
            size="small"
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
      </Stack>
      {activities.map((activity, index) => (
        <Stack key={activity.id ?? index} direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <TextField
            label="Nama aktivitas"
            size="small"
            value={activity.name}
            onChange={(event) => setActivity(index, { name: event.target.value })}
          />
          <TextField
            select
            label="Tipe kerja"
            size="small"
            value={activity.workType}
            onChange={(event) => setActivity(index, { workType: event.target.value })}
          >
            <MenuItem value="FT">Full-time</MenuItem>
            <MenuItem value="PT">Part-time</MenuItem>
          </TextField>
          <TextField
            select
            label="Produktivitas"
            size="small"
            value={activity.level}
            onChange={(event) => setActivity(index, { level: event.target.value })}
          >
            {levels.map((level) => (
              <MenuItem key={level} value={level}>
                {level}
              </MenuItem>
            ))}
          </TextField>
          {activityNumbers.map(([key, label]) => (
            <TextField
              key={key}
              label={label}
              type="number"
              size="small"
              value={activity[key] ?? ''}
              onChange={(event) => setActivity(index, { [key]: readNumber(event) })}
            />
          ))}
          <FormControlLabel
            label="Pakai cadangan"
            control={
              <Checkbox
                checked={activity.useBuffer}
                onChange={(event) => setActivity(index, { useBuffer: event.target.checked })}
              />
            }
          />
          <Button
            color="error"
            onClick={() => onChange({ activities: activities.filter((_, i) => i !== index) })}
          >
            Hapus aktivitas
          </Button>
        </Stack>
      ))}
      <Button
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
                startMonth: 1,
                endMonth: 12,
                interval: 1,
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
