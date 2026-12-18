import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { score } from 'src/lib/hris/calc/ssu';

export function RubricProposal({ d, canManage, dirty, startRubric }) {
  const [open, setOpen] = useState(false);
  const [factors, setFactors] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const rated = d.jobs.filter((j) => score(j, d) != null).length;
  const same =
    factors?.length === d.factors.length &&
    factors.every((f, i) => {
      const old = d.factors[i];
      return old.n === f.n && old.w === f.w && old.r.every((r, k) => r === f.r[k]);
    });
  async function preview() {
    setOpen(true);
    setError('');
    setFactors(null);
    setBusy(true);
    try {
      setFactors(await hrisRpc('hris_ssu_job_rubric'));
    } catch (err) {
      setError(
        err.cause?.code === 'PGRST202'
          ? 'Pasang migrasi 33 untuk meninjau rubrik HSIBS.'
          : err.message
      );
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    if (
      !window.confirm(
        'Mulai draf bersama dengan rubrik baru? Revisi sebelumnya tersedia di Skenario & data. Semua jabatan perlu dinilai ulang.'
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await startRubric(factors);
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outlined" onClick={preview}>
        Tinjau rubrik HSIBS
      </Button>
      <Dialog
        open={open}
        onClose={busy ? undefined : () => setOpen(false)}
        maxWidth="md"
        fullWidth
        scroll="paper"
      >
        <DialogTitle>Usulan rubrik sekolah dan pesantren</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            {!factors && busy && <Typography>Memuat rubrik dari HRIS…</Typography>}
            {factors && (
              <>
                <Typography>
                  Nilai tuntutan rutin jabatan berdasarkan uraian tugas, SOP dan jadwal. Pisahkan
                  ijazah, masa kerja, prestasi pribadi serta tugas tambahan sementara dari skor
                  jabatan.
                </Typography>
                <Alert severity="info">
                  Untuk guru, periksa tanggung jawab atas hasil belajar. Untuk musyrif, cek mandat
                  pengawasan, rujukan dan serah terima malam. Untuk TU, dapur dan keamanan, periksa
                  kendali data, pangan atau akses. Gunakan bukti yang sama kuatnya untuk setiap
                  bidang.
                </Alert>
                {factors.map((f, i) => (
                  <Box key={f.n}>
                    <Typography variant="subtitle1">
                      {i + 1}. {f.n} · {f.w}%
                    </Typography>
                    <Box component="ol" sx={{ pl: 3, my: 0.75 }}>
                      {f.r.map((r) => (
                        <Typography component="li" variant="body2" key={r} sx={{ mb: 0.6 }}>
                          {r}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                ))}
                {same ? (
                  <Alert severity="success">
                    Draf sudah menggunakan rubrik ini. Penilaian tetap tersimpan.
                  </Alert>
                ) : (
                  canManage && (
                    <Alert severity="warning">
                      {dirty
                        ? 'Simpan pratinjau lokal terlebih dahulu atau muat ulang untuk membatalkannya.'
                        : 'Draf baru dimulai tanpa nilai. Revisi sebelumnya, termasuk ' +
                          rated +
                          ' jabatan yang sudah dinilai, tetap tersedia di Skenario & data. Batas grade, parameter upah, kebijakan aktif dan gaji tetap sama.'}
                    </Alert>
                  )
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setOpen(false)}>
            Tutup
          </Button>
          {canManage && factors && !same && (
            <Button disabled={busy || dirty} color="primary" variant="contained" onClick={start}>
              Mulai draf baru
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}
