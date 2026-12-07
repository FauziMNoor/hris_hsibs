import { useState, useEffect } from 'react';

import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CardContent from '@mui/material/CardContent';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { hrisRpc } from 'src/lib/supabase';

import { LoadingScreen } from 'src/components/loading-screen';

export default function TeacherWorkload() {
  const [branches, setBranches] = useState(null);
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    hrisRpc('hris_get_manpower_branches')
      .then((items) => {
        if (!active) return;
        setBranches(items);
        setBranchId(items[0]?.cabang_id ?? '');
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const branch = branches?.find((item) => item.cabang_id === branchId);
  if (!branches && !error) return <LoadingScreen />;

  return (
    <Container component="main" maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Stack spacing={3}>
        <Button component={RouterLink} href={paths.dashboard.root} sx={{ alignSelf: 'flex-start' }}>
          Kembali ke dashboard
        </Button>
        <Typography variant="h4" component="h1">
          Beban mengajar guru
        </Typography>
        <Typography color="text.secondary">
          Catat jam mengajar efektif per bulan. Isi 0 hanya jika pegawai memang tidak mengajar.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {branches && !branches.length && (
          <Alert severity="info">Akun Anda belum memiliki mandat manpower.</Alert>
        )}
        {branch && (
          <>
            <TextField
              select
              label="Cabang"
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
            >
              {branches.map((item) => (
                <MenuItem key={item.cabang_id} value={item.cabang_id}>
                  {item.nama_cabang}
                </MenuItem>
              ))}
            </TextField>
            <TeacherScenarios key={branchId} branch={branch} />
          </>
        )}
      </Stack>
    </Container>
  );
}

function TeacherScenarios({ branch }) {
  const [scenarios, setScenarios] = useState(null);
  const [scenarioId, setScenarioId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const branchId = branch.cabang_id;

  useEffect(() => {
    let active = true;
    hrisRpc('hris_get_teacher_scenarios', { p_cabang_id: branchId })
      .then((items) => {
        if (!active) return;
        setScenarios(items);
        setScenarioId((current) => current || items[0]?.scenario_id || '');
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [branchId, reload]);

  async function createScenario(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const id = await hrisRpc('hris_create_teacher_scenario', {
        p_cabang_id: branchId,
        p_name: fields.get('name'),
        p_start_month: `${fields.get('start')}-01`,
      });
      form.reset();
      setScenarios(null);
      setScenarioId(id);
      setReload((value) => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const scenario = scenarios?.find((item) => item.scenario_id === scenarioId);
  if (!scenarios && !error) return <LoadingScreen />;

  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      {branch.can_manage && (
        <Card>
          <CardContent>
            <Stack component="form" spacing={2} onSubmit={createScenario}>
              <Typography variant="h6" component="h2">
                Skenario baru (12 bulan)
              </Typography>
              <TextField
                required
                disabled={busy}
                name="name"
                label="Nama skenario"
                slotProps={{ htmlInput: { maxLength: 120 } }}
              />
              <TextField
                required
                disabled={busy}
                name="start"
                type="month"
                label="Bulan awal"
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <Button type="submit" variant="contained" loading={busy}>
                Buat skenario
              </Button>
            </Stack>
          </CardContent>
        </Card>
      )}
      {scenario && (
        <>
          <TextField
            select
            label="Skenario"
            value={scenarioId}
            onChange={(event) => setScenarioId(event.target.value)}
          >
            {scenarios.map((item) => (
              <MenuItem key={item.scenario_id} value={item.scenario_id}>
                {item.name}
              </MenuItem>
            ))}
          </TextField>
          <ScenarioMonths key={scenarioId} branch={branch} scenario={scenario} />
        </>
      )}
      {scenarios?.length === 0 && (
        <Alert severity="info">Belum ada skenario pada cabang ini.</Alert>
      )}
    </>
  );
}

function ScenarioMonths({ branch, scenario }) {
  const first = scenario.horizon_start.slice(0, 7);
  const last = scenario.horizon_end.slice(0, 7);
  const [month, setMonth] = useState(first);
  return (
    <Stack spacing={2}>
      <TextField
        type="month"
        label="Bulan beban kerja"
        value={month}
        onChange={(event) => setMonth(event.target.value)}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: first, max: last } }}
      />
      {month >= first && month <= last && (
        <TeacherMonth key={month} branch={branch} scenario={scenario} month={month} />
      )}
    </Stack>
  );
}

function TeacherMonth({ branch, scenario, month }) {
  const [rows, setRows] = useState(null);
  const [employeeId, setEmployeeId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const branchId = branch.cabang_id;
  const scenarioId = scenario.scenario_id;

  useEffect(() => {
    let active = true;
    hrisRpc('hris_get_teacher_workloads', {
      p_cabang_id: branchId,
      p_scenario_id: scenarioId,
      p_month: `${month}-01`,
    })
      .then((items) => {
        if (active) setRows(items);
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [branchId, month, scenarioId]);

  async function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const hours = fields.get('hours');
      const note = fields.get('note').trim() || null;
      await hrisRpc('hris_save_teacher_workload', {
        p_cabang_id: branchId,
        p_scenario_id: scenarioId,
        p_month: `${month}-01`,
        p_pegawai_id: employeeId,
        p_teaching_hours: hours,
        p_note: note,
      });
      setRows((current) =>
        current.map((row) =>
          row.pegawai_id === employeeId ? { ...row, teaching_hours: hours, note } : row
        )
      );
      setMessage('Jam mengajar tersimpan.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const employee = rows?.find((item) => item.pegawai_id === employeeId);
  const recorded = rows?.filter((item) => item.teaching_hours !== null) ?? [];
  if (!rows && !error) return <LoadingScreen />;

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {message && <Alert severity="success">{message}</Alert>}
          {rows && branch.can_manage && scenario.status === 'draft' && (
            <>
              <TextField
                select
                label="Pegawai pengajar"
                disabled={busy}
                value={employeeId}
                onChange={(event) => setEmployeeId(event.target.value)}
              >
                {rows
                  .filter((item) => item.eligible)
                  .map((item) => (
                    <MenuItem key={item.pegawai_id} value={item.pegawai_id}>
                      {item.employee_name}
                    </MenuItem>
                  ))}
              </TextField>
              {employee && (
                <Stack key={employeeId} component="form" spacing={2} onSubmit={save}>
                  <TextField
                    required
                    type="number"
                    label="Jam mengajar efektif"
                    name="hours"
                    disabled={busy}
                    defaultValue={employee.teaching_hours ?? ''}
                    slotProps={{ htmlInput: { min: 0, step: 0.01 } }}
                  />
                  <TextField
                    name="note"
                    label="Catatan"
                    disabled={busy}
                    defaultValue={employee.note ?? ''}
                    multiline
                    slotProps={{ htmlInput: { maxLength: 1000 } }}
                  />
                  <Button type="submit" variant="contained" loading={busy}>
                    Simpan jam
                  </Button>
                </Stack>
              )}
            </>
          )}
          <Typography variant="h6" component="h2">
            Jam yang sudah dicatat
          </Typography>
          {recorded.length === 0 && (
            <Typography color="text.secondary">Belum ada jam mengajar yang diisi.</Typography>
          )}
          {recorded.map((item) => (
            <Typography key={item.pegawai_id} sx={{ overflowWrap: 'anywhere' }}>
              {item.employee_name ?? 'Pegawai tidak tersedia'} — {item.teaching_hours} jam
              {!item.eligible && ' (di luar daftar pegawai aktif cabang)'}
              {item.note && ` · ${item.note}`}
            </Typography>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
