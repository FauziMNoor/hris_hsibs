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

const wageDecide = 'wage.decide';
const wageDraft = 'wage.draft';
const nominal = 'wage.nominal.read';
const isWage = (permission) => permission === nominal || permission === wageDraft;
const permissions = {
  'manpower.read': 'Lihat data',
  'manpower.manage': 'Susun rencana',
  'manpower.review': 'Tinjau usulan',
  'manpower.approve': 'Setujui usulan',
  'policy.read': 'Lihat Struktur & Skala Upah (policy.read)',
  'policy.manage': 'Kelola Struktur & Skala Upah (policy.manage)',
  [wageDecide]: 'Penetapan gaji pokok Direktur (wage.decide)',
  [wageDraft]: 'Input dan revisi usulan gaji pokok (wage.draft)',
  [nominal]: 'Lihat nominal gaji pegawai (wage.nominal.read)',
};

const isInstitutional = (permission) =>
  permission === wageDecide || permission === 'policy.read' || permission === 'policy.manage';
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
    setFormError('');
    setDialog((current) => {
      if (name !== 'permission') return { ...current, [name]: value };
      let branch = current.branch;
      if (isInstitutional(value)) branch = allBranches;
      else if (isWage(value) || isInstitutional(current.permission)) branch = '';
      return { ...current, permission: value, branch };
    });
  }

  function changeEmployee(event, employee) {
    setFormError('');
    setDialog((current) => ({
      ...current,
      employee,
      branch: isWage(current.permission)
        ? ''
        : isInstitutional(current.permission)
          ? allBranches
          : branchNames.has(employee?.branchId)
            ? employee.branchId
            : '',
    }));
  }

  async function save(event) {
    event.preventDefault();
    if (saving || (!dialog.revoke && (!dialog.branch || (!dialog.id && !dialog.employee)))) return;
    if (
      !dialog.revoke &&
      dialog.permission === wageDecide &&
      !window.confirm(
        'Berikan wewenang penetapan gaji Direktur kepada ' +
          (dialog.email || dialog.employee?.email || dialog.userId) +
          '?'
      )
    )
      return;
    setSaving(true);
    setFormError('');
    try {
      const scope = {
        p_permission: dialog.permission,
        p_branch_id:
          isInstitutional(dialog.permission) || dialog.branch === allBranches
            ? null
            : dialog.branch,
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

  const hasNominal =
    dialog?.permission === wageDraft &&
    settings.grants.some(
      (grant) =>
        grant.permission === nominal &&
        grant.active &&
        grant.id !== dialog.id &&
        grant.userId === (dialog.userId ?? dialog.employee?.userId) &&
        (grant.branchId === null || grant.branchId === dialog.branch)
    );

  function branchName(id, permission) {
    if (isInstitutional(permission)) return 'Seluruh lembaga';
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
              Atur akses Perencanaan Pegawai, Struktur & Skala Upah, dan nominal gaji.
            </Typography>
          </Stack>
          {settings && (
            <Button variant="contained" onClick={() => openDialog()} disabled={loadingEmployees}>
              Tambah mandat
            </Button>
          )}
        </Stack>

        {settings && !settings.supportsPolicy && (
          <Alert severity="info">
            Pasang migrasi 25 untuk mengelola mandat Struktur & Skala Upah.
          </Alert>
        )}
        {settings && !settings.supportsNominal && (
          <Alert severity="info">
            Pasang migrasi 26 setelah migrasi 25 untuk mengelola akses nominal gaji.
          </Alert>
        )}
        {settings && !settings.supportsWageDraft && (
          <Alert severity="info">
            Pasang migrasi 27 setelah migrasi 26 untuk mengelola mandat usulan gaji pokok.
          </Alert>
        )}
        {settings && !settings.supportsWageDecide && (
          <Alert severity="info">
            Pasang migrasi 29 untuk mengelola mandat penetapan gaji Direktur.
          </Alert>
        )}
        {loadError && <Alert severity="error">{loadError}</Alert>}
        {notice && <Alert severity="success">{notice}</Alert>}

        {settings && (
          <Card>
            {settings.grants.length === 0 ? (
              <Typography sx={{ p: 3 }}>Belum ada mandat.</Typography>
            ) : (
              <TableContainer>
                <Table size="small" aria-label="Daftar mandat HRIS">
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
                        <TableCell>{branchName(grant.branchId, grant.permission)}</TableCell>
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
                  di cakupan {branchName(dialog.branchId, dialog.permission)}?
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
                    {Object.entries(permissions)
                      .filter(([value]) =>
                        value === wageDecide
                          ? settings.supportsWageDecide
                          : value === wageDraft
                            ? settings.supportsWageDraft
                            : value === nominal
                              ? settings.supportsNominal
                              : settings.supportsPolicy || !isInstitutional(value)
                      )
                      .map(([value, label]) => (
                        <MenuItem key={value} value={value}>
                          {label}
                        </MenuItem>
                      ))}
                  </TextField>
                  {isInstitutional(dialog.permission) ? (
                    <>
                      <TextField
                        label="Cakupan"
                        value="Seluruh lembaga"
                        slotProps={{ input: { readOnly: true } }}
                      />
                      {dialog.permission === wageDecide ? (
                        <Alert severity="warning">
                          Pilih hanya akun Direktur yang berwenang menyetujui dan mengembalikan
                          usulan gaji. Tambahkan mandat Lihat nominal gaji pegawai secara terpisah
                          untuk cabang yang ditinjau.
                        </Alert>
                      ) : (
                        <Alert severity="info">
                          {dialog.permission === 'policy.manage'
                            ? 'Dapat mengubah evaluasi jabatan, parameter, grade, dan skenario bersama. Pastikan pegawai memiliki akses master semua cabang.'
                            : 'Dapat melihat simulasi bersama tanpa menyimpan perubahan. Akses master pegawai mengikuti mandat cabang.'}{' '}
                          Mandat ini tidak membuka nominal gaji individu.
                        </Alert>
                      )}
                    </>
                  ) : (
                    <TextField
                      select
                      name="branch"
                      label="Cakupan cabang"
                      value={dialog.branch}
                      onChange={changeField}
                      helperText={
                        dialog.permission === nominal
                          ? 'Pilih cakupan akses nominal gaji.'
                          : dialog.permission === wageDraft
                            ? 'Pilih cakupan usulan gaji pokok.'
                            : 'Semua cabang juga mencakup jabatan tanpa cabang khusus.'
                      }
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
                  )}
                  {dialog.permission === wageDraft && (
                    <Alert
                      severity={dialog.branch === allBranches || !hasNominal ? 'warning' : 'info'}
                    >
                      {dialog.branch === allBranches &&
                        'Mandat usulan berlaku untuk semua cabang. '}
                      Pengajuan memerlukan izin Lihat nominal gaji pegawai di cabang yang sama.
                      Penetapan tetap oleh Direktur.
                      {dialog.branch &&
                        (dialog.id || dialog.employee) &&
                        !hasNominal &&
                        ' Pastikan ada mandat baca terpisah untuk setiap cabang yang ditangani. Gunakan Tambah mandat agar izin lama tetap aktif.'}
                    </Alert>
                  )}
                  {dialog.permission === nominal && (
                    <Alert severity={dialog.branch === allBranches ? 'warning' : 'info'}>
                      {dialog.branch === allBranches
                        ? 'Akun ini akan dapat melihat nominal gaji individu di semua cabang.'
                        : 'Akun ini dapat melihat nominal gaji individu di cabang yang dipilih.'}{' '}
                      Izin ini tidak memberi hak mengubah atau menetapkan gaji.
                    </Alert>
                  )}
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
