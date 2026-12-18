import { useState, useEffect } from 'react';

import {
  Alert,
  Stack,
  Button,
  Dialog,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { validDate } from 'src/lib/hris/calc/ssu';
import { allowanceAt } from 'src/lib/hris/fixed-allowances';

import { money } from './ssu-shared';

function failure(error) {
  return error.cause?.code === 'PGRST202'
    ? 'Pasang migrasi HRIS 36 untuk menggunakan form gaji pokok.'
    : error.message;
}

export function SalaryDialog({ person, date, onClose, onSaved }) {
  const [branch, setBranch] = useState(
    person.salaryBranches.length === 1 ? person.salaryBranches[0].id : ''
  );
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState('');
  const [effective, setEffective] = useState(date);
  const [reason, setReason] = useState('');
  const [manualFixed, setFixed] = useState('');
  const [manualBasis, setBasis] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [attempt, retry] = useState(0);
  const employee = person.employeeId;
  useEffect(() => {
    if (!branch) return undefined;
    let active = true;
    const args = { p_pegawai_id: employee, p_cabang_id: branch };
    hrisRpc('hris_ssu_salary_form', args)
      .catch((err) => {
        // Pertahankan alur 36 hanya bila RPC 40 memang belum tersedia.
        if (err.cause?.code !== 'PGRST202') throw err;
        return hrisRpc('hris_ssu_salary_checked', { ...args, p_action: 'load' });
      })
      .then((result) => {
        if (!active) return;
        const entry = result.pending ?? result.draft;
        const base = result.history.find((x) => x.from <= date && (!x.to || x.to >= date));
        setData(result);
        setAmount(String(entry?.amount ?? base?.amount ?? ''));
        setEffective(entry?.date ?? date);
        setReason(entry?.reason ?? '');
        setFixed(String(entry ? (result.fixed ?? '') : ''));
        setBasis(entry ? (result.basis ?? '') : '');
      })
      .catch((err) => {
        if (active) setError(failure(err));
      });
    return () => {
      active = false;
    };
  }, [branch, employee, date, attempt]);
  const discard = () => !dirty || window.confirm('Buang perubahan gaji yang belum disimpan?');
  function close() {
    if (!busy && discard()) onClose();
  }
  function switchBranch(value) {
    if (!discard()) return;
    setDirty(false);
    setBranch(value);
    setError('');
    setData(null);
    setPreview(null);
  }
  function update(setter, value) {
    setter(value);
    setDirty(true);
    setError('');
  }
  const current = data?.history.find((x) => x.from <= effective && (!x.to || x.to >= effective));
  const approved = allowanceAt(data?.allowances, effective);
  const registered = data?.pending ? null : approved;
  const fixed = registered ? String(registered.total) : manualFixed;
  const basis = registered?.basis ?? manualBasis;
  const value = Number(amount.replace(',', '.'));
  const valid = /^\d{1,12}([.,]\d{1,2})?$/.test(amount) && value > 0;
  const differs = preview && value !== Number(preview.recommended);
  const allowance = Number(fixed.replace(',', '.'));
  const validFixed = /^\d{1,12}([.,]\d{1,2})?$/.test(fixed);
  const controls = preview?.components;
  const total = value + allowance;
  const issue = !controls
    ? ''
    : !validFixed || !basis.trim()
      ? 'Lengkapi tunjangan tetap dan dasar verifikasi.'
      : Math.round(value * 100) + Math.round(allowance * 100) < Math.round(controls.minimum * 100)
        ? 'Jumlah pokok dan tunjangan tetap kurang dari minimum resmi.'
        : Math.round(value * 100) < 3 * Math.round(allowance * 100)
          ? 'Porsi pokok wajib mencapai 75%.'
          : '';
  async function act(action) {
    if (busy || !data || data.pending) return;
    if (action === 'submit' && issue) {
      setError(issue);
      return;
    }
    if (action === 'save' && fixed && !validFixed) {
      setError('Periksa nilai tunjangan tetap.');
      return;
    }
    setError('');
    if (!validDate(effective)) {
      setError('Isi tanggal berlaku yang valid (1950–2100).');
      return;
    }
    if (action !== 'preview' && !valid) {
      setError('Masukkan nominal positif tanpa pemisah ribuan, maksimal dua angka desimal.');
      return;
    }
    if (action === 'submit' && differs && !reason.trim()) {
      setError('Jelaskan selisih dari rekomendasi resmi.');
      return;
    }
    setBusy(true);
    try {
      const result = await hrisRpc('hris_ssu_salary_checked', {
        p_floor: controls?.floorId ?? null,
        p_fixed: validFixed ? allowance : null,
        p_basis: basis.trim() || null,
        p_pegawai_id: employee,
        p_cabang_id: branch,
        p_action: action,
        p_revision: data.revision,
        p_effective_on: effective,
        p_amount: action === 'preview' ? null : value,
        p_reason: reason.trim() || null,
        p_expected: action === 'submit' ? preview.recommended : null,
      });
      if (action === 'preview') {
        if (data.allowances && (result.components.allowanceId ?? null) !== (approved?.id ?? null)) {
          throw new Error(
            'Penetapan tunjangan berubah. Buka kembali formulir untuk melihat rincian terbaru.'
          );
        }
        setPreview(result);
        if (result.components.registered != null) setFixed(String(result.components.registered));
        if (!amount) setAmount(String(result.recommended));
      } else {
        onSaved(
          result.submitted
            ? 'Usulan dikirim ke Direktur. Gaji resmi belum berubah.'
            : 'Draf gaji tersimpan di HRIS. Buka kembali form untuk mengedit atau mengajukan.'
        );
      }
    } catch (err) {
      setError(failure(err));
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close}>
      <DialogTitle>Gaji pokok · {person.name}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <TextField
            select
            label="Cabang penetapan"
            value={branch}
            disabled={busy || person.salaryBranches.length === 1}
            onChange={(e) => switchBranch(e.target.value)}
          >
            {person.salaryBranches.map((b) => (
              <MenuItem key={b.id} value={b.id}>
                {b.name}
              </MenuItem>
            ))}
          </TextField>
          {!branch && <Typography>Pilih cabang untuk melihat draf dan penetapan gaji.</Typography>}
          {branch && !data && !error && <Typography>Memuat gaji dari HRIS…</Typography>}
          {data && (
            <>
              <Alert severity={data.rejection && !data.pending ? 'warning' : 'info'}>
                {data.pending
                  ? 'Menunggu keputusan Direktur. Usulan terkunci selama ditinjau.'
                  : data.rejection
                    ? 'Usulan dikembalikan. Alasan Direktur — ' + data.rejection
                    : data.draft
                      ? 'Draf tersimpan di HRIS. Perubahan baru berlaku setelah disahkan Direktur.'
                      : 'Simpan draf untuk melanjutkan nanti atau periksa rekomendasi resmi sebelum mengajukan.'}
              </Alert>
              <TextField
                type="date"
                label="Tanggal mulai berlaku"
                helperText="Untuk revisi, pilih tanggal setelah awal penetapan sebelumnya."
                value={effective}
                disabled={busy || !!data.pending}
                slotProps={{ inputLabel: { shrink: true } }}
                onChange={(e) => {
                  update(setEffective, e.target.value);
                  setFixed('');
                  setBasis('');
                  setPreview(null);
                }}
              />
              <Typography variant="body2">
                Pokok disetujui pada tanggal tersebut ·{' '}
                {current ? money(current.amount) + ' sejak ' + current.from : 'Belum ada'}
              </Typography>
              <TextField
                label="Usulan gaji pokok per bulan (Rp)"
                value={amount}
                disabled={busy || !!data.pending}
                slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 15 } }}
                helperText={valid ? money(value) : 'Ketik angka tanpa pemisah ribuan.'}
                onChange={(e) => update(setAmount, e.target.value)}
              />
              {registered ? (
                <Alert severity="success" sx={{ wordBreak: 'break-word' }}>
                  <Typography variant="subtitle2">
                    Tunjangan tetap disetujui · {money(registered.total)} per bulan
                  </Typography>
                  {registered.items?.map((line) => (
                    <Typography variant="body2" key={line.code}>
                      {line.name} · {money(line.amount)}
                    </Typography>
                  ))}
                  {registered.total === 0 && (
                    <Typography variant="body2">Tanpa tunjangan tetap</Typography>
                  )}
                  Berlaku sejak {registered.from} · {registered.basis}
                </Alert>
              ) : (
                <>
                  {!data.pending && data.allowances && (
                    <Alert severity="info">
                      Belum ada penetapan tunjangan pada tanggal ini. Isian manual hanya untuk
                      verifikasi gaji pokok.
                    </Alert>
                  )}
                  {data.pending &&
                    approved &&
                    (Number(fixed) !== approved.total || basis !== approved.basis) && (
                      <Alert severity="warning">
                        Penetapan tunjangan berbeda dari usulan terkunci. Periksa kembali sebelum
                        persetujuan.
                      </Alert>
                    )}
                  <TextField
                    label="Tunjangan tetap per bulan (Rp)"
                    value={fixed}
                    disabled={busy || !!data.pending || controls?.registered != null}
                    onChange={(e) => update(setFixed, e.target.value)}
                    helperText={
                      controls?.registered != null
                        ? 'Mengikuti penetapan HRIS.'
                        : 'Isi 0 jika dipastikan tidak ada. Jangan sertakan tunjangan tidak tetap.'
                    }
                  />
                  <TextField
                    label="Dasar verifikasi tunjangan tetap"
                    value={basis}
                    disabled={busy || !!data.pending}
                    slotProps={{ htmlInput: { maxLength: 500 } }}
                    helperText="Cantumkan rujukan dokumen. Nilai ini untuk verifikasi, bukan penetapan tunjangan."
                    onChange={(e) => update(setBasis, e.target.value)}
                  />
                </>
              )}
              {data.allowances && !data.pending && (
                <Button
                  component="a"
                  href={paths.dashboard.fixedAllowances}
                  target="_blank"
                  rel="noreferrer"
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Buka Tunjangan Tetap
                </Button>
              )}
              {controls && (
                <Alert severity={issue ? 'warning' : 'info'}>
                  {controls.region} · Minimum {controls.year} {money(controls.minimum)} ·{' '}
                  {controls.source}
                  {valid && validFixed && (
                    <Typography variant="body2">
                      Jumlah {money(total)} · Porsi pokok {((value * 100) / total).toFixed(2)}%
                    </Typography>
                  )}
                  {issue}
                </Alert>
              )}
              {preview && (
                <Alert severity={differs ? 'warning' : 'success'}>
                  Rekomendasi resmi · Grade {preview.grade} · {money(preview.recommended)}
                </Alert>
              )}
              <TextField
                multiline
                minRows={2}
                label="Alasan atau catatan"
                value={reason}
                required={!!differs}
                disabled={busy || !!data.pending}
                helperText="Wajib jika usulan berbeda dari rekomendasi resmi."
                slotProps={{ htmlInput: { maxLength: 1000 } }}
                onChange={(e) => update(setReason, e.target.value)}
              />
            </>
          )}
          {error && (
            <Alert
              severity="error"
              action={
                !data ? (
                  <Button
                    onClick={() => {
                      setError('');
                      retry(attempt + 1);
                    }}
                  >
                    Coba lagi
                  </Button>
                ) : null
              }
            >
              {error}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button disabled={busy} onClick={close}>
          Tutup
        </Button>
        {data && !data.pending && (
          <>
            <Button disabled={busy} variant="outlined" onClick={() => act('save')}>
              Simpan draf
            </Button>
            <Button
              disabled={busy}
              variant="contained"
              onClick={() => act(preview ? 'submit' : 'preview')}
            >
              {preview ? 'Ajukan ke Direktur' : 'Periksa rekomendasi'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
