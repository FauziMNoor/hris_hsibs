import test from 'node:test';
import assert from 'node:assert/strict';

import {
  latestAllocation,
  allocationUsageByBranch,
  expandAllocationDates,
  parseExcludedDates,
} from '../../src/lib/hris/allocation-pattern.js';

test('alokasi berpola memilih hari sepekan dan melewati tanggal pengecualian', () => {
  const dates = expandAllocationDates({
    from: '2028-02-25',
    to: '2028-02-29',
    weekdays: [1, 2, 3, 4, 5],
    excludeDates: parseExcludedDates('2028-02-28, 2028-02-28'),
  });
  assert.deepEqual(dates, ['2028-02-25', '2028-02-29']);
  assert.equal(parseExcludedDates('2027-02-29'), null);
  assert.equal(
    expandAllocationDates({ from: '2028-02-29', to: '2028-03-03', weekdays: [2] }),
    null
  );
});

test('prakisi mengambil alokasi terbaru jabatan dan cabang yang sama', () => {
  const assignments = [
    { id: 'a', jabatan_id: 'j', cabang_id: 'b1', work_date: '2027-12-03' },
    { id: 'b', jabatan_id: 'j', cabang_id: 'b2', work_date: '2027-12-20' },
    { id: 'c', jabatan_id: 'k', cabang_id: 'b1', work_date: '2028-01-01' },
    { id: 'd', jabatan_id: 'j', cabang_id: 'b1', work_date: '2027-12-15' },
  ];
  assert.equal(latestAllocation(assignments, { jobId: 'j', branchId: 'b1' }).id, 'd');
  assert.equal(latestAllocation(assignments, { jobId: 'j', branchId: null }).id, 'b');
  assert.equal(latestAllocation(assignments, { jobId: 'k', branchId: 'b1' }).id, 'c');
  assert.equal(latestAllocation([], { jobId: 'j' }), null);
  assert.equal(latestAllocation(assignments, { jobId: 'z', branchId: 'b1' }), null);
});

test('rekap cabang menjumlahkan jam dan menghitung pegawai unik per cabang', () => {
  assert.deepEqual(
    allocationUsageByBranch([
      { cabang_id: 'A', employee_id: 'e', work_date: '2027-12-01', allocated_hours: '4.50' },
      { cabang_id: 'B', employee_id: 'e', work_date: '2027-12-01', allocated_hours: '3.50' },
      { cabang_id: 'A', employee_id: 'e', work_date: '2027-12-02', allocated_hours: 8 },
    ]),
    [
      { cabangId: 'A', hours: 12.5, days: 2, employees: 1 },
      { cabangId: 'B', hours: 3.5, days: 1, employees: 1 },
    ]
  );
});
