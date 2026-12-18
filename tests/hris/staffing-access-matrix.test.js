import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_BRANCHES,
  cellInfo,
  cellKey,
  isChecked,
  matrixRows,
  toggleCell,
  groupGrantsByUser,
  buildBulkChanges,
  effectiveBranchId,
} from '../../src/lib/hris/staffing-access-matrix.js';

const employeeA = {
  id: 'emp-a',
  userId: 'user-a',
  name: 'Ani',
  email: 'ani@x',
  branchId: 'branch-a',
};
const employeeB = { id: 'emp-b', userId: 'user-b', name: 'Budi', email: 'budi@x', branchId: null };

test('daftar mandat dikelompokkan satu baris per akun', () => {
  const groups = groupGrantsByUser([
    { id: 'g1', userId: 'u-b', email: 'budi@x', permission: 'manpower.read' },
    { id: 'g2', userId: 'u-a', email: 'ani@x', permission: 'policy.read' },
    { id: 'g3', userId: 'u-b', email: 'budi@x', permission: 'wage.decide' },
  ]);
  assert.deepEqual(
    groups.map((group) => [group.email, group.grants.map((grant) => grant.id)]),
    [
      ['ani@x', ['g2']],
      ['budi@x', ['g1', 'g3']],
    ]
  );
});

test('baris matriks menggabungkan pegawai dan akun mandat tanpa duplikasi', () => {
  const rows = matrixRows(
    [employeeB, employeeA],
    [
      { userId: 'user-a', email: 'ani@x' },
      { userId: 'user-c', email: 'citra@x' },
    ]
  );
  assert.deepEqual(
    rows.map((row) => [row.userId, row.employeeId, row.name]),
    [
      ['user-a', 'emp-a', 'Ani'],
      ['user-b', 'emp-b', 'Budi'],
      ['user-c', null, 'citra@x'],
    ]
  );
});

test('cakupan lembaga selalu null dan izin per cabang mengikuti filter', () => {
  assert.equal(effectiveBranchId('policy.read', 'branch-a'), null);
  assert.equal(effectiveBranchId('policy.decide', 'branch-a'), null);
  assert.equal(effectiveBranchId('wage.decide', ALL_BRANCHES), null);
  assert.equal(effectiveBranchId('manpower.read', ALL_BRANCHES), null);
  assert.equal(effectiveBranchId('manpower.read', 'branch-a'), 'branch-a');
  assert.equal(cellKey('u', 'manpower.read', null), 'u|manpower.read|all');
});

test('sel membaca mandat sesuai akun, izin, dan cakupan', () => {
  const grants = [
    { id: 'g1', userId: 'user-a', permission: 'manpower.read', branchId: 'branch-a', active: true },
    { id: 'g2', userId: 'user-a', permission: 'policy.read', branchId: null, active: false },
  ];
  const row = matrixRows([employeeA], grants)[0];

  const branchCell = cellInfo({ grants, row, permission: 'manpower.read', scope: 'branch-a' });
  assert.equal(branchCell.existing, true);
  assert.equal(branchCell.grant.id, 'g1');
  assert.equal(branchCell.active, true);
  assert.equal(branchCell.canToggle, true);

  const allCell = cellInfo({ grants, row, permission: 'manpower.read', scope: ALL_BRANCHES });
  assert.equal(allCell.existing, false);
  assert.equal(allCell.canGrant, true);

  const policyCell = cellInfo({ grants, row, permission: 'policy.read', scope: 'branch-a' });
  assert.equal(policyCell.existing, true);
  assert.equal(policyCell.active, false);
});

test('centang menampung tambah dan cabut lalu kembali ke keadaan awal', () => {
  const grants = [
    { id: 'g1', userId: 'user-a', permission: 'manpower.read', branchId: 'branch-a', active: true },
  ];
  const row = matrixRows([employeeA], grants)[0];
  let pending = {};

  const cell = cellInfo({ grants, row, permission: 'manpower.read', scope: 'branch-a' });
  pending = toggleCell(pending, cell);
  assert.deepEqual(pending[cell.key], {
    userId: 'user-a',
    permission: 'manpower.read',
    branchId: 'branch-a',
    checked: false,
  });
  assert.equal(isChecked(cell, pending), false);

  pending = toggleCell(pending, cell);
  assert.deepEqual(pending, {});

  const newCell = cellInfo({ grants, row, permission: 'manpower.manage', scope: 'branch-a' });
  pending = toggleCell(pending, newCell);
  assert.equal(isChecked(newCell, pending), true);
});

test('perubahan bulk memisahkan tambah dan cabut serta melewati akun tanpa pegawai', () => {
  const grants = [
    { id: 'g1', userId: 'user-a', permission: 'manpower.read', branchId: 'branch-a', active: true },
  ];
  const rows = matrixRows([employeeA], grants);
  const nonEmployeeRow = { userId: 'user-c', employeeId: null };
  const allRows = [...rows, nonEmployeeRow];
  const pending = {
    [cellKey('user-a', 'manpower.read', 'branch-a')]: {
      userId: 'user-a',
      permission: 'manpower.read',
      branchId: 'branch-a',
      checked: false,
    },
    [cellKey('user-a', 'manpower.manage', 'branch-a')]: {
      userId: 'user-a',
      permission: 'manpower.manage',
      branchId: 'branch-a',
      checked: true,
    },
    [cellKey('user-c', 'manpower.read', null)]: {
      userId: 'user-c',
      permission: 'manpower.read',
      branchId: null,
      checked: true,
    },
  };

  assert.deepEqual(buildBulkChanges({ rows: allRows, grants, pending }), [
    { action: 'revoke', id: 'g1' },
    {
      action: 'grant',
      employeeId: 'emp-a',
      userId: 'user-a',
      permission: 'manpower.manage',
      branchId: 'branch-a',
    },
  ]);
});
