import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Dialog,
  Tooltip,
  TextField,
  IconButton,
  Typography,
  DialogTitle,
  DialogActions,
  DialogContent,
  useMediaQuery,
} from '@mui/material';

import { edu, sum, areas, grade, score, states, ranges, calculate } from 'src/lib/hris/calc/ssu';

import { Iconify } from 'src/components/iconify';

import { Career } from './ssu-overview';
import { RubricProposal } from './ssu-rubric';
import { Consultation } from './ssu-governance';
import { IndividualNotice } from './ssu-documents';
import { SalaryDialog } from './ssu-salary-dialog';
import { SalaryHistory } from './ssu-salary-history';
import { Row, Tag, fmt, grid, Panel, money, Select, DataTable, PersonCode } from './ssu-shared';

const compactButton = { minWidth: 0, px: 0.75, py: 0.25, fontSize: 12, lineHeight: 1.6 };

const rosterColumns = [
  { label: 'Pegawai', width: '17%' },
  { label: 'Cabang', width: '9%' },
  { label: 'Pendidikan', width: '8%', align: 'center' },
  { label: 'Mulai kerja', width: '9%', align: 'center' },
  { label: 'Grade / Step', width: '8%', align: 'center' },
  { label: 'Pokok disetujui', width: '21%' },
  { label: 'Target kebijakan', width: '10%', align: 'right' },
  { label: 'Status', width: '12%' },
  { label: 'Aksi', width: '6%', align: 'center' },
];

const rosterColumnsWithoutPay = [
  { label: 'Pegawai', width: '44%' },
  { label: 'Cabang HIBRO', width: '24%' },
  { label: 'Grade kebijakan', width: '20%', align: 'center' },
  { label: 'Aksi', width: '12%', align: 'center' },
];

export function Roster({ rows, d, edit, initialFilter }) {
  const [history, setHistory] = useState(null);
  const [salary, setSalary] = useState(null);
  const [notice, setNotice] = useState('');
  const [branch, setBranch] = useState(0),
    [query, setQuery] = useState(''),
    [filter, setFilter] = useState(initialFilter === 'umk' ? 4 : 0);
  const editable = (person) =>
    person.salaryBranches.filter((b) => !branch || b.name === d.source.branches[branch - 1]);
  const readable = d.source.historyBranches.filter(
    (b) => !branch || b.name === d.source.branches[branch - 1]
  );
  const noticeBranch = (x) => readable.find((b) => x.branches.includes(b.name))?.id;
  const list = rows.filter(
    (x) =>
      (!branch || x.branches.includes(d.source.branches[branch - 1])) &&
      (!filter ||
        (filter <= 3 && x.status != null && filter === x.status + 1) ||
        (filter === 4 && x.under) ||
        (filter === 5 && (d.minBaseShare == null ? x.fixed == null : x.ratio)) ||
        (filter === 6 && x.capped) ||
        (filter === 7 && x.missing.length)) &&
      [x.name, d.jobs[x.j]?.n].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <Panel
      title="Pegawai aktif HIBRO"
      subtitle="Pokok mengikuti penetapan yang berlaku hari ini. Target mengikuti kebijakan yang disahkan Direktur. Perubahan simulasi tidak mengubah keduanya."
    >
      {history && (
        <SalaryHistory
          person={history.person}
          branches={history.branches}
          date={d.date}
          onClose={() => setHistory(null)}
        />
      )}
      {salary && (
        <SalaryDialog
          person={salary}
          date={d.date}
          onClose={() => setSalary(null)}
          onSaved={(message) => {
            setSalary(null);
            setNotice(message);
          }}
        />
      )}
      {notice && (
        <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>
          {notice}
        </Alert>
      )}
      <Row>
        <TextField
          size="small"
          type="search"
          sx={{ flex: '1 1 220px' }}
          label="Cari nama atau jabatan"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          label="Cabang"
          items={['Semua cabang', ...d.source.branches]}
          value={branch}
          onChange={setBranch}
        />
        {d.source.canRead && (
          <Select
            label="Status"
            items={[
              'Semua status',
              ...states,
              'Cek UMK',
              d.minBaseShare == null ? 'Tunjangan belum tersedia' : 'Cek porsi pokok',
              'Batas skala',
              'Belum lengkap',
            ]}
            value={filter}
            onChange={setFilter}
          />
        )}
      </Row>
      <Typography variant="body2" sx={{ my: 2 }}>
        {list.length} pegawai unik{' '}
        {d.source.canRead &&
          ' · ' + list.filter((x) => !x.missing.length).length + ' dapat dihitung'}
      </Typography>
      <DataTable
        sticky
        headers={d.source.canRead ? rosterColumns : rosterColumnsWithoutPay}
        sx={{
          width: '100%',
          minWidth: d.source.canRead ? 1040 : 560,
          tableLayout: 'fixed',
          whiteSpace: 'normal',
          overflowWrap: 'anywhere',
          '& td, & th': { px: 1, verticalAlign: 'middle' },
          '& th': { boxSizing: 'border-box' },
          '& .MuiChip-root': { height: 'auto', minHeight: 24 },
          '& .MuiChip-label': { whiteSpace: 'normal', py: 0.25 },
        }}
        empty="Tidak ada pegawai yang cocok."
        rows={list.map((x) =>
          !d.source.canRead
            ? [
                <PersonCode person={x} d={d} />,
                x.branches.join(', '),
                x.g == null ? 'Belum dinilai' : 'G' + (x.g + 1),
                <Button size="small" sx={compactButton} onClick={() => edit('person', x.i)}>
                  Rincian
                </Button>,
              ]
            : [
                <PersonCode person={x} d={d} />,
                x.branches.join(', '),
                edu[x.e] ?? '—',
                x.start ?? '—',
                [x.g == null ? '—' : 'G' + (x.g + 1), x.t == null ? '—' : 'S' + (x.t + 1)].join(
                  ' / '
                ),
                <Stack
                  direction="row"
                  alignItems="center"
                  sx={{ flexWrap: 'wrap', gap: 0.75, whiteSpace: 'nowrap' }}
                >
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 700,
                      px: 0.75,
                      py: 0.25,
                      borderRadius: 0.75,
                      bgcolor: x.pay == null ? 'warning.lighter' : 'success.lighter',
                      color: x.pay == null ? 'warning.dark' : 'success.dark',
                    }}
                  >
                    {money(x.pay)}
                  </Typography>
                  {x.canRead && readable.length > 0 && (
                    <Tooltip title="Riwayat gaji">
                      <IconButton
                        size="small"
                        color="primary"
                        sx={{ p: 0.25 }}
                        aria-label={'Riwayat gaji ' + x.name}
                        onClick={() => setHistory({ person: x, branches: readable })}
                      >
                        <Iconify icon="solar:clock-circle-outline" width={18} />
                      </IconButton>
                    </Tooltip>
                  )}
                  {x.canRead && noticeBranch(x) && (
                    <IndividualNotice
                      key={x.employeeId}
                      employee={x.employeeId}
                      branch={noticeBranch(x)}
                      iconOnly
                    />
                  )}
                  {!!editable(x).length && (
                    <Button
                      size="small"
                      variant={x.pay == null ? 'contained' : 'outlined'}
                      color={x.pay == null ? 'warning' : 'primary'}
                      sx={compactButton}
                      onClick={() => {
                        setNotice('');
                        setSalary({ ...x, salaryBranches: editable(x) });
                      }}
                    >
                      {x.pay == null ? 'Input gaji' : 'Edit gaji'}
                    </Button>
                  )}
                </Stack>,
                money(x.target),
                x.missing.length ? (
                  <Tag color="warning">{x.missing[0]}</Tag>
                ) : (
                  <Tag color={['warning', 'success', 'secondary'][x.status]}>
                    {states[x.status]}
                  </Tag>
                ),
                <Button size="small" sx={compactButton} onClick={() => edit('person', x.i)}>
                  Rincian
                </Button>,
              ]
        )}
      />
    </Panel>
  );
}

export function Jobs({ d, rows, edit, canManage, dirty, startRubric }) {
  const rated = d.jobs.filter((j) => score(j, d) != null).length;
  return (
    <Panel
      title="Evaluasi jabatan"
      subtitle={
        rated +
        ' dari ' +
        d.jobs.length +
        ' jabatan dinilai · Skor = jumlah level × bobot tiap faktor.'
      }
      action={
        <>
          <RubricProposal d={d} canManage={canManage} dirty={dirty} startRubric={startRubric} />
          <Button variant="outlined" onClick={() => edit('factors')}>
            Faktor & bobot
          </Button>
        </>
      }
    >
      <Alert severity="info" sx={{ mb: 2 }}>
        Nilai tanggung jawab yang melekat pada jabatan. Gunakan uraian tugas, jadwal dan prosedur
        sebagai bukti. Jika bukti belum cukup, biarkan jabatan belum dinilai.
      </Alert>
      <DataTable
        headers={[
          'Jabatan',
          ...d.factors.map((f) => (
            <Stack sx={{ whiteSpace: 'normal', minWidth: 105, maxWidth: 150 }}>
              {f.n}
              <small>{f.w}%</small>
            </Stack>
          )),
          'Skor',
          'Grade',
          'Pegawai',
          '',
        ]}
        rows={d.jobs.map((j, i) => [
          [j.n, j.branch].filter(Boolean).join(' · '),
          ...j.l.map((level) => level ?? '—'),
          score(j, d) ?? '—',
          grade(j, d) == null ? (
            <Tag>Belum dinilai</Tag>
          ) : (
            <Tag color="info">G{grade(j, d) + 1}</Tag>
          ),
          rows.filter((x) => x.j === i).length,
          <Button size="small" onClick={() => edit('job', i)}>
            Nilai
          </Button>,
        ])}
      />
    </Panel>
  );
}

function ProjectionButton({ d, edit, view, snaps, restore }) {
  const [projectionOpen, setProjectionOpen] = useState(false);
  const smallScreen = useMediaQuery((theme) => theme.breakpoints.down('sm'));
  const closeProjection = () => setProjectionOpen(false);
  return (
    <>
      <Button variant="outlined" aria-haspopup="dialog" onClick={() => setProjectionOpen(true)}>
        Uji Proyeksi 30 Tahun
      </Button>
      <Dialog
        open={projectionOpen}
        onClose={closeProjection}
        fullWidth
        fullScreen={smallScreen}
        maxWidth="lg"
        aria-labelledby="ssu-projection-title"
      >
        <DialogTitle id="ssu-projection-title">Uji Proyeksi 30 Tahun</DialogTitle>
        <DialogContent dividers sx={{ bgcolor: 'background.neutral', px: { xs: 1.5, sm: 3 } }}>
          <Stack spacing={2}>
            <Career
              d={d}
              view={view}
              snaps={snaps}
              restore={restore}
              edit={(type) => {
                closeProjection();
                edit(type);
              }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={closeProjection}>
            Tutup
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export function Parameters({ d, edit, view, snaps, restore }) {
  return (
    <>
      <Box sx={grid}>
        <Panel
          title="Acuan wilayah"
          subtitle={'Acuan G1 simulasi · ' + d.date.slice(0, 4) + ' · Rupiah'}
          action={
            edit && (
              <Button variant="contained" color="primary" onClick={() => edit('parameters')}>
                Edit parameter
              </Button>
            )
          }
        >
          <DataTable
            headers={['Wilayah', 'Acuan wilayah']}
            rows={areas.map((label, i) => [label, fmt(d.umk[i])])}
          />
        </Panel>
        <Panel
          title="Struktur dan masa kerja"
          action={
            view && (
              <ProjectionButton d={d} view={view} edit={edit} snaps={snaps} restore={restore} />
            )
          }
        >
          <Stack spacing={1.5}>
            {[
              ...ranges.map(([k, label]) => [label, fmt(d[k]) + '%']),
              ['Pembulatan', money(d.unit)],
              [
                'Ambang porsi pokok',
                d.minBaseShare == null ? 'Belum ditetapkan' : fmt(d.minBaseShare) + '%',
              ],
              ['Jadwal', d.limit + ' step · setiap ' + d.interval + ' tahun'],
              ['Plafon bulanan', d.budget ? money(d.budget) : 'Tanpa plafon'],
              ['Pertumbuhan plafon', fmt(d.budgetGrowth) + '% per tahun'],
              ['Kenaikan acuan', fmt(d.growth) + '% per tahun'],
            ].map(([label, v]) => (
              <Row key={label} sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">{label}</Typography>
                <Typography variant="subtitle2">{v}</Typography>
              </Row>
            ))}
          </Stack>
        </Panel>
      </Box>
      <Panel
        title="Batas skor"
        subtitle="Skor batas atas masih termasuk dalam grade tersebut."
        action={
          edit && (
            <Button variant="outlined" onClick={() => edit('bounds')}>
              Atur grade
            </Button>
          )
        }
      >
        <Row>
          {d.bounds.map((b, i) => (
            <Tag color="info" key={i}>
              G{i + 1} · {i ? d.bounds[i - 1] + 1 : 100}–{b}
            </Tag>
          ))}
        </Row>
      </Panel>
      <Panel
        title="Tambahan pendidikan"
        subtitle="Persentase dari minimum grade. Isi 0% bila pendidikan sudah terwakili dalam skor jabatan."
      >
        <Row>
          {edu.map((label, i) => (
            <Tag key={label}>
              {label} · {fmt(d.bonus[i])}%
            </Tag>
          ))}
        </Row>
      </Panel>
    </>
  );
}

export function Scenarios({
  d,
  rows,
  snaps,
  canManage,
  edit,
  restore,
  remove,
  exportFile,
  submitPolicy,
  go,
}) {
  const total = sum(rows, 'newpay');
  const [proposal, setProposal] = useState(null);
  return (
    <>
      {proposal && (
        <Consultation
          scenario={proposal}
          staff={d.staff}
          submit={submitPolicy}
          close={() => setProposal(null)}
        />
      )}
      <Alert
        severity="info"
        action={<Button onClick={() => go('policy')}>Kebijakan & riwayat</Button>}
      >
        Simpan model dengan nama baru, lalu ajukan ke Direktur. Hanya versi yang disahkan menjadi
        acuan rekomendasi gaji.
        {canManage && !submitPolicy && ' Pasang migrasi 32 untuk mengajukan skenario.'}
      </Alert>
      <Panel
        title="Perbandingan skenario"
        subtitle="Selisih terhadap draf simulasi per bulan dengan data pegawai saat ini."
        action={canManage && <Button onClick={() => edit('snapshot')}>Simpan skenario</Button>}
      >
        <DataTable
          headers={[
            'Skenario',
            'Tanggal',
            'Pegawai',
            'Grade',
            'Kenaikan',
            'Usulan / bulan',
            'Selisih',
            '',
          ]}
          rows={[{ name: 'Draf simulasi', d }, ...snaps].map(
            ({ name, d: policy, policyStatus, id, revision }, i) => {
              const value = sum(calculate(policy), 'newpay');
              return [
                i ? name + ' · r' + revision : name,
                policy.date,
                policy.staff.length,
                policy.bounds.length,
                fmt(policy.step) + '%',
                money(value),
                money(value == null || total == null ? null : value - total),
                i ? (
                  <>
                    <Button onClick={() => restore(policy)}>Muat</Button>
                    {policyStatus && (
                      <Tag color={policyStatus === 'active' ? 'success' : 'info'}>
                        {
                          {
                            active: 'Kebijakan aktif',
                            submitted: 'Menunggu Direktur',
                            returned: 'Dikembalikan',
                            superseded: 'Digantikan',
                          }[policyStatus]
                        }
                      </Tag>
                    )}
                    {canManage && !['submitted', 'active'].includes(policyStatus) && (
                      <>
                        {submitPolicy && (
                          <Button onClick={() => setProposal({ id, name, revision })}>
                            Ajukan ke Direktur
                          </Button>
                        )}
                        <Button color="error" onClick={() => remove(i - 1)}>
                          Arsipkan
                        </Button>
                      </>
                    )}
                  </>
                ) : (
                  <Tag color="warning">Simulasi</Tag>
                ),
              ];
            }
          )}
        />
      </Panel>
      <Panel
        title="Laporan dan parameter"
        subtitle="Excel menggunakan nomor urut tanpa nama. JSON hanya menyimpan parameter simulasi. Daftar pegawai dan nominal tetap dibaca dari database."
      >
        <Row>
          <Button onClick={() => exportFile('xlsx')}>Ekspor Excel</Button>
          <Button onClick={() => exportFile('json')}>Unduh parameter JSON</Button>
        </Row>
      </Panel>
    </>
  );
}
