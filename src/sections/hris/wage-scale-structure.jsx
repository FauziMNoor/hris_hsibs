import { useSearchParams } from 'react-router';
import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Tabs from '@mui/material/Tabs';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';
import TableContainer from '@mui/material/TableContainer';

import { supabase } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { EXAMPLE_WAGE_POLICY } from 'src/lib/hris/calc/policy-examples';
import {
  scoreJob,
  compaRatio,
  simulateUmk,
  salaryStatus,
  gradeForScore,
  buildSalaryStructure,
  individualSalaryScale,
} from 'src/lib/hris/calc/wage';

import { Iconify } from 'src/components/iconify';

import { GRADES, BudgetDialog, RosterDialog, ParametersDialog, EvaluationDialog } from './wage-scale-dialogs';

const TABS = [
  { id: 'structure', label: 'Rentang upah' },
  { id: 'evaluation', label: 'Evaluasi jabatan' },
  { id: 'roster', label: 'Pegawai' },
  { id: 'budget', label: 'Anggaran' },
];

const INITIAL_PARAMS = {
  umk: '5000000',
  umkSimulation: '5325000',
  gradeGap: '20',
  rangeWidth: '40',
  tenureRate: '4',
  eduSma: '0',
  eduD3: '5',
  eduS1: '10',
};

const INITIAL_EVALUATION = {
  jabatan: '',
  weights: ['20', '20', '25', '20', '15'],
  levels: ['3', '3', '3', '3', '3'],
  years: '2',
  education: 'SMA',
  currentSalary: '4200000',
};

const INITIAL_BUDGET = {
  source: 'manual',
  counts: { I: '70', II: '30', III: '12', IV: '6', V: '2' },
};

const EMPTY_EMPLOYEE = {
  code: '',
  name: '',
  jabatan: '',
  years: null,
  education: '',
  educationKey: null,
  grade: 'I',
  salary: '',
};

const GRADE_TABLE = EXAMPLE_WAGE_POLICY.gradeTable;
const EDUCATION_RANK = ['SD', 'SMP', 'SMA', 'D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3'];
const MAPPED_EDUCATION = ['SMA', 'D3', 'S1'];

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});
const decimal = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });

const money = (value) => (Number.isFinite(value) ? rupiah.format(value) : '—');
const firstReason = (result) => result?.reasons?.[0]?.message ?? 'Input belum lengkap untuk menghitung.';
const numericCell = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' };

function fullYears(from, to) {
  if (!from) return null;
  const start = new Date(from);
  if (Number.isNaN(start.getTime())) return null;
  let years = to.getFullYear() - start.getFullYear();
  const monthDiff = to.getMonth() - start.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && to.getDate() < start.getDate())) years -= 1;
  return Math.max(0, years);
}

function pickHighestEducation(rows = []) {
  let best = null;
  let unknown = false;
  for (const row of rows) {
    const raw = String(row.jenjang ?? '').trim().toUpperCase();
    const level = raw === 'SMK' ? 'SMA' : raw;
    const rank = EDUCATION_RANK.indexOf(level);
    if (rank === -1) {
      unknown = true;
      continue;
    }
    const year = Number(row.tahun_lulus ?? 0);
    if (!best || rank > best.rank || (rank === best.rank && year > best.year)) {
      best = { level, rank, year };
    }
  }
  return {
    education: best?.level ?? '',
    educationKey: !unknown && MAPPED_EDUCATION.includes(best?.level) ? best.level : null,
  };
}

function Metric({ label, children, primary }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography
        variant="h6"
        color={primary ? 'primary.main' : 'text.primary'}
        sx={{ overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}
      >
        {children}
      </Typography>
    </Box>
  );
}

function Metrics({ children, columns = 3 }) {
  return (
    <Box
      sx={{
        gap: { xs: 1.5, sm: 2.5 },
        p: { xs: 2, sm: 2.5 },
        display: 'grid',
        borderRadius: 2,
        bgcolor: 'background.neutral',
        gridTemplateColumns: {
          xs: columns === 2 ? 'repeat(2, minmax(0, 1fr))' : '1fr',
          sm: `repeat(${columns}, minmax(0, 1fr))`,
        },
      }}
    >
      {children}
    </Box>
  );
}

function SectionHeading({ title, children }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      justifyContent="space-between"
      spacing={1.5}
    >
      <Typography variant="h6" component="h2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

export default function WageScaleStructure() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = TABS.find(({ id }) => id === requestedTab)?.id ?? 'structure';
  const [editor, setEditor] = useState(null);
  const [params, setParams] = useState(INITIAL_PARAMS);
  const [evaluation, setEvaluation] = useState(INITIAL_EVALUATION);
  const [roster, setRoster] = useState([]);
  const [rosterStatus, setRosterStatus] = useState({ loading: false, error: '', loaded: false });
  const [budget, setBudget] = useState(INITIAL_BUDGET);
  const [referenceDate] = useState(() => new Date());
  const rosterRequested = useRef(false);

  const umk = Number(params.umk);
  const umkSimulation = Number(params.umkSimulation);
  const rangePolicy = {
    gradeGap: Number(params.gradeGap) / 100,
    rangeWidth: Number(params.rangeWidth) / 100,
    grades: GRADES,
  };
  const structure = buildSalaryStructure({ umk, ...rangePolicy });
  const simulationStructure = buildSalaryStructure({ umk: umkSimulation, ...rangePolicy });
  const simulationBands = simulationStructure.value ?? [];
  const umkChangePct = umk > 0 ? ((umkSimulation - umk) / umk) * 100 : null;

  const score = scoreJob(evaluation.levels.map(Number), evaluation.weights.map((value) => Number(value) / 100));
  const grade = score.status === 'ok' ? gradeForScore(score.value.score, GRADE_TABLE) : score;
  const band = structure.value?.find((row) => row.grade === grade.value);
  const scale = band && individualSalaryScale({
    range: band,
    yearsOfService: Number(evaluation.years),
    education: evaluation.education,
    policy: {
      tenureRate: Number(params.tenureRate) / 100,
      educationRates: {
        SMA: Number(params.eduSma) / 100,
        D3: Number(params.eduD3) / 100,
        S1: Number(params.eduS1) / 100,
      },
    },
  });
  const currentSalary = Number(evaluation.currentSalary);
  const position = scale?.status === 'ok' && salaryStatus({
    salary: currentSalary,
    recommended: scale.value.value,
    maximum: band.maximum,
  });
  const ratio = band && compaRatio({ salary: currentSalary, midpoint: band.midpoint });

  const rosterWithSalary = roster.filter((row) => row.salary !== '');
  const belowUmk = rosterWithSalary.filter((row) => Number(row.salary) < umkSimulation);
  const salaryTotal = rosterWithSalary.reduce((sum, row) => sum + Number(row.salary), 0);
  const shortfallTotal = belowUmk.reduce((sum, row) => sum + umkSimulation - Number(row.salary), 0);
  const countsByGrade = Object.fromEntries(
    GRADES.map((value) => [
      value,
      budget.source === 'manual'
        ? Number(budget.counts[value])
        : roster.filter((row) => row.grade === value).length,
    ])
  );
  const budgetResult = simulateUmk({
    currentUmk: umk,
    newUmk: umkSimulation,
    headcountByGrade: countsByGrade,
    policy: rangePolicy,
  });
  const manualCountLabel = budget.counts === INITIAL_BUDGET.counts ? 'Jumlah contoh' : 'Jumlah manual';

  const closeEditor = () => setEditor(null);

  const loadRoster = useCallback(async () => {
    setRosterStatus((previous) => ({ ...previous, loading: true, error: '' }));
    try {
      if (!supabase) throw new Error('Koneksi Supabase belum dikonfigurasi.');
      const { data: employees, error } = await supabase
        .from('kepegawaian')
        .select('id, nip_hsi, nama_lengkap, jabatan, tanggal_awal_masuk')
        .eq('status', 'active')
        .order('nama_lengkap');
      if (error) throw error;

      const { data: educationRows, error: educationError } = await supabase
        .from('kepegawaian_pendidikan_formal')
        .select('kepegawaian_id, jenjang, tahun_lulus');
      if (educationError) throw educationError;

      const educationByEmployee = new Map();
      for (const row of educationRows ?? []) {
        const list = educationByEmployee.get(row.kepegawaian_id) ?? [];
        list.push(row);
        educationByEmployee.set(row.kepegawaian_id, list);
      }

      setRoster((previous) => {
        const existing = new Map(previous.map((row) => [row.id, row]));
        const imported = (employees ?? []).map((employee) => {
          const saved = existing.get(employee.id);
          return {
            ...EMPTY_EMPLOYEE,
            id: employee.id,
            code: saved?.identityEdited ? saved.code : (employee.nip_hsi ?? ''),
            name: saved?.identityEdited ? saved.name : (employee.nama_lengkap ?? ''),
            identityEdited: saved?.identityEdited,
            jabatan: employee.jabatan ?? '',
            years: fullYears(employee.tanggal_awal_masuk, referenceDate),
            ...pickHighestEducation(educationByEmployee.get(employee.id)),
            grade: saved?.grade ?? EMPTY_EMPLOYEE.grade,
            salary: saved?.salary ?? '',
          };
        });
        return [...imported, ...previous.filter((row) => row.manual)];
      });
      setRosterStatus({ loading: false, error: '', loaded: true });
    } catch (error) {
      setRosterStatus((previous) => ({
        ...previous,
        loading: false,
        error: `Gagal memuat pegawai HIBRO: ${error?.message ?? 'kesalahan tidak diketahui'}`,
      }));
    }
  }, [referenceDate]);

  useEffect(() => {
    if (tab !== 'roster' || rosterRequested.current) return;
    rosterRequested.current = true;
    loadRoster();
  }, [tab, loadRoster]);

  const changeTab = (_, value) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'structure') next.delete('tab');
    else next.set('tab', value);
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  const saveEmployee = (values) => {
    const employee = editor.employee;
    const name = values.name.trim();
    const code = values.code.trim();
    if (employee) {
      setRoster((rows) => rows.map((row) => (
        row.id === employee.id
          ? {
              ...row,
              ...values,
              name,
              code,
              identityEdited: row.identityEdited || name !== row.name || code !== row.code,
            }
          : row
      )));
    } else {
      const id = `manual-${crypto.randomUUID()}`;
      setRoster((rows) => [...rows, { ...EMPTY_EMPLOYEE, ...values, id, name, code, manual: true }]);
    }
    closeEditor();
  };

  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          justifyContent="space-between"
          spacing={2}
        >
          <Stack spacing={1} alignItems="flex-start">
            <Chip size="small" color="info" variant="outlined" label="Simulasi · perubahan sementara" />
            <Typography variant="h4" component="h1">Struktur &amp; Skala Upah</Typography>
          </Stack>
          <Button
            variant="outlined"
            startIcon={<Iconify icon="solar:settings-bold" />}
            onClick={() => setEditor({ type: 'parameters' })}
          >
            Pengaturan upah
          </Button>
        </Stack>

        <Metrics columns={2}>
          <Metric label={params === INITIAL_PARAMS ? 'UMK dasar (contoh)' : 'UMK dasar'}>{money(umk)}</Metric>
          <Metric label="UMK simulasi" primary>
            {money(umkSimulation)}
            {umkChangePct !== null && (
              <Chip
                size="small"
                color="primary"
                variant="outlined"
                label={`${umkChangePct > 0 ? '+' : ''}${decimal.format(umkChangePct)}%`}
                sx={{ ml: 1, verticalAlign: 'middle' }}
              />
            )}
          </Metric>
        </Metrics>

        <Card>
          <Tabs
            value={tab}
            onChange={changeTab}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            aria-label="Bagian struktur dan skala upah"
            sx={{ px: { xs: 1, sm: 3 } }}
          >
            {TABS.map(({ id, label }) => (
              <Tab key={id} value={id} label={label} id={`wage-tab-${id}`} aria-controls={`wage-panel-${id}`} />
            ))}
          </Tabs>
          <Divider />

          {TABS.map(({ id }) => (
            <Box key={id} role="tabpanel" id={`wage-panel-${id}`} aria-labelledby={`wage-tab-${id}`} hidden={tab !== id}>
              {tab === id && (
                <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
                  {id === 'structure' && (
                    <Stack spacing={2}>
                      <SectionHeading title="Rentang upah per golongan" />
                      {structure.status === 'ok' ? (
                        <TableContainer>
                          <Table size="small" aria-label="Rentang upah per golongan">
                            <TableHead>
                              <TableRow>
                                <TableCell>Golongan</TableCell>
                                <TableCell>Skor</TableCell>
                                <TableCell align="right">Minimum</TableCell>
                                <TableCell align="right">Nilai tengah</TableCell>
                                <TableCell align="right">Maksimum</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {structure.value.map((row) => {
                                const scoreRange = GRADE_TABLE.find((entry) => entry.grade === row.grade);
                                return (
                                  <TableRow key={row.grade} hover>
                                    <TableCell component="th" scope="row">{row.grade}</TableCell>
                                    <TableCell sx={numericCell}>{scoreRange.min}–{scoreRange.max}</TableCell>
                                    <TableCell align="right" sx={numericCell}>{money(row.minimum)}</TableCell>
                                    <TableCell align="right" sx={numericCell}>{money(row.midpoint)}</TableCell>
                                    <TableCell align="right" sx={numericCell}>{money(row.maximum)}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      ) : (
                        <Alert severity="warning">{firstReason(structure)}</Alert>
                      )}
                    </Stack>
                  )}

                  {id === 'evaluation' && (
                    <Stack spacing={2}>
                      <SectionHeading title={evaluation.jabatan || 'Evaluasi jabatan'}>
                        <Button variant="contained" onClick={() => setEditor({ type: 'evaluation' })}>
                          Ubah evaluasi
                        </Button>
                      </SectionHeading>
                      {position?.status === 'ok' ? (
                        <>
                          <Metrics>
                            <Metric label="Golongan">{grade.value} · Skor {score.value.score}</Metric>
                            <Metric label="Skala pembanding" primary>{money(scale.value.value)}</Metric>
                            <Metric label="Posisi gaji">
                              <Chip
                                label={position.value}
                                color={position.value === 'SESUAI' ? 'success' : 'warning'}
                                size="small"
                              />
                            </Metric>
                          </Metrics>
                          <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 0.75, md: 2.5 }}>
                            <Typography variant="body2">Gaji pokok: <strong>{money(currentSalary)}</strong></Typography>
                            <Typography variant="body2">
                              Rasio ke nilai tengah: <strong>{ratio?.status === 'ok' ? `${decimal.format(ratio.value * 100)}%` : '—'}</strong>
                            </Typography>
                            <Typography variant="body2">
                              Kekurangan ke UMK simulasi: <strong>{money(Math.max(0, umkSimulation - currentSalary))}</strong>
                            </Typography>
                          </Stack>
                        </>
                      ) : (
                        <Alert severity="warning">{firstReason(position || scale || (band ? grade : structure))}</Alert>
                      )}
                    </Stack>
                  )}

                  {id === 'roster' && (
                    <Stack spacing={2}>
                      <SectionHeading title="Pemeriksaan gaji pegawai">
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                          <Button
                            variant={roster.length ? 'outlined' : 'contained'}
                            onClick={loadRoster}
                            loading={rosterStatus.loading}
                            startIcon={<Iconify icon="solar:users-group-rounded-bold" />}
                          >
                            {rosterStatus.error ? 'Coba muat lagi' : 'Muat ulang HIBRO'}
                          </Button>
                          <Button
                            variant={roster.length ? 'contained' : 'outlined'}
                            onClick={() => setEditor({ type: 'employee' })}
                            startIcon={<Iconify icon="solar:add-circle-bold" />}
                          >
                            Tambah manual
                          </Button>
                        </Stack>
                      </SectionHeading>
                      {rosterStatus.error && <Alert severity="warning">{rosterStatus.error}</Alert>}
                      {roster.length === 0 ? (
                        !rosterStatus.error && (
                          <Box sx={{ bgcolor: 'background.neutral', borderRadius: 2, py: 4, textAlign: 'center' }}>
                            <Typography variant="subtitle2" role="status">
                              {rosterStatus.loading || !rosterStatus.loaded
                                ? 'Memuat pegawai dari HIBRO…'
                                : 'Belum ada pegawai aktif'}
                            </Typography>
                          </Box>
                        )
                      ) : (
                        <>
                          <Metrics>
                            <Metric label="Gaji terisi">{rosterWithSalary.length} dari {roster.length} pegawai</Metric>
                            <Metric label="Total gaji terisi">{rosterWithSalary.length ? money(salaryTotal) : '—'}</Metric>
                            <Metric label="Kekurangan ke UMK simulasi">
                              {rosterWithSalary.length ? money(shortfallTotal) : '—'}
                              {belowUmk.length > 0 && (
                                <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                  ({belowUmk.length} pegawai)
                                </Typography>
                              )}
                            </Metric>
                          </Metrics>
                          <TableContainer>
                            <Table size="small" aria-label="Pemeriksaan gaji pegawai">
                              <TableHead>
                                <TableRow>
                                  <TableCell>Pegawai</TableCell>
                                  <TableCell>Golongan</TableCell>
                                  <TableCell align="right">Gaji pokok</TableCell>
                                  <TableCell align="right">Kurang ke UMK</TableCell>
                                  <TableCell align="right">Aksi</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {roster.map((row) => {
                                  const salary = row.salary === '' ? null : Number(row.salary);
                                  const shortfall = salary === null ? null : Math.max(0, umkSimulation - salary);
                                  const description = [row.code, row.jabatan].filter(Boolean).join(' · ');
                                  return (
                                    <TableRow key={row.id} hover>
                                      <TableCell component="th" scope="row" sx={{ minWidth: 140, overflowWrap: 'anywhere' }}>
                                        <Typography variant="subtitle2">{row.name || 'Tanpa nama'}</Typography>
                                        {description && <Typography variant="caption" color="text.secondary">{description}</Typography>}
                                      </TableCell>
                                      <TableCell>{row.grade}</TableCell>
                                      <TableCell align="right" sx={numericCell}>{money(salary)}</TableCell>
                                      <TableCell align="right" sx={numericCell}>{money(shortfall)}</TableCell>
                                      <TableCell align="right">
                                        <Button
                                          size="small"
                                          aria-label={`Ubah gaji ${row.name || row.code || 'pegawai'}`}
                                          onClick={() => setEditor({ type: 'employee', employee: row })}
                                        >
                                          Ubah
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </TableContainer>
                        </>
                      )}
                    </Stack>
                  )}

                  {id === 'budget' && (
                    <Stack spacing={2}>
                      <SectionHeading title="Simulasi anggaran">
                        <Button variant="contained" onClick={() => setEditor({ type: 'budget' })}>
                          Atur jumlah pegawai
                        </Button>
                      </SectionHeading>
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                        <Chip
                          size="small"
                          label={budget.source === 'roster' ? 'Dari tabel pegawai' : manualCountLabel}
                        />
                        <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'center' }}>
                          Estimasi berdasarkan nilai tengah golongan
                        </Typography>
                      </Stack>
                      {budget.source === 'roster' && !roster.length ? (
                        <Typography variant="body2" color="text.secondary">
                          Tambahkan pegawai di tab Pegawai untuk menghitung anggaran.
                        </Typography>
                      ) : budgetResult.status === 'ok' ? (
                        <>
                          <Metrics>
                            <Metric label="Anggaran dasar / bulan">{money(budgetResult.value.monthly.old)}</Metric>
                            <Metric label="Anggaran simulasi / bulan" primary>{money(budgetResult.value.monthly.new)}</Metric>
                            <Metric label="Selisih / bulan">{money(budgetResult.value.monthly.delta)}</Metric>
                          </Metrics>
                          <TableContainer>
                            <Table size="small" aria-label="Simulasi anggaran per golongan">
                              <TableHead>
                                <TableRow>
                                  <TableCell>Golongan</TableCell>
                                  <TableCell align="right">Pegawai</TableCell>
                                  <TableCell align="right">Dasar / bulan</TableCell>
                                  <TableCell align="right">Simulasi / bulan</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {budgetResult.value.oldStructure.map((row, index) => {
                                  const count = countsByGrade[row.grade];
                                  const simulation = budgetResult.value.newStructure[index];
                                  return (
                                    <TableRow key={row.grade} hover>
                                      <TableCell component="th" scope="row">{row.grade}</TableCell>
                                      <TableCell align="right">{count}</TableCell>
                                      <TableCell align="right" sx={numericCell}>{money(count * row.midpoint)}</TableCell>
                                      <TableCell align="right" sx={numericCell}>{money(count * simulation.midpoint)}</TableCell>
                                    </TableRow>
                                  );
                                })}
                                <TableRow sx={{ '& th, & td': { fontWeight: 'fontWeightBold' } }}>
                                  <TableCell component="th" scope="row">Total</TableCell>
                                  <TableCell align="right">{budgetResult.value.headcountTotal}</TableCell>
                                  <TableCell align="right" sx={numericCell}>{money(budgetResult.value.monthly.old)}</TableCell>
                                  <TableCell align="right" sx={numericCell}>{money(budgetResult.value.monthly.new)}</TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </TableContainer>
                          <Typography variant="body2" color="text.secondary">
                            Estimasi tahunan: <strong>{money(budgetResult.value.annual.old)} → {money(budgetResult.value.annual.new)}</strong>
                          </Typography>
                        </>
                      ) : (
                        <Alert severity="warning">{firstReason(budgetResult)}</Alert>
                      )}
                    </Stack>
                  )}
                </CardContent>
              )}
            </Box>
          ))}
        </Card>
      </Stack>

      {editor?.type === 'parameters' && (
        <ParametersDialog
          initial={params}
          onClose={closeEditor}
          onSave={(values) => { setParams(values); closeEditor(); }}
        />
      )}
      {editor?.type === 'evaluation' && (
        <EvaluationDialog
          initial={evaluation}
          onClose={closeEditor}
          onSave={(values) => { setEvaluation(values); closeEditor(); }}
        />
      )}
      {editor?.type === 'employee' && (
        <RosterDialog
          initial={editor.employee ?? EMPTY_EMPLOYEE}
          editing={Boolean(editor.employee)}
          projectedMidpoint={(gradeValue) => money(simulationBands.find((row) => row.grade === gradeValue)?.midpoint)}
          onClose={closeEditor}
          onSave={saveEmployee}
          onRemove={editor.employee && (() => {
            setRoster((rows) => rows.filter((row) => row.id !== editor.employee.id));
            closeEditor();
          })}
        />
      )}
      {editor?.type === 'budget' && (
        <BudgetDialog
          initial={budget}
          rosterSize={roster.length}
          onClose={closeEditor}
          onSave={(values) => { setBudget(values); closeEditor(); }}
        />
      )}
    </DashboardContent>
  );
}
