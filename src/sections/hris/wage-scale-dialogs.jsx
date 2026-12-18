import { useState, useEffect } from 'react';

import {
  Box,
  Radio,
  Alert,
  Stack,
  Button,
  Dialog,
  Checkbox,
  TextField,
  RadioGroup,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  FormControlLabel,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { applyBackup } from 'src/lib/hris/ssu-source';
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

import { FactorHelp } from './ssu-factor-help';
import { fmt, grid, wide, money, Select, percent } from './ssu-shared';

const blankFactor = () => ({ n: '', w: '', r: Array(5).fill('') });
const titles = {
  setup: 'Konfigurasi awal SSU',
  parameters: 'Edit parameter',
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
function ParameterFields({ draft, update, official, selectOfficial }) {
  const year = draft.date.slice(0, 4);
  return (
    <>
      <Field
        label="Tanggal acuan"
        type="date"
        value={draft.date}
        onChange={(date) => update({ date })}
        helperText="Tahun acuan menentukan tahun UMK."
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
          helperText="Kosong berarti peringatan simulasi nonaktif. Jika upah terdiri dari pokok dan tunjangan tetap, porsi pokok minimal 75% dari jumlah keduanya (UU 27/2026 Pasal 150)."
          sx={wide}
        />
      )}
      <Typography variant="subtitle2" sx={wide}>
        UMK dan acuan wilayah · {year || 'Pilih tanggal acuan'}
      </Typography>
      {official && (
        <Typography variant="body2" sx={wide}>
          Centang hanya wilayah yang akan ditetapkan atau dikoreksi sesuai SK gubernur. Tanpa
          centang, angka hanya berlaku untuk simulasi.
        </Typography>
      )}
      {official?.error && (
        <Alert severity="warning" sx={wide}>
          {official.error} UMK resmi tidak akan diubah.
        </Alert>
      )}
      {official && !official.rows && !official.error && year && (
        <Typography sx={wide}>Memuat UMK resmi…</Typography>
      )}
      {areas.map((label, i) => {
        const row = official?.rows?.find((x) => x.region === label);
        const selected = official?.selected[i];
        const changeAmount = (v) => update({ umk: replaceAt(draft.umk, i, v) });
        return (
          <Stack key={label} spacing={0.5} sx={{ minWidth: 0 }}>
            <Field
              label={label + ' (Rp)'}
              value={draft.umk[i]}
              min={100000}
              max={30000000}
              step={selected ? 0.01 : 1}
              onChange={changeAmount}
            />
            {official?.rows && (
              <>
                {row ? (
                  <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
                    Resmi {money(row.amount)} · {row.source}
                  </Typography>
                ) : (
                  <Typography variant="caption">Belum ada UMK resmi untuk {year}</Typography>
                )}
                {row && draft.umk[i] !== Math.ceil(row.amount) && !selected && (
                  <Button
                    type="button"
                    size="small"
                    onClick={() => changeAmount(Math.ceil(row.amount))}
                  >
                    Pakai UMK resmi
                  </Button>
                )}
                <FormControlLabel
                  sx={{ m: 0 }}
                  control={
                    <Checkbox
                      size="small"
                      checked={!!selected}
                      onChange={(e) =>
                        selectOfficial(
                          i,
                          e.target.checked
                            ? { region: label, revision: row?.revision ?? 0, source: '' }
                            : null
                        )
                      }
                    />
                  }
                  label={row ? 'Koreksi UMK resmi' : 'Tetapkan UMK resmi'}
                />
                {selected && (
                  <TextField
                    required
                    size="small"
                    label="Nomor SK dan cakupan sektor"
                    value={selected.source}
                    onChange={(e) => selectOfficial(i, { ...selected, source: e.target.value })}
                    slotProps={{ htmlInput: { maxLength: 500 } }}
                  />
                )}
              </>
            )}
          </Stack>
        );
      })}
      {official && (
        <Typography variant="caption" sx={wide}>
          UMK resmi disimpan sesuai SK hingga dua desimal. Simulasi memakai pembulatan ke atas ke
          rupiah penuh.
        </Typography>
      )}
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
                  multiline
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
  const [loadingInitial, setLoadingInitial] = useState(type === 'setup' && canManage);
  const [master] = useState(d);
  const [edited, setEdited] = useState(false);
  const [filled, setFilled] = useState(false);
  const year =
    canManage && ['setup', 'parameters'].includes(type) && !loadingInitial
      ? draft.date.slice(0, 4)
      : '';
  const [official, setOfficial] = useState(null);
  useEffect(() => {
    if (!year) return undefined;
    let active = true;
    hrisRpc('hris_ssu_minimums_for_year', { p_year: Number(year) })
      .then((rows) => {
        if (active) setOfficial({ year, rows, selected: [] });
      })
      .catch((err) => {
        if (active) setOfficial({ year, error: err.message, selected: [] });
      });
    return () => {
      active = false;
    };
  }, [year]);
  const current = year ? (official?.year === year ? official : { selected: [] }) : null;
  function selectOfficial(i, value) {
    setOfficial((prev) => ({ ...prev, selected: { ...prev.selected, [i]: value } }));
    setEdited(true);
  }
  const update = (values) => {
    if (values.date !== undefined && values.date.slice(0, 4) !== year) setOfficial(null);
    setEdited(true);
    setDraft({ ...draft, ...values });
  };
  function retryInitial() {
    if (edited && !window.confirm('Ganti isian yang belum disimpan dengan usulan SSU 2026?'))
      return;
    setLoadingInitial(true);
    setError('');
  }
  useEffect(() => {
    if (!loadingInitial || !canManage || type !== 'setup') return undefined;
    let active = true;
    async function loadInitial() {
      try {
        const parameters = await hrisRpc('hris_ssu_initial_parameters_2026');
        if (!active) return;
        setDraft(applyBackup(master, { version: 2, parameters }));
        setFilled(true);
      } catch (err) {
        if (!active) return;
        setError(
          err.cause?.code === 'PGRST202'
            ? 'Fungsi isian awal belum ditemukan. Pastikan isi_awal_ssu_2026.sql terpasang di proyek Supabase yang terhubung, lalu coba lagi.'
            : err.message
        );
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, [loadingInitial, canManage, type, master]);
  async function submit(event) {
    event.preventDefault();
    if (loadingInitial || busy) return;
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
      const minimums = [];
      if (current?.rows) {
        const umk = draft.umk.map((amount, i) => {
          const entry = current.selected[i];
          if (!entry) return amount;
          const source = entry.source.trim();
          check(source, 'Isi nomor SK dan cakupan sektor untuk ' + entry.region + '.');
          const old = current.rows.find((r) => r.region === entry.region);
          if (old?.amount !== amount || old.source !== source)
            minimums.push({ ...entry, amount, source });
          return Math.ceil(amount);
        });
        next = { ...draft, umk };
      }
      if (type !== 'person') validateParameters(next);
      if (
        minimums.length &&
        !window.confirm(
          'Simpan UMK resmi ' +
            year +
            ' dan parameter simulasi?\n' +
            minimums.map((x) => x.region + ' · ' + money(x.amount) + ' · ' + x.source).join('\n') +
            '\nUsulan dengan acuan lama perlu diajukan ulang.'
        )
      )
        return;
      await save(next, minimums);
      onClose();
    } catch (err) {
      setError(
        err.cause?.code === 'PGRST202'
          ? 'Pasang migrasi 37 untuk menyimpan UMK resmi bersama parameter. Belum ada perubahan tersimpan.'
          : err.message
      );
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
        <Box
          component="fieldset"
          disabled={loadingInitial}
          sx={{ ...grid, m: 0, p: 0, pt: 1, border: 0, minWidth: 0 }}
        >
          {type === 'setup' && canManage && (
            <Stack sx={wide} spacing={1}>
              {!filled && (
                <Button
                  type="button"
                  variant="outlined"
                  disabled={busy || loadingInitial}
                  onClick={retryInitial}
                >
                  {loadingInitial ? 'Memuat isian awal dari HRIS…' : 'Coba lagi memuat isian awal'}
                </Button>
              )}
              <Typography variant="body2" color="text.secondary">
                {filled
                  ? 'Draf SSU 2026 dari HRIS belum disimpan. Tinjau isian, lalu klik Simpan ke HRIS.'
                  : !loadingInitial && 'Anda juga dapat mengisi parameter secara manual.'}
              </Typography>
            </Stack>
          )}
          {type === 'snapshot' && (
            <Field
              type="text"
              autoFocus
              label="Nama skenario"
              value={name}
              onChange={setName}
              sx={wide}
              helperText="Salin draf beserta penilaian jabatan ke skenario bernama. Maksimal 149 karakter."
            />
          )}
          {(type === 'parameters' || type === 'setup') && (
            <ParameterFields
              draft={draft}
              update={update}
              official={current}
              selectOfficial={selectOfficial}
            />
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
              <Stack sx={wide} spacing={1}>
                <Typography variant="subtitle1">
                  {[job.n, job.branch].filter(Boolean).join(' · ')}
                </Typography>
                <Alert severity="info" sx={{ py: 0.25 }}>
                  {score(job, d) == null
                    ? job.l.filter(Number.isInteger).length +
                      ' dari ' +
                      d.factors.length +
                      ' faktor terisi.'
                    : 'Skor ' + score(job, d) + ' · G' + (grade(job, d) + 1)}
                </Alert>
              </Stack>
              {d.factors.map((f, i) => (
                <Stack
                  key={i}
                  sx={{ ...wide, borderTop: 1, borderColor: 'divider', pt: 1.5 }}
                  spacing={0.5}
                >
                  <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" id={'factor-' + i} sx={{ minWidth: 0 }}>
                      {i + 1}. {f.n} · {f.w}%{' '}
                      {job.l[i] != null && ' · ' + job.l[i] * f.w + ' poin'}
                    </Typography>
                    <FactorHelp factor={f} index={i} selected={job.l[i]} />
                  </Stack>
                  <RadioGroup
                    aria-labelledby={'factor-' + i}
                    value={job.l[i] ?? ''}
                    onChange={(e) =>
                      setJob({ ...job, l: replaceAt(job.l, i, Number(e.target.value)) })
                    }
                  >
                    {f.r.map((v, k) => (
                      <FormControlLabel
                        key={k}
                        value={k + 1}
                        control={<Radio size="small" />}
                        sx={{
                          m: 0,
                          py: 0.25,
                          pr: 1,
                          borderRadius: 1,
                          alignItems: 'flex-start',
                          '& .MuiRadio-root': { mt: -0.25 },
                          bgcolor: job.l[i] === k + 1 ? 'action.selected' : 'transparent',
                        }}
                        label={
                          <Typography variant="body2" sx={{ py: 0.25 }}>
                            {k + 1}. {v}
                          </Typography>
                        }
                      />
                    ))}
                  </RadioGroup>
                </Stack>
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
        <Alert severity="info">
          {current && Object.values(current.selected).some(Boolean)
            ? 'UMK wilayah yang dicentang juga akan diperbarui untuk validasi gaji. Gaji yang sudah disahkan tetap sama.'
            : 'Perubahan disimpan sebagai simulasi bersama. Kebijakan dan gaji resmi tetap sama.'}
        </Alert>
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
            disabled={
              busy || loadingInitial || (type === 'person' && person.a === d.staff[index].a)
            }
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
