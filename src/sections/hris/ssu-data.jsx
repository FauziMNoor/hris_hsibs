import { useState } from 'react';

import { Box, Alert, Stack, Button, TextField, Typography } from '@mui/material';

import { edu, sum, areas, grade, score, states, ranges, calculate } from 'src/lib/hris/calc/ssu';

import { SalaryDialog } from './ssu-salary-dialog';
import { SalaryHistory } from './ssu-salary-history';
import { Row, Tag, fmt, grid, Panel, money, Select, DataTable, PersonCode } from './ssu-shared';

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
      subtitle="Satu baris per pegawai, termasuk yang bertugas di beberapa cabang. Pokok berasal dari penetapan HRIS yang berlaku pada tanggal acuan."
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
        headers={
          !d.source.canRead
            ? ['Pegawai', 'Cabang HIBRO', 'Grade simulasi', '']
            : [
                'Pegawai',
                'Cabang',
                'Pendidikan',
                'Mulai kerja',
                'Grade / Step',
                'Pokok disetujui',
                'Target simulasi',
                'Status',
                '',
              ]
        }
        alignFrom={4}
        empty="Tidak ada pegawai yang cocok."
        rows={list.map((x) =>
          !d.source.canRead
            ? [
                <PersonCode person={x} d={d} />,
                x.branches.join(', '),
                x.g == null ? 'Belum dinilai' : 'G' + (x.g + 1),
                <Button size="small" onClick={() => edit('person', x.i)}>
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
                <Stack alignItems="flex-end">
                  {money(x.pay)}
                  {x.canRead && readable.length > 0 && (
                    <Button
                      size="small"
                      aria-label={'Riwayat gaji ' + x.name}
                      onClick={() => setHistory({ person: x, branches: readable })}
                    >
                      Riwayat gaji
                    </Button>
                  )}
                  {!!editable(x).length && (
                    <Button
                      size="small"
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
                <Button size="small" onClick={() => edit('person', x.i)}>
                  Rincian
                </Button>,
              ]
        )}
      />
    </Panel>
  );
}

export function Jobs({ d, rows, edit }) {
  return (
    <Panel
      title="Evaluasi jabatan"
      subtitle="Nilai tiap faktor pada level 1–5. Perubahan berlaku untuk semua pegawai pada jabatan itu."
      action={
        <Button variant="outlined" onClick={() => edit('factors')}>
          Faktor & bobot
        </Button>
      }
    >
      <DataTable
        headers={[
          'Jabatan',
          ...d.factors.map((f) => (
            <Stack>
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

export function Parameters({ d, edit }) {
  return (
    <>
      <Box sx={grid}>
        <Panel
          title="Acuan wilayah"
          subtitle="Acuan G1 dalam rupiah"
          action={
            <Button variant="contained" color="primary" onClick={() => edit('parameters')}>
              Edit parameter
            </Button>
          }
        >
          <DataTable
            headers={['Wilayah', 'Acuan aktif']}
            rows={areas.map((label, i) => [label, fmt(d.umk[i])])}
          />
        </Panel>
        <Panel title="Struktur dan masa kerja">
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
          <Button variant="outlined" onClick={() => edit('bounds')}>
            Atur grade
          </Button>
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

export function Scenarios({ d, rows, snaps, canManage, edit, restore, remove, exportFile }) {
  const total = sum(rows, 'newpay');
  return (
    <>
      <Alert severity="info">
        Skenario HRIS menyimpan parameter, grade, faktor, dan penilaian jabatan. Perbandingan
        dihitung ulang dengan data pegawai yang tersedia saat ini.
      </Alert>
      <Panel
        title="Perbandingan skenario"
        subtitle="Selisih terhadap usulan aktif per bulan."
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
          rows={[{ name: 'Data aktif', d }, ...snaps].map(({ name, d: policy }, i) => {
            const value = sum(calculate(policy), 'newpay');
            return [
              name,
              policy.date,
              policy.staff.length,
              policy.bounds.length,
              fmt(policy.step) + '%',
              money(value),
              money(value == null || total == null ? null : value - total),
              i ? (
                <>
                  <Button onClick={() => restore(policy)}>Muat</Button>
                  {canManage && (
                    <Button color="error" onClick={() => remove(i - 1)}>
                      Arsipkan
                    </Button>
                  )}
                </>
              ) : (
                <Tag color="success">Aktif</Tag>
              ),
            ];
          })}
        />
      </Panel>
      <Panel
        title="Laporan dan parameter"
        subtitle="Excel menggunakan nomor urut tanpa nama. JSON hanya menyimpan parameter aktif. Daftar pegawai dan nominal tetap dibaca dari database."
      >
        <Row>
          <Button onClick={() => exportFile('xlsx')}>Ekspor Excel</Button>
          <Button onClick={() => exportFile('json')}>Unduh parameter JSON</Button>
        </Row>
      </Panel>
    </>
  );
}

export function Guide() {
  return (
    <>
      <Panel title="Mulai simulasi">
        <Stack spacing={1.5}>
          <Typography>
            1. Buka Parameter untuk memeriksa tanggal, acuan wilayah, dan anggaran. Simulasi memakai
            revisi yang disimpan di HRIS. Pastikan pilihan Kabupaten atau Kota Bekasi sesuai lokasi
            kerja.
          </Typography>
          <Typography>
            2. Periksa jabatan dan data aktif HIBRO sesuai mandat. Nilai jabatan untuk simulasi dan
            simpan wilayah acuan melalui Rincian pegawai. Penetapan pokok mengikuti keputusan
            Direktur yang berlaku.
          </Typography>
          <Typography>
            3. Bandingkan skenario tersimpan di Uji 30 tahun. Tinjau kekurangan di Anggaran dan
            simpan alternatif di Skenario & data. Unduh JSON untuk menyimpan parameter.
          </Typography>
        </Stack>
      </Panel>
      <Panel title="Cara menghitung">
        <Stack spacing={1.5}>
          <Typography>
            Skor jabatan adalah jumlah level dikali bobot persentase. Total bobot 100% menghasilkan
            skor 100–500. Batas atas tiap grade bersifat inklusif.
          </Typography>
          <Typography>
            Minimum G1 dibulatkan ke atas dari acuan wilayah. Minimum berikutnya naik sesuai jarak
            antar-grade. Maksimum mengikuti lebar rentang. Pembulatan dilakukan di tiap tahap, titik
            tengah dibulatkan ke rupiah.
          </Typography>
          <Typography>
            Step 1 dimulai saat masuk. Setiap interval tahun penuh menambah satu step hingga batas
            jumlah step. Target = minimum × [1 + (step − 1) × tarif step + tambahan pendidikan],
            dibulatkan dan dibatasi maksimum grade.
          </Typography>
          <Typography>
            Usulan mempertahankan pokok yang lebih tinggi dari target. Selisih acuan wilayah
            diperiksa terpisah. Pegawai di bawah target individu tetap ditandai meski pokoknya sudah
            di atas minimum grade.
          </Typography>
        </Stack>
      </Panel>
      <Alert severity="info">
        Hasil simulasi memerlukan peninjauan dan persetujuan Direktur sebelum digunakan untuk
        rencana resmi. Simulasi tidak menjalankan payroll atau mengubah HIBRO.
      </Alert>
    </>
  );
}
