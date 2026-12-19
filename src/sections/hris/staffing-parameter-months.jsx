import { useState } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';
import FormControlLabel from '@mui/material/FormControlLabel';

import {
  ACADEMIC_MONTHS,
  academicMonthLabel,
} from 'src/lib/hris/staffing-scenario';
import {
  monthLastDay,
  WEEKDAY_OPTIONS,
  parseFixedDayNumbers,
  coverageDaysByWeekday,
  dayNumbersFromCoverage,
  coverageDaysForFixedDays,
} from 'src/lib/hris/staffing-parameters';

const parseEditableNumber = (value) =>
  value === '' || !Number.isFinite(Number(value)) ? null : Number(value);

const mapWithValue = (value) =>
  Object.fromEntries(ACADEMIC_MONTHS.map((month) => [month, value ?? null]));

/**
 * Isian parameter kebutuhan untuk seluruh bulan dalam satu tahun ajaran
 * (Juli–Juni) sekaligus. Nilai bulanan disimpan pada peta 1..12 yang sama
 * dengan form per bulan; nilai tahunan (metode, rasio/formasi, aktivitas)
 * tetap diisi di luar komponen ini.
 */
export default function StaffingParameterMonths({
  year,
  selectedMonth,
  roleDraft,
  hibroLoaded,
  academicYearLabel,
  invalidMonths = [],
  onChange,
  disabled = false,
}) {
  const [sourceMonth, setSourceMonth] = useState(selectedMonth);
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5]);
  const [fixedDaysText, setFixedDaysText] = useState('');

  const method = roleDraft?.method;
  const showPopulation = method === 'ratio';
  const showDays = method === 'workload' && !roleDraft.policy?.teacherCalendar;
  const showCoverage =
    hibroLoaded &&
    ['ratio', 'structural'].includes(method) &&
    roleDraft?.coverageBasis !== 'monthly';
  const invalidSet = new Set(invalidMonths);

  const sourceLabel = academicMonthLabel(year, sourceMonth);
  const fixedDays = parseFixedDayNumbers(fixedDaysText);
  const sourceCoverage = roleDraft?.coverageDaysByMonth?.[sourceMonth] ?? '';
  const sourceCoverageDays = dayNumbersFromCoverage(sourceCoverage, year, sourceMonth);

  const copyValueToAllMonths = (field) => {
    onChange({ [field]: mapWithValue(roleDraft?.[field]?.[sourceMonth]) });
  };

  const renderMonthRows = (renderInput, captionOf) =>
    ACADEMIC_MONTHS.map((month) => (
      <TableRow key={month}>
        <TableCell component="th" scope="row" sx={{ width: '42%', verticalAlign: 'top' }}>
          <Typography variant="body2">{academicMonthLabel(year, month)}</Typography>
          {captionOf ? (
            <Typography variant="caption" color="text.secondary" display="block">
              {captionOf(month)}
            </Typography>
          ) : null}
        </TableCell>
        <TableCell>{renderInput(month)}</TableCell>
      </TableRow>
    ));

  const sourceSelect = (
    <TextField
      select
      size="small"
      label="Ambil dari bulan"
      value={sourceMonth}
      onChange={(event) => setSourceMonth(Number(event.target.value))}
      disabled={disabled}
      sx={{ minWidth: 150 }}
    >
      {ACADEMIC_MONTHS.map((month) => (
        <MenuItem key={month} value={month}>
          {academicMonthLabel(year, month)}
        </MenuItem>
      ))}
    </TextField>
  );

  if (!method) {
    return (
      <Alert severity="info">
        Pilih metode kebutuhan terlebih dahulu, lalu isi parameter bulanan untuk seluruh bulan
        tahun ajaran {academicYearLabel}.
      </Alert>
    );
  }

  const hasMonthlyFields = showPopulation || showDays || showCoverage;
  if (method === 'workload' && roleDraft.policy?.teacherCalendar) return null;
  if (!hasMonthlyFields) {
    return (
      <Alert severity="info">
        Metode ini tidak memiliki parameter khusus per bulan. Nilai tahunan yang diisi di atas
        berlaku sama untuk semua bulan tahun ajaran {academicYearLabel}.
      </Alert>
    );
  }

  return (
    <Stack spacing={2.5}>
      <Alert severity="info">
        Isian di bawah disimpan sekaligus untuk seluruh bulan tahun ajaran {academicYearLabel}.
        Metode, standar rasio/formasi, dan aktivitas beban kerja tetap berlaku untuk semua bulan.
      </Alert>

      {showPopulation && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">Proyeksi jumlah santri per bulan</Typography>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
            {sourceSelect}
            <Button
              size="small"
              variant="outlined"
              disabled={disabled}
              onClick={() => copyValueToAllMonths('populationByMonth')}
            >
              Salin nilai {sourceLabel} ke semua bulan
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Kosongkan bulan yang belum diproyeksikan. Untuk bulan berjalan, nilai kosong memakai
            jumlah santri aktual bila tersedia.
          </Typography>
          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small" aria-label="Proyeksi jumlah santri per bulan">
              <TableHead>
                <TableRow>
                  <TableCell>Bulan</TableCell>
                  <TableCell>Proyeksi santri</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {renderMonthRows(
                  (month) => (
                    <TextField
                      size="small"
                      fullWidth
                      type="number"
                      disabled={disabled}
                      placeholder="Kosong = aktual bila tersedia"
                      value={roleDraft.populationByMonth?.[month] ?? ''}
                      onChange={(event) =>
                        onChange({
                          populationByMonth: {
                            ...roleDraft.populationByMonth,
                            [month]: parseEditableNumber(event.target.value),
                          },
                        })
                      }
                      slotProps={{ htmlInput: { min: 0, step: 1 } }}
                    />
                  ),
                  null
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}

      {showDays && (
        <Stack spacing={1}>
          <Typography variant="subtitle2">Hari efektif per bulan</Typography>
          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
            {sourceSelect}
            <Button
              size="small"
              variant="outlined"
              disabled={disabled}
              onClick={() => copyValueToAllMonths('daysByMonth')}
            >
              Salin nilai {sourceLabel} ke semua bulan
            </Button>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Kosongkan bila bulan tersebut memakai hari efektif standar dari kebijakan.
          </Typography>
          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small" aria-label="Hari efektif per bulan">
              <TableHead>
                <TableRow>
                  <TableCell>Bulan</TableCell>
                  <TableCell>Hari efektif</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {renderMonthRows(
                  (month) => (
                    <TextField
                      size="small"
                      fullWidth
                      type="number"
                      disabled={disabled}
                      placeholder="Standar kebijakan"
                      value={roleDraft.daysByMonth?.[month] ?? ''}
                      onChange={(event) =>
                        onChange({
                          daysByMonth: {
                            ...roleDraft.daysByMonth,
                            [month]: parseEditableNumber(event.target.value),
                          },
                        })
                      }
                      slotProps={{ htmlInput: { min: 0, max: 31, step: 1 } }}
                    />
                  ),
                  (month) => `0–${monthLastDay(year, month)} hari`
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}

      {showCoverage && (
        <Stack spacing={1.5}>
          <Typography variant="subtitle2">Tanggal layanan per bulan</Typography>
          <Typography variant="body2" color="text.secondary">
            Isi tanggal ketika layanan jabatan ini harus ada petugas bertugas, dipisah koma.
            Gunakan pola di bawah untuk mengisi seluruh bulan sekaligus, lalu tinjau tabelnya.
          </Typography>

          <Stack spacing={1} sx={{ bgcolor: 'background.neutral', borderRadius: 2, p: 1.5 }}>
            <Typography variant="subtitle2">Pola hari sepekan</Typography>
            <Box component="div" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
              {WEEKDAY_OPTIONS.map(([day, label]) => (
                <FormControlLabel
                  key={day}
                  sx={{ m: 0 }}
                  control={
                    <Checkbox
                      size="small"
                      disabled={disabled}
                      checked={weekdays.includes(day)}
                      onChange={(event) =>
                        setWeekdays((previous) =>
                          event.target.checked
                            ? [...previous, day]
                            : previous.filter((item) => item !== day)
                        )
                      }
                    />
                  }
                  label={label}
                />
              ))}
            </Box>
            <Box>
              <Button
                size="small"
                variant="outlined"
                disabled={disabled || weekdays.length === 0}
                onClick={() =>
                  onChange({ coverageDaysByMonth: coverageDaysByWeekday(year, weekdays) })
                }
              >
                Isi tanggal layanan semua bulan dengan hari sepekan
              </Button>
            </Box>
          </Stack>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            useFlexGap
            flexWrap="wrap"
            alignItems={{ xs: 'stretch', sm: 'center' }}
          >
            <TextField
              size="small"
              label="Tanggal tetap untuk semua bulan"
              placeholder="1, 15"
              value={fixedDaysText}
              disabled={disabled}
              error={fixedDaysText.trim() !== '' && fixedDays === null}
              helperText={
                fixedDaysText.trim() !== '' && fixedDays === null
                  ? 'Isi angka tanggal 1–31, dipisah koma.'
                  : 'Maksimal 31; bulan yang tidak memiliki tanggal tersebut dilewati.'
              }
              onChange={(event) => setFixedDaysText(event.target.value)}
              sx={{ minWidth: 220, flex: '1 1 220px' }}
            />
            <Button
              size="small"
              variant="outlined"
              disabled={disabled || fixedDays === null}
              onClick={() =>
                onChange({
                  coverageDaysByMonth: coverageDaysForFixedDays(year, fixedDays),
                })
              }
            >
              Terapkan tanggal tetap
            </Button>
          </Stack>

          <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
            {sourceSelect}
            <Button
              size="small"
              variant="outlined"
              disabled={disabled || !sourceCoverageDays?.length}
              onClick={() =>
                onChange({
                  coverageDaysByMonth: coverageDaysForFixedDays(year, sourceCoverageDays),
                })
              }
            >
              Salin tanggal {sourceLabel} ke semua bulan
            </Button>
            <Typography variant="caption" color="text.secondary">
              Angka tanggal disalin apa adanya; bulan yang tidak memiliki tanggal tsb dikosongkan
              pada tanggal itu.
            </Typography>
          </Stack>

          <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
            <Table size="small" aria-label="Tanggal layanan per bulan">
              <TableHead>
                <TableRow>
                  <TableCell>Bulan</TableCell>
                  <TableCell>Tanggal layanan</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {renderMonthRows(
                  (month) => (
                    <TextField
                      size="small"
                      fullWidth
                      disabled={disabled}
                      placeholder="1, 8, 15, 22, 29"
                      value={roleDraft.coverageDaysByMonth?.[month] ?? ''}
                      error={invalidSet.has(month)}
                      helperText={
                        invalidSet.has(month)
                          ? `Gunakan tanggal 1–${monthLastDay(year, month)}, dipisah koma.`
                          : ''
                      }
                      onChange={(event) =>
                        onChange({
                          coverageDaysByMonth: {
                            ...roleDraft.coverageDaysByMonth,
                            [month]: event.target.value,
                          },
                        })
                      }
                    />
                  ),
                  (month) => `tanggal 1–${monthLastDay(year, month)}`
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}
    </Stack>
  );
}
