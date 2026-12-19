import { useState } from 'react';
import { createPortal } from 'react-dom';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';

import { money } from './ssu-shared';
import { ThpDetails } from './thp-fields';

const timestamp = (value) =>
  new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB';

export function ThpLock({ data, branch, onSaved }) {
  const [open, setOpen] = useState(false);
  const [basis, setBasis] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!branch)
    return (
      <Alert severity="info">Pilih satu cabang untuk memeriksa status penguncian periode.</Alert>
    );
  if (branch.lockId)
    return (
      <Alert severity="success">
        THP {branch.name} dikunci pada {timestamp(branch.lockedAt)}. Rincian cetak mengikuti
        keputusan saat penguncian.
      </Alert>
    );
  const count = data.employees.filter((e) => e.branch === branch.id).length;
  const rows = data.records.filter((r) => r.branch === branch.id);
  const approved = rows.filter((r) => r.status === 'approved' && !r.stale);
  const pending = rows.some((r) => ['draft', 'proposed'].includes(r.status));
  const ready = count > 0 && count === approved.length && !pending;
  const close = () => {
    if (!busy) {
      setOpen(false);
      setBasis('');
      setError('');
    }
  };
  async function lock() {
    setBusy(true);
    setError('');
    try {
      const result = await hrisRpc('hris_lock_thp_period', {
        p_branch: branch.id,
        p_month: data.month,
        p_basis: basis.trim(),
        p_expected: Object.fromEntries(approved.map((r) => [r.employee, r.id])),
      });
      setOpen(false);
      onSaved(result, 'Periode THP berhasil dikunci.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Alert
        severity={ready ? 'info' : 'warning'}
        sx={{ flexWrap: 'wrap' }}
        action={
          branch.canLock && (
            <Button color="inherit" disabled={!ready} onClick={() => setOpen(true)}>
              Kunci periode
            </Button>
          )
        }
      >
        {branch.name} · {approved.length} dari {count} pegawai memiliki THP disetujui yang masih
        berlaku. Semua pegawai cabang dihitung, termasuk di luar hasil pencarian.
        {pending && ' Selesaikan draf dan usulan terbuka.'}
      </Alert>
      <Dialog open={open} onClose={close} fullWidth>
        <DialogTitle>Kunci periode THP?</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography>
              {branch.name} · {data.month.slice(0, 7)} · {count} pegawai
            </Typography>
            <Typography variant="h6">
              Total THP {money(approved.reduce((s, r) => s + Math.round(r.total * 100), 0) / 100)}
            </Typography>
            <Alert severity="warning">
              Jadwal, validasi dan THP seluruh cabang ini akan dikunci permanen untuk bulan
              tersebut. Tidak tersedia pembukaan ulang. Tindakan ini tidak menjalankan pembayaran.
            </Alert>
            <TextField
              multiline
              required
              label="Dasar penguncian"
              value={basis}
              disabled={busy}
              onChange={(e) => setBasis(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={close}>
            Batal
          </Button>
          <Button variant="contained" disabled={busy || !basis.trim()} onClick={lock}>
            Konfirmasi penguncian
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export function ThpPrint({ target, onClose }) {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    setError('');
    try {
      setSheet(
        await hrisRpc('hris_thp_print', { p_lock: target.lockId, p_employee: target.employee })
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const page = sheet && (
    <Box sx={{ overflowWrap: 'anywhere' }}>
      <Typography variant="overline">HSIBoardingSchool · Rahasia</Typography>
      <Typography variant="h6">Rincian proyeksi THP · {sheet.month.slice(0, 7)}</Typography>
      <Typography variant="subtitle1">
        {sheet.name} · {sheet.branch}
      </Typography>
      <Typography variant="body2" sx={{ mb: 2 }}>
        Dikunci {timestamp(sheet.lockedAt)} · Bukan bukti pembayaran
      </Typography>
      <ThpDetails items={sheet.items} printable />
      <Typography variant="caption">Keputusan {sheet.id}</Typography>
    </Box>
  );
  return (
    <Dialog open fullWidth onClose={onClose}>
      <DialogTitle>Cetak rincian THP</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        {page || (
          <Typography>
            {target.name} · {target.month.slice(0, 7)} · Data rahasia pegawai
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Tutup</Button>
        {sheet ? (
          <Button variant="contained" onClick={() => window.print()}>
            Cetak / PDF
          </Button>
        ) : (
          <Button variant="contained" disabled={busy} onClick={load}>
            Pratinjau cetak
          </Button>
        )}
      </DialogActions>
      {sheet &&
        createPortal(
          <div id="hris-thp-print" aria-hidden="true">
            <style>{`
        #hris-thp-print {display:none}
        @media print {
          @page {size:A4; margin:14mm}
          body > :not(#hris-thp-print) {display:none!important}
          html,body {overflow:visible!important;height:auto!important;padding:0!important;background:white!important}
          #hris-thp-print {display:block}
          #hris-thp-print * {color:black!important;background:transparent!important;font-size:10pt;line-height:1.3; margin-block:0;gap:4px}
          #hris-thp-print h4,#hris-thp-print h6 {font-size:14pt}
          #hris-thp-print span,#hris-thp-print p {break-inside:avoid}
        }
      `}</style>
            {page}
          </div>,
          document.body
        )}
    </Dialog>
  );
}
