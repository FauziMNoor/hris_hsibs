import test from 'node:test';
import assert from 'node:assert/strict';
import { staffingBudgetMonths } from '../../src/lib/hris/staffing-budget.js';
const month = '2029-07-01';
const data = {
  year: 2029,
  allocations: ['a', 'b'].map((branch) => ({
    branch,
    month,
    employee: 'p',
    source: 'locked',
    cost: 1500000,
  })),
  additions: [
    {
      branch: null,
      month,
      quantity: 2,
      unallocated: 0,
      rate: { midpoint: 2000000 },
      assumptions: {},
      wage: 4200000,
      recruitment: 800000,
    },
  ],
};
test('Anggaran Juli–Juni menghitung orang unik, biaya proporsional dan usulan lembaga sekali', () => {
  const m = staffingBudgetMonths(data);
  assert.equal(m.length, 12);
  assert.equal(m[11].month, '2030-06-01');
  assert.equal(m[0].employees, 1);
  assert.equal(m[0].additional, 5000000);
  assert.equal(m[0].total, 8000000);
  assert.equal(staffingBudgetMonths(data, 'a')[0].total, 1500000);
  assert.equal(staffingBudgetMonths(data, 'institution')[0].additional, 5000000);
  assert.equal(m[1].total, null);
});
test('Asumsi kosong dan upah parsial tidak menghasilkan total lengkap', () => {
  const [x] = staffingBudgetMonths({
    ...data,
    additions: [{ month, quantity: 1, wage: null, recruitment: null }],
  });
  assert.equal(x.additional, null);
  assert.equal(x.total, null);
  assert.equal(x.existing, 3000000);
  assert.equal(
    staffingBudgetMonths({ ...data, allocations: [{ month, source: 'fixed', cost: 1000 }] })[0]
      .total,
    null
  );
});
