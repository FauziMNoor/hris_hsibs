import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import CardContent from '@mui/material/CardContent';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { hrisRpc, supabase } from 'src/lib/supabase';

import { LoadingScreen } from 'src/components/loading-screen';

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' });

function hasGrant(grants, permission, branch = null) {
  return grants.some(
    (grant) =>
      grant.permission === permission && (grant.cabang_id === null || grant.cabang_id === branch)
  );
}

export default function WageWorkspace() {
  const [access, setAccess] = useState(null);
  const [branch, setBranch] = useState('');
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([hrisRpc('hris_get_access'), hrisRpc('hris_get_wage_branches')])
      .then(([grants, branches]) => {
        if (!active) return;
        setAccess({ grants, branches });
        setBranch(branches[0]?.cabang_id ?? '');
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      const { error: failure } = await supabase.auth.signOut({ scope: 'local' });
      if (failure) throw failure;
    } catch {
      setError('Sesi belum berhasil ditutup. Coba lagi.');
    } finally {
      setSigningOut(false);
    }
  }

  if (!access && !error) return <LoadingScreen />;

  return (
    <Container component="main" maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Stack spacing={3}>
        <Stack direction="row" spacing={2} alignItems="center" justifyContent="space-between">
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline">HRIS HSIBoardingSchool</Typography>
            <Typography variant="h4" component="h1">
              Penetapan upah pokok
            </Typography>
          </Box>
          <Button onClick={signOut} loading={signingOut}>
            Keluar
          </Button>
        </Stack>
        <Button
          component={RouterLink}
          href={paths.dashboard.manpower}
          sx={{ alignSelf: 'flex-start' }}
        >
          Beban mengajar guru
        </Button>
        {error && <Alert severity="error">{error}</Alert>}
        {access &&
          (access.branches.length ? (
            <>
              <TextField
                select
                label="Cabang"
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
              >
                {access.branches.map((item) => (
                  <MenuItem key={item.cabang_id} value={item.cabang_id}>
                    {item.nama_cabang}
                  </MenuItem>
                ))}
              </TextField>
              <BranchWages key={branch} branch={branch} grants={access.grants} />
            </>
          ) : (
            <Alert severity="info">
              Akun Anda belum memiliki mandat upah pada cabang mana pun.
            </Alert>
          ))}
      </Stack>
    </Container>
  );
}

function BranchWages({ branch, grants }) {
  const canDraft = hasGrant(grants, 'wage.draft', branch);
  const canRead = hasGrant(grants, 'wage.nominal.read', branch);
  const canDecide = canRead && hasGrant(grants, 'wage.decide');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const args = { p_cabang_id: branch };
    Promise.all([
      canDraft ? hrisRpc('hris_get_wage_employees', args) : [],
      canDecide ? hrisRpc('hris_get_wage_proposals', args) : [],
      canRead ? hrisRpc('hris_get_wage_history', args) : [],
      canDraft ? hrisRpc('hris_get_my_wage_proposals', args) : [],
    ])
      .then(([employees, proposals, history, myProposals]) => {
        if (active) setData({ employees, proposals, history, myProposals });
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [branch, canDecide, canDraft, canRead, reload]);

  function refresh() {
    setData(null);
    setError('');
    setReload((value) => value + 1);
  }

  async function decide(reject) {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const args = { p_decision_id: selected.decision_id };
      if (reject) {
        await hrisRpc('hris_reject_wage_decision', { ...args, p_reason: rejectionReason.trim() });
      } else {
        await hrisRpc('hris_approve_wage_decision', args);
      }
      setSelected(null);
      setNotice(
        reject ? 'Usulan dikembalikan kepada penyusun.' : 'Upah pokok berhasil ditetapkan.'
      );
      refresh();
    } catch (failure) {
      setSelected(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data && !error) return <LoadingScreen />;
  if (!data)
    return (
      <Alert severity="error" action={<Button onClick={refresh}>Coba lagi</Button>}>
        {error}
      </Alert>
    );

  return (
    <>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      {(canDecide || canRead) && (
        <Button sx={{ alignSelf: 'flex-end' }} onClick={refresh}>
          Muat ulang data
        </Button>
      )}
      {canDraft && canRead && (
        <WageDraft
          branch={branch}
          employees={data.employees}
          history={data.history}
          onSubmitted={() => {
            setNotice('Usulan dikirim untuk ditinjau Direktur.');
            refresh();
          }}
        />
      )}
      {canDraft && !canRead && (
        <Card>
          <CardContent>
            <Typography variant="h6">Pegawai aktif</Typography>
            <Typography color="text.secondary">
              Perhitungan upah memerlukan mandat membaca nominal.
            </Typography>
            {data.employees.map((person) => (
              <Typography key={person.pegawai_id}>{person.nama_lengkap}</Typography>
            ))}
          </CardContent>
        </Card>
      )}
      {canDecide && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6" component="h2">
                Usulan menunggu penetapan
              </Typography>
              {!data.proposals.length && (
                <Typography color="text.secondary">Belum ada usulan.</Typography>
              )}
              {data.proposals.map((proposal) => (
                <Stack key={proposal.decision_id} spacing={1} sx={{ overflowWrap: 'anywhere' }}>
                  <Typography fontWeight={600}>
                    {proposal.employee_name} · Grade {proposal.grade}
                  </Typography>
                  <Typography>
                    Berlaku {proposal.effective_from} · Usulan{' '}
                    {rupiah.format(proposal.proposed_salary)}
                  </Typography>
                  <Typography color="text.secondary">
                    Rekomendasi {rupiah.format(proposal.recommended_salary)}
                  </Typography>
                  {proposal.reason && <Typography>Alasan: {proposal.reason}</Typography>}
                  <Button
                    variant="outlined"
                    sx={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                      setRejectionReason('');
                      setSelected(proposal);
                    }}
                  >
                    Tinjau penetapan
                  </Button>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
      {canDraft && data.myProposals.length > 0 && (
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h6" component="h2">
                Usulan saya
              </Typography>
              {data.myProposals.map((proposal) => (
                <Box key={proposal.decision_id} sx={{ overflowWrap: 'anywhere' }}>
                  <Typography fontWeight={600}>
                    {proposal.employee_name} · {proposal.effective_from}
                  </Typography>
                  <Typography color="text.secondary">
                    {
                      {
                        proposed: 'Menunggu penetapan',
                        approved: 'Ditetapkan',
                        rejected: 'Dikembalikan',
                      }[proposal.status]
                    }
                    {proposal.rejection_reason && ` — ${proposal.rejection_reason}`}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
      {canRead && (
        <Card>
          <CardContent>
            <Stack spacing={1.5}>
              <Typography variant="h6" component="h2">
                Riwayat upah resmi
              </Typography>
              {!data.history.length && (
                <Typography color="text.secondary">Belum ada upah yang ditetapkan.</Typography>
              )}
              {data.history.map((decision) => (
                <Box key={decision.decision_id} sx={{ overflowWrap: 'anywhere' }}>
                  <Typography fontWeight={600}>
                    {decision.employee_name} · {rupiah.format(decision.official_salary)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {decision.effective_from} — {decision.effective_to ?? 'tanpa tanggal akhir'}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
      <Dialog
        open={Boolean(selected)}
        onClose={busy ? undefined : () => setSelected(null)}
        maxWidth="sm"
        fullWidth
        scroll="paper"
      >
        <DialogTitle>Konfirmasi penetapan upah</DialogTitle>
        <DialogContent sx={{ overflowWrap: 'anywhere' }}>
          {selected && (
            <Typography>
              Tetapkan upah pokok {selected.employee_name} sebesar{' '}
              {rupiah.format(selected.proposed_salary)} mulai {selected.effective_from}.
              {selected.supersedes_id && ' Periode keputusan lama akan diakhiri sehari sebelumnya.'}
            </Typography>
          )}
          <TextField
            fullWidth
            multiline
            disabled={busy}
            margin="normal"
            label="Alasan pengembalian"
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelected(null)} disabled={busy}>
            Batal
          </Button>
          <Button onClick={() => decide(true)} disabled={busy || !rejectionReason.trim()}>
            Kembalikan
          </Button>
          <Button onClick={() => decide(false)} loading={busy} variant="contained">
            Tetapkan
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function WageDraft({ branch, employees, history, onSubmitted }) {
  const [employee, setEmployee] = useState('');
  const [date, setDate] = useState('');
  const [calculation, setCalculation] = useState(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [supersedes, setSupersedes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(null);

  function resetCalculation() {
    setCalculation(null);
    setSupersedes('');
    setReason('');
    setError('');
    request.current = null;
  }

  async function calculate(event) {
    event.preventDefault();
    resetCalculation();
    setBusy(true);
    try {
      const result = await hrisRpc('hris_calculate_wage', {
        p_pegawai_id: employee,
        p_cabang_id: branch,
        p_effective_on: date,
      });
      setCalculation(result);
      setAmount(String(result.recommended_salary));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const args = {
      p_calculation_id: calculation.calculation_id,
      p_official_salary: amount,
      p_reason: reason.trim() || null,
      p_supersedes_id: supersedes || null,
    };
    const key = JSON.stringify(args);
    try {
      if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
      await hrisRpc('hris_submit_wage_decision', { ...args, p_decision_id: request.current.id });
      setCalculation(null);
      onSubmitted();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const previous = history.filter(
    (item) =>
      item.pegawai_id === employee &&
      item.effective_from < date &&
      (!item.effective_to || item.effective_to >= date)
  );

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            Siapkan usulan upah
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack component="form" spacing={2} onSubmit={calculate}>
            {employees.length ? (
              <TextField
                required
                select
                disabled={busy}
                label="Pegawai"
                value={employee}
                onChange={(event) => {
                  setEmployee(event.target.value);
                  resetCalculation();
                }}
              >
                {employees.map((person) => (
                  <MenuItem key={person.pegawai_id} value={person.pegawai_id}>
                    {person.nama_lengkap}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <Typography color="text.secondary">Tidak ada pegawai aktif di cabang ini.</Typography>
            )}
            <TextField
              required
              disabled={busy}
              type="date"
              label="Tanggal mulai berlaku"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                resetCalculation();
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button type="submit" variant="outlined" disabled={!employee || busy}>
              Hitung rekomendasi
            </Button>
          </Stack>
          {calculation && (
            <Stack component="form" spacing={2} onSubmit={submit}>
              <Alert severity="info">
                Grade {calculation.grade} · Rekomendasi{' '}
                {rupiah.format(calculation.recommended_salary)}
              </Alert>
              <TextField
                required
                disabled={busy}
                type="number"
                label="Usulan upah pokok (Rp)"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                slotProps={{ htmlInput: { min: 0.01, step: 0.01 } }}
              />
              <TextField
                disabled={busy}
                required={Number(amount) !== calculation.recommended_salary}
                multiline
                label="Alasan selisih"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              {previous.length > 0 && (
                <TextField
                  select
                  disabled={busy}
                  label="Keputusan yang digantikan"
                  value={supersedes}
                  onChange={(event) => setSupersedes(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                >
                  <MenuItem value="">Tidak ada</MenuItem>
                  {previous.map((item) => (
                    <MenuItem key={item.decision_id} value={item.decision_id}>
                      Berlaku {item.effective_from}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              <Button type="submit" variant="contained" loading={busy}>
                Ajukan ke Direktur
              </Button>
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
