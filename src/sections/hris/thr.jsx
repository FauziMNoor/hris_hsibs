import { useState, useEffect } from 'react';

import {
  Box,
  Tab,
  Chip,
  Tabs,
  Stack,
  Alert,
  Button,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { statuses } from 'src/lib/hris/fixed-allowances';
import { holidays, schedule, showDate, todayWib } from 'src/lib/hris/thr';

import { LoadingScreen } from 'src/components/loading-screen';

import { ThrDialog } from './thr-dialog';
import { Row, Panel, money, DataTable } from './ssu-shared';

const stateNames = { ...statuses, replaced: 'Digantikan' };

function Roster({ people, records, branches, open, view }) {
  const grouped = new Map();
  for (const r of records) {
    const key = r.employee + ':' + r.branch;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  return (
    <DataTable
      sticky
      headers={[
        'Pegawai',
        'Cabang',
        'Masuk HIBRO',
        'Tahun lalu',
        'Disetujui',
        'Usulan',
        'Tindakan',
      ]}
      alignFrom={3}
      empty="Tidak ada pegawai yang sesuai."
      rows={people.map((person) => {
        const branch = branches.get(person.branch);
        const history = grouped.get(person.id + ':' + person.branch) || [];
        const active = history.find((r) => r.status === 'approved');
        const latest = history[0];
        const working = ['draft', 'proposed', 'rejected'].includes(latest?.status) ? latest : null;
        return [
          <Box>
            {person.name}
            {!person.active && (
              <Typography variant="caption" display="block" color="warning.main">
                Nonaktif · periksa akhir kerja
              </Typography>
            )}
          </Box>,
          branch.name,
          showDate(person.start),
          money(person.previous),
          active ? (
            <Button size="small" onClick={() => view(active)}>
              {money(active.total)}
            </Button>
          ) : (
            'Belum ditetapkan'
          ),
          working ? (
            <Button size="small" onClick={() => view(working)}>
              {stateNames[working.status]}
            </Button>
          ) : (
            '—'
          ),
          branch.draft && working?.status !== 'proposed' ? (
            <Button
              size="small"
              variant="outlined"
              onClick={() =>
                open({ person, branch, active, record: working ?? active, edit: true })
              }
            >
              {working ? 'Lanjutkan' : active ? 'Koreksi' : 'Buat usulan'}
            </Button>
          ) : working || active ? (
            <Button size="small" onClick={() => view(working ?? active)}>
              {working?.canApproveOwn || working?.personalGrantId
                ? 'Tinjau usulan Anda'
                : working?.canDecide
                  ? 'Tinjau'
                  : 'Rincian'}
            </Button>
          ) : (
            '—'
          ),
        ];
      })}
    />
  );
}

function Guide() {
  return (
    <Box
      component="details"
      sx={{ typography: 'body2', '& summary': { cursor: 'pointer', fontWeight: 600 } }}
    >
      <summary>Panduan hak dan jadwal THR</summary>
      <Stack spacing={1} sx={{ mt: 1 }}>
        <div>
          Pilih hari raya pegawai atau gunakan kesepakatan tertulis. Periksa kalender resmi, masa
          kerja berkelanjutan dan riwayat pembayaran, termasuk saat pindah cabang atau pemberi
          kerja. Gunakan kejadian kedua hanya jika hari raya yang sama benar-benar berulang dalam
          satu tahun.
        </div>
        <div>
          Mulai satu bulan kerja, THR dihitung proporsional sampai 12 bulan. Setelah itu hak
          dasarnya satu bulan upah. HRIS memakai tanggal hari raya atau tanggal PHK yang lebih awal.
          Sisa hari dihitung menurut panjang interval antarulang bulan sebagai asumsi perencanaan.
          Periksa ketentuan lembaga yang lebih tinggi.
        </div>
        <div>
          Untuk PKWTT yang mengalami PHK oleh pemberi kerja dalam 30 hari sebelum hari raya pada
          tahun yang sama, periksa bukti PHK. PKWT yang berakhir sebelum hari raya perlu ditinjau
          terpisah. Daftar nonaktif terbatas pada pegawai dengan relasi cabang dan riwayat pokok
          HRIS terkait.
        </div>
        <div>
          Rencanakan satu pembayaran penuh dalam rupiah paling lambat H-7. Nominal adalah THR bruto.
          Status persetujuan tidak membuktikan transfer.
        </div>
        <div>
          Rujukan{' '}
          <a
            href="https://jdih.kemnaker.go.id/peraturan/detail/1207/peraturan-menteri-ketenagakerjaan-nomor-6-tahun-2016"
            target="_blank"
            rel="noreferrer"
          >
            Permenaker 6/2016
          </a>{' '}
          dan{' '}
          <a
            href="https://jdih.kemnaker.go.id/asset/data_puu/2026senaker003.pdf"
            target="_blank"
            rel="noreferrer"
          >
            SE THR tahun 2026
          </a>
          . Periksa edaran untuk tahun yang dipilih.
        </div>
      </Stack>
    </Box>
  );
}

export default function Thr() {
  const today = todayWib();
  const [year, setYear] = useState(today.slice(0, 4));
  const [cycle, setCycle] = useState(1);
  const [query, setQuery] = useState('');
  const [branchId, setBranchId] = useState('');
  const [tab, setTab] = useState('staff');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [reload, setReload] = useState(0);
  const [dialog, setDialog] = useState(null);
  const valid = /^[0-9]{4}$/.test(year) && Number(year) >= 2016 && Number(year) <= 2100;
  useEffect(() => {
    let active = true;
    setNotice(null);
    setData(null);
    setLoading(valid);
    if (!valid) return undefined;
    hrisRpc('hris_thr_workspace', { p_year: Number(year), p_cycle: cycle })
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (active)
          setNotice({
            severity: 'error',
            text:
              e.cause?.code === 'PGRST202'
                ? 'THR belum tersedia. Periksa pemasangan migrasi 44 setelah 43.'
                : e.message,
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year, cycle, valid, reload]);
  const branches = new Map(data?.branches.map((b) => [b.id, b]));
  const match = (r) =>
    (!branchId || r.branch === branchId) &&
    r.name.toLowerCase().includes(query.trim().toLowerCase());
  const people = data?.employees.filter(match) ?? [];
  const records = data?.records.filter(match) ?? [];
  const queue = records
    .filter((r) => r.status === 'proposed')
    .sort((a, b) => a.details.deadline.localeCompare(b.details.deadline));
  const { approved, months, total } = schedule(records);
  const view = (record) =>
    setDialog({
      record,
      person: { id: record.employee, name: record.name },
      branch: branches.get(record.branch),
    });
  const rows = tab === 'queue' ? queue : tab === 'pay' ? approved : records;
  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="h4" component="h1">
              THR Keagamaan
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Periksa hak pegawai dan rencanakan pembayaran penuh paling lambat tujuh hari sebelum
              hari raya.
            </Typography>
          </Box>
          <Button variant="outlined" onClick={() => setReload(reload + 1)}>
            Muat ulang
          </Button>
        </Row>
        <Row>
          <TextField
            size="small"
            label="Tahun hari raya"
            value={year}
            error={!valid}
            helperText={!valid ? '2016–2100' : ''}
            slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
            onChange={(e) => setYear(e.target.value)}
            sx={{ width: 145 }}
          />
          <TextField
            size="small"
            select
            label="Kejadian"
            value={cycle}
            onChange={(e) => setCycle(Number(e.target.value))}
            sx={{ minWidth: 190 }}
          >
            <MenuItem value={1}>Pertama</MenuItem>
            <MenuItem value={2}>Kedua · hari raya berulang</MenuItem>
          </TextField>
          <TextField
            size="small"
            select
            label="Cabang"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            sx={{ minWidth: 180, maxWidth: '100%' }}
          >
            <MenuItem value="">Semua cabang</MenuItem>
            {data?.branches.map((b) => (
              <MenuItem key={b.id} value={b.id}>
                {b.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Cari pegawai"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Row>
        <Guide />
        {cycle === 2 && (
          <Alert severity="info">
            Hanya untuk hari raya yang sama yang jatuh dua kali dalam satu tahun. Keputusan pertama
            harus sudah disetujui.
          </Alert>
        )}
        {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}
        {loading && <LoadingScreen />}
        {data && data.year === Number(year) && data.cycle === cycle && (
          <Panel
            title={'THR ' + year + ' · ' + approved.length + ' disetujui'}
            subtitle="Subtotal bruto sesuai filter dan kejadian terpilih."
            action={<Typography variant="h6">{money(total)}</Typography>}
          >
            <Tabs variant="scrollable" value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
              <Tab value="staff" label="Pegawai" />
              <Tab value="queue" label={'Menunggu Direktur (' + queue.length + ')'} />
              <Tab value="pay" label="Jadwal disetujui" />
              <Tab value="history" label="Riwayat" />
            </Tabs>
            {tab === 'staff' ? (
              <Roster
                people={people}
                records={data.records}
                branches={branches}
                open={setDialog}
                view={view}
              />
            ) : (
              <Stack spacing={2}>
                {tab === 'pay' && months.length > 0 && (
                  <Row>
                    {months.map((m) => (
                      <Chip
                        key={m.month}
                        label={m.month + ' · ' + m.count + ' pegawai · ' + money(m.total)}
                      />
                    ))}
                  </Row>
                )}
                <DataTable
                  headers={[
                    'Pegawai',
                    'Cabang',
                    'Hari raya',
                    'Batas H-7',
                    'Rencana bayar',
                    'THR bruto',
                    'Status',
                    'Tindakan',
                  ]}
                  alignFrom={5}
                  empty="Belum ada data untuk pilihan ini."
                  rows={rows.map((r) => {
                    const d = r.details;
                    return [
                      r.name,
                      branches.get(r.branch).name,
                      holidays[d.input.holiday] + ' · ' + showDate(d.input.date),
                      <Box>
                        {showDate(d.deadline)}
                        {(d.payDate > d.deadline || today > d.deadline) && (
                          <Typography variant="caption" color="warning.main" display="block">
                            {d.payDate > d.deadline ? 'Jadwal lewat H-7' : 'H-7 sudah berlalu'}
                          </Typography>
                        )}
                      </Box>,
                      showDate(d.payDate),
                      money(r.total),
                      <Chip size="small" label={stateNames[r.status]} />,
                      <Button size="small" onClick={() => view(r)}>
                        {r.canApproveOwn || r.personalGrantId
                          ? 'Tinjau usulan Anda'
                          : r.canDecide
                            ? 'Tinjau'
                            : 'Rincian'}
                      </Button>,
                    ];
                  })}
                />
              </Stack>
            )}
          </Panel>
        )}
      </Stack>
      {dialog && (
        <ThrDialog
          dialog={dialog}
          data={data}
          onClose={() => setDialog(null)}
          onSaved={(result, text) => {
            setData(result);
            setDialog(null);
            setNotice({ severity: 'success', text });
          }}
        />
      )}
    </DashboardContent>
  );
}
