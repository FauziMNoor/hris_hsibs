import { useState } from 'react';

import {
  Alert,
  Stack,
  Button,
  Dialog,
  TextField,
  Typography,
  DialogTitle,
  Autocomplete,
  DialogActions,
  DialogContent,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { todayJakarta } from 'src/lib/hris/ssu-source';

import { Row } from './ssu-shared';

export const governanceError = (err) =>
  err.cause?.code === 'PGRST202'
    ? 'Pasang migrasi HRIS 36 untuk mengaktifkan fitur ini.'
    : err.message;

const fields = {
  date: 'Tanggal konsultasi',
  representative: 'Perwakilan pekerja atau serikat',
  suggestions: 'Masukan yang diterima',
  response: 'Pertimbangan dan tindak lanjut',
  reference: 'Nomor atau lokasi berita acara',
};

function RepresentativeField({ staff, value, onChange, disabled }) {
  return (
    <Autocomplete
      freeSolo
      openOnFocus
      forcePopupIcon={staff.length > 0}
      disabled={disabled}
      options={staff}
      getOptionKey={(person) => person.employeeId}
      getOptionLabel={(person) => (typeof person === 'string' ? person : person.name)}
      inputValue={value}
      onInputChange={(_, name) => onChange(name)}
      clearText="Hapus nama"
      openText="Tampilkan daftar pegawai"
      closeText="Tutup daftar pegawai"
      renderOption={({ key, ...props }, person) => (
        <li key={key} {...props}>
          <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography variant="body2">{person.name}</Typography>
            <Typography variant="caption" color="text.secondary">
              {person.branches.join(', ')}
            </Typography>
          </Stack>
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          required
          label={fields.representative}
          helperText={
            staff.length
              ? 'Cari pegawai HIBRO atau ketik nama perwakilan jika tidak ada di daftar.'
              : 'Daftar pegawai kosong. Ketik nama perwakilan sesuai berita acara.'
          }
          slotProps={{ htmlInput: { ...params.inputProps, maxLength: 2000 } }}
        />
      )}
    />
  );
}

export function Consultation({ scenario, staff = [], submit, close }) {
  const [form, setForm] = useState({});
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault();
    if (next <= todayJakarta() || form.date > todayJakarta()) {
      setError('Periksa tanggal pertemuan dan jadwal berikutnya.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (await submit(scenario.id, scenario.name, scenario.revision, form, next)) close();
    } catch (err) {
      setError(governanceError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={busy ? undefined : close}
      slotProps={{ paper: { component: 'form', onSubmit: send } }}
    >
      <DialogTitle>
        Konsultasi · {scenario.name} · r{scenario.revision}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2">
            Catat konsultasi yang sudah berlangsung. Simpan dokumen asli di arsip lembaga. Hindari
            data pribadi yang tidak diperlukan.
          </Typography>
          {Object.entries(fields).map(([key, label]) =>
            key === 'representative' ? (
              <RepresentativeField
                key={key}
                staff={staff}
                disabled={busy}
                value={form[key] ?? ''}
                onChange={(name) => setForm((prev) => ({ ...prev, [key]: name }))}
              />
            ) : (
              <TextField
                required
                key={key}
                label={label}
                type={key === 'date' ? 'date' : 'text'}
                multiline={['suggestions', 'response'].includes(key)}
                disabled={busy}
                value={form[key] ?? ''}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: key === 'date' ? { max: todayJakarta() } : { maxLength: 2000 },
                }}
              />
            )
          )}
          <TextField
            required
            label="Jadwal peninjauan upah berikutnya"
            type="date"
            value={next}
            disabled={busy}
            onChange={(e) => setNext(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={close}>
          Batal
        </Button>
        <Button variant="contained" disabled={busy} type="submit">
          Ajukan ke Direktur
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function Evidence({ item }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle1">Dokumentasi konsultasi</Typography>
      {item.consultation ? (
        Object.entries(fields).map(([key, label]) => (
          <Typography
            variant="body2"
            key={key}
            sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
          >
            <strong>{label}</strong> · {item.consultation[key]}
          </Typography>
        ))
      ) : (
        <Typography>Catatan tidak tersedia untuk versi atau mandat ini.</Typography>
      )}
      <Typography>Jadwal tinjauan · {item.reviewOn ?? 'Belum dijadwalkan'}</Typography>
    </Stack>
  );
}

export function ReviewReminder({ item, action }) {
  const today = todayJakarta();
  const due = item.reviewOn;
  return (
    <Alert severity={!due || due <= today ? 'warning' : 'info'} action={action}>
      {!due
        ? 'Jadwal tinjauan upah belum diisi.'
        : (due < today
            ? 'Tinjauan upah lewat jatuh tempo'
            : due === today
              ? 'Tinjauan upah jatuh tempo hari ini'
              : 'Tinjauan upah berikutnya') +
          ' · ' +
          due}{' '}
      · Kebijakan v{item.version}
    </Alert>
  );
}

export function ReviewForm({ item, onUpdate }) {
  const [next, setNext] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true);
    setError('');
    try {
      onUpdate(
        await hrisRpc('hris_ssu_record_review', {
          p_id: item.id,
          p_revision: item.reviewNo,
          p_next: next,
          p_note: note.trim(),
        })
      );
      setNext('');
      setNote('');
    } catch (err) {
      setError(governanceError(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack spacing={1.5}>
      {item.reviewNote && (
        <Typography sx={{ overflowWrap: 'anywhere' }} variant="body2">
          Catatan terakhir ·{' '}
          {new Date(item.reviewedAt).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })} ·{' '}
          {item.reviewNote}
        </Typography>
      )}
      <Row>
        <TextField
          size="small"
          label="Tanggal berikutnya"
          type="date"
          value={next}
          disabled={busy}
          onChange={(e) => setNext(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          size="small"
          sx={{ flex: '1 1 250px' }}
          label={item.reviewOn ? 'Hasil tinjauan dan tindak lanjut' : 'Dasar penjadwalan'}
          value={note}
          disabled={busy}
          multiline
          slotProps={{ htmlInput: { maxLength: 2000 } }}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button
          variant="outlined"
          disabled={busy || !note.trim() || next <= todayJakarta()}
          onClick={save}
        >
          {item.reviewOn ? 'Catat tinjauan' : 'Jadwalkan'}
        </Button>
      </Row>
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  );
}
