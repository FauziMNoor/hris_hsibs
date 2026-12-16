import { useState } from 'react';

import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Stack from '@mui/material/Stack';
import Checkbox from '@mui/material/Checkbox';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';

import { MONTH_LABELS, academicMonthLabel } from 'src/lib/hris/staffing-scenario';

import StaffingFormDialog from './staffing-form-dialog';

const formatDate = (iso) => {
  const [year, month, day] = String(iso).split('-').map(Number);
  return `${day} ${MONTH_LABELS[month - 1]} ${year}`;
};

/**
 * Daftar seluruh bulan alokasi satu pegawai pada jabatan/cabang yang sedang
 * dibuka, dengan pilihan hapus per bulan. Dipakai dari tombol "Bulan bertugas"
 * pada baris alokasi harian.
 */
export default function StaffingAllocationMonthsDialog({
  year,
  allocations,
  context,
  onClose,
  onDelete,
  saving = false,
}) {
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [error, setError] = useState('');

  const groups = [];
  const byKey = new Map();
  for (const item of allocations) {
    const key = String(item.work_date).slice(0, 7);
    let group = byKey.get(key);
    if (!group) {
      group = {
        key,
        label: academicMonthLabel(year, Number(key.slice(5, 7))),
        items: [],
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  groups.sort((a, b) => a.key.localeCompare(b.key));
  for (const group of groups) {
    group.items.sort((a, b) => String(a.work_date).localeCompare(String(b.work_date)));
    group.deletable = group.items.every((item) => item.revision != null);
  }
  const deletableGroups = groups.filter((group) => group.deletable);

  const selectedItems = deletableGroups
    .filter((group) => selectedKeys.has(group.key))
    .flatMap((group) => group.items);
  const allSelected =
    deletableGroups.length > 0 && deletableGroups.every((group) => selectedKeys.has(group.key));
  const someSelected = selectedItems.length > 0 && !allSelected;

  const toggleMonth = (key) => (event) => {
    setSelectedKeys((previous) => {
      const next = new Set(previous);
      if (event.target.checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };
  const toggleAll = (event) => {
    setSelectedKeys(
      event.target.checked ? new Set(deletableGroups.map((group) => group.key)) : new Set()
    );
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!selectedItems.length || saving) return;
    setError('');
    try {
      const saved = await onDelete(selectedItems);
      if (saved) onClose();
      else setError('Alokasi gagal dihapus. Muat ulang data lalu coba lagi.');
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  return (
    <StaffingFormDialog
      title="Bulan bertugas"
      titleId="staffing-allocation-months-title"
      onClose={onClose}
      onSubmit={submit}
      submitLabel={selectedItems.length ? `Hapus ${selectedItems.length} alokasi` : 'Hapus alokasi'}
      submitColor="error"
      saving={saving}
      disabled={!selectedItems.length || saving}
      error={error}
      maxWidth="md"
    >
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {context}
      </Typography>
      <Alert severity="warning">
        Centang bulan yang ingin dihapus. Seluruh tanggal alokasi pada bulan terpilih akan dihapus.
      </Alert>
      <TableContainer sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
        <Table size="small" aria-label="Bulan bertugas">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  checked={allSelected}
                  indeterminate={someSelected}
                  onChange={toggleAll}
                  disabled={saving || !deletableGroups.length}
                  slotProps={{ input: { 'aria-label': 'Pilih semua bulan' } }}
                />
              </TableCell>
              <TableCell>Bulan</TableCell>
              <TableCell>Tanggal</TableCell>
              <TableCell align="right">Alokasi</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {groups.map((group) => (
              <TableRow key={group.key} selected={selectedKeys.has(group.key)}>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={selectedKeys.has(group.key)}
                    onChange={toggleMonth(group.key)}
                    disabled={saving || !group.deletable}
                    slotProps={{ input: { 'aria-label': `Pilih ${group.label}` } }}
                  />
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{group.label}</TableCell>
                <TableCell sx={{ overflowWrap: 'anywhere' }}>
                  {group.items.map((item) => formatDate(item.work_date)).join(', ')}
                </TableCell>
                <TableCell align="right">{group.items.length}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Stack direction="row" justifyContent="space-between" flexWrap="wrap" useFlexGap spacing={1}>
        <Typography variant="caption" color="text.secondary">
          {groups.length} bulan tercatat · {allocations.length} alokasi
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {selectedItems.length} alokasi dipilih
        </Typography>
      </Stack>
    </StaffingFormDialog>
  );
}
