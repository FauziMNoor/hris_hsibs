import { Fragment, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Select from '@mui/material/Select';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import MenuItem from '@mui/material/MenuItem';
import TableBody from '@mui/material/TableBody';
import TableHead from '@mui/material/TableHead';
import TableCell from '@mui/material/TableCell';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import TableContainer from '@mui/material/TableContainer';

import { hrisRpc } from 'src/lib/supabase';
import { DashboardContent } from 'src/layouts/dashboard';
import {
  cellInfo,
  isChecked,
  matrixRows,
  toggleAccess,
  ALL_BRANCHES,
  SELF_APPROVE,
  isInstitutional,
  exceptionBlocker,
  accessSaveRequest,
  groupGrantsByUser,
} from 'src/lib/hris/staffing-access-matrix';

import { Iconify } from 'src/components/iconify';
import { LoadingScreen } from 'src/components/loading-screen';

const wageDecide = 'wage.decide';
const policyDecide = 'policy.decide';
const wageDraft = 'wage.draft';
const nominal = 'wage.nominal.read';
const allBranchesLabel = 'Semua cabang';

const permissions = {
  'manpower.read': 'Lihat data',
  'manpower.manage': 'Susun rencana',
  'manpower.review': 'Tinjau usulan',
  'manpower.approve': 'Setujui usulan',
  'policy.read': 'Lihat Struktur & Skala Upah (policy.read)',
  'policy.manage': 'Kelola Struktur & Skala Upah (policy.manage)',
  [policyDecide]: 'Pengesahan kebijakan SSU Direktur (policy.decide)',
  [SELF_APPROVE]: 'Pengecualian Direktur — sahkan usulan kebijakan SSU sendiri',
  [wageDecide]: 'Penetapan gaji pokok Direktur (wage.decide)',
  [wageDraft]: 'Input dan revisi usulan gaji pokok (wage.draft)',
  [nominal]: 'Lihat nominal gaji pegawai (wage.nominal.read)',
};

function isSupported(permission, settings) {
  if (permission === SELF_APPROVE) return settings.supportsPolicySelfApprove === true;
  if (permission === policyDecide) return settings.supportsPolicyDecide;
  if (permission === wageDecide) return settings.supportsWageDecide;
  if (permission === wageDraft) return settings.supportsWageDraft;
  if (permission === nominal) return settings.supportsNominal;
  return settings.supportsPolicy || !isInstitutional(permission);
}

export default function StaffingAccessSettings() {
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [employees, setEmployees] = useState([]);
  const [employeeError, setEmployeeError] = useState('');
  const [scope, setScope] = useState(ALL_BRANCHES);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [pending, setPending] = useState({});
  const [expandedUserIds, setExpandedUserIds] = useState({});

  useEffect(() => {
    let ignore = false;

    (async () => {
      try {
        const [settingsResult, employeesResult] = await Promise.all([
          hrisRpc('hris_staffing_access_settings'),
          hrisRpc('hris_staffing_access_employees').catch((error) => {
            if (!ignore) setEmployeeError(error.message);
            return [];
          }),
        ]);
        if (ignore) return;
        setSettings(settingsResult);
        setEmployees(employeesResult ?? []);
      } catch (error) {
        if (!ignore) setLoadError(error.message);
      }
    })();

    return () => {
      ignore = true;
    };
  }, []);

  if (!settings && !loadError) return <LoadingScreen />;

  const grants = settings?.grants ?? [];
  const branches = settings?.branches ?? [];
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));
  const knownBranchIds = new Set(branches.map((branch) => branch.id));
  const unknownBranchIds = [
    ...new Set(
      grants
        .filter((grant) => grant.branchId && !knownBranchIds.has(grant.branchId))
        .map((grant) => grant.branchId)
    ),
  ];
  const scopeLabel =
    scope === ALL_BRANCHES ? allBranchesLabel : (branchNames.get(scope) ?? 'Cabang tidak tersedia');
  const columns = settings
    ? Object.entries(permissions)
        .filter(([value]) => isSupported(value, settings))
        .map(([value, label]) => ({ value, label, institutional: isInstitutional(value) }))
    : [];
  const allRows = matrixRows(employees, grants);
  const grantGroups = groupGrantsByUser(grants);
  const selectedRow = selectedUserId
    ? (allRows.find((row) => row.userId === selectedUserId) ?? null)
    : null;
  const pendingCount = Object.keys(pending).length;

  function toggleExpanded(userId) {
    setExpandedUserIds((current) => {
      const next = { ...current };
      if (next[userId]) delete next[userId];
      else next[userId] = true;
      return next;
    });
  }

  function chooseAccount(userId) {
    if (userId === selectedUserId) return;
    if (
      pendingCount > 0 &&
      !window.confirm(
        'Ada perubahan mandat yang belum disimpan. Ganti akun dan batalkan perubahan tersebut?'
      )
    )
      return;
    setSelectedUserId(userId);
    setPending({});
    setFormError('');
    setNotice('');
  }

  function toggle(row, permission) {
    if (!settings || !row) return;
    setFormError('');
    setNotice('');
    setPending((current) =>
      toggleAccess(current, cellInfo({ grants, row, permission, scope }), grants)
    );
  }

  function cancelPending() {
    setPending({});
    setFormError('');
  }

  async function saveChanges() {
    if (saving || !settings) return;
    let request;
    try {
      request = accessSaveRequest({ rows: allRows, grants, pending });
    } catch (error) {
      setFormError(error.message);
      return;
    }
    const changes = request.args.p_changes;
    const special = request.rpc === 'hris_save_ssu_director_access';
    if (!changes.length && !special) {
      setPending({});
      return;
    }

    const revokes = changes.filter((change) => change.action === 'revoke');
    const directorAdds = changes.filter(
      (change) =>
        change.action === 'grant' && [wageDecide, policyDecide].includes(change.permission)
    );
    if (special) {
      const account = selectedRow.email || selectedRow.name;
      const question = request.args.p_revoke_id
        ? `Cabut pengecualian Direktur untuk ${account}?`
        : `Izinkan ${account} mengesahkan usulan kebijakan SSU sendiri untuk seluruh lembaga? Setiap pengesahan memerlukan alasan dan tercatat dalam audit.`;
      const other = changes.map((c) => {
        const permission = c.permission ?? grants.find((g) => g.id === c.id)?.permission;
        return (c.action === 'grant' ? 'Berikan ' : 'Cabut ') + permissions[permission];
      });
      if (!window.confirm([question, ...other].join('\n'))) return;
    } else if (directorAdds.length) {
      const rowByUser = new Map(allRows.map((row) => [row.userId, row]));
      const accounts = directorAdds
        .map(
          (change) =>
            (rowByUser.get(change.userId)?.email || change.userId) + ' (' + change.permission + ')'
        )
        .join(', ');
      if (
        !window.confirm(
          `Berikan wewenang Direktur kepada ${accounts}?` +
            (revokes.length ? ` ${revokes.length} mandat lain akan dicabut sekaligus.` : '')
        )
      )
        return;
    } else if (revokes.length && !window.confirm(`Cabut ${revokes.length} mandat terpilih?`)) {
      return;
    }

    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const result = await hrisRpc(request.rpc, request.args);
      setSettings(result);
      setPending({});
      setNotice('Mandat disimpan.');
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardContent>
      <Stack spacing={3}>
        <Stack spacing={0.5}>
          <Typography variant="h4">Pengaturan Mandat</Typography>
          <Typography color="text.secondary">
            Pilih pegawai lalu atur daftar izinnya sekaligus. Daftar mandat yang sudah ada
            ditampilkan di bawah.
          </Typography>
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
        {settings && !settings.supportsPolicyDecide && (
          <Alert severity="info">
            Pasang migrasi 32 untuk mengatur mandat pengesahan kebijakan SSU Direktur.
          </Alert>
        )}
        {settings?.supportsPolicyDecide && !settings.supportsPolicySelfApprove && (
          <Alert severity="info">
            Pasang migrasi 38 versi terbaru sekali untuk mengatur pengecualian Direktur di halaman
            ini.
          </Alert>
        )}
        {loadError && <Alert severity="error">{loadError}</Alert>}
        {employeeError && (
          <Alert severity="error">
            Daftar pegawai HIBRO gagal dimuat: {employeeError} Pilihan akun hanya berasal dari
            mandat yang sudah ada.
          </Alert>
        )}
        {formError && <Alert severity="error">{formError}</Alert>}
        {notice && <Alert severity="success">{notice}</Alert>}

        {settings && (
          <Card>
            <Stack spacing={2} sx={{ p: 3 }}>
              <Typography variant="h6">Atur mandat pegawai</Typography>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                alignItems={{ xs: 'stretch', md: 'center' }}
              >
                <Autocomplete
                  options={allRows}
                  value={selectedRow}
                  onChange={(event, row) => chooseAccount(row?.userId ?? null)}
                  getOptionLabel={(row) => `${row.name} — ${row.email || row.userId}`}
                  getOptionKey={(row) => row.userId}
                  isOptionEqualToValue={(option, value) => option.userId === value.userId}
                  disabled={saving}
                  sx={{ flex: 1, minWidth: 240 }}
                  noOptionsText="Pegawai atau akun tidak ditemukan."
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Pilih pegawai"
                      placeholder="Cari nama atau email"
                    />
                  )}
                />
                <Select
                  size="small"
                  value={scope}
                  onChange={(event) => setScope(event.target.value)}
                  disabled={saving || !selectedRow}
                  inputProps={{ 'aria-label': 'Cakupan cabang' }}
                  renderValue={(value) =>
                    value === ALL_BRANCHES
                      ? allBranchesLabel
                      : (branchNames.get(value) ?? 'Cabang tidak tersedia')
                  }
                  sx={{ minWidth: 220 }}
                >
                  <MenuItem value={ALL_BRANCHES}>{allBranchesLabel}</MenuItem>
                  {branches.map((branch) => (
                    <MenuItem key={branch.id} value={branch.id}>
                      {branch.name}
                    </MenuItem>
                  ))}
                  {unknownBranchIds.map((id) => (
                    <MenuItem key={id} value={id}>
                      Cabang tidak tersedia ({id.slice(0, 8)}…)
                    </MenuItem>
                  ))}
                </Select>
                <Stack direction="row" spacing={1} justifyContent="flex-end">
                  {pendingCount > 0 && (
                    <Button onClick={cancelPending} disabled={saving}>
                      Batalkan
                    </Button>
                  )}
                  <Button
                    variant="contained"
                    onClick={saveChanges}
                    loading={saving}
                    disabled={pendingCount === 0 || saving}
                  >
                    {pendingCount > 0 ? `Simpan perubahan (${pendingCount})` : 'Simpan perubahan'}
                  </Button>
                </Stack>
              </Stack>

              {selectedRow && (
                <>
                  <Box>
                    <Typography variant="subtitle1">{selectedRow.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {selectedRow.email || selectedRow.userId}
                    </Typography>
                    {!selectedRow.employeeId && (
                      <Typography variant="caption" color="warning.main">
                        Akun tanpa data pegawai aktif — hanya mandat yang sudah ada yang dapat
                        dicabut.
                      </Typography>
                    )}
                  </Box>
                  <Stack spacing={1}>
                    {columns.map((column) => {
                      const cell = cellInfo({
                        grants: settings.grants,
                        row: selectedRow,
                        permission: column.value,
                        scope,
                      });
                      const entry = pending[cell.key];
                      const checked = isChecked(cell, pending);
                      const inactive = cell.existing && !cell.active && !entry;
                      const special = column.value === SELF_APPROVE;
                      const blocked =
                        special && !checked
                          ? exceptionBlocker({ grants, row: selectedRow, pending })
                          : '';
                      const disabled = saving || (!cell.existing && !cell.canGrant) || !!blocked;
                      const tooltip =
                        !cell.canGrant && !cell.existing
                          ? 'Hanya pegawai aktif dengan akun HIBRO yang dapat diberi mandat.'
                          : inactive
                            ? 'Mandat di luar masa berlaku. Hapus centang untuk mencabut.'
                            : column.institutional
                              ? 'Berlaku untuk semua cabang.'
                              : `Cakupan: ${scopeLabel}.`;

                      return (
                        <Box
                          key={column.value}
                          component="label"
                          sx={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: 1,
                            p: 1,
                            borderRadius: 1,
                            cursor: disabled ? 'default' : 'pointer',
                            bgcolor: entry ? 'action.selected' : undefined,
                          }}
                        >
                          <Tooltip title={blocked || tooltip}>
                            <span>
                              <Checkbox
                                checked={checked}
                                onChange={() => toggle(selectedRow, column.value)}
                                disabled={disabled}
                                color={inactive ? 'warning' : 'primary'}
                                inputProps={{
                                  'aria-label': `${selectedRow.name} — ${column.label} — ${
                                    column.institutional ? allBranchesLabel : scopeLabel
                                  }`,
                                }}
                              />
                            </span>
                          </Tooltip>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2">{column.label}</Typography>
                            <Typography
                              variant="caption"
                              color={blocked ? 'warning.main' : 'text.secondary'}
                            >
                              {special
                                ? blocked ||
                                  'Hanya satu akun untuk seluruh lembaga. Berlaku khusus kebijakan SSU. Pencabutan salah satu mandat dasar ikut mencabut pengecualian.'
                                : 'Cakupan: ' +
                                  (column.institutional ? allBranchesLabel : scopeLabel)}
                            </Typography>
                          </Box>
                        </Box>
                      );
                    })}
                  </Stack>
                </>
              )}
            </Stack>
          </Card>
        )}

        {settings && (
          <Card>
            <Stack spacing={2} sx={{ p: 3 }}>
              <Typography variant="h6">Daftar mandat</Typography>
              {grantGroups.length === 0 ? (
                <Typography color="text.secondary">Belum ada mandat.</Typography>
              ) : (
                <TableContainer>
                  <Table size="small" aria-label="Daftar mandat HRIS">
                    <TableHead>
                      <TableRow>
                        <TableCell>Akun</TableCell>
                        <TableCell>Jumlah mandat</TableCell>
                        <TableCell align="right">Tindakan</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {grantGroups.map((group) => {
                        const expanded = Boolean(expandedUserIds[group.userId]);
                        const selected = group.userId === selectedUserId;
                        const inactiveCount = group.grants.filter((grant) => !grant.active).length;
                        return (
                          <Fragment key={group.userId}>
                            <TableRow selected={selected} hover>
                              <TableCell>
                                <Button
                                  size="small"
                                  color="inherit"
                                  aria-expanded={expanded}
                                  aria-label={`${expanded ? 'Sembunyikan' : 'Tampilkan'} mandat ${group.email || group.userId}`}
                                  onClick={() => toggleExpanded(group.userId)}
                                  startIcon={
                                    <Iconify
                                      icon={
                                        expanded ? 'eva:chevron-down-fill' : 'carbon:chevron-right'
                                      }
                                    />
                                  }
                                  sx={{
                                    px: 0.5,
                                    minWidth: 0,
                                    justifyContent: 'flex-start',
                                    textAlign: 'left',
                                    overflowWrap: 'anywhere',
                                  }}
                                >
                                  {group.email || group.userId}
                                </Button>
                              </TableCell>
                              <TableCell>
                                {group.grants.length} mandat
                                {inactiveCount > 0
                                  ? ` (${inactiveCount} di luar masa berlaku)`
                                  : ''}
                              </TableCell>
                              <TableCell align="right">
                                <Button
                                  size="small"
                                  onClick={() => chooseAccount(group.userId)}
                                  disabled={selected || saving}
                                >
                                  {selected ? 'Dipilih' : 'Atur'}
                                </Button>
                              </TableCell>
                            </TableRow>
                            {expanded && (
                              <TableRow>
                                <TableCell
                                  colSpan={3}
                                  sx={{ py: 0, bgcolor: 'background.neutral' }}
                                >
                                  <Table
                                    size="small"
                                    aria-label={`Daftar mandat ${group.email || group.userId}`}
                                  >
                                    <TableHead>
                                      <TableRow>
                                        <TableCell>Izin</TableCell>
                                        <TableCell>Cakupan</TableCell>
                                        <TableCell>Status</TableCell>
                                      </TableRow>
                                    </TableHead>
                                    <TableBody>
                                      {group.grants.map((grant) => (
                                        <TableRow key={grant.id}>
                                          <TableCell>{permissions[grant.permission]}</TableCell>
                                          <TableCell>
                                            {isInstitutional(grant.permission) || !grant.branchId
                                              ? allBranchesLabel
                                              : (branchNames.get(grant.branchId) ??
                                                'Cabang tidak tersedia')}
                                          </TableCell>
                                          <TableCell>
                                            {grant.active ? 'Aktif' : 'Di luar masa berlaku'}
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </TableCell>
                              </TableRow>
                            )}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Stack>
          </Card>
        )}
      </Stack>
    </DashboardContent>
  );
}
