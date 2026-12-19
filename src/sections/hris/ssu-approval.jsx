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
  DialogActions,
  DialogContent,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';

import { ApprovedSalaries } from './ssu-approved-salaries';
import { Row, Tag, money, Panel, DataTable } from './ssu-shared';

const dateLabel = (date) =>
  new Date(date + 'T12:00').toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

export function SalaryApproval({ onApproved }) {
  const [data, setData] = useState(null);
  const [branch, setBranch] = useState('');
  const [query, setQuery] = useState('');
  const [attempt, retry] = useState(0);
  const [notice, setNotice] = useState('');
  const [approvedId, setApprovedId] = useState(null);
  const [error, setError] = useState('');
  const [selected, select] = useState(null);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState('');
  const [issue, setIssue] = useState('');
  const [saving, setSaving] = useState(false);
  const personalApproval =
    selected?.recipientConflict === true &&
    selected?.ownProposal === true &&
    selected?.decisionConflict === true &&
    !!selected?.personalGrantId;
  const ownApproval =
    personalApproval ||
    (selected?.ownProposal === true &&
      selected?.canApproveOwn === true &&
      selected?.recipientConflict === false &&
      selected?.decisionConflict === true);

  useEffect(() => {
    let active = true;
    hrisRpc('hris_ssu_review_queue')
      .then((result) => {
        if (!active) return;
        setData(result);
        setBranch((old) => (result.branches.some((b) => b.id === old) ? old : ''));
      })
      .catch((err) => {
        if (active)
          setError(
            err.cause?.code === 'PGRST202'
              ? 'Pasang migrasi 29 untuk membuka persetujuan gaji.'
              : err.message
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function refresh() {
    setError('');
    setApprovedId(null);
    setData(null);
    retry((n) => n + 1);
  }
  function open(row) {
    select(row);
    setReason('');
    setIssue('');
    setReturning(false);
    setNotice('');
  }
  async function decide() {
    if (saving || !selected || (selected.decisionConflict !== false && !ownApproval)) return;
    if (
      ownApproval &&
      (returning || !reason.trim() || selected.policyStale || !selected.components)
    )
      return;
    if (
      ownApproval &&
      !window.confirm(
        (personalApproval ? 'Tetapkan gaji pokok pribadi Anda, ' : 'Setujui usulan Anda untuk ') +
          selected.employee +
          ' sebesar ' +
          money(selected.amount) +
          ' per bulan? Alasan dan identitas Anda akan dicatat.'
      )
    )
      return;
    if (returning && !reason.trim()) {
      setIssue('Isi alasan agar pengusul dapat memperbaiki usulan.');
      return;
    }
    setSaving(true);
    setIssue('');
    try {
      const id = await hrisRpc(
        personalApproval
          ? 'hris_ssu_approve_personal_salary'
          : ownApproval
            ? 'hris_ssu_approve_own_salary'
            : returning
              ? 'hris_reject_wage_decision'
              : 'hris_approve_wage_decision',
        {
          p_decision_id: selected.id,
          ...(personalApproval ? { p_grant_id: selected.personalGrantId } : {}),
          ...(returning || ownApproval ? { p_reason: reason.trim() } : {}),
        }
      );
      if (id !== selected.id) throw new Error('Keputusan belum terkonfirmasi. Muat ulang daftar.');
      if (!returning) onApproved?.();
      setNotice(
        returning
          ? 'Usulan ' + selected.employee + ' dikembalikan beserta alasan.'
          : 'Gaji pokok ' +
              selected.employee +
              ' disetujui mulai ' +
              dateLabel(selected.effective) +
              '.'
      );
      select(null);
      refresh();
      if (!returning) setApprovedId(id);
    } catch (err) {
      setIssue(err.message);
    } finally {
      setSaving(false);
    }
  }
  const rows =
    data?.proposals.filter(
      (x) =>
        (!branch || x.branchId === branch) &&
        [x.employee, x.job].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    ) ?? [];
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <div>
            <Typography variant="subtitle2" color="text.secondary">
              Struktur & Skala Upah
            </Typography>
            <Typography variant="h4" component="h1">
              Persetujuan gaji
            </Typography>
          </div>
          <Button variant="outlined" disabled={saving || (!data && !error)} onClick={refresh}>
            Muat ulang
          </Button>
        </Row>
        {notice && (
          <Alert severity="success" onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {!data && !error && <Typography>Memuat usulan gaji…</Typography>}
        {data && !data.branches.length && (
          <Alert severity="info">
            Mandat melihat nominal gaji diperlukan untuk cabang yang ditinjau.
          </Alert>
        )}
        {!!data?.branches.length && (
          <>
            <Row sx={{ justifyContent: 'space-between' }}>
              <TextField
                size="small"
                select
                label="Cabang"
                value={branch || 'all'}
                onChange={(e) => setBranch(e.target.value === 'all' ? '' : e.target.value)}
                sx={{ minWidth: 200, maxWidth: '100%' }}
              >
                <MenuItem value="all">Semua cabang</MenuItem>
                {data.branches.map((b) => (
                  <MenuItem key={b.id} value={b.id}>
                    {b.name}
                  </MenuItem>
                ))}
              </TextField>
              {!data.proposals.some((x) => !branch || x.branchId === branch) && (
                <Typography variant="body2" color="text.secondary" role="status">
                  Tidak ada usulan yang menunggu keputusan di cakupan ini.
                </Typography>
              )}
            </Row>
            {data.proposals.some((x) => !branch || x.branchId === branch) && (
              <Panel
                title="Menunggu keputusan Direktur"
                subtitle="Tinjau gaji pokok per bulan dan tanggal berlaku sebelum menetapkan."
                action={<Tag color="warning">{rows.length} usulan</Tag>}
              >
                <Row sx={{ my: 2 }}>
                  <TextField
                    size="small"
                    type="search"
                    label="Cari pegawai atau jabatan"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    sx={{ flex: '1 1 240px' }}
                  />
                </Row>
                <DataTable
                  sticky
                  alignFrom={3}
                  headers={[
                    'Pegawai',
                    'Cabang',
                    'Mulai berlaku',
                    'Pokok lama',
                    'Rekomendasi',
                    'Usulan',
                    'Tindakan',
                  ]}
                  empty={
                    data.proposals.length
                      ? 'Tidak ada usulan yang cocok.'
                      : 'Belum ada usulan yang menunggu keputusan.'
                  }
                  rows={rows.map((x) => [
                    <Stack>
                      <span>{x.employee}</span>
                      <Typography variant="caption" color="text.secondary">
                        {x.job} · {x.revision ? 'Revisi' : 'Baru'}
                        {x.policyStale
                          ? ' · Perlu pengajuan ulang'
                          : x.policyVersion
                            ? ' · SSU v' + x.policyVersion
                            : ''}
                      </Typography>
                    </Stack>,
                    x.branch,
                    dateLabel(x.effective),
                    money(x.previous),
                    money(x.recommended),
                    money(x.amount),
                    <Button variant="outlined" size="small" onClick={() => open(x)}>
                      {x.ownProposal ? 'Tinjau usulan Anda' : 'Tinjau'}
                    </Button>,
                  ])}
                />
              </Panel>
            )}
            <ApprovedSalaries
              key={branch}
              branches={data.branches}
              branch={branch}
              approvedId={approvedId}
            />
          </>
        )}
      </Stack>
      {selected && (
        <Dialog open fullWidth maxWidth="sm" onClose={saving ? undefined : () => select(null)}>
          <DialogTitle>{returning ? 'Kembalikan usulan' : 'Tinjau usulan gaji pokok'}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <div>
                <Typography variant="h6">{selected.employee}</Typography>
                <Typography variant="body2">
                  {selected.branch} · {selected.job} · Grade {selected.grade}
                </Typography>
              </div>
              {[
                ['Mulai berlaku', dateLabel(selected.effective)],
                ['Pokok sebelumnya', money(selected.previous)],
                ['Rekomendasi resmi', money(selected.recommended)],
                ['Usulan per bulan', money(selected.amount)],
                ['Selisih dari rekomendasi', money(selected.amount - selected.recommended)],
              ].map(([label, value]) => (
                <Row key={label} sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2">{label}</Typography>
                  <Typography variant="subtitle2">{value}</Typography>
                </Row>
              ))}
              <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} variant="body2">
                Catatan pengusul · {selected.reason || 'Tidak ada catatan'}
              </Typography>
              {selected.components ? (
                <Alert severity="info">
                  {selected.components.region} · Minimum {selected.components.year}{' '}
                  {money(selected.components.minimum)} · {selected.components.source}
                  <Typography variant="body2">
                    Tunjangan tetap {money(selected.components.fixed)} · Porsi pokok{' '}
                    {(
                      (100 * selected.amount) /
                      (Number(selected.amount) + Number(selected.components.fixed))
                    ).toFixed(2)}
                    %
                  </Typography>
                  {selected.components.items?.map((line) => (
                    <Typography variant="body2" key={line.code}>
                      {line.name} · {money(line.amount)}
                    </Typography>
                  ))}
                  Dasar verifikasi · {selected.components.basis}
                </Alert>
              ) : (
                <Alert severity="warning">
                  Komponen belum diverifikasi. Kembalikan usulan agar diajukan ulang setelah migrasi
                  36.
                </Alert>
              )}
              {ownApproval && !selected.policyStale && selected.components && (
                <>
                  <Alert severity={personalApproval ? 'warning' : 'info'}>
                    {personalApproval
                      ? 'Anda mengajukan dan menerima gaji ini. Identitas, mandat, dan alasan persetujuan Anda akan dicatat dalam audit.'
                      : 'Pengecualian Direktur · Anda mengajukan gaji pegawai ini. Alasan persetujuan dicatat dalam audit.'}
                  </Alert>
                  <TextField
                    required
                    multiline
                    minRows={2}
                    label="Alasan persetujuan usulan sendiri"
                    value={reason}
                    disabled={saving}
                    slotProps={{ htmlInput: { maxLength: 1000 } }}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setIssue('');
                    }}
                  />
                </>
              )}
              {selected.decisionConflict !== false && !ownApproval && (
                <Alert severity="warning">
                  {selected.recipientConflict
                    ? selected.ownProposal
                      ? selected.personalGrantId === undefined
                        ? 'Anda adalah penerima gaji. Pasang migrasi 49 untuk mengatur mandat gaji pokok pribadi Direktur.'
                        : 'Anda adalah penerima gaji. Periksa Persetujuan gaji pokok pribadi Direktur di Pengaturan Mandat, mandat gaji cabang, dan tautan akun pegawai aktif.'
                      : 'Anda adalah penerima gaji. Usulan ini harus diputuskan oleh pemegang mandat lain.'
                    : selected.ownProposal
                      ? 'Untuk menyetujui usulan Anda, periksa Pengecualian Direktur dan mandat gaji cabang di Pengaturan Mandat.'
                      : selected.decisionConflict && selected.canApproveOwn == null
                        ? 'Untuk memeriksa pengecualian Direktur, pasang migrasi 45 lalu muat ulang daftar.'
                        : selected.decisionConflict
                          ? 'Usulan harus diputuskan oleh pemegang mandat lain. Pengusul dan penerima gaji tidak dapat memutuskan usulan ini.'
                          : 'Konflik kepentingan belum dapat diperiksa. Pastikan migrasi 34 terpasang lalu muat ulang daftar.'}
                </Alert>
              )}
              {selected.previous != null && Number(selected.amount) < Number(selected.previous) && (
                <Alert severity="warning">
                  Usulan lebih rendah dari gaji pokok sebelumnya. Periksa kembali nominal dan dasar
                  perubahannya.
                </Alert>
              )}
              {selected.policyStale && (
                <Alert severity="warning">
                  Acuan usulan sudah tidak berlaku.{' '}
                  {selected.ownProposal
                    ? 'Minta pemegang mandat lain mengembalikan usulan untuk dihitung ulang.'
                    : 'Kembalikan agar pengusul menghitung ulang dengan kebijakan aktif.'}
                </Alert>
              )}
              {returning ? (
                <TextField
                  autoFocus
                  required
                  multiline
                  minRows={3}
                  label="Alasan pengembalian"
                  value={reason}
                  disabled={saving}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setIssue('');
                  }}
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                />
              ) : (
                !selected.policyStale &&
                (ownApproval || selected.decisionConflict === false) && (
                  <Alert severity="warning">
                    Persetujuan menetapkan gaji pokok resmi pada tanggal tersebut. Koreksi
                    berikutnya memerlukan revisi baru.
                  </Alert>
                )
              )}
              {issue && <Alert severity="error">{issue}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
            <Button disabled={saving} onClick={() => select(null)}>
              Tutup
            </Button>
            {!ownApproval && (
              <Button
                disabled={saving || selected.decisionConflict !== false}
                color={returning ? 'inherit' : 'warning'}
                onClick={() => {
                  setReturning(!returning);
                  setIssue('');
                }}
              >
                {returning ? 'Kembali' : 'Kembalikan'}
              </Button>
            )}
            <Button
              loading={saving}
              disabled={
                (ownApproval ? !reason.trim() : selected.decisionConflict !== false) ||
                (!returning && (!!selected.policyStale || !selected.components))
              }
              variant="contained"
              color={returning ? 'warning' : 'primary'}
              onClick={decide}
            >
              {returning
                ? 'Kirim alasan'
                : personalApproval
                  ? 'Setujui gaji pribadi'
                  : ownApproval
                    ? 'Setujui usulan sendiri'
                    : 'Setujui dan tetapkan'}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </DashboardContent>
  );
}
