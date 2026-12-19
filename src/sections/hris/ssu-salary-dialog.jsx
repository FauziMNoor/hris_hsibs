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
    ? 'Pasang migrasi HRIS 67 untuk menggunakan form gaji pokok.'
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
      .then((result) => {
        if (!active) return;
        const entry = result.pending ?? result.draft;
        const base = result.history.find((x) => x.from <= date && (!x.to || x.to >= date));
        setData(result);
        setAmount(String(entry?.amount ?? base?.amount ?? ''));
        setEffective(entry?.date ?? date);
        setReason(entry?.reason ?? '');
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
  const value = Number(amount.replace(',', '.'));
  const valid = /^\d{1,12}([.,]\d{1,2})?$/.test(amount) && value > 0;
  const differs = preview && value !== Number(preview.recommended);
  const allowance = approved?.total;
  const controls = preview?.components;
  const total = value + allowance;
  const issue = !controls
    ? ''
    : !approved
      ? 'Pengajuan menunggu penetapan tunjangan tetap di Payroll.'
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
      const result = await hrisRpc('hris_ssu_salary_from_payroll', {
        p_floor: controls?.floorId ?? null,
        p_allowance_id: action === 'submit' ? approved.id : null,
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
              <Alert severity={approved ? 'info' : 'warning'} sx={{ wordBreak: 'break-word' }}>
                <Typography variant="subtitle2">Pemeriksaan komposisi upah</Typography>
                {approved ? (
                  <>
                    <Typography variant="body2">
                      Tunjangan tetap dari Payroll · {money(allowance)} per bulan
                    </Typography>
                    {approved.items?.map((line) => (
                      <Typography variant="body2" key={line.code}>
                        {line.name} · {money(line.amount)}
                      </Typography>
                    ))}
                    {allowance === 0 && (
                      <Typography variant="body2">Tanpa tunjangan tetap</Typography>
                    )}
                    Berlaku sejak {approved.from} · {approved.basis}
                    {valid && (
                      <Typography variant="body2">
                        Total upah tetap {money(total)} · Porsi pokok{' '}
                        {((value * 100) / total).toFixed(2)}%
                      </Typography>
                    )}
                  </>
                ) : (
                  <>
                    Tunjangan tetap belum ditetapkan untuk cabang dan tanggal ini. Total upah tetap
                    dan porsi pokok belum dapat dihitung. Jika tidak ada tunjangan tetap, tetapkan
                    Rp0 di Payroll.
                  </>
                )}
                {data.pending &&
                  (!approved ||
                    Number(data.fixed) !== allowance ||
                    data.basis !== approved.basis) && (
                    <Typography variant="body2" color="error">
                      Usulan terkunci tidak sesuai dengan Payroll. Kembalikan dan ajukan ulang.
                    </Typography>
                  )}
              </Alert>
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
              disabled={busy || Boolean(preview && issue)}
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
