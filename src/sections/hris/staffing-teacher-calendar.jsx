import { Alert, Stack, MenuItem, TextField, Typography } from '@mui/material';

import { WEEKDAY_OPTIONS } from 'src/lib/hris/staffing-parameters';
import {
  ACADEMIC_MONTHS,
  teacherCalendar,
  academicMonthLabel,
} from 'src/lib/hris/staffing-scenario';

import { DataTable } from './ssu-shared';

export default function StaffingTeacherCalendar({ role, data, month, all, onChange }) {
  const selected = teacherCalendar(role, data);
  const entries = (data?.scopes ?? []).filter(
    (s) => role.branchId == null || s.branch === role.branchId
  );
  const entry = entries.find((s) => s.scope === selected?.scope);
  const problem = selected?.issue || data?.issue;
  const days = data?.weekdays?.map((n) => WEEKDAY_OPTIONS[n - 1][1]).join(', ');
  if (!onChange) {
    if (!selected) return null;
    return (
      <Alert severity={problem || !entry?.days[month] ? 'warning' : 'info'}>
        {problem ||
          `Kalender guru HIBRO · ${entry.campus} · ${entry.label} · ${entry.days[month] ?? '—'} hari efektif`}
      </Alert>
    );
  }
  return (
    <Stack spacing={1.5}>
      <TextField
        select
        label="Sumber hari efektif"
        value={selected?.scope ?? 'manual'}
        helperText="Pilih kalender KBM untuk guru. Untuk non-guru, pertahankan isian manual. Pilihan berlaku untuk seluruh tahun ajaran."
        onChange={(e) =>
          onChange({
            policy: {
              ...role.policy,
              teacherCalendar: e.target.value === 'manual' ? null : { scope: e.target.value },
            },
          })
        }
      >
        <MenuItem value="manual">Manual · standar dan isian bulanan</MenuItem>
        {selected && !entry && (
          <MenuItem disabled value={selected.scope}>
            Kalender guru tidak tersedia
          </MenuItem>
        )}
        {entries.map((s) => (
          <MenuItem key={s.scope} value={s.scope}>
            Kalender guru HIBRO · {s.campus} · {s.label}
          </MenuItem>
        ))}
      </TextField>
      {problem && <Alert severity="warning">{problem}</Alert>}
      {selected && !problem && entry && (
        <>
          <Typography variant="body2">
            Hari KBM · {days}. Periode {data.start} sampai {data.end}. Kalender memperbarui
            kapasitas guru. Frekuensi aktivitas dan jam mengajar tetap mengikuti isian TU.
          </Typography>
          <Typography variant="caption">
            Cakupan umum hanya mengurangi kegiatan yang berlaku untuk seluruh cabang tersebut. Pilih
            kelas atau rombel untuk memasukkan pengecualian khusus. Isian manual tetap tersimpan.
          </Typography>
          <DataTable
            headers={['Bulan', 'Hari efektif', 'Tanggal KBM yang dikecualikan']}
            rows={(all ? ACADEMIC_MONTHS : [month]).map((m) => [
              academicMonthLabel(role.year, m),
              entry.days[m] ?? 'Di luar periode',
              entry.excluded[m]?.join(', ') || '—',
            ])}
            sx={{ '& td:last-of-type': { whiteSpace: 'normal' } }}
          />
        </>
      )}
    </Stack>
  );
}
