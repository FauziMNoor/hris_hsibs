import { useState, useEffect } from 'react';

import { Box, Alert, Stack, Button, MenuItem, TextField, Typography } from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { decisions } from 'src/lib/hris/payroll-components';
import { span, monthDays, adjustmentModes } from 'src/lib/hris/adjustments';

import { Row, grid, money, DataTable } from './ssu-shared';

const limit = { htmlInput: { maxLength: 500 } };
const dayProps = { htmlInput: { inputMode: 'numeric', maxLength: 2 } };
const signed = (n) => (n > 0 ? '+' : '') + money(n);
const partLabel = (part) =>
  part.from +
  ' – ' +
  part.to +
  ' · ' +
  money(part.amount) +
  (part.revision ? ' · v' + part.revision : ' · SSU');

export function AdjustmentGuide() {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { fontWeight: 600, cursor: 'pointer' } }}
    >
      <summary>Panduan prorata, rapel dan koreksi</summary>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <div>
          Pilih bulan rencana untuk mencatat selisih. Pada setiap baris, pilih bulan asal dan
          keputusan yang sudah disetujui di cabang ini. Untuk rapel beberapa bulan, tambahkan satu
          baris per bulan asal.
        </div>
        <div>
          Prorata memakai hari kalender atau hari kerja sesuai dokumen HSIBS. Bila tugas berubah di
          tengah bulan, isi hari hak tiap masa berlaku. Pilih nominal yang sudah diperhitungkan
          sebagai pembanding. Hasilnya adalah jumlah nominal × hari hak dibagi hari sebulan,
          dikurangi pembanding.
        </div>
        <div>
          Gaji pokok mengikuti keputusan SSU. Untuk tunjangan, honor dan bonus, periksa aturan
          Dihitung prorata pada versi bulanan di{' '}
          <a href={paths.dashboard.payrollComponents}>Master Komponen Payroll</a>. THR dan lembur
          memiliki perhitungan sendiri.
        </div>
        <div>
          Rapel mencatat kekurangan dari bulan terdahulu. Koreksi bisa menambah atau mengurangi
          penghasilan. Periksa bukti, dasar pengurangan dan kemungkinan rangkap. Perubahan permanen,
          perbaikan jam lembur dan hak THR tetap diproses di modul asal. Jangan mencatat selisih
          yang sama dua kali.
        </div>
      </Stack>
    </Box>
  );
}

export function AdjustmentEditor({ line, index, result, month, employee, branch, update, remove }) {
  const { origin, mode, source, method } = line;
  const valid = validDate(origin) && origin <= month;
  const [request, setRequest] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!valid) return undefined;
    let active = true;
    hrisRpc('hris_adjustment_options', { p_employee: employee, p_branch: branch, p_origin: origin })
      .then((options) => {
        if (active) setRequest({ origin, options, retry });
      })
      .catch((e) => {
        if (active) setRequest({ origin, error: e.message, retry });
      });
    return () => {
      active = false;
    };
  }, [employee, branch, origin, valid, retry]);
  const current = valid && request?.origin === origin && request.retry === retry ? request : null;
  const options = current?.options;
  const matched =
    source &&
    options?.some(
      (s) => s.code === source.code && JSON.stringify(s.parts) === JSON.stringify(source.parts)
    );
  const field = (key) => ({
    value: line[key] ?? '',
    onChange: (e) => update({ [key]: e.target.value }),
  });
  const selectSource = (s) =>
    update({ source: s, baseId: s?.parts.length === 1 ? s.parts[0].id : '', days: [], target: '' });
  return (
    <Stack
      spacing={2}
      sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2, minWidth: 0 }}
    >
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">Penyesuaian {index + 1}</Typography>
        <Button color="error" size="small" onClick={remove}>
          Hapus baris
        </Button>
      </Row>
      <Box sx={grid}>
        <TextField
          select
          required
          label="Jenis penyesuaian"
          value={mode}
          onChange={(e) => update({ mode: e.target.value, target: '', days: [] })}
        >
          {Object.entries(adjustmentModes).map(([id, label]) => (
            <MenuItem key={id} value={id}>
              {label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          required
          label="Bulan asal"
          type="month"
          value={origin.slice(0, 7)}
          slotProps={{
            inputLabel: { shrink: true },
            htmlInput: { min: '1950-01', max: month.slice(0, 7) },
          }}
          onChange={(e) =>
            update({
              origin: e.target.value ? e.target.value + '-01' : '',
              source: null,
              baseId: '',
              days: [],
              target: '',
            })
          }
        />
      </Box>
      {!valid ? (
        <Alert severity="warning">Pilih bulan asal hingga bulan rencana.</Alert>
      ) : !current ? (
        <Typography variant="body2">Memuat keputusan asal…</Typography>
      ) : current.error ? (
        <Alert
          severity="error"
          action={<Button onClick={() => setRetry(retry + 1)}>Coba lagi</Button>}
        >
          {current.error}
        </Alert>
      ) : !options.length ? (
        <Alert severity="info">
          Belum ada keputusan penghasilan yang disetujui untuk bulan dan cabang ini.
        </Alert>
      ) : (
        <TextField
          required
          select
          label="Komponen asal"
          value={matched ? source.code : ''}
          onChange={(e) => selectSource(options.find((s) => s.code === e.target.value))}
          error={!!source && !matched}
          helperText={
            source && !matched
              ? source.name + ' berubah. Pilih ulang komponen.'
              : 'Sesuai keputusan yang disetujui pada bulan asal.'
          }
        >
          {options.map((s) => (
            <MenuItem key={s.code} value={s.code} sx={{ whiteSpace: 'normal' }}>
              {s.name} · {s.code}
            </MenuItem>
          ))}
        </TextField>
      )}
      {matched && (
        <>
          {source.parts.length > 1 ? (
            <TextField
              required
              select
              label="Nominal pembanding"
              {...field('baseId')}
              helperText="Pilih nilai yang sudah masuk rencana untuk bulan asal."
            >
              {source.parts.map((p) => (
                <MenuItem key={p.id} value={p.id} sx={{ whiteSpace: 'normal' }}>
                  {partLabel(p)}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            <Typography variant="body2">Pembanding · {partLabel(source.parts[0])}</Typography>
          )}
          {mode === 'prorate' &&
            (!source.canProrate ? (
              <Alert severity="warning">
                Prorata tidak tersedia. Periksa frekuensi dan izin pada versi master asal (
                {source.parts.map((p) => decisions[p.prorate]).join(', ')}).
              </Alert>
            ) : (
              <>
                <TextField
                  required
                  select
                  label="Dasar prorata"
                  {...field('method')}
                  helperText={
                    source.code === '@SSU'
                      ? 'Cantumkan dasar kebijakan prorata gaji pokok HSIBS dalam bukti.'
                      : 'Gunakan dasar hari sesuai dokumen HSIBS.'
                  }
                >
                  <MenuItem value="calendar">Hari kalender ({monthDays(origin)} hari)</MenuItem>
                  <MenuItem value="work">Hari kerja</MenuItem>
                </TextField>
                {method === 'work' && (
                  <TextField
                    required
                    label="Hari kerja sebulan"
                    slotProps={dayProps}
                    {...field('divisor')}
                  />
                )}
                {source.parts.map((part, i) => (
                  <TextField
                    key={part.id}
                    required
                    label={'Hari hak ' + (i + 1)}
                    value={line.days?.[i] ?? ''}
                    slotProps={dayProps}
                    helperText={partLabel(part) + ' · 0–' + span(part) + ' hari'}
                    onChange={(e) =>
                      update({
                        days: source.parts.map((p, n) =>
                          n === i ? e.target.value : (line.days?.[n] ?? '')
                        ),
                      })
                    }
                  />
                ))}
              </>
            ))}
          {['arrears', 'correction'].includes(mode) && (
            <TextField
              required
              label="Hak yang benar (Rp)"
              {...field('target')}
              slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 15 } }}
              helperText="Masukkan nominal akhir tanpa pemisah ribuan. Selisih dihitung otomatis."
            />
          )}
          {result?.input && (
            <Row sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2">Hak · {money(result.input.target)}</Typography>
              <Typography variant="subtitle2">Selisih · {signed(result.amount)}</Typography>
            </Row>
          )}
          {result?.amount < 0 && (
            <Alert severity="warning">
              Periksa dasar pengurangan dan pastikan selisih belum tercatat sebagai potongan lain.
            </Alert>
          )}
          <TextField
            multiline
            required
            label="Alasan penyesuaian"
            {...field('reason')}
            slotProps={limit}
          />
          <TextField
            multiline
            required
            label="Rujukan bukti"
            {...field('evidence')}
            slotProps={limit}
            helperText="Misalnya nomor SK, surat tugas atau rekap hari hak."
          />
        </>
      )}
      {result?.error && mode && source && !result.input && (
        <Typography variant="caption" color="warning.main">
          {result.error}
        </Typography>
      )}
    </Stack>
  );
}

export function AdjustmentSnapshot({ record }) {
  return (
    <>
      {!record.items.length && <Typography>Tanpa penyesuaian bulan ini</Typography>}
      {record.items.map((x) => (
        <Stack
          key={x.origin + x.source.code}
          spacing={0.5}
          sx={{ borderBottom: 1, borderColor: 'divider', pb: 1 }}
        >
          <Typography variant="subtitle2">
            {adjustmentModes[x.mode]} · {x.source.name} ({x.source.code}) · {x.origin.slice(0, 7)}
          </Typography>
          {x.source.parts.map((p, i) => (
            <Typography key={p.id} variant="body2">
              {partLabel(p)}
              {x.days && ' × ' + x.days[i] + ' hari'}
            </Typography>
          ))}
          {x.days && (
            <Typography variant="body2">
              Pembagi · {x.divisor} hari {x.method === 'calendar' ? 'kalender' : 'kerja'}
            </Typography>
          )}
          <Typography variant="body2">Alasan · {x.reason}</Typography>
          <Typography variant="body2">Bukti · {x.evidence}</Typography>
          <Typography variant="subtitle2" color={x.amount < 0 ? 'warning.main' : 'text.primary'}>
            Hak {money(x.target)} − pembanding {money(x.original)} = {signed(x.amount)}
          </Typography>
        </Stack>
      ))}
      <Typography variant="body2">Dasar usulan · {record.basis}</Typography>
      {record.correction && (
        <Typography variant="body2">Alasan revisi · {record.correction}</Typography>
      )}
      <Typography variant="caption">
        Dicatat {new Date(record.updated).toLocaleString('id-ID')}
      </Typography>
    </>
  );
}

export function AdjustmentTable({ approved, branches, view }) {
  const rows = approved.flatMap((r) => r.items.map((x) => ({ r, x })));
  const sum = (positive) =>
    rows.reduce((n, { x }) => n + (x.amount > 0 === positive ? Math.round(x.amount * 100) : 0), 0) /
    100;
  return (
    <Stack spacing={2}>
      {!!rows.length && (
        <Row>
          <Typography variant="subtitle2">Penambahan · {signed(sum(true))}</Typography>
          <Typography variant="subtitle2" color="warning.main">
            Pengurangan · {money(sum(false))}
          </Typography>
        </Row>
      )}
      <DataTable
        alignFrom={4}
        headers={['Pegawai', 'Asal', 'Jenis', 'Komponen', 'Pembanding', 'Hak', 'Selisih']}
        empty="Belum ada rincian penyesuaian yang disetujui."
        rows={rows.map(({ r, x }) => [
          <Box>
            {r.name}
            <Typography variant="body2">{branches.get(r.branch).name}</Typography>
          </Box>,
          x.origin.slice(0, 7),
          adjustmentModes[x.mode],
          x.source.name,
          money(x.original),
          money(x.target),
          <Button size="small" onClick={() => view(r)}>
            {signed(x.amount)}
          </Button>,
        ])}
      />
    </Stack>
  );
}
