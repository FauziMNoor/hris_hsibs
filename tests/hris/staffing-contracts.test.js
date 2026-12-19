import test from 'node:test';
import assert from 'node:assert/strict';

import { contractCheck } from '../../src/lib/hris/staffing-contracts.js';
import { computeRoleRow } from '../../src/lib/hris/staffing-scenario.js';
import { staffingBudgetMonths } from '../../src/lib/hris/staffing-budget.js';

const contract = {
  periods: [
    { start: '2028-02-01', end: '2028-02-29' },
    { start: '2028-03-02', end: null },
  ],
};
test('Kontrak inklusif, jeda dan rentang terbuka pada pola lintas bulan', () => {
  assert.equal(contractCheck(contract, ['2028-02-01', '2028-02-29', '2028-03-02']).blocked, false);
  assert.equal(contractCheck(contract, ['2028-02-29', '2028-03-01']).blocked, true);
  assert.equal(contractCheck({ periods: [] }, ['2028-03-01']).blocked, true);
});
test('Alokasi di luar kontrak tetap bisa dikoreksi tanpa menambah jam atau orang', () => {
  const allocations = ['2028-03-01', '2028-03-02'].map((date, i) => ({
    work_date: date,
    employee_id: i,
    jabatan_id: 'j',
    cabang_id: 'b',
    allocated_hours: 4,
    contractCheck: contractCheck(contract, [date]),
  }));
  const row = computeRoleRow(
    {
      key: 'b:j',
      jobId: 'j',
      branchId: 'b',
      year: 2027,
      method: 'structural',
      coverageBasis: 'monthly',
    },
    3,
    { hibro: { loaded: true, allocations } }
  );
  assert.equal(row.recordedAssignments.length, 2);
  assert.equal(row.available, 1);
  assert.equal(row.allocatedHours, 4);
  assert.equal(row.availableByMonth[2].length, 1);
});
test('Anggaran sementara dan pengecualian mengikuti cabang', () => {
  const month = '2027-07-01';
  const data = {
    year: 2027,
    allocations: [
      { month, branch: 'a', provisional: true, employee: 'u', cost: 20, source: 'locked' },
    ],
    excluded: [{ month, branch: 'b', entries: 1 }],
    additions: [],
  };
  const [a] = staffingBudgetMonths(data, 'a');
  assert.equal(a.total, null);
  assert.equal(a.existing, 20);
  assert.deepEqual(a.issues, ['Kontrak belum terverifikasi']);
  assert.ok(
    staffingBudgetMonths(data, 'b')[0].issues.includes('Ada alokasi di luar periode kerja')
  );
});
