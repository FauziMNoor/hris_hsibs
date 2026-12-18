import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  TextField,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
} from '@mui/material';

import {
  edu,
  sum,
  areas,
  units,
  check,
  grade,
  score,
  ranges,
  states,
  calculate,
  validateParameters,
} from 'src/lib/hris/calc/ssu';

import { fmt, grid, wide, money, Select, percent } from './ssu-shared';

const blankFactor = () => ({ n: '', w: '', r: Array(5).fill('') });
const titles = {
  setup: 'Konfigurasi awal SSU',
  parameters: 'Parameter simulasi',
  bounds: 'Batas skor grade',
  factors: 'Bobot dan rubrik penilaian',
  job: 'Evaluasi jabatan',
  person: 'Rincian pegawai',
  snapshot: 'Simpan skenario',
};
const replaceAt = (list, index, value) => list.map((item, i) => (i === index ? value : item));
const removeAt = (list, index) => list.filter((_, i) => i !== index);

function Field({ label, value, onChange, min = 0, max = 1e9, step = 1, type = 'number', ...rest }) {
  const attrs =
    type === 'number'
      ? { min, max, step }
      : type === 'date'
        ? { min: '1950-01-01', max: '2100-12-31' }
        : { maxLength: 149 };
  return (
    <TextField
      required
      size="small"
      label={label}
      type={type}
      value={value}
      slotProps={{ htmlInput: attrs, inputLabel: { shrink: true } }}
      onChange={(e) =>
        onChange(
          type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value
        )
      }
      {...rest}
    />
  );
}
function ParameterFields({ draft, update }) {
  return (
    <>
      <Field
        label="Tanggal acuan"
        type="date"
        value={draft.date}
        onChange={(date) => update({ date })}
      />
      <Field
        label="Plafon bulanan (Rp)"
        value={draft.budget}
        max={1e12}
        onChange={(budget) => update({ budget })}
        helperText="Isi 0 untuk simulasi tanpa plafon."
      />
      {draft.source.regions && (
        <Field
          required={false}
          label="Ambang porsi pokok (%)"
          value={draft.minBaseShare ?? ''}
          step={0.01}
          max={100}
          onChange={(v) => update({ minBaseShare: v === '' ? undefined : v })}
          helperText="Kosongkan jika pemeriksaan porsi belum ditetapkan."
          sx={wide}
        />
      )}
      <Typography variant="subtitle2" sx={wide}>
        Acuan wilayah (Rp)
      </Typography>
      {areas.map((label, i) => (
        <Field
          key={label}
          label={label}
          value={draft.umk[i]}
          min={100000}
          max={30000000}
          onChange={(v) => update({ umk: replaceAt(draft.umk, i, v) })}
        />
      ))}
      <Typography variant="subtitle2" sx={wide}>
        Struktur dan masa kerja
      </Typography>
      {ranges.map(([k, label, min, max]) => (
        <Field
          key={k}
          label={label + ' (%)'}
          min={min}
          max={max}
          step={0.01}
          value={draft[k]}
          onChange={(v) => update({ [k]: v })}
        />
      ))}
      <Select
        label="Pembulatan"
        items={units.map(money)}
        required
        value={draft.unit === '' ? '' : units.indexOf(draft.unit)}
        onChange={(i) => update({ unit: units[i] })}
      />
      <Field
        label="Jumlah step"
        min={1}
        max={60}
        value={draft.limit}
        onChange={(limit) => update({ limit })}
      />
      <Field
        label="Tahun per step"
        min={1}
        max={10}
        value={draft.interval}
        onChange={(interval) => update({ interval })}
      />
      {['growth', 'budgetGrowth'].map((key, i) => (
        <Field
          key={key}
          label={i ? 'Kenaikan plafon / tahun (%)' : 'Kenaikan acuan / tahun (%)'}
          max={25}
          step={0.01}
          value={draft[key]}
          onChange={(v) => update({ [key]: v })}
        />
      ))}
      <Typography variant="subtitle2" sx={wide}>
        Tambahan pendidikan (%)
      </Typography>
      {edu.map((label, i) => (
        <Field
          key={label}
          label={label}
          step={0.01}
          max={100}
          value={draft.bonus[i]}
          onChange={(v) => update({ bonus: replaceAt(draft.bonus, i, v) })}
        />
      ))}
      <Alert severity="info" sx={wide}>
        Tanggal acuan menentukan masa kerja. Perbarui nilai wilayah secara manual saat mengganti
        tahun.
      </Alert>
    </>
  );
}

function Factors({ draft, update }) {
  const { factors, jobs } = draft;
  function set(i, values) {
    update({ factors: replaceAt(factors, i, { ...factors[i], ...values }) });
  }
  return (
    <Stack spacing={2} sx={wide}>
      <Alert severity={sum(factors, 'w') === 100 ? 'success' : 'warning'}>
        Total bobot {fmt(sum(factors, 'w'))}% dari 100%. Faktor baru perlu dinilai untuk setiap
        jabatan.
      </Alert>
      {factors.map((f, i) => (
        <Box
          key={i}
          sx={{ ...grid, p: 1.75, border: 1, borderColor: 'divider', borderRadius: 1.5 }}
        >
          <Field
            type="text"
            label={'Faktor ' + (i + 1)}
            value={f.n}
            onChange={(n) => set(i, { n })}
          />
          <Field label="Bobot (%)" max={100} value={f.w} onChange={(w) => set(i, { w })} />
          <Box sx={wide} component="details" open={f.r.some((v) => !v) || undefined}>
            <Typography component="summary" variant="subtitle2" sx={{ cursor: 'pointer' }}>
              Rubrik level 1–5
            </Typography>
            <Stack spacing={1.5} sx={{ mt: 2 }}>
              {f.r.map((v, k) => (
                <Field
                  required={false}
                  key={k}
                  type="text"
                  label={'Level ' + (k + 1)}
                  value={v}
                  onChange={(text) => set(i, { r: replaceAt(f.r, k, text) })}
                />
              ))}
            </Stack>
          </Box>
          {factors.length > 1 && (
            <Button
              color="error"
              onClick={() =>
                update({
                  factors: removeAt(factors, i),
                  jobs: jobs.map((j) => ({ ...j, l: removeAt(j.l, i) })),
                })
              }
            >
              Hapus faktor
            </Button>
          )}
        </Box>
      ))}
      {factors.length < 12 && (
        <Button
          onClick={() =>
            update({
              factors: [...factors, blankFactor()],
              jobs: jobs.map((j) => ({ ...j, l: [...j.l, null] })),
            })
          }
        >
          Tambah faktor
        </Button>
      )}
    </Stack>
  );
}

function PersonFields({ d, person, patch }) {
  const x = calculate({ ...d, staff: [person] })[0];
  return (
    <Stack spacing={2} sx={wide}>
      <Typography variant="subtitle1">{x.name}</Typography>
      <Typography variant="body2">
        {d.jobs[x.j]?.n ?? 'Jabatan belum terpetakan'} · {x.branches.join(', ')}
      </Typography>
      <Typography variant="body2">
        Tanggal masuk {x.start ?? '—'} · Pendidikan {edu[x.e] ?? '—'}
      </Typography>
      {x.canRead && (
        <>
          {x.canMapRegion ? (
            <Select
              label="Wilayah acuan HRIS"
              value={x.a ?? ''}
              items={[...areas, 'Belum ditetapkan']}
              onChange={(a) => patch({ a: a === areas.length ? null : a })}
            />
          ) : (
            <Typography>Wilayah acuan · {areas[x.a] ?? 'Belum ditetapkan'}</Typography>
          )}
          <Typography>
            Pokok disetujui {money(x.pay)} · Tunjangan tetap {money(x.fixed)}
          </Typography>
          <Typography>
            Target {money(x.target)} · Tambahan {money(x.extra)} · Usulan {money(x.newpay)}
          </Typography>
          {x.status != null && (
            <Typography>
              {states[x.status]} · Posisi terhadap tengah {percent(x.pay, x.mid)}
            </Typography>
          )}
          {x.under && (
            <Alert severity="warning">Pokok dan tunjangan tetap di bawah acuan wilayah.</Alert>
          )}
          {x.ratio && (
            <Alert severity="warning">Porsi pokok di bawah {fmt(d.minBaseShare)}%.</Alert>
          )}
        </>
      )}
      {!!x.missing.length && <Alert severity="info">{x.missing.join(' · ')}</Alert>}
    </Stack>
  );
}

export function WageEditor({ editor, d, onClose, save, snapshot, canManage, busy }) {
  const { type, index } = editor;
  const [draft, setDraft] = useState(() =>
      type === 'setup'
        ? { ...d, factors: [blankFactor()], jobs: d.jobs.map((j) => ({ ...j, l: [null] })) }
        : d
    ),
    [name, setName] = useState(''),
    [error, setError] = useState('');
  const [person, setPerson] = useState(d.staff[index]);
  const [job, setJob] = useState(d.jobs[index]);
  const update = (values) => setDraft({ ...draft, ...values });
  async function submit(event) {
    event.preventDefault();
    try {
      if (type === 'snapshot') {
        check(name.trim(), 'Isi nama skenario.');
        await snapshot(name.trim());
        onClose();
        return;
      }
      let next = draft;
      if (type === 'job') {
        check(
          job.l.every((level) => Number.isInteger(level) && level >= 1 && level <= 5),
          'Isi semua level jabatan.'
        );
        next = { ...d, jobs: replaceAt(d.jobs, index, job) };
      }
      if (type === 'person') next = { ...d, staff: replaceAt(d.staff, index, person) };
      await save(type === 'person' ? next : validateParameters(next));
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      scroll="paper"
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}
    >
      <DialogTitle>{titles[type]}</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ ...grid, pt: 1 }}>
          {type === 'snapshot' && (
            <Field
              type="text"
              autoFocus
              label="Nama skenario"
              value={name}
              onChange={setName}
              sx={wide}
              helperText="Simpan konfigurasi aktif beserta penilaian jabatan di HRIS. Maksimal 149 karakter."
            />
          )}
          {(type === 'parameters' || type === 'setup') && (
            <ParameterFields draft={draft} update={update} />
          )}
          {(type === 'bounds' || type === 'setup') && (
            <>
              <Select
                label="Jumlah grade"
                items={Array.from({ length: 11 }, (_, i) => i + 2)}
                required
                value={draft.bounds.length ? draft.bounds.length - 2 : ''}
                onChange={(i) =>
                  update({
                    bounds: Array.from({ length: i + 2 }, (_, j) => (j === i + 1 ? 500 : '')),
                  })
                }
              />
              <Typography variant="body2">
                Isi batas berurutan. Batas terakhir harus 500.
              </Typography>
              {draft.bounds.map((value, i) => (
                <Field
                  key={i}
                  label={'Batas atas G' + (i + 1)}
                  min={100}
                  max={500}
                  value={value}
                  onChange={(v) => update({ bounds: replaceAt(draft.bounds, i, v) })}
                />
              ))}
            </>
          )}
          {(type === 'factors' || type === 'setup') && <Factors draft={draft} update={update} />}
          {type === 'job' && (
            <>
              <Typography variant="subtitle1">{job.n}</Typography>
              <Alert severity="info">
                {score(job, d) == null
                  ? 'Pilih level untuk setiap faktor.'
                  : 'Skor ' + score(job, d) + ' · G' + (grade(job, d) + 1)}
              </Alert>
              {d.factors.map((f, i) => (
                <Select
                  key={i}
                  sx={wide}
                  label={f.n + ' · ' + f.w + '%'}
                  items={f.r.map((v, k) => k + 1 + ' · ' + v)}
                  value={job.l[i] == null ? '' : job.l[i] - 1}
                  onChange={(k) => setJob({ ...job, l: replaceAt(job.l, i, k + 1) })}
                />
              ))}
            </>
          )}
          {type === 'person' && (
            <PersonFields
              d={d}
              person={person}
              patch={(values) => setPerson({ ...person, ...values })}
            />
          )}
        </Box>
      </DialogContent>
      {type !== 'person' && canManage && (
        <Alert severity="info">Penyimpanan memperbarui simulasi bersama seluruh lembaga.</Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Batal
        </Button>
        {(type !== 'person' || person.canMapRegion) && (
          <Button
            variant="contained"
            color="primary"
            disabled={busy || (type === 'person' && person.a === d.staff[index].a)}
            type="submit"
          >
            {busy
              ? 'Menyimpan…'
              : type !== 'person' && !canManage
                ? 'Terapkan sementara'
                : 'Simpan ke HRIS'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
