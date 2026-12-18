import { useState } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Slider,
  Divider,
  Tooltip,
  TextField,
  Typography,
  InputAdornment,
} from '@mui/material';

import {
  edu,
  sum,
  areas,
  bands,
  scale,
  ranges,
  path30,
  audit30,
  compare30,
  projections,
  budgetSignal,
  ceilingBudget,
} from 'src/lib/hris/calc/ssu';

import {
  Tag,
  Row,
  fmt,
  grid,
  Panel,
  money,
  Filters,
  Metrics,
  DataTable,
  PersonCode,
  LinkButton,
} from './ssu-shared';

function Audit({ d, go }) {
  const { pass, n } = audit30(d);
  return (
    <Box
      sx={{
        px: 2.5,
        py: 2,
        borderRadius: 2,
        border: 1,
        borderColor: pass === n ? 'primary.main' : 'warning.main',
        bgcolor: pass === n ? 'rgba(0,167,111,.055)' : 'rgba(255,171,0,.07)',
      }}
    >
      <Row sx={{ justifyContent: 'space-between' }}>
        <Box>
          <Row>
            <Tag color={pass === n ? 'success' : 'warning'}>
              {pass === n ? 'Target 30 tahun tercapai' : 'Periksa jadwal kenaikan'}
            </Tag>
            <Typography variant="subtitle2">
              {pass} dari {n} kombinasi lolos
            </Typography>
          </Row>
          <Typography variant="body2" sx={{ mt: 0.75 }} color="text.secondary">
            {fmt(d.step)}% setiap {d.interval} tahun · {d.limit} step · Lebar rentang {fmt(d.width)}
            %
          </Typography>
        </Box>
        {go && (
          <Button variant="contained" color="primary" onClick={() => go('career')}>
            Uji 30 tahun
          </Button>
        )}
      </Row>
    </Box>
  );
}

function RangeChart({ d, rows, area }) {
  const series = bands(d, area);
  const local = rows.filter((x) => x.a === area && x.pay != null && x.g != null);
  const top = Math.ceil(Math.max(series.at(-1).max, ...local.map((x) => x.pay)) / 400000) * 400000;
  const y = (n) => (100 * n) / top + '%';
  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Box sx={{ minWidth: Math.max(300, series.length * 41), pl: 5, pt: 2, pb: 5, pr: 1 }}>
        <Box sx={{ position: 'relative', height: 230, display: 'flex' }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Box
              key={i}
              sx={{
                position: 'absolute',
                bottom: i * 25 + '%',
                width: 1,
                borderTop: '1px dashed',
                borderColor: 'divider',
              }}
            >
              <Typography
                variant="caption"
                sx={{ position: 'absolute', right: '102%', top: -10, color: 'text.secondary' }}
              >
                {fmt((top * i) / 4e6)}
              </Typography>
            </Box>
          ))}
          {series.map((b) => (
            <Box key={b.g} sx={{ flex: 1, position: 'relative' }}>
              <Tooltip arrow title={'G' + (b.g + 1) + ' · ' + money(b.min) + ' – ' + money(b.max)}>
                <Box
                  sx={{
                    position: 'absolute',
                    left: '21%',
                    width: '58%',
                    bottom: y(b.min),
                    height: y(b.max - b.min),
                    minHeight: 2,
                    borderRadius: 0.7,
                    bgcolor: '#5594e9',
                    background: 'linear-gradient(#3975d8, #89b9fb)',
                  }}
                />
              </Tooltip>
              {local
                .filter((x) => x.g === b.g)
                .map((x, i) => (
                  <Tooltip arrow key={x.id} title={x.name + ' · ' + money(x.pay)}>
                    <Box
                      sx={{
                        position: 'absolute',
                        left: 50 + ((i % 5) - 2) * 8 + '%',
                        bottom: y(x.pay),
                        transform: 'translate(-50%,50%)',
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        border: '1.5px solid white',
                        bgcolor: '#12355d',
                      }}
                    />
                  </Tooltip>
                ))}
              <Typography
                variant="caption"
                sx={{
                  position: 'absolute',
                  bottom: -27,
                  width: 1,
                  textAlign: 'center',
                  fontWeight: 600,
                }}
              >
                G{b.g + 1}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
      <Row sx={{ justifyContent: 'center', gap: 2.5 }}>
        {[
          ['#5594e9', 'Rentang grade'],
          ...(local.length ? [['#12355d', 'Pokok disetujui']] : []),
        ].map(([color, label]) => (
          <Row key={label} sx={{ gap: 0.75 }}>
            <Box
              sx={{
                width: 10,
                height: 10,
                bgcolor: color,
                borderRadius: label === 'Pokok disetujui' ? '50%' : 0.4,
              }}
            />
            <Typography variant="caption">{label}</Typography>
          </Row>
        ))}
      </Row>
    </Box>
  );
}

function QuickRate({ label, min, max, value, onChange }) {
  const [input, setInput] = useState(null);
  const invalid =
    input !== null &&
    (input === '' ||
      Number(input) < min ||
      Number(input) > max ||
      !/^\d+(\.\d{0,2})?$/.test(input));
  return (
    <Box sx={{ px: 0.75, mb: 1 }}>
      <Row sx={{ justifyContent: 'space-between' }}>
        <Typography variant="subtitle2">{label}</Typography>
        <TextField
          type="number"
          size="small"
          value={input ?? value}
          error={invalid}
          sx={{ width: 103, '& input': { py: 0.6, pl: 1.25, pr: 0 } }}
          slotProps={{
            htmlInput: { min, max, step: 0.01, 'aria-label': label + ' (%)' },
            input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
          }}
          onChange={({ target }) => {
            setInput(target.value);
            if (target.value && target.validity.valid) onChange(Number(target.value));
          }}
          onBlur={() => setInput(null)}
        />
      </Row>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={0.01}
        shiftStep={1}
        size="small"
        value={value}
        onChange={(_, v) => {
          setInput(null);
          onChange(v);
        }}
      />
    </Box>
  );
}

export function Summary({ d, rows, view, go, edit, change }) {
  const projected = sum(rows, 'newpay');
  const balance = projected == null ? null : d.budget - projected;
  return (
    <>
      <Audit d={d} go={go} />
      <Metrics d={d} rows={rows} />
      <Box
        sx={{
          ...grid,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.65fr) minmax(290px,1fr)' },
        }}
      >
        <Panel
          title="Rentang gaji per grade"
          subtitle="Simulasi parameter · Juta rupiah per bulan"
          action={<Filters view={view} />}
        >
          <RangeChart d={d} rows={rows} area={view.area} />
          <Divider sx={{ my: 1.5 }} />
          <Row sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              Acuan G1 · {money(d.umk[view.area])}
            </Typography>
            <LinkButton onClick={() => go('structure')}>Lihat matriks</LinkButton>
          </Row>
        </Panel>
        <Panel title="Simulasi cepat" subtitle="Berlaku untuk seluruh wilayah">
          {ranges.map(([key, label, min, max]) => (
            <QuickRate
              key={key}
              label={label}
              min={min}
              max={max}
              value={d[key]}
              onChange={(v) => change({ ...d, [key]: v })}
            />
          ))}
          <Alert severity={!d.budget ? 'info' : balance < 0 ? 'warning' : 'success'}>
            {!d.source.canRead
              ? 'Anggaran memerlukan mandat nominal upah.'
              : balance == null
                ? 'Anggaran menunggu kelengkapan data.'
                : d.budget
                  ? (balance < 0 ? 'Melebihi anggaran ' : 'Sisa anggaran ') +
                    money(Math.abs(balance))
                  : 'Tanpa plafon anggaran'}
          </Alert>
          <Box sx={{ mt: 1.5 }}>
            <LinkButton onClick={() => go('parameters')}>Semua parameter</LinkButton>
          </Box>
        </Panel>
      </Box>
      {!d.source.canRead ? (
        <Panel
          title="Pegawai per cabang"
          subtitle="Pegawai lintas cabang masuk di setiap cabang tugasnya. Total pegawai unik dihitung satu kali."
          action={<LinkButton onClick={() => go('roster')}>Data pegawai</LinkButton>}
        >
          <DataTable
            headers={['Cabang HIBRO', 'Pegawai aktif', 'Lintas cabang']}
            rows={d.source.branches.map((branch) => {
              const staff = rows.filter((x) => x.branches.includes(branch));
              return [branch, staff.length, staff.filter((x) => x.branches.length > 1).length];
            })}
          />
        </Panel>
      ) : (
        <Panel
          title="Prioritas penyesuaian"
          subtitle="Lima selisih terbesar dari seluruh wilayah"
          action={<LinkButton onClick={() => go('roster')}>Semua pegawai</LinkButton>}
        >
          <DataTable
            headers={[
              'Pegawai',
              'Wilayah',
              'Grade',
              'Pokok disetujui',
              'Target skala',
              'Tambahan',
              '',
            ]}
            alignFrom={2}
            empty={
              projected == null
                ? 'Belum ada penyesuaian yang dapat dihitung.'
                : 'Tidak ada pegawai yang perlu penyesuaian.'
            }
            rows={rows
              .filter((x) => x.extra)
              .sort((a, b) => b.extra - a.extra)
              .slice(0, 5)
              .map((x) => [
                <PersonCode person={x} d={d} />,
                areas[x.a],
                <Tag>G{x.g + 1}</Tag>,
                money(x.pay),
                money(x.target),
                <b>+{money(x.extra)}</b>,
                <Button size="small" onClick={() => edit('person', x.i)}>
                  Rincian
                </Button>,
              ])}
          />
        </Panel>
      )}
    </>
  );
}

function CareerPlot({ plans, view }) {
  const { area, g, ed } = view;
  const series = plans.map(({ policy, label }) => ({
    label,
    ...path30(policy, bands(policy, area)[g], ed),
  }));
  const all = series.flatMap((s) => s.points);
  const min = Math.min(...all),
    span = Math.max(1, Math.max(...all) - min);
  const colors = ['#3578da', '#00a078', '#e29329'];
  return (
    <>
      <Box sx={{ overflowX: 'auto' }}>
        <svg
          viewBox="0 0 738 238"
          style={{ display: 'block', width: '100%', minWidth: 480, maxHeight: 340 }}
          role="img"
          aria-label="Perbandingan target pokok dari tahun 0 sampai 30 dalam juta rupiah"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <line
                x1="65"
                x2="720"
                y1={205 - 47 * i}
                y2={205 - 47 * i}
                stroke="currentColor"
                strokeOpacity=".14"
                strokeDasharray="4 4"
              />
              <text x="56" y={209 - 47 * i} fontSize="12" textAnchor="end" fill="currentColor">
                {fmt((min + (span * i) / 4) / 1e6)}
              </text>
            </g>
          ))}
          {[0, 5, 10, 15, 20, 25, 30].map((i) => (
            <text
              key={i}
              x={65 + 21.8 * i}
              y="229"
              fill="currentColor"
              fontSize="12"
              textAnchor="middle"
            >
              {i} th
            </text>
          ))}
          {series.map((s, i) => (
            <polyline
              key={i}
              fill="none"
              stroke={colors[i]}
              strokeWidth="3"
              strokeLinejoin="round"
              points={s.points
                .map((n, j) => [65 + 21.8 * j, 205 - (188 * (n - min)) / span].join(','))
                .join(' ')}
            />
          ))}
        </svg>
      </Box>
      <Row sx={{ justifyContent: 'center', my: 2 }}>
        {series.map((s, i) => (
          <Row key={i} sx={{ gap: 0.8 }}>
            <Box sx={{ height: 3, width: 24, bgcolor: colors[i] }} />
            <Typography variant="caption">{s.label}</Typography>
          </Row>
        ))}
      </Row>
    </>
  );
}

export function Career({ d, view, edit, snaps, restore }) {
  const plans = compare30(d, snaps),
    band = bands(d, view.area)[view.g],
    active = path30(d, band, view.ed);
  return (
    <>
      <Audit d={d} />
      <Panel
        title="Perjalanan gaji pokok"
        subtitle="Target bulanan dalam juta rupiah · Acuan wilayah dan grade tetap"
        action={<Filters grade education d={d} view={view} />}
      >
        <CareerPlot
          plans={plans.filter(({ policy }) => policy.bounds.length > view.g).slice(0, 3)}
          view={view}
        />
        <Row
          sx={{
            justifyContent: 'space-around',
            bgcolor: 'background.neutral',
            p: 2,
            borderRadius: 1.5,
          }}
        >
          {[
            ['Awal', money(active.points[0])],
            ['Tahun ke-30', money(active.points[30])],
            ['Batas grade', money(band.max)],
            ['Jumlah kenaikan', active.count + ' kali'],
          ].map(([label, v]) => (
            <Stack key={label}>
              <Typography variant="caption" color="text.secondary">
                {label}
              </Typography>
              <b>{v}</b>
            </Stack>
          ))}
        </Row>
      </Panel>
      <Panel
        title="Perbandingan skenario HRIS"
        subtitle="Lolos jika target naik di setiap jadwal hingga tahun ke-30. Grafik menampilkan simulasi aktif dan hingga dua skenario tersimpan dengan grade yang dipilih."
        action={
          <Button variant="outlined" onClick={() => edit('parameters')}>
            Edit parameter
          </Button>
        }
      >
        <DataTable
          headers={[
            'Skenario',
            'Kenaikan',
            'Step',
            'Rentang',
            'Lolos',
            'Bulanan awal',
            'Bulanan +5 tahun',
            'Plafon terlewati',
            '',
          ]}
          rows={plans.map(({ label, policy: p, audit: r, initial, final, breach }, i) => [
            label,
            fmt(p.step) + '% / ' + p.interval + ' th',
            p.limit,
            fmt(p.width) + '%',
            r.pass + '/' + r.n,
            money(initial),
            money(final),
            breach,
            i ? (
              <Button size="small" onClick={() => restore(p)}>
                Muat
              </Button>
            ) : (
              <Tag color="success">Aktif</Tag>
            ),
          ])}
        />
      </Panel>
      <Panel title={'Rincian per pendidikan · G' + (view.g + 1) + ' · ' + areas[view.area]}>
        <DataTable
          headers={['Pendidikan', 'Awal', '10 tahun', '20 tahun', '30 tahun', 'Kenaikan terakhir']}
          rows={edu.map((name, i) => {
            const r = path30(d, band, i);
            return [
              name,
              ...[0, 10, 20, 30].map((t) => money(r.points[t])),
              <Tag color={r.full ? 'success' : 'warning'}>
                {r.last ? 'Tahun ' + r.last : 'Tidak naik'}
              </Tag>,
            ];
          })}
        />
      </Panel>
      <Alert severity="info">
        Uji ini mengasumsikan semua kenaikan terjadwal diberikan. Pokok yang sudah lebih tinggi
        dipertahankan. Promosi dan penilaian kinerja perlu ditinjau terpisah.
      </Alert>
    </>
  );
}

export function Matrix({ d, rows, view, edit }) {
  const { area, ed } = view,
    series = bands(d, area),
    local = rows.filter((x) => x.a === area);
  return (
    <>
      <Panel
        title="Struktur per grade"
        subtitle={local.length + ' pegawai · Rupiah per bulan'}
        action={
          <>
            <Filters view={view} />
            <Button onClick={() => edit('bounds')}>Atur grade</Button>
          </>
        }
      >
        <DataTable
          headers={['Grade', 'Skor', 'Minimum', 'Tengah', 'Maksimum', 'Pegawai', 'Rerata pokok']}
          rows={series.map((b) => {
            const people = local.filter((x) => x.g === b.g);
            return [
              <Tag color="info">G{b.g + 1}</Tag>,
              (b.g ? d.bounds[b.g - 1] + 1 : 100) + '–' + d.bounds[b.g],
              fmt(b.min),
              fmt(b.mid),
              fmt(b.max),
              people.length,
              sum(people, 'pay') != null
                ? fmt(Math.round(sum(people, 'pay') / people.length))
                : '—',
            ];
          })}
        />
      </Panel>
      <Panel
        title="Grade × step"
        subtitle={'Tambahan pendidikan ' + fmt(d.bonus[ed]) + '% · Jingga menandai batas maksimum.'}
        action={<Filters view={view} education />}
      >
        <DataTable
          sticky
          headers={['Step', 'Masa kerja', ...series.map((b) => 'G' + (b.g + 1))]}
          rows={Array.from({ length: d.limit }, (_, t) => [
            'S' + (t + 1),
            t * d.interval + ' th' + (t === d.limit - 1 ? '+' : ''),
            ...series.map((b) => {
              const v = scale(d, b, t, ed);
              return v.capped ? <Tag color="warning">{fmt(v.target)}</Tag> : fmt(v.target);
            }),
          ])}
        />
      </Panel>
    </>
  );
}

export function Budget({ d, rows, edit, go }) {
  if (!d.source.canRead)
    return (
      <Alert severity="info">
        Proyeksi anggaran memerlukan mandat melihat nominal upah pada cabang terkait.
      </Alert>
    );
  if (sum(rows, 'newpay') == null)
    return (
      <>
        <Metrics d={d} rows={rows} />
        <Panel
          title="Proyeksi belum dapat dihitung"
          subtitle="Anggaran gabungan menunggu kelengkapan data seluruh pegawai dalam cakupan Anda."
          action={
            <Button variant="outlined" onClick={() => go('roster')}>
              Lihat data pegawai
            </Button>
          }
        >
          <DataTable
            headers={['Data yang diperlukan', 'Tersedia', 'Belum tersedia']}
            rows={[
              ['Pokok disetujui', 'pay'],
              ['Tanggal masuk valid', 'years'],
              ['Wilayah', 'a'],
              ['Pendidikan', 'e'],
              ['Grade jabatan', 'g'],
            ].map(([label, key]) => [
              label,
              rows.filter((x) => x[key] != null).length,
              rows.filter((x) => x[key] == null).length,
            ])}
          />
        </Panel>
      </>
    );
  const projection = projections(d),
    signal = budgetSignal(d, projection),
    under = rows.filter((x) => x.under);
  const local = areas.map((_, i) => rows.filter((x) => x.a === i));
  return (
    <>
      <Metrics d={d} rows={rows} />
      {signal && (
        <Alert severity={signal.breach ? 'warning' : 'success'}>
          {signal.breach
            ? 'Plafon pertama kali terlewati pada ' +
              signal.breach[0] +
              ' sebesar ' +
              money(-signal.breach[3]) +
              ' per bulan.'
            : 'Plafon mencukupi sampai ' + projection[5][0] + '.'}{' '}
          {projection[0][3] < 0
            ? 'Tinjau kembali plafon awal.'
            : 'Kebutuhan pertumbuhan plafon minimal ' + fmt(signal.rate) + '% per tahun.'}
        </Alert>
      )}
      <Panel
        title="Anggaran gaji pokok"
        subtitle={
          'Setara ' +
          money(sum(rows, 'newpay') * 12) +
          ' per tahun · Tambahan ' +
          money(sum(rows, 'extra') * 12)
        }
        action={
          <Button onClick={() => edit('parameters')} variant="outlined">
            Edit parameter
          </Button>
        }
      >
        <DataTable
          headers={['Wilayah', 'Pegawai', 'Pokok disetujui', 'Tambahan', 'Usulan', 'Cek UMK']}
          rows={local.map((v, i) => [
            areas[i],
            v.length,
            money(sum(v, 'pay')),
            money(sum(v, 'extra')),
            money(sum(v, 'newpay')),
            v.some((x) => x.under == null) ? '—' : v.filter((x) => x.under).length,
          ])}
        />
      </Panel>
      <Panel
        title="Proyeksi lima tahun"
        subtitle={
          'Acuan naik ' +
          fmt(d.growth) +
          '% dan plafon tumbuh ' +
          fmt(d.budgetGrowth) +
          '% per tahun. Jumlah pegawai tetap. Angka tahunan setara 12 bulan gaji pokok.'
        }
      >
        <DataTable
          headers={[
            'Tahun',
            'Usulan bulanan',
            'Setara tahunan',
            'Plafon bulanan',
            'Sisa per bulan',
          ]}
          rows={projection.map(([year, total, annual, balance], i) => [
            year,
            money(total),
            money(annual),
            d.budget ? money(ceilingBudget(d, i)) : '—',
            <Typography variant="subtitle2" color={balance < 0 ? 'error.main' : 'text.primary'}>
              {money(balance)}
            </Typography>,
          ])}
        />
      </Panel>
      <Alert severity="info" action={<Button onClick={() => go('roster', 'umk')}>Cek UMK</Button>}>
        {rows.some((x) => x.under == null) ? (
          'Pemeriksaan UMK dan porsi pokok menunggu data tunjangan tetap.'
        ) : (
          <>
            {under.length} pegawai di bawah acuan dengan selisih{' '}
            {money(under.reduce((s, x) => s + d.umk[x.a] - x.pay - x.fixed, 0))}.{' '}
            {d.minBaseShare == null
              ? 'Ambang porsi pokok belum diatur.'
              : 'Periksa porsi pokok ' + rows.filter((x) => x.ratio).length + ' pegawai.'}
          </>
        )}{' '}
        Tunjangan, THR, iuran, dan lembur di luar proyeksi.
      </Alert>
    </>
  );
}
