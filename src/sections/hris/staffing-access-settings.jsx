import { useState, useEffect } from 'react';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import TableRow from '@mui/material/TableRow';
import MenuItem from '@mui/material/MenuItem';
import TableBody from '@mui/material/TableBody';
import TableHead from '@mui/material/TableHead';
import TableCell from '@mui/material/TableCell';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import Autocomplete from '@mui/material/Autocomplete';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TableContainer from '@mui/material/TableContainer';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';

import { LoadingScreen } from 'src/components/loading-screen';

const permissions = {
  'manpower.read': 'Lihat data',
  'manpower.manage': 'Susun rencana',
  'manpower.review': 'Tinjau usulan',
  'manpower.approve': 'Setujui usulan',
};

const allBranches = 'all';
const allBranchesLabel = 'Semua cabang';
const newGrant = { id: null, employee: null, permission: 'manpower.read', branch: '' };

export default function StaffingAccessSettings() {
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [employeeError, setEmployeeError] = useState('');

  useEffect(() => {
    let ignore = false;
    hrisRpc('hris_staffing_access_settings')
      .then((result) => {
        if (!ignore) setSettings(result);
      })
      .catch((error) => {
        if (!ignore) setLoadError(error.message);
      });
    return () => {
      ignore = true;
    };
  }, []);

  async function openDialog(grant, revoke = false) {
    setFormError('');
    setNotice('');
    setDialog(grant ? { ...grant, branch: grant.branchId ?? allBranches, revoke } : newGrant);
    if (grant) return;

    setEmployees([]);
    setEmployeeError('');
    setLoadingEmployees(true);
    try {
      setEmployees(await hrisRpc('hris_staffing_access_employees'));
    } catch (error) {
      setEmployeeError(error.message);
    } finally {
      setLoadingEmployees(false);
    }
  }

  function changeField(event) {
    const { name, value } = event.target;
    setDialog((current) => ({ ...current, [name]: value }));
  }

  function changeEmployee(event, employee) {
    setFormError('');
    setDialog((current) => ({
      ...current,
      employee,
      branch: branchNames.has(employee?.branchId) ? employee.branchId : '',
    }));
  }

  async function save(event) {
    event.preventDefault();
    if (saving || (!dialog.revoke && (!dialog.branch || (!dialog.id && !dialog.employee)))) return;
    setSaving(true);
    setFormError('');
    try {
      const scope = {
        p_permission: dialog.permission,
        p_branch_id: dialog.branch === allBranches ? null : dialog.branch,
      };
      const result = dialog.id
        ? await hrisRpc('hris_save_staffing_access', {
            ...scope,
            p_id: dialog.id,
            p_email: null,
            p_revoke: Boolean(dialog.revoke),
          })
        : await hrisRpc('hris_add_staffing_access_for_employee', {
            ...scope,
            p_employee_id: dialog.employee.id,
            p_user_id: dialog.employee.userId,
          });
      setSettings(result);
      setNotice(dialog.revoke ? 'Mandat dicabut.' : 'Mandat disimpan.');
      setDialog(null);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings && !loadError) return <LoadingScreen />;

  const branchNames = new Map(settings?.branches.map((branch) => [branch.id, branch.name]));

  function branchName(id) {
    return id ? (branchNames.get(id) ?? 'Cabang tidak tersedia') : allBranchesLabel;
  }

  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          justifyContent="space-between"
          spacing={2}
        >
          <Stack spacing={0.5}>
            <Typography variant="h4">Pengaturan Mandat</Typography>
            <Typography color="text.secondary">
              Atur akses Perencanaan Pegawai berdasarkan akun login dan cabang.
            </Typography>
          </Stack>
          {settings && (
            <Button variant="contained" onClick={() => openDialog()} disabled={loadingEmployees}>
              Tambah mandat
            </Button>
          )}
        </Stack>

        {loadError && <Alert severity="error">{loadError}</Alert>}
        {notice && <Alert severity="success">{notice}</Alert>}

        {settings && (
          <Card>
            {settings.grants.length === 0 ? (
              <Typography sx={{ p: 3 }}>Belum ada mandat Perencanaan Pegawai.</Typography>
            ) : (
              <TableContainer>
                <Table size="small" aria-label="Daftar mandat Perencanaan Pegawai">
                  <TableHead>
                    <TableRow>
                      <TableCell>Akun</TableCell>
                      <TableCell>Izin</TableCell>
                      <TableCell>Cakupan</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Tindakan</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {settings.grants.map((grant) => (
                      <TableRow key={grant.id}>
                        <TableCell>{grant.email || grant.userId}</TableCell>
                        <TableCell>{permissions[grant.permission]}</TableCell>
                        <TableCell>{branchName(grant.branchId)}</TableCell>
                        <TableCell>{grant.active ? 'Aktif' : 'Di luar masa berlaku'}</TableCell>
                        <TableCell align="right">
                          <Stack direction="row" justifyContent="flex-end">
                            <Button onClick={() => openDialog(grant)}>Edit</Button>
                            <Button color="error" onClick={() => openDialog(grant, true)}>
                              Cabut
                            </Button>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        )}
      </Stack>

      {dialog && (
        <Dialog
          open
          onClose={saving ? undefined : () => setDialog(null)}
          fullWidth
          maxWidth="sm"
          scroll="paper"
          slotProps={{ paper: { component: 'form', onSubmit: save } }}
        >
          <DialogTitle>
            {dialog.revoke ? 'Cabut mandat' : `${dialog.id ? 'Edit' : 'Tambah'} mandat`}
          </DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {formError && <Alert severity="error">{formError}</Alert>}
              {dialog.revoke ? (
                <Typography sx={{ overflowWrap: 'anywhere' }}>
                  Cabut izin {permissions[dialog.permission]} untuk {dialog.email || dialog.userId}{' '}
                  di cakupan {branchName(dialog.branchId)}?
                </Typography>
              ) : (
                <>
                  {!dialog.id && (
                    <>
                      {employeeError && <Alert severity="error">{employeeError}</Alert>}
                      <Autocomplete
                        options={employees}
                        value={dialog.employee}
                        onChange={changeEmployee}
                        getOptionLabel={(employee) => `${employee.name} — ${employee.email}`}
                        getOptionKey={(employee) => employee.id}
                        isOptionEqualToValue={(option, value) => option.id === value.id}
                        disabled={saving || Boolean(employeeError)}
                        loading={loadingEmployees}
                        loadingText="Memuat pegawai HIBRO…"
                        noOptionsText={
                          employees.length
                            ? 'Pegawai tidak ditemukan.'
                            : 'Tidak ada pegawai aktif dengan akun login HIBRO yang tersedia.'
                        }
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label="Pegawai HIBRO"
                            placeholder="Cari nama pegawai"
                            helperText="Pilih pegawai dengan akun login HIBRO yang terhubung."
                          />
                        )}
                      />
                    </>
                  )}
                  <TextField
                    label="Email akun login"
                    value={
                      dialog.id ? dialog.email || dialog.userId : (dialog.employee?.email ?? '')
                    }
                    slotProps={{ input: { readOnly: true } }}
                  />
                  <TextField
                    select
                    name="permission"
                    label="Izin"
                    value={dialog.permission}
                    onChange={changeField}
                    disabled={saving}
                  >
                    {Object.entries(permissions).map(([value, label]) => (
                      <MenuItem key={value} value={value}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    name="branch"
                    label="Cakupan cabang"
                    value={dialog.branch}
                    onChange={changeField}
                    helperText="Semua cabang juga mencakup jabatan tanpa cabang khusus."
                    disabled={saving}
                    required
                  >
                    {settings.branches.map((branch) => (
                      <MenuItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </MenuItem>
                    ))}
                    {dialog.branchId && !branchNames.has(dialog.branchId) && (
                      <MenuItem value={dialog.branchId} disabled>
                        Cabang tidak tersedia
                      </MenuItem>
                    )}
                    <MenuItem value={allBranches}>{allBranchesLabel}</MenuItem>
                  </TextField>
                </>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialog(null)} disabled={saving}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="contained"
              color={dialog.revoke ? 'error' : 'primary'}
              loading={saving}
              disabled={!dialog.revoke && (!dialog.branch || (!dialog.id && !dialog.employee))}
            >
              {dialog.revoke ? 'Cabut mandat' : 'Simpan'}
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </DashboardContent>
  );
}
