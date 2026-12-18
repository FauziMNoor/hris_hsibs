import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  Checkbox,
  MenuItem,
  TextField,
  Typography,
  DialogTitle,
  DialogContent,
  FormControlLabel,
} from '@mui/material';

import { paths } from 'src/routes/paths';

import { hrisRpc } from 'src/lib/supabase';
import { schemes, holidays, showDate, thrInput, todayWib, thrDeadline } from 'src/lib/hris/thr';

import { Row, grid, money } from './ssu-shared';
import { AllowanceActions, PayrollApprovalNotice } from './allowance-actions';

const messages = {
  save: 'Draf THR disimpan',
  discard: 'Draf dihapus',
  submit: 'THR diajukan ke Direktur',
  approve: 'THR disetujui',
  approve_self: 'THR disetujui',
  approve_personal: 'THR pribadi disetujui',
  return: 'Usulan dikembalikan',
};
const limit = { htmlInput: { maxLength: 500 } };
const rupiah = { htmlInput: { inputMode: 'decimal', maxLength: 15 } };

function Result({ details: d }) {
  const x = d.input;
  return (
    <Stack spacing={1} sx={{ bgcolor: 'background.neutral', borderRadius: 2, p: 2 }}>
      <Typography variant="subtitle1">
        {holidays[x.holiday]} · {showDate(x.date)}
      </Typography>
      <Typography variant="body2">
        Masa kerja sampai {showDate(d.cutoff)} · {d.months} bulan {d.days} hari
      </Typography>
      {d.base != null && (
        <Typography variant="body2">
          Pokok {money(d.base)} + tetap {money(d.fixed)}
        </Typography>
      )}
      <Typography variant="body2">Upah sebulan · {money(d.wage)}</Typography>
      <Typography variant="body2">
        {d.months >= 12
          ? 'Hak penuh satu bulan upah'
          : 'Prorata (' +
            d.months +
            (d.days ? ' + ' + d.days + '/' + d.span : '') +
            ') ÷ 12 × upah sebulan'}
      </Typography>
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="body2">THR dasar</Typography>
        <Typography variant="subtitle2">{money(d.minimum)}</Typography>
      </Row>
      {d.extra > 0 && (
        <Row sx={{ justifyContent: 'space-between' }}>
          <Typography variant="body2">Tambahan</Typography>
          <Typography variant="subtitle2">{money(d.extra)}</Typography>
        </Row>
      )}
      <Typography variant="body2">
        Rencana bayar {showDate(d.payDate)} · H-7 {showDate(d.deadline)}
      </Typography>
      {d.payDate > d.deadline ? (
        <Alert severity="warning">
          Jadwal melewati H-7. Simpan sebagai draf dan tinjau segera.
        </Alert>
      ) : (
        todayWib() > d.deadline && (
          <Alert severity="warning">
            Batas H-7 sudah berlalu. Periksa realisasi pembayaran secara terpisah.
          </Alert>
        )
      )}
    </Stack>
  );
}

function Detail({ record }) {
  const d = record.details;
  const x = d.input;
  return (
    <>
      <Result details={d} />
      <Typography variant="body2">
        {x.code} v{x.revision} · {d.component.name}
      </Typography>
      <Typography variant="body2">
        {x.contract.toUpperCase()} · {schemes[x.scheme]} · Sejak {showDate(x.start)}
        {x.end ? ' hingga ' + showDate(x.end) : ''}
      </Typography>
      <Typography variant="body2">
        Masuk HIBRO · {showDate(d.registered)} · Hak dan kesinambungan sudah diperiksa
      </Typography>
      {x.serviceNote && (
        <Typography variant="body2">Bukti hubungan kerja · {x.serviceNote}</Typography>
      )}
      {x.averageSource && (
        <Typography variant="body2">Dasar rata-rata · {x.averageSource}</Typography>
      )}
      {x.repeatSource && (
        <Typography variant="body2">Bukti kejadian kedua · {x.repeatSource}</Typography>
      )}
      {d.extra > 0 && <Typography variant="body2">Dasar tambahan · {x.reason}</Typography>}
      <Typography variant="body2">Dasar usulan · {record.basis}</Typography>
      {record.correction && (
        <Typography variant="body2">Alasan koreksi · {record.correction}</Typography>
      )}
    </>
  );
}

function Inputs({ data, person, form, change }) {
  const catalog = data.catalog;
  const selected = catalog.find((c) => c.code === form.code && c.revision === form.revision);
  const deadline = thrDeadline(form.date);
  const field = (key) => ({ value: form[key], onChange: (e) => change({ [key]: e.target.value }) });
  const date = { inputLabel: { shrink: true } };
  const ended = form.end && form.end < form.date;
  return (
    <>
      {!catalog.length && (
        <Alert severity="warning">
          Belum ada komponen tahunan THR. Periksa{' '}
          <a target="_blank" rel="noreferrer" href={paths.dashboard.payrollComponents}>
            Master Komponen Payroll
          </a>
          .
        </Alert>
      )}
      <TextField
        select
        label="Komponen THR"
        required
        value={selected?.code || ''}
        helperText={
          form.code && !selected
            ? 'Versi berubah. Pilih ulang komponen.'
            : [selected?.eligibility, selected?.source].filter(Boolean).join(' · ')
        }
        onChange={(e) => {
          const c = catalog.find((a) => a.code === e.target.value);
          change({ code: c.code, revision: c.revision });
        }}
      >
        {catalog.map((c) => (
          <MenuItem key={c.code} value={c.code}>
            {c.code} · {c.name} · v{c.revision}
          </MenuItem>
        ))}
      </TextField>
      <Box sx={grid}>
        <TextField select label="Hari raya" required {...field('holiday')}>
          {Object.entries(holidays).map(([k, v]) => (
            <MenuItem key={k} value={k}>
              {v}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Tanggal hari raya"
          required
          type="date"
          slotProps={{
            ...date,
            htmlInput: { min: data.year + '-01-01', max: data.year + '-12-31' },
          }}
          {...field('date')}
        />
        <TextField
          label="Rencana bayar penuh"
          required
          type="date"
          slotProps={date}
          {...field('payDate')}
        />
        <Box>
          <Typography variant="caption" color="text.secondary">
            Batas pembayaran H-7
          </Typography>
          <Typography
            variant="subtitle1"
            color={deadline && form.payDate > deadline ? 'warning.main' : 'text.primary'}
          >
            {showDate(deadline)}
          </Typography>
          {deadline && (
            <Button size="small" onClick={() => change({ payDate: deadline })}>
              Gunakan H-7
            </Button>
          )}
        </Box>
      </Box>
      {data.cycle === 2 && (
        <TextField
          required
          label="Rujukan hari raya berulang"
          slotProps={limit}
          {...field('repeatSource')}
        />
      )}
      <Typography variant="subtitle2">Hubungan kerja dan dasar upah</Typography>
      <Box sx={grid}>
        <TextField select required label="Perjanjian kerja" {...field('contract')}>
          <MenuItem value="pkwtt">PKWTT</MenuItem>
          <MenuItem value="pkwt">PKWT</MenuItem>
        </TextField>
        <TextField select label="Skema upah" required {...field('scheme')}>
          {Object.entries(schemes).map(([k, v]) => (
            <MenuItem key={k} value={k}>
              {v}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          type="date"
          label="Awal masa kerja"
          required
          helperText={'Masuk HIBRO · ' + showDate(person.start)}
          slotProps={date}
          {...field('start')}
        />
        <TextField
          type="date"
          label="Akhir hubungan kerja"
          required={!person.active}
          slotProps={date}
          {...field('end')}
          helperText="Kosongkan jika masih berlanjut."
        />
      </Box>
      {ended && (
        <Alert severity="info">
          Periksa PHK oleh pemberi kerja untuk PKWTT dalam 30 hari sebelum hari raya pada tahun yang
          sama. Ketentuan ini tidak berlaku untuk PKWT yang sudah berakhir.
        </Alert>
      )}
      {(form.start !== person.start || form.end || !person.active) && (
        <TextField
          label="Bukti tanggal hubungan kerja atau PHK"
          required
          multiline
          slotProps={limit}
          {...field('serviceNote')}
        />
      )}
      {form.scheme === 'monthly' && (
        <Typography variant="body2">
          Upah sebulan memakai keputusan gaji pokok dan tunjangan tetap pada tanggal acuan. Tanpa
          tunjangan tetap perlu penetapan Rp0.
        </Typography>
      )}
      {['daily', 'output'].includes(form.scheme) && (
        <>
          <TextField
            label="Rata-rata upah sebulan (Rp)"
            required
            slotProps={rupiah}
            {...field('average')}
            helperText={
              form.scheme === 'daily'
                ? 'Gunakan 12 bulan terakhir sebelum hari raya atau selama bekerja bila kurang dari 12 bulan.'
                : 'Gunakan rata-rata 12 bulan terakhir sebelum hari raya.'
            }
          />
          <TextField
            required
            label="Dokumen perhitungan rata-rata"
            multiline
            slotProps={limit}
            {...field('averageSource')}
          />
        </>
      )}
      <TextField
        label="Tambahan di atas THR dasar (Rp)"
        slotProps={rupiah}
        {...field('extra')}
        helperText="Jika perjanjian, peraturan atau kebiasaan lembaga memberikan THR lebih tinggi, isi selisihnya."
      />
      {form.extra && (
        <TextField
          label="Dasar tambahan"
          required={Number(form.extra) > 0}
          multiline
          slotProps={limit}
          {...field('reason')}
        />
      )}
      <FormControlLabel
        control={
          <Checkbox
            checked={form.verified}
            onChange={(e) => change({ verified: e.target.checked })}
          />
        }
        label="Saya sudah memeriksa kalender, hak, masa kerja berkelanjutan, skema upah dan riwayat THR untuk mencegah pembayaran ganda."
      />
    </>
  );
}

export function ThrDialog({ dialog, data, onClose, onSaved }) {
  const { person, branch, record, active, edit } = dialog;
  const draft = record?.status === 'draft';
  const [form, setForm] = useState(() => thrInput(person, record?.details.input));
  const [preview, setPreview] = useState(null);
  const [basis, setBasis] = useState(record?.basis ?? '');
  const [correction, setCorrection] = useState(
    record?.status === 'approved' ? '' : (record?.correction ?? '')
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const close = () => {
    if (!busy) onClose();
  };
  const editing = edit && confirm !== 'discard';
  const previous = edit ? active : data.records.find((r) => r.id === record.previousId);
  function change(fields) {
    setForm((f) => ({ ...f, verified: false, ...fields }));
    setError('');
    setPreview(null);
  }
  async function act(action) {
    if (busy) return;
    const writing = action === 'submit' || action === 'save';
    const issue =
      (writing && !preview && 'Klik Hitung THR untuk memeriksa rincian terlebih dahulu.') ||
      (writing && !basis.trim() && 'Isi dasar usulan dan rujukan kalender.') ||
      (writing && active && !correction.trim() && 'Isi alasan koreksi.') ||
      (action === 'return' && !reason.trim() && 'Isi alasan pengembalian.');
    if (issue) {
      setError(issue);
      return;
    }
    setError('');
    setBusy(true);
    const target = edit && !draft ? null : record;
    try {
      const result = await hrisRpc('hris_thr_action', {
        p_action: action,
        ...(action === 'approve_personal' ? { p_input: { grantId: record.personalGrantId } } : {}),
        p_employee: person.id,
        p_branch: branch.id,
        p_year: data.year,
        p_cycle: data.cycle,
        p_id: target?.id ?? null,
        p_revision: target?.revision ?? 0,
        ...(edit
          ? {
              p_previous: active?.id ?? null,
              p_input: form,
              p_expected: preview,
              p_basis: basis.trim(),
              p_reason: active ? correction.trim() : null,
            }
          : {}),
        ...(['return', 'approve_self', 'approve_personal'].includes(action)
          ? { p_reason: reason.trim() }
          : {}),
      });
      if (action === 'preview') setPreview(result);
      else onSaved(result, messages[action] + ' · ' + person.name);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" scroll="paper" onClose={close}>
      <DialogTitle sx={{ wordBreak: 'break-word' }}>
        THR Keagamaan · {person.name}
        <Typography variant="body2" color="text.secondary">
          {branch.name} · {data.year}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ wordBreak: 'break-word' }}>
          {previous && (
            <Alert severity="info">
              Keputusan {money(previous.total)} tetap berlaku sampai koreksi disetujui.
            </Alert>
          )}
          {record?.rejection && <Alert severity="warning">Dikembalikan · {record.rejection}</Alert>}
          {editing ? (
            <Stack
              component="fieldset"
              disabled={busy}
              spacing={2}
              sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
            >
              <Inputs {...{ data, person, form, change }} />
              <Button disabled={busy} variant="outlined" onClick={() => act('preview')}>
                {busy ? 'Memproses…' : 'Hitung THR'}
              </Button>
              {preview && <Result details={preview} />}
              <TextField
                multiline
                required
                label="Dasar usulan dan rujukan kalender"
                slotProps={limit}
                value={basis}
                onChange={(e) => setBasis(e.target.value)}
              />
              {active && (
                <TextField
                  required
                  multiline
                  label="Alasan koreksi"
                  slotProps={limit}
                  value={correction}
                  onChange={(e) => setCorrection(e.target.value)}
                />
              )}
            </Stack>
          ) : (
            <>
              <Detail record={record} />
              <PayrollApprovalNotice {...{ record, confirm, reason, setReason, busy }} />
              {confirm === 'discard' && <Alert severity="warning">Hapus draf THR ini?</Alert>}
              {confirm === 'approve' && (
                <Alert severity="info">
                  Tetapkan THR bruto ini? Persetujuan tidak menjalankan pembayaran.
                </Alert>
              )}
              {confirm === 'return' && (
                <TextField
                  required
                  multiline
                  label="Alasan pengembalian"
                  slotProps={limit}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <Row sx={{ px: 3, pt: 1.5, justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">THR bruto</Typography>
        <Typography variant="h6">{money(editing ? preview?.amount : record.total)}</Typography>
      </Row>
      {error && <Alert severity="error">{error}</Alert>}
      <AllowanceActions
        {...{ busy, confirm, setConfirm, setError, close, act, edit, draft, record, reason }}
      />
    </Dialog>
  );
}
