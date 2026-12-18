import { useSearchParams } from 'react-router';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';

import {
  Box,
  Alert,
  Stack,
  Button,
  Tooltip,
  Snackbar,
  IconButton,
  Typography,
} from '@mui/material';

import { wageSections, activeSection } from 'src/routes/dashboard-sections';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import { download, workbook } from 'src/lib/hris/ssu-files';
import { areas, check, calculate } from 'src/lib/hris/calc/ssu';
import { saveSsu, hydrateSsu, loadSsuState, serializeSsu } from 'src/lib/hris/ssu-persistence';
import { loadSsu, todayJakarta, emptyParameters, parameterBackup } from 'src/lib/hris/ssu-source';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

import { useAuthContext } from 'src/auth/hooks';

import { Guide } from './ssu-guide';
import { PolicyBoard } from './ssu-policy';
import { SalaryApproval } from './ssu-approval';
import { Row, Tag, Metrics } from './ssu-shared';
import { ReviewReminder } from './ssu-governance';
import { WageEditor } from './wage-scale-dialogs';
import { Matrix, Budget, Summary } from './ssu-overview';
import { Jobs, Roster, Scenarios, Parameters } from './ssu-data';

const pages = {
  summary: Summary,
  roster: Roster,
  evaluation: Jobs,
  structure: Matrix,
  parameters: Parameters,
  budget: Budget,
  scenarios: Scenarios,
  guide: Guide,
};

export default function WageScaleStructure() {
  const { user } = useAuthContext();
  return <DatabaseSource key={user?.id} />;
}
function DatabaseSource() {
  const [search] = useSearchParams();
  const policyOnly = search.get('tab') === 'policy';
  const reviewOnly = search.get('tab') === 'approval';
  const [source, setSource] = useState(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (reviewOnly || policyOnly || source) return undefined;
    let active = true;
    loadSsuState(hrisRpc)
      .then((data) => {
        if (active) setSource(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [attempt, reviewOnly, policyOnly, source]);
  if (policyOnly && !source) return <PolicyBoard />;
  if (reviewOnly && !source) return <SalaryApproval />;
  if (error)
    return (
      <DashboardContent>
        <Typography variant="h4" sx={{ mb: 2 }}>
          Struktur & Skala Upah
        </Typography>
        <Alert
          severity="error"
          action={
            <Button
              onClick={() => {
                setError('');
                retry(attempt + 1);
              }}
            >
              Coba lagi
            </Button>
          }
        >
          Data SSU tidak dapat dimuat. {error}
        </Alert>
      </DashboardContent>
    );
  if (!source) return <LoadingScreen />;
  return <Simulation initial={source} />;
}

function Simulation({ initial }) {
  const [search, setSearch] = useSearchParams();
  const { id: sectionId, label } = activeSection(wageSections, search);
  const Page = pages[sectionId];
  const [refreshNeeded, setRefreshNeeded] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [d, setData] = useState(initial.d);
  useEffect(() => {
    if (!refreshNeeded || sectionId === 'approval' || refreshError) return undefined;
    let active = true;
    loadSsu(hrisRpc)
      .then((master) => {
        if (!active) return;
        setData((old) => (old.bounds.length ? hydrateSsu(master, serializeSsu(old)) : master));
        setRefreshNeeded(false);
      })
      .catch((err) => {
        if (active) setRefreshError(err.message);
      });
    return () => {
      active = false;
    };
  }, [refreshNeeded, sectionId, refreshError]);
  const [state, setState] = useState(initial.state);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { canManage } = state;
  const syncBoard = useCallback((board) => {
    const current = board.requests.find((x) => x.status === 'active');
    setState((old) =>
      !old.canRead
        ? old
        : {
            ...old,
            activePolicy: current
              ? {
                  id: current.policyId,
                  version: current.version,
                  name: current.name,
                  config: current.config,
                  effective: current.effective,
                  reviewOn: current.reviewOn,
                }
              : null,
            scenarios: old.scenarios.map((s) => ({
              ...s,
              policyStatus: board.requests.find((q) => q.scenario === s.id)?.status,
            })),
          }
    );
  }, []);
  const snaps = useMemo(
    () => state.scenarios.map((s) => ({ ...s, d: hydrateSsu(d, s.config) })),
    [d, state]
  );
  function change(next) {
    setData(next);
    setDirty(true);
  }
  useEffect(() => {
    if (!dirty && !busy) return undefined;
    function warn(e) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);
  const [area, setArea] = useState(0),
    [ed, setEd] = useState(2),
    [grade, setG] = useState(3);
  const [editor, setEditor] = useState(null),
    [notice, setNotice] = useState(null);
  const ready = !!state.config;
  const roster = sectionId === 'roster';
  const displayed = useMemo(() => {
    if (!roster) return d;
    const date = todayJakarta();
    if (state.activePolicy) return { ...hydrateSsu(d, state.activePolicy.config), date };
    return {
      ...d,
      ...emptyParameters(date),
      minBaseShare: undefined,
      jobs: d.jobs.map((j) => ({ ...j, l: [] })),
    };
  }, [d, roster, state.activePolicy]);
  const rows = useMemo(() => calculate(displayed), [displayed]);
  const view = { area, setArea, ed, setEd, g: Math.min(grade, d.bounds.length - 1), setG };
  const edit = (type, index) => setEditor({ type, index });
  const notify = (message, severity = 'success') => setNotice({ message, severity });
  function go(id, filter) {
    const params = new URLSearchParams(search);
    if (id === 'summary') params.delete('tab');
    else params.set('tab', id);
    if (filter) params.set('cek', filter);
    else params.delete('cek');
    setSearch(params, { replace: true, preventScrollReset: true });
    window.scrollTo(0, 0);
  }
  async function persist(next, name = null, archive = null, minimums = []) {
    check(!lock.current, 'Penyimpanan sedang berlangsung.');
    lock.current = true;
    setBusy(true);
    try {
      const updated = await saveSsu(hrisRpc, state, next, name, archive, minimums);
      setState(updated);
      if (!archive) {
        setData(hydrateSsu(next, updated.config));
        setDirty(false);
      }
      notify(
        archive
          ? 'Skenario diarsipkan.'
          : name
            ? 'Simulasi dan skenario tersimpan di HRIS.'
            : minimums.length
              ? 'Parameter dan UMK resmi tersimpan · ' + minimums.length + ' wilayah'
              : 'Tersimpan di HRIS · revisi ' + updated.revision
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(next, minimums = []) {
    if (editor.type === 'person') {
      const person = next.staff[editor.index];
      setBusy(true);
      try {
        const result = await hrisRpc('hris_save_ssu_region', {
          p_pegawai_id: person.employeeId,
          p_revision: person.regionRevision,
          p_region: areas[person.a] ?? null,
        });
        check(
          result?.revision === person.regionRevision + 1,
          'Pemetaan wilayah belum terkonfirmasi.'
        );
        setData({
          ...d,
          staff: d.staff.map((p, i) =>
            i === editor.index ? { ...p, a: person.a, regionRevision: result.revision } : p
          ),
        });
        notify('Wilayah acuan tersimpan di HRIS.');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!canManage) {
      change(next);
      return;
    }
    await persist(next, null, null, minimums);
  }
  function snapshot(name) {
    return persist(d, name);
  }
  async function startRubric(factors) {
    check(
      canManage && !dirty && !lock.current,
      'Periksa mandat dan simpan perubahan lokal lebih dulu.'
    );
    lock.current = true;
    setBusy(true);
    try {
      const updated = await hrisRpc('hris_start_ssu_job_rubric', {
        p_revision: state.revision,
        p_factors: factors,
      });
      check(
        updated?.revision === state.revision + 1 && updated.config,
        'Muat ulang untuk memeriksa revisi terbaru.'
      );
      setData(hydrateSsu(d, updated.config));
      setState(updated);
      notify('Rubrik baru tersimpan di draf. Revisi sebelumnya tersedia di Skenario & data.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submitPolicy(id, name, revision, consultation, reviewOn) {
    if (
      busy ||
      !window.confirm(
        'Ajukan “' +
          name +
          '” revisi ' +
          revision +
          ' kepada Direktur? Yang dikirim adalah skenario tersimpan.'
      )
    )
      return false;
    setBusy(true);
    try {
      syncBoard(
        await hrisRpc('hris_ssu_policy_action_checked', {
          p_action: 'submit',
          p_id: id,
          p_consultation: consultation,
          p_review_on: reviewOn,
        })
      );
      notify('Skenario diajukan. Lihat status di Kebijakan aktif & persetujuan.');
      return true;
    } finally {
      setBusy(false);
    }
  }
  function restore(policy) {
    if (!window.confirm('Muat skenario untuk ditinjau? Perubahan lokal akan diganti.')) return;
    change(policy);
    go(policy.staff.length ? 'summary' : 'roster');
  }
  function showError(error) {
    notify(error.message, 'error');
  }
  function remove(index) {
    if (window.confirm('Arsipkan skenario “' + snaps[index].name + '” untuk seluruh lembaga?'))
      persist(d, null, snaps[index].id).catch(showError);
  }
  function exportFile(kind) {
    try {
      if (kind === 'json') {
        const data = JSON.stringify({ version: 2, parameters: parameterBackup(d) });
        download(new Blob([data], { type: 'application/json' }), 'SSU-HSIBS-' + d.date + '.json');
      } else download(workbook(d, false, snaps), 'Simulasi-HSIBS-' + d.date + '.xlsx');
    } catch (error) {
      notify(error.message, 'error');
    }
  }
  if (sectionId === 'policy') return <PolicyBoard onBoard={syncBoard} />;
  if (sectionId === 'approval') return <SalaryApproval onApproved={() => setRefreshNeeded(true)} />;
  if (refreshError)
    return (
      <DashboardContent>
        <Alert
          severity="error"
          action={<Button onClick={() => setRefreshError('')}>Coba lagi</Button>}
        >
          {refreshError}
        </Alert>
      </DashboardContent>
    );
  if (refreshNeeded) return <LoadingScreen />;
  return (
    <DashboardContent
      inert={busy ? true : undefined}
      sx={{
        minWidth: 0,
        '@media print': {
          '& button': { display: 'none' },
          '& .MuiCard-root': { boxShadow: 'none', p: 1 },
          '& tr': { breakInside: 'avoid' },
        },
      }}
    >
      <Stack spacing={2.5} sx={{ minWidth: 0 }}>
        <Row sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="subtitle2" color="text.secondary">
              Struktur & Skala Upah
            </Typography>
            <Typography variant="h4" component="h1">
              {label}
            </Typography>
            <Row sx={{ mt: 0.8, gap: 1 }}>
              <Tag color="success">HIBRO · {rows.length} pegawai aktif</Tag>
              {roster && state.activePolicy && (
                <Tag color="success">
                  Kebijakan v{state.activePolicy.version} · {state.activePolicy.name}
                </Tag>
              )}
              {ready && !roster && (
                <Tag color="warning">
                  {dirty ? 'Pratinjau lokal' : 'Draf simulasi · revisi ' + state.revision}
                </Tag>
              )}
              <Typography variant="body2" color="text.secondary">
                {new Date(displayed.date + 'T12:00').toLocaleDateString('id-ID', {
                  dateStyle: 'long',
                })}
              </Typography>
            </Row>
          </Box>
          <Row>
            <Tooltip title="Cetak / PDF">
              <IconButton aria-label="Cetak / PDF" onClick={() => window.print()}>
                <Iconify icon="solar:printer-minimalistic-bold" />
              </IconButton>
            </Tooltip>
            {ready && !roster && (
              <Button
                variant="outlined"
                startIcon={<Iconify icon="solar:download-bold" />}
                onClick={() => exportFile('xlsx')}
              >
                Excel
              </Button>
            )}
            {ready && canManage && !roster && (
              <Button
                variant="contained"
                color="primary"
                startIcon={<Iconify icon="solar:copy-bold" />}
                onClick={() => edit('snapshot')}
              >
                Simpan skenario
              </Button>
            )}
          </Row>
        </Row>
        {sectionId === 'summary' && state.activePolicy && (
          <ReviewReminder
            item={state.activePolicy}
            action={<Button onClick={() => go('policy')}>Buka kebijakan</Button>}
          />
        )}
        {roster && ready && !state.activePolicy && (
          <Alert severity="info" action={<Button onClick={() => go('policy')}>Kebijakan</Button>}>
            {state.policyWorkflow
              ? 'Belum ada kebijakan SSU aktif. Grade dan target menunggu pengesahan Direktur.'
              : 'Pasang migrasi 32 untuk memuat kebijakan SSU aktif.'}{' '}
            Riwayat dan nominal yang sudah disahkan tetap tersedia.
          </Alert>
        )}
        {!ready && (
          <Alert
            severity="info"
            action={
              canManage ? <Button onClick={() => edit('setup')}>Isi parameter awal</Button> : null
            }
          >
            {state.missing
              ? 'Migrasi 24 belum tersedia.'
              : !state.canRead
                ? 'Mandat policy.read atau policy.manage tingkat lembaga diperlukan untuk membaca parameter.'
                : 'Belum ada konfigurasi SSU yang tersimpan di HRIS.'}{' '}
            Perhitungan skala dan anggaran menunggu parameter HRIS. Data pegawai dan gaji resmi
            tetap tersedia sesuai mandat.
          </Alert>
        )}
        {ready && !canManage && !roster && (
          <Alert severity="info">
            Perubahan simulasi hanya untuk pratinjau lokal. Penyimpanan memerlukan policy.manage
            tingkat lembaga.
          </Alert>
        )}
        {!d.source.regions && sectionId === 'roster' && (
          <Alert severity="info">
            Pasang migrasi 30 untuk memuat dan menyimpan wilayah acuan pegawai.
          </Alert>
        )}
        {canManage && dirty && !roster && (
          <Alert
            severity="warning"
            sx={{ position: 'sticky', top: 'var(--layout-header-desktop-height, 72px)', zIndex: 5 }}
            action={
              <Button disabled={busy} onClick={() => persist(d).catch(showError)}>
                {busy ? 'Menyimpan…' : 'Simpan ke HRIS'}
              </Button>
            }
          >
            Simulasi lembaga belum disimpan. Menyimpan dari form juga menyertakan semua perubahan
            aktif.
          </Alert>
        )}
        {!rows.length ? (
          <Alert severity="info">Tidak ada pegawai aktif pada cabang yang dapat diakses.</Alert>
        ) : !d.source.canRead ? (
          <Alert severity="info">
            Pegawai dan jabatan dari HIBRO · {d.source.branches.join(', ')}. Akun ini tidak memiliki
            mandat melihat nominal upah.
          </Alert>
        ) : (
          rows.some((x) => x.missing.length) && (
            <Alert severity="warning">
              {rows.filter((x) => x.pay != null).length} dari {rows.length} pegawai memiliki pokok
              disetujui yang dapat dibaca pada tanggal acuan. Buka Data pegawai untuk melihat isian
              yang belum lengkap.{' '}
              {d.source.legacy
                ? 'RPC 23 diperlukan untuk melengkapi pendidikan dan tunjangan tetap.'
                : ''}
            </Alert>
          )
        )}
        {!ready && sectionId === 'summary' && <Metrics d={d} rows={rows} />}
        {ready || sectionId === 'roster' || sectionId === 'guide' ? (
          <Page
            d={displayed}
            dirty={dirty}
            startRubric={startRubric}
            submitPolicy={state.policyWorkflow && canManage ? submitPolicy : null}
            rows={rows}
            view={view}
            go={go}
            edit={edit}
            change={change}
            canManage={canManage}
            snaps={snaps}
            restore={restore}
            remove={remove}
            exportFile={exportFile}
            initialFilter={search.get('cek')}
          />
        ) : (
          <Row>
            <Button variant="outlined" onClick={() => go('roster')}>
              Lihat data pegawai
            </Button>
            <Button onClick={() => go('guide')}>Panduan</Button>
          </Row>
        )}
      </Stack>
      {editor && (
        <WageEditor
          editor={editor}
          d={editor.type === 'person' ? displayed : d}
          onClose={() => setEditor(null)}
          save={save}
          busy={busy}
          canManage={canManage}
          snapshot={snapshot}
        />
      )}
      <Snackbar open={!!notice} autoHideDuration={5500} onClose={() => setNotice(null)}>
        <Alert severity={notice?.severity} onClose={() => setNotice(null)}>
          {notice?.message}
        </Alert>
      </Snackbar>
    </DashboardContent>
  );
}
