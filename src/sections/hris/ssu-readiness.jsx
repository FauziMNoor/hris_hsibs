import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router';

import {
  Box,
  Tab,
  Tabs,
  Alert,
  Stack,
  Button,
  Divider,
  TextField,
  Typography,
} from '@mui/material';

import { wageSections } from 'src/routes/dashboard-sections';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { loadReadiness } from 'src/lib/hris/ssu-readiness';

import { Row, Tag, Panel } from './ssu-shared';

const labels = {
  block: 'Penghambat',
  unknown: 'Belum terverifikasi',
  review: 'Perlu tinjauan',
  ok: 'Lolos',
};
const colors = { block: 'error', unknown: 'default', review: 'warning', ok: 'success' };
const manual = [
  'Cocokkan skema penuh waktu, paruh waktu, honor per JP, dan amanah tambahan dengan perjanjian masing-masing.',
  'Kalibrasikan grade lintas unit dan periksa perbedaan penilaian dengan uraian jabatan.',
  'Verifikasi acuan upah, komponen tunjangan, perlindungan gaji lama dan pemberitahuan kepada pegawai.',
  'Cocokkan total biaya transisi dengan anggaran yang disetujui. Uji pemisahan akses, ekspor, pemulihan cadangan dan persetujuan dengan akun berbeda.',
];
export function Readiness() {
  const [mode, setMode] = useState('system');
  return (
    <DashboardContent>
      <Stack spacing={2.5}>
        <Typography variant="h4">Audit kesiapan SSU</Typography>
        <Tabs value={mode} onChange={(_, value) => setMode(value)}>
          <Tab value="system" label="Kesiapan sistem" />
          <Tab value="internal" label="Data internal" />
        </Tabs>
        {mode === 'system' ? <SystemChecks /> : <InternalReadiness />}
      </Stack>
    </DashboardContent>
  );
}

const controls = {
  api: 'Fungsi SSU tersedia untuk akun terautentikasi dan tertutup bagi akses anonim',
  rls: 'Keamanan tingkat baris aktif dan akses langsung ke tabel dibatasi',
  audit: 'Pencatatan perubahan aktif pada tabel SSU',
  guard: 'Pengaman konflik kepentingan dan periode gaji aktif',
};

function SystemChecks() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    hrisRpc('hris_ssu_system_checks')
      .then((data) => {
        if (live) setResult(data ?? {});
      })
      .catch((err) => {
        if (live)
          setError(
            err.cause?.code === 'PGRST202'
              ? 'Pemeriksaan sistem belum tersedia. Pastikan migrasi 34 sudah terpasang dan skema API sudah dimuat ulang.'
              : err.message
          );
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  const passed = Object.keys(controls).every((key) => result?.[key] === true);
  return (
    <Stack spacing={2}>
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="h6">Instalasi database HRIS</Typography>
        <Button
          variant="outlined"
          disabled={!result && !error}
          onClick={() => {
            setResult(null);
            setError('');
            retry((n) => n + 1);
          }}
        >
          Periksa ulang
        </Button>
      </Row>
      <Typography color="text.secondary" variant="body2">
        Pemeriksaan ini hanya membaca konfigurasi teknis. Kelengkapan data pegawai dan persetujuan
        kebijakan diperiksa terpisah di Data internal.
      </Typography>
      {error && <Alert severity="warning">Status belum terverifikasi. {error}</Alert>}
      {!result && !error && <Typography>Memeriksa database…</Typography>}
      {result && (
        <>
          <Alert severity={passed ? 'success' : 'warning'}>
            {passed
              ? 'Semua pemeriksaan instalasi lulus.'
              : 'Ada kontrol yang belum terverifikasi. Periksa migrasi dan izin database sebelum penetapan.'}
          </Alert>
          {Object.entries(controls).map(([key, label]) => (
            <Row key={key}>
              <Tag color={result[key] === true ? 'success' : 'warning'}>
                {result[key] === true
                  ? 'Lulus'
                  : result[key] === false
                    ? 'Gagal'
                    : 'Belum terverifikasi'}
              </Tag>
              <Typography variant="body2">{label}</Typography>
            </Row>
          ))}
        </>
      )}
    </Stack>
  );
}

function InternalReadiness() {
  const [, navigate] = useSearchParams();
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const [filter, setFilter] = useState('all');
  const [query, search] = useState('');
  useEffect(() => {
    let live = true;
    loadReadiness(hrisRpc)
      .then((value) => {
        if (live) setReport(value);
      })
      .catch((err) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  const term = query.toLocaleLowerCase('id').trim();
  const checks = (report?.checks ?? [])
    .filter((c) => filter === 'all' || filter === c.status)
    .map((c) => ({
      ...c,
      items: c.label.toLowerCase().includes(term)
        ? c.items
        : c.items.filter((s) => s.toLowerCase().includes(term)),
    }))
    .filter((c) => c.label.toLowerCase().includes(term) || c.items.length)
    .sort((a, b) => Object.keys(labels).indexOf(a.status) - Object.keys(labels).indexOf(b.status));
  return (
    <Stack spacing={2.5}>
      <Row sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="h6">Kelengkapan data dan konfigurasi</Typography>
          <Typography variant="body2" color="text.secondary">
            Data tersimpan di HRIS dan master aktif HIBRO · tanpa perubahan data
          </Typography>
        </Box>
        <Button
          variant="contained"
          disabled={!report && !error}
          onClick={() => {
            setReport(null);
            setError('');
            setFilter('all');
            search('');
            retry((n) => n + 1);
          }}
        >
          Periksa ulang
        </Button>
      </Row>
      {error && <Alert severity="error">Audit tidak dapat dimuat. {error}</Alert>}
      {!report && !error && <Typography>Memeriksa data sesuai mandat…</Typography>}
      {report && (
        <>
          <Panel
            title={'Data internal · ' + report.outcome}
            subtitle={
              new Date(report.checked).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) +
              ' WIB · ' +
              report.branches.join(', ')
            }
          >
            <Row>
              <Tag color="info">{report.employees} pegawai unik</Tag>
              <Tag>
                {report.rated == null
                  ? report.jobs + ' jabatan'
                  : report.rated + ' dari ' + report.jobs + ' jabatan dinilai di draf'}
              </Tag>
              <Tag color={report.version ? 'success' : 'default'}>
                {report.version
                  ? 'Kebijakan v' + report.version
                  : 'Kebijakan aktif belum terkonfirmasi'}
              </Tag>
            </Row>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4,1fr)' },
                gap: 1,
                mt: 2,
              }}
            >
              {Object.entries(labels).map(([k, v]) => (
                <Button
                  key={k}
                  color={colors[k] === 'default' ? 'inherit' : colors[k]}
                  variant={filter === k ? 'contained' : 'soft'}
                  aria-pressed={filter === k}
                  onClick={() => setFilter(filter === k ? 'all' : k)}
                  sx={{ py: 1.5, flexDirection: 'column' }}
                >
                  <Typography component="span" variant="h4">
                    {report.totals[k]}
                  </Typography>
                  {v}
                </Button>
              ))}
            </Box>
          </Panel>
          {(!report.whole || !report.nominal || report.limited) && (
            <Alert severity="info">
              {(!report.whole || !report.nominal) &&
                'Hasil hanya mencakup data yang diizinkan. Kelengkapan nominal seluruh lembaga belum dapat dipastikan. '}
              {report.limited &&
                'Mode terbatas. Migrasi 34 diperlukan untuk memeriksa pegawai tanpa cabang, duplikasi seluruh lembaga dan ketidaksesuaian cabang penetapan.'}
            </Alert>
          )}
          <Panel
            title="Hasil pemeriksaan"
            subtitle="Jumlah pada kartu menunjukkan jenis pemeriksaan. Pilih kartu untuk menyaring hasil. Buka rincian untuk melihat data yang perlu diperiksa."
          >
            <Row sx={{ mb: 2 }}>
              <TextField
                label="Cari pemeriksaan, pegawai atau jabatan"
                size="small"
                value={query}
                onChange={(e) => search(e.target.value)}
                sx={{ flex: 1, minWidth: 230 }}
              />
              <Button
                onClick={() => {
                  setFilter('all');
                  search('');
                }}
              >
                Semua ({report.checks.length})
              </Button>
            </Row>
            <Stack divider={<Divider />} spacing={1.5}>
              {!checks.length && <Typography>Tidak ada hasil untuk filter ini.</Typography>}
              {checks.map((c) => (
                <Box key={c.label}>
                  <Row sx={{ justifyContent: 'space-between' }}>
                    <Box sx={{ flex: 1, minWidth: 210 }}>
                      <Row>
                        <Tag color={colors[c.status]}>{labels[c.status]}</Tag>
                        <Typography variant="subtitle2">{c.label}</Typography>
                      </Row>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {c.detail}
                      </Typography>
                    </Box>
                    {c.tab && c.status !== 'ok' && (
                      <Button size="small" onClick={() => navigate({ tab: c.tab })}>
                        {wageSections.find((x) => x.id === c.tab)?.label}
                      </Button>
                    )}
                  </Row>
                  {c.items.length > 0 && (
                    <Box component="details" key={term} open={!!term || undefined} sx={{ mt: 1 }}>
                      <Typography
                        component="summary"
                        variant="body2"
                        sx={{ cursor: 'pointer', color: 'primary.main' }}
                      >
                        Rincian ({c.items.length})
                      </Typography>
                      <Box component="ul" sx={{ my: 1, maxHeight: 250, overflow: 'auto' }}>
                        {c.items.map((item, i) => (
                          <Typography key={i} component="li" variant="body2">
                            {item}
                          </Typography>
                        ))}
                      </Box>
                    </Box>
                  )}
                </Box>
              ))}
            </Stack>
          </Panel>
          <Panel
            title="Verifikasi manual sebelum penerapan"
            subtitle="Pemeriksaan berikut berada di luar hitungan otomatis."
          >
            <Stack spacing={1}>
              {manual.map((line, i) => (
                <Typography key={line} variant="body2">
                  {i + 1}. {line}
                </Typography>
              ))}
            </Stack>
          </Panel>
        </>
      )}
    </Stack>
  );
}
