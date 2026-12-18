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
  PERSONAL_SALARY,
  isInstitutional,
  PERSONAL_PAYROLL,
  exceptionBlocker,
  accessSaveRequest,
  groupGrantsByUser,
  PERSONAL_OVERTIME_THR,
  personalSalaryBlocker,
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
  'policy.read': 'Lihat Struktur & Skala Upah dan Master Komponen Payroll (policy.read)',
  'policy.manage': 'Kelola Struktur & Skala Upah dan Master Komponen Payroll (policy.manage)',
  [policyDecide]: 'Pengesahan kebijakan SSU Direktur (policy.decide)',
  'wage.personal_fixed': 'Persetujuan tunjangan tetap pribadi Direktur',
  'wage.personal_variable': 'Persetujuan tunjangan tidak tetap pribadi Direktur',
  'wage.personal_honor': 'Persetujuan honorarium pribadi Direktur',
  'wage.personal_overtime': 'Persetujuan lembur pribadi Direktur',
  'wage.personal_thr': 'Persetujuan THR Keagamaan pribadi Direktur',
  'wage.personal_bonus': 'Persetujuan Insentif & Bonus pribadi Direktur',
  'wage.personal_adjustment': 'Persetujuan Prorata, Rapel & Koreksi pribadi Direktur',
  'wage.personal_health': 'Persetujuan BPJS Kesehatan pribadi Direktur',
  'wage.personal_employment': 'Persetujuan BPJS Ketenagakerjaan pribadi Direktur',
  'wage.personal_tax_profile': 'Persetujuan Profil Pajak pribadi Direktur',
  'wage.personal_pph21': 'Persetujuan PPh 21 pribadi Direktur',
  'wage.personal_deduction': 'Persetujuan Potongan Lain pribadi Direktur',
  'wage.personal_refund': 'Persetujuan Penggantian Biaya Dinas pribadi Direktur',
  'wage.personal_benefit': 'Persetujuan Fasilitas & Manfaat Nonkas pribadi Direktur',
  'wage.personal_period': 'Persetujuan Periode Rencana Payroll pribadi Direktur',
  'wage.personal_thp': 'Persetujuan Proyeksi THP pribadi Direktur',
  [PERSONAL_SALARY]: 'Persetujuan gaji pokok pribadi Direktur',
  [SELF_APPROVE]:
    'Pengecualian Direktur — sahkan usulan sendiri untuk kebijakan SSU, gaji pokok, tunjangan, honorarium, lembur, THR, insentif, bonus, penyesuaian, BPJS, profil pajak dan PPh 21 pegawai lain',
  [wageDecide]:
    'Penetapan gaji pokok, tunjangan, honorarium, lembur, THR, insentif, bonus, penyesuaian, BPJS, profil pajak dan PPh 21 oleh Direktur (wage.decide)',
  [wageDraft]:
    'Input dan revisi usulan gaji pokok, tunjangan, honorarium, lembur, THR, insentif, bonus, penyesuaian, BPJS, profil pajak dan PPh 21 (wage.draft)',
  [nominal]:
    'Lihat nominal gaji, tunjangan, honorarium, lembur, THR, insentif, bonus, penyesuaian, BPJS, profil pajak dan PPh 21 pegawai (wage.nominal.read)',
};

function isSupported(permission, settings) {
  if (permission === 'wage.personal_deduction') return settings.supportsPersonalDeduction === true;
  if (permission === 'wage.personal_refund') return settings.supportsPersonalRefund === true;
  if (permission === 'wage.personal_benefit') return settings.supportsPersonalBenefit === true;
  if (permission === 'wage.personal_period') return settings.supportsPersonalPeriod === true;
  if (permission === 'wage.personal_thp') return settings.supportsPersonalThp === true;
  if (['wage.personal_tax_profile', 'wage.personal_pph21'].includes(permission))
    return settings.supportsPersonalTax === true;
  if (['wage.personal_health', 'wage.personal_employment'].includes(permission))
    return settings.supportsPersonalBpjs === true;
  if (permission === 'wage.personal_adjustment')
    return settings.supportsPersonalAdjustment === true;
  if (permission === 'wage.personal_bonus') return settings.supportsPersonalBonus === true;
  if (PERSONAL_OVERTIME_THR.includes(permission))
    return settings.supportsPersonalOvertimeThr === true;
  if (PERSONAL_PAYROLL.includes(permission)) return settings.supportsPersonalPayroll === true;
  if (permission === PERSONAL_SALARY) return settings.supportsPersonalSalary === true;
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
    const personal = request.rpc === 'hris_save_personal_salary_access';
    const payroll = request.rpc === 'hris_save_personal_payroll_access';
    const special = payroll || personal || request.rpc === 'hris_save_ssu_director_access';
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
      const question = payroll
        ? `Simpan perubahan mandat penghasilan pribadi untuk ${account}? Akun ini dapat menetapkan penghasilan pribadi yang diajukan sendiri sesuai mandat aktif. Alasan wajib dan persetujuan tercatat dalam audit.`
        : personal
          ? request.args.p_revoke_id
            ? `Cabut mandat persetujuan gaji pokok pribadi Direktur untuk ${account}?`
            : `Izinkan ${account} menetapkan gaji pokok pribadi yang diajukan sendiri? Alasan wajib dan setiap persetujuan dicatat dalam audit.`
          : request.args.p_revoke_id
            ? `Cabut pengecualian Direktur untuk ${account}?`
            : `Izinkan ${account} mengesahkan usulan kebijakan SSU sendiri serta usulan gaji pokok, tunjangan, honorarium, lembur, THR, insentif, bonus, penyesuaian, BPJS, profil pajak dan PPh 21 pegawai lain sesuai mandat gaji? Setiap pengesahan memerlukan alasan dan tercatat dalam audit.`;
      const other = [...changes, ...(request.args.p_personal ?? [])].map((c) => {
        const permission = c.permission ?? grants.find((g) => g.id === c.id)?.permission;
        return (c.action === 'grant' ? 'Berikan ' : 'Cabut ') + permissions[permission];
      });
      if (request.args.p_add_director) other.push('Berikan ' + permissions[SELF_APPROVE]);
      if (request.args.p_director_revoke_id) other.push('Cabut ' + permissions[SELF_APPROVE]);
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
        {settings?.supportsPersonalPeriod && !settings.supportsPersonalThp && (
          <Alert severity="info">Pasang migrasi 60 untuk persetujuan pribadi Proyeksi THP.</Alert>
        )}
        {settings?.supportsPersonalBenefit && !settings.supportsPersonalPeriod && (
          <Alert severity="info">
            Pasang migrasi 59 untuk persetujuan pribadi Periode Rencana Payroll.
          </Alert>
        )}
        {settings?.supportsPersonalRefund && !settings.supportsPersonalBenefit && (
          <Alert severity="info">
            Pasang migrasi 58 untuk mengatur persetujuan pribadi Fasilitas &amp; Manfaat Nonkas.
          </Alert>
        )}
        {settings?.supportsPersonalDeduction && !settings.supportsPersonalRefund && (
          <Alert severity="info">
            Pasang migrasi 57 untuk mengatur persetujuan Penggantian Biaya Dinas pribadi Direktur.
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
        {settings?.supportsPersonalTax && !settings.supportsPersonalDeduction && (
          <Alert severity="info">
            Pasang migrasi 56 untuk mengatur persetujuan Potongan Lain pribadi Direktur.
          </Alert>
        )}
        {settings?.supportsPersonalBpjs && !settings.supportsPersonalTax && (
          <Alert severity="info">
            Pasang migrasi 55 untuk persetujuan pribadi Profil Pajak dan PPh 21.
          </Alert>
        )}
        {settings?.supportsPersonalAdjustment && !settings.supportsPersonalBpjs && (
          <Alert severity="info">
            Pasang migrasi 54 untuk mengatur dua mandat persetujuan BPJS pribadi Direktur.
          </Alert>
        )}
        {settings?.supportsPersonalBonus && !settings.supportsPersonalAdjustment && (
          <Alert severity="info">
            Pasang migrasi 53 untuk mengatur persetujuan prorata, rapel dan koreksi pribadi
            Direktur.
          </Alert>
        )}
        {settings?.supportsPersonalOvertimeThr && !settings.supportsPersonalBonus && (
          <Alert severity="info">
            Pastikan migrasi 48 sudah terpasang, lalu pasang migrasi 52 untuk mengatur persetujuan
            insentif dan bonus pribadi Direktur.
          </Alert>
        )}
        {settings?.supportsPersonalPayroll && !settings.supportsPersonalOvertimeThr && (
          <Alert severity="info">
            Pasang migrasi 51 untuk mengatur persetujuan lembur dan THR pribadi Direktur.
          </Alert>
        )}
        {settings?.supportsPersonalSalary && !settings.supportsPersonalPayroll && (
          <Alert severity="info">
            Pasang migrasi 50 untuk mengatur persetujuan tunjangan dan honorarium pribadi Direktur.
          </Alert>
        )}
        {settings?.supportsPolicySelfApprove && !settings.supportsPersonalSalary && (
          <Alert severity="info">
            Pasang migrasi 49 untuk mengatur persetujuan gaji pokok pribadi Direktur.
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
                      const personal =
                        column.value === PERSONAL_SALARY || PERSONAL_PAYROLL.includes(column.value);
                      const special = column.value === SELF_APPROVE;
                      const blocked =
                        personal && !checked
                          ? personalSalaryBlocker({ grants, row: selectedRow, pending })
                          : special && !checked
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
                              {personal
                                ? blocked ||
                                  'Hanya untuk komponen ini jika diajukan dan diterima sendiri. Perlu mandat baca nominal dan usulan di cabang terkait. Alasan wajib dicatat dalam audit.'
                                : special
                                  ? blocked ||
                                    'Satu akun untuk seluruh lembaga. Gaji pokok memerlukan migrasi 45, tunjangan dan honorarium migrasi 46, lembur dan THR migrasi 47, insentif dan bonus migrasi 48, prorata, rapel dan koreksi migrasi 53, BPJS migrasi 54, pajak migrasi 55, potongan lain migrasi 56, penggantian biaya migrasi 57, fasilitas nonkas migrasi 58, periode payroll migrasi 59 dan proyeksi THP migrasi 60. Mandat baca nominal, usulan dan penetapan gaji tetap wajib.'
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
