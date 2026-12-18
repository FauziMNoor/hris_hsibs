import { useState, useEffect } from 'react';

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

import { hrisRpc } from 'src/lib/supabase';
import { grade, score } from 'src/lib/hris/calc/ssu';
import { todayJakarta } from 'src/lib/hris/ssu-source';
import { DashboardContent } from 'src/layouts/dashboard';

import { Parameters } from './ssu-data';
import { Appendix } from './ssu-documents';
import { Row, Tag, Panel, DataTable } from './ssu-shared';
import { Evidence, ReviewForm, ReviewReminder } from './ssu-governance';

const when = (v) =>
  new Date(v).toLocaleString('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }) + ' WIB';
const labels = {
  active: 'Aktif',
  superseded: 'Digantikan',
  returned: 'Dikembalikan',
  submitted: 'Menunggu Direktur',
};

function canReview(data, item) {
  return (
    data?.canDecide === true &&
    item?.status === 'submitted' &&
    (item.mine === false ||
      (item.mine === true && data.canManage === true && data.canSelfApprove === true))
  );
}

function pendingHint(data, pending) {
  if (!pending.length) return null;
  if (!data.canDecide)
    return 'Akun ini belum memiliki mandat Pengesahan kebijakan SSU Direktur (policy.decide).';
  const own = pending.find((item) => item.mine);
  if (!own) return 'Pilih Tinjau untuk mengesahkan atau mengembalikan usulan.';
  if (canReview(data, own))
    return 'Anda dapat mengesahkan usulan sendiri dengan mencatat alasan pengecualian Direktur.';
  return 'Usulan Anda memerlukan pengesahan akun lain. Pengecualian Direktur belum aktif untuk akun ini.';
}

function Details({ item }) {
  const d = item.config.parameters;
  return (
    <Stack spacing={2}>
      <Typography>
        Revisi {item.revision} · Tanggal acuan simulasi {d.date} · Diajukan {when(item.submitted)}
      </Typography>
      {item.selfApproved ? (
        <Alert severity="info" sx={{ overflowWrap: 'anywhere' }}>
          Direktur mengesahkan usulannya sendiri.{' '}
          {item.reason && 'Alasan pengesahan — ' + item.reason}
        </Alert>
      ) : (
        item.reason && <Alert severity="warning">{item.reason}</Alert>
      )}
      <Evidence item={item} />
      <Parameters d={d} />
      <Panel title="Penilaian jabatan">
        <DataTable
          headers={['Jabatan', ...d.factors.map((f) => f.n), 'Skor', 'Grade']}
          rows={Object.entries(item.jobs)
            .sort((a, b) => a[1].localeCompare(b[1], 'id'))
            .map(([id, name]) => {
              const job = { l: item.config.evaluations[id] };
              return [name, ...job.l, score(job, d), 'G' + (grade(job, d) + 1)];
            })}
        />
      </Panel>
      <Panel title="Bobot dan rubrik">
        {d.factors.map((f, i) => (
          <Box key={i} component="details" sx={{ py: 1 }}>
            <Typography component="summary" sx={{ cursor: 'pointer' }}>
              {f.n} · {f.w}%
            </Typography>
            {f.r.map((r, j) => (
              <Typography variant="body2" key={j}>
                {j + 1}. {r}
              </Typography>
            ))}
          </Box>
        ))}
      </Panel>
    </Stack>
  );
}

export function PolicyBoard({ onBoard }) {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let live = true;
    hrisRpc('hris_ssu_policy_board')
      .then((result) => {
        if (live) {
          setData(result);
          onBoard?.(result);
        }
      })
      .catch((err) => {
        if (live)
          setError(
            err.cause?.code === 'PGRST202'
              ? 'Pasang migrasi 32 untuk mengaktifkan persetujuan kebijakan SSU.'
              : err.message
          );
      });
    return () => {
      live = false;
    };
  }, [attempt, onBoard]);
  const items = data?.requests ?? [];
  const current = items.find((x) => x.status === 'active');
  const pending = items.filter((x) => x.status === 'submitted');
  const history = items.filter((x) => x.status !== 'submitted');
  const canDecide = canReview(data, selected);
  const selfApproval = canDecide && selected.mine;
  const incomplete =
    !selected?.consultation || !selected?.reviewOn || selected.reviewOn <= todayJakarta();
  function open(item) {
    setSelected(item);
    setReason('');
    setError('');
    setMessage('');
  }
  async function decide(action) {
    const approve = action !== 'return';
    if (
      !window.confirm(
        approve
          ? (selfApproval ? 'Sahkan usulan Anda sendiri “' : 'Sahkan “') +
              selected.name +
              '” mulai hari ini untuk seluruh lembaga? ' +
              (current ? 'Kebijakan “' + current.name + '” akan digantikan. ' : '') +
              'Gaji pegawai tetap sama.'
          : 'Kembalikan skenario kepada pengaju untuk diperbaiki?'
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const result = await hrisRpc('hris_ssu_policy_action', {
        p_action: action,
        p_id: selected.id,
        p_reason: action === 'approve' ? null : reason.trim(),
        p_active: current?.policyId ?? null,
      });
      setData(result);
      onBoard?.(result);
      setSelected(null);
      setMessage(
        approve
          ? 'Kebijakan disahkan. Nominal gaji tidak berubah.'
          : 'Skenario dikembalikan beserta alasan.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function detail(item) {
    return (
      <Button onClick={() => open(item)}>{canReview(data, item) ? 'Tinjau' : 'Rincian'}</Button>
    );
  }
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Typography variant="h4">Kebijakan aktif & persetujuan</Typography>
          <Button
            onClick={() => {
              setError('');
              setData(null);
              setMessage('');
              retry((v) => v + 1);
            }}
          >
            Muat ulang
          </Button>
        </Row>
        {error && !selected && <Alert severity="error">{error}</Alert>}
        {message && <Alert severity="success">{message}</Alert>}
        {!data && !error && <Typography>Memuat kebijakan HRIS…</Typography>}
        {data && (
          <>
            <Panel
              title="Kebijakan aktif"
              subtitle="Acuan rekomendasi gaji seluruh lembaga. Penetapan nominal per pegawai tetap melalui Persetujuan gaji."
            >
              {current ? (
                <Stack spacing={2}>
                  <Row>
                    <Tag color="success">Versi {current.version}</Tag>
                    <Typography variant="subtitle1">{current.name}</Typography>
                    <Typography>Berlaku sejak {current.effective}</Typography>
                    {detail(current)}
                    <Appendix key={current.id} item={current} />
                  </Row>
                  {data.governance ? (
                    <>
                      <ReviewReminder item={current} />
                      {data.canManage && (
                        <ReviewForm
                          key={current.id}
                          item={current}
                          onUpdate={(updated) => {
                            setData(updated);
                            onBoard?.(updated);
                            setMessage('Jadwal tinjauan tersimpan di HRIS.');
                          }}
                        />
                      )}
                    </>
                  ) : (
                    <Alert severity="warning">Pasang migrasi 36 untuk jadwal tinjauan.</Alert>
                  )}
                </Stack>
              ) : (
                <Alert severity="info">
                  Belum ada kebijakan SSU yang disahkan.{' '}
                  {pending.length
                    ? 'Lihat pengajuan di bawah.'
                    : 'Ajukan model dari Skenario & data.'}
                </Alert>
              )}
            </Panel>
            <Panel
              title={'Menunggu Direktur (' + pending.length + ')'}
              subtitle={pendingHint(data, pending)}
            >
              <DataTable
                headers={['Skenario', 'Revisi', 'Diajukan', '']}
                rows={pending.map((x) => [
                  <Row>
                    {x.name} {x.mine && <Tag>Usulan Anda</Tag>}
                  </Row>,
                  x.revision,
                  when(x.submitted),
                  detail(x),
                ])}
                empty="Tidak ada pengajuan yang menunggu."
              />
            </Panel>
            <Panel title="Riwayat keputusan">
              <DataTable
                headers={['Skenario', 'Versi', 'Status', 'Diputuskan', 'Alasan', '']}
                rows={[...history]
                  .sort((a, b) => Date.parse(b.decided) - Date.parse(a.decided))
                  .map((x) => [
                    x.name,
                    x.version ?? '—',
                    x.selfApproved
                      ? labels[x.status] + ' · Pengecualian Direktur'
                      : labels[x.status],
                    when(x.decided),
                    <Box sx={{ whiteSpace: 'normal', minWidth: 120, overflowWrap: 'anywhere' }}>
                      {x.reason ?? '—'}
                    </Box>,
                    detail(x),
                  ])}
              />
            </Panel>
          </>
        )}
      </Stack>
      {selected && (
        <Dialog fullWidth maxWidth="md" open onClose={busy ? undefined : () => open(null)}>
          <DialogTitle>
            {selected.name} · {labels[selected.status]}
          </DialogTitle>
          <DialogContent dividers>
            {selfApproval && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                Anda juga pengaju skenario ini. Periksa rinciannya, lalu isi alasan pengesahan di
                bawah. HRIS mencatat pengecualian ini dalam riwayat dan audit.
              </Alert>
            )}
            <Details item={selected} />
            {canDecide && incomplete && (
              <Alert severity="warning">
                {selfApproval
                  ? 'Konsultasi atau jadwal tinjauan tidak lengkap atau kedaluwarsa. Minta pemegang mandat pengesahan lain mengembalikan usulan.'
                  : 'Kembalikan untuk melengkapi konsultasi atau memperbarui tanggal tinjauan. Pastikan migrasi 36 terpasang.'}
              </Alert>
            )}
            {canDecide && (
              <TextField
                sx={{ mt: 2 }}
                fullWidth
                multiline
                minRows={2}
                required={selfApproval}
                label={
                  selfApproval ? 'Alasan pengesahan usulan sendiri' : 'Alasan jika dikembalikan'
                }
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            )}
          </DialogContent>
          {error && <Alert severity="error">{error}</Alert>}
          <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
            <Button disabled={busy} onClick={() => open(null)}>
              Tutup
            </Button>
            {canDecide && (
              <>
                {!selfApproval && (
                  <Button
                    color="warning"
                    disabled={busy || !reason.trim()}
                    onClick={() => decide('return')}
                  >
                    Kembalikan
                  </Button>
                )}
                <Button
                  variant="contained"
                  color="primary"
                  disabled={busy || incomplete || (selfApproval ? !reason.trim() : !!reason.trim())}
                  onClick={() => decide(selfApproval ? 'approve_self' : 'approve')}
                >
                  {selfApproval ? 'Sahkan usulan sendiri' : 'Sahkan sebagai kebijakan aktif'}
                </Button>
              </>
            )}
          </DialogActions>
        </Dialog>
      )}
    </DashboardContent>
  );
}
