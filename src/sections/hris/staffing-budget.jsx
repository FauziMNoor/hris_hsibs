import { useState, useEffect } from 'react';

import {
  Box,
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
import { DashboardContent } from 'src/layouts/dashboard';
import { staffingBudgetMonths } from 'src/lib/hris/staffing-budget';

import { LoadingScreen } from 'src/components/loading-screen';

import { Row, fmt, grid, wide, Panel, money, DataTable } from './ssu-shared';

const regions = ['Kab. Purworejo', 'Kab. Sukabumi', 'Kab. Bekasi', 'Kota Bekasi'];
const fields = {
  allowance: 'Tunjangan per bulan',
  bpjs: 'BPJS lembaga per bulan',
  thr: 'THR',
  recruit: 'Biaya rekrut satu kali',
};
const sources = {
  locked: 'Payroll terkunci',
  approved: 'THP disetujui',
  base: 'Hanya gaji pokok',
  fixed: 'Pokok dan tunjangan tetap',
};
const label = (m) =>
  new Date(m + 'T00:00:00Z').toLocaleDateString('id-ID', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const monthName = (n) => new Date(2020, n - 1, 1).toLocaleDateString('id-ID', { month: 'long' });
const scopeId = (id) => id ?? 'institution';

function Assumptions({ item, branch, onClose, onSaved }) {
  const [form, setForm] = useState(item.assumptions ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const bind = (k) => ({
    value: form[k] ?? '',
    onChange: (e) => setForm({ ...form, [k]: e.target.value }),
    required: true,
    disabled: busy,
  });
  const valid =
    !!form.region &&
    !!form.thrMonth &&
    !!form.basis?.trim() &&
    Object.keys(fields).every((k) => /^\d{1,12}$/.test(String(form[k])));
  async function save() {
    setBusy(true);
    try {
      const inputs = { ...form, thrMonth: Number(form.thrMonth), basis: form.basis.trim() };
      for (const key of Object.keys(fields)) inputs[key] = Number(form[key]);
      await hrisRpc('hris_save_staffing_budget', {
        p_proposal: item.id,
        p_revision: item.revision,
        p_inputs: inputs,
      });
      onSaved();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <Dialog open fullWidth onClose={busy ? undefined : onClose}>
      <DialogTitle>Asumsi lowongan · {item.role}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography>
            {branch} · Usulan {item.id.slice(0, 8)} · {item.seats} posisi
          </Typography>
          <Alert severity="info">
            Berlaku per orang untuk semua bulan usulan. Pokok mengikuti titik tengah grade SSU
            sesuai wilayah. Isi 0 hanya jika biaya dipastikan nihil.
          </Alert>
          <Box sx={grid}>
            <TextField select label="Wilayah acuan" {...bind('region')}>
              {regions.map((x) => (
                <MenuItem key={x} value={x}>
                  {x}
                </MenuItem>
              ))}
            </TextField>
            <TextField select label="Bulan THR" {...bind('thrMonth')}>
              {Array.from({ length: 12 }, (_, n) => (
                <MenuItem key={n} value={n + 1}>
                  {monthName(n + 1)}
                </MenuItem>
              ))}
            </TextField>
            {Object.entries(fields).map(([k, title]) => (
              <TextField
                key={k}
                label={title + ' (Rp)'}
                {...bind(k)}
                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 12 } }}
              />
            ))}
            <TextField
              multiline
              sx={wide}
              label="Dasar asumsi"
              {...bind('basis')}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Batal
        </Button>
        <Button variant="contained" disabled={busy || !valid} onClick={save}>
          Simpan asumsi
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Projection({ data, onSaved }) {
  const [scope, setScope] = useState('all');
  const [edit, setEdit] = useState(null);
  const months = staffingBudgetMonths(data, scope);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      months.findIndex((m) => m.additions.length || m.employees)
    )
  );
  const selected = months[index];
  const branchName = (id) => data.branches.find((b) => b.id === id)?.name;
  const first = months.find((m) => m.vacancies);
  const plans = [...new Map(months.flatMap((m) => m.additions).map((v) => [v.id, v])).values()];
  const incomplete = months.filter((m) => m.total == null).length;
  const annual = (key) =>
    months.every(
      (m) =>
        m[key] != null &&
        (!['wage', 'recruitment'].includes(key) || m.additions.every((v) => v[key] != null))
    )
      ? money(months.reduce((sum, m) => sum + Math.round(m[key] * 100), 0) / 100)
      : '—';
  return (
    <>
      <Row>
        <TextField
          size="small"
          select
          label="Cakupan"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          sx={{ minWidth: 215, maxWidth: '100%' }}
        >
          <MenuItem value="all">Semua sesuai mandat</MenuItem>
          {data.branches.map((b) => (
            <MenuItem key={scopeId(b.id)} value={scopeId(b.id)}>
              {b.name}
            </MenuItem>
          ))}
        </TextField>
        <Typography variant="body2">
          {first
            ? 'Lowongan pertama dalam periode · ' + label(first.month)
            : 'Tidak ada lowongan dari usulan disetujui'}
        </Typography>
      </Row>
      <Panel
        title="Dampak pada tahun ajaran"
        subtitle="Tambahan biaya mencakup lowongan dan rekrutmen dari usulan disetujui. Kekurangan tenaga yang belum diusulkan belum masuk anggaran."
      >
        <Row sx={{ justifyContent: 'space-between', gap: 2 }}>
          {[
            ['Upah lowongan', annual('wage')],
            ['Biaya rekrut', annual('recruitment')],
            ['Tambahan biaya', annual('additional')],
            ['Total proyeksi 12 bulan', annual('total')],
          ].map(([title, amount]) => (
            <Box key={title}>
              <Typography variant="body2" color="text.secondary">
                {title}
              </Typography>
              <Typography variant="h6">{amount}</Typography>
            </Box>
          ))}
        </Row>
      </Panel>
      <Panel
        title="Anggaran bulanan"
        subtitle="Pilih bulan untuk melihat pembagian biaya. Kolom eksisting dan asumsi menampilkan subtotal yang tersedia. Total hanya muncul jika komponen lengkap."
      >
        {incomplete > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {incomplete} bulan belum lengkap. Tanda — berarti data belum tersedia.
          </Alert>
        )}
        <DataTable
          sticky
          headers={[
            'Bulan',
            'Pegawai unik',
            'Eksisting',
            'Lowongan',
            'Asumsi upah',
            'Rekrut',
            'Tambahan biaya',
            'Total proyeksi',
            'Status',
          ]}
          rows={months.map((m, i) => [
            <Button
              size="small"
              variant={i === index ? 'contained' : 'text'}
              onClick={() => setIndex(i)}
            >
              {label(m.month)}
            </Button>,
            m.employees || '—',
            money(m.existing),
            m.vacancies,
            money(m.wage),
            money(m.recruitment),
            money(m.additional),
            <strong>{money(m.total)}</strong>,
            m.issues[0] ?? 'Lengkap',
          ])}
        />
      </Panel>
      <Panel
        title={'Rincian · ' + label(selected.month)}
        subtitle="Biaya eksisting mengikuti jam alokasi di lokasi kerja. Pegawai tanpa alokasi tidak masuk perhitungan."
      >
        {selected.issues.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {selected.issues.join(' · ')}
          </Alert>
        )}
        <DataTable
          headers={['Pegawai', 'Cabang', 'Jabatan', 'Jam alokasi', 'Sumber', 'Biaya teralokasi']}
          empty="Belum ada alokasi harian pada bulan ini."
          rows={selected.allocations.map((a) => [
            a.name ?? 'Nama tidak tersedia',
            branchName(a.branch),
            a.role,
            fmt(a.hours),
            [
              sources[a.source] ?? 'Belum tersedia',
              a.covered < a.calendar_days && ['base', 'fixed'].includes(a.source)
                ? `Prorata ${a.covered}/${a.calendar_days} hari`
                : null,
              a.provisional && 'Kontrak belum terverifikasi',
            ].filter(Boolean).join(' · '),
            money(a.cost),
          ])}
        />
        <Typography variant="subtitle1" sx={{ mt: 3 }}>
          Tambahan dari usulan disetujui
        </Typography>
        <DataTable
          headers={[
            'Cakupan',
            'Jabatan',
            'Posisi',
            'Sudah ditautkan',
            'Lowongan',
            'Grade SSU',
            'Titik tengah',
            'Asumsi upah',
            'Rekrut',
          ]}
          empty="Tidak ada usulan yang berlaku bulan ini."
          rows={selected.additions.map((v) => [
            branchName(v.branch),
            v.role,
            v.seats,
            v.linked,
            v.quantity,
            v.rate ? v.rate.grade + ' · v' + v.rate.version : '—',
            money(v.rate?.midpoint),
            money(v.wage),
            money(v.recruitment),
          ])}
        />
      </Panel>
      <Panel
        title="Asumsi per usulan"
        subtitle="Tarif lowongan merupakan asumsi perencanaan. Biaya rekrut hanya pada bulan pertama usulan berlaku. Mengubah asumsi tidak mengubah keputusan payroll."
      >
        <DataTable
          headers={[
            'Jabatan',
            'Cakupan',
            'Usulan',
            'Wilayah',
            'Tunjangan',
            'BPJS lembaga',
            'THR',
            'Rekrut',
            'Versi',
            'Tindakan',
          ]}
          empty="Belum ada usulan disetujui dengan jadwal dalam tahun ajaran ini."
          rows={plans.map((v) => [
            v.role,
            branchName(v.branch),
            v.id.slice(0, 8),
            v.assumptions?.region ?? '—',
            money(v.assumptions?.allowance),
            money(v.assumptions?.bpjs),
            v.assumptions
              ? money(v.assumptions.thr) + ' · ' + monthName(v.assumptions.thrMonth)
              : '—',
            money(v.assumptions?.recruit),
            v.revision || '—',
            v.editable && v.quantity > 0 ? (
              <Button size="small" onClick={() => setEdit(v)}>
                {v.revision ? 'Revisi asumsi' : 'Isi asumsi'}
              </Button>
            ) : v.quantity ? (
              'Baca saja'
            ) : (
              'Terisi'
            ),
          ])}
        />
      </Panel>
      {edit && (
        <Assumptions
          item={edit}
          branch={branchName(edit.branch)}
          onClose={() => setEdit(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

export default function StaffingBudget({ year, onYear }) {
  const now = new Date();
  const y =
    year >= 2024 && year <= 2099 && Number.isInteger(year)
      ? year
      : now.getFullYear() - (now.getMonth() < 6 ? 1 : 0);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    hrisRpc('hris_staffing_budget', { p_year: y })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active)
          setError(
            e.cause?.code === 'PGRST202'
              ? 'Pasang SQL 64 setelah 63 untuk membuka anggaran upah.'
              : e.cause?.code === '42501'
                ? 'Perlu mandat manpower dan baca nominal pada cakupan yang sama.'
                : e.message
          );
      });
    return () => {
      active = false;
    };
  }, [y, reload]);
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="h4" component="h1">
            Anggaran Upah Manpower
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Proyeksi Juli–Juni dari alokasi harian dan usulan tenaga disetujui. Biaya payroll sudah
            termasuk dalam eksisting. Jangan menambahkannya kembali.
          </Typography>
        </Box>
        <Row>
          <TextField
            select
            size="small"
            label="Tahun ajaran"
            value={y}
            onChange={(e) => {
              setNotice('');
              onYear(Number(e.target.value));
            }}
          >
            {Array.from({ length: 76 }, (_, i) => (
              <MenuItem key={i} value={2024 + i}>
                {2024 + i}/{2025 + i}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="outlined"
            onClick={() => {
              setNotice('');
              setReload((n) => n + 1);
            }}
          >
            Muat ulang
          </Button>
          <Button href={paths.dashboard.staffingMap + '?tahun=' + y}>Perencanaan pegawai</Button>
          <Button href={paths.dashboard.payrollBudget}>Rekap payroll</Button>
        </Row>
        {notice && <Alert severity="success">{notice}</Alert>}
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : data?.year === y ? (
          <Projection
            data={data}
            onSaved={() => {
              setNotice('Asumsi disimpan.');
              setReload((n) => n + 1);
            }}
          />
        ) : (
          <LoadingScreen />
        )}
      </Stack>
    </DashboardContent>
  );
}
