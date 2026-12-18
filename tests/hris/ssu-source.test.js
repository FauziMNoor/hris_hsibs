import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, compare30, projections, sum } from '../../src/lib/hris/calc/ssu.js';
import {
  fromWorkspace,
  loadSsu,
  applyBackup,
  parameterBackup,
} from '../../src/lib/hris/ssu-source.js';
import { simulationParameters } from './ssu-fixture.js';
import { workbook } from '../../src/lib/hris/ssu-files.js';
const date = '2026-12-17';
const withPolicy = (data) =>
  applyBackup(fromWorkspace(data, date), { version: 2, parameters: simulationParameters(date) });
function sample() {
  return {
    branches: [
      { id: 'A', cabang: 'HSI Boarding School Purworejo', can_read: true },
      { id: 'B', cabang: 'HSI Boarding School Bekasi', can_read: false },
    ],
    jobs: [{ id: 'J', name: 'Guru' }],
    employees: [
      {
        id: 'E',
        branch_id: 'A',
        name: 'Nama rahasia',
        jabatan_id: 'J',
        start_date: '2022-02-10',
        education: ['SMA', 'S1'],
      },
    ],
    decisions: [
      {
        pegawai_id: 'E',
        cabang_id: 'A',
        effective_from: '2026-01-01',
        effective_to: '2026-12-31',
        official_salary: '3512345.00',
      },
      { pegawai_id: 'E', cabang_id: 'A', effective_from: '2027-01-01', official_salary: 3600000 },
    ],
  };
}
test('Master lintas cabang tidak menduplikasi orang, gaji atau menentukan Bekasi secara otomatis', () => {
  const data = sample();
  data.employees.push(
    { ...data.employees[0], branch_id: 'B' },
    { id: 'F', name: 'F', branch_id: 'B' }
  );
  data.decisions.push({ ...data.decisions[0], cabang_id: 'B', pegawai_id: 'F' });
  const d = fromWorkspace(data, date),
    rows = calculate(d);
  assert.equal(rows.length, 2);
  const person = rows.find((x) => x.name === 'Nama rahasia');
  assert.equal(person.branches.length, 2);
  assert.equal(person.a, null);
  assert.equal(person.pay, 3512345);
  const other = rows.find((x) => x.name === 'F');
  assert.equal(other.a, null);
  assert.equal(other.pay, null);
  assert.equal(other.status, null);
  assert.equal(sum(rows, 'pay'), null);
  assert.ok(projections(d).every((r) => r[1] === null && r[2] === null && r[3] === null));
  assert.ok(compare30(d).every((r) => r.initial === null && r.final === null));
});
test('SSU membedakan tunjangan tetap Rp0 yang disahkan dari nominal kosong', () => {
  const data = sample();
  const fixed = { ...data.decisions[0], component: 'fixed_allowance', official_salary: null };
  data.decisions.push(fixed);
  const result = () => calculate(fromWorkspace(data, date))[0].fixed;
  assert.equal(result(), null);
  fixed.official_salary = 0;
  assert.equal(result(), 0);
  fixed.official_salary = '200000.00';
  assert.equal(result(), 200000);
});
test('Form gaji hanya untuk dua mandat pada cabang penugasan yang sama', () => {
  const data = sample();
  data.employees.push({ ...data.employees[0], branch_id: 'B' });
  data.branches[1].can_draft = true;
  const person = () => calculate(fromWorkspace(data, date))[0];
  assert.deepEqual(person().salaryBranches, []);
  data.branches[0].can_draft = true;
  assert.equal(person().employeeId, 'E');
  assert.deepEqual(
    person().salaryBranches.map((b) => b.id),
    ['A']
  );
  data.branches[1].can_read = true;
  assert.deepEqual(
    person().salaryBranches.map((b) => b.id),
    ['A', 'B']
  );
});
test('Pokok mengikuti periode keputusan, tanpa grade palsu, tunjangan tidak dianggap nol', () => {
  const data = sample();
  data.employees[0].region = 'Kab. Purworejo';
  data.employees[0].region_revision = 1;
  const d = withPolicy(data);
  let [p] = calculate(d);
  assert.equal(p.a, 0);
  assert.equal(p.e, 2);
  assert.equal(p.years, 4);
  assert.equal(p.g, null);
  assert.equal(p.target, null);
  assert.equal(p.pay, 3512345);
  assert.equal(calculate(d, 1)[0].pay, 3600000);
  assert.equal(p.fixed, null);
  assert.equal(p.under, null);
  d.jobs[0].l = [1, 1, 1, 1, 1];
  d.date = '2027-01-01';
  [p] = calculate(d);
  assert.equal(p.pay, 3600000);
  assert.equal(p.g, 0);
  assert.equal(p.extra, 0);
  d.date = '2025-12-31';
  [p] = calculate(d);
  assert.equal(p.pay, null);
  assert.equal(p.newpay, null);
  assert.ok(p.target > 0);
});
test('Penetapan tumpang tindih, pendidikan kosong dan tanggal masa depan tidak dihitung', () => {
  const data = sample();
  data.decisions.push(data.decisions[0]);
  data.employees[0].education = [];
  data.employees[0].start_date = '2027-01-01';
  const [p] = calculate(fromWorkspace(data, date));
  assert.equal(p.pay, null);
  assert.equal(p.e, null);
  assert.equal(p.t, null);
  assert.equal(p.newpay, null);
});
test('RPC lama hanya untuk fungsi 23 yang belum tersedia dan tidak membaca nominal tanpa mandat', async () => {
  const calls = [];
  const d = await loadSsu(async (name) => {
    calls.push(name);
    if (name === 'hris_ssu_workspace') throw new Error('missing', { cause: { code: 'PGRST202' } });
    if (name === 'hris_get_access') return [{ permission: 'manpower.read', cabang_id: 'A' }];
    if (name === 'hris_staffing_workspace') return sample();
    throw Error('Unexpected call');
  }, date);
  assert.equal(d.staff.length, 1);
  assert.equal(d.staff[0].canRead, false);
  assert.equal(d.staff[0].start, null);
  assert.equal(d.staff[0].e, null);
  assert.equal(calls.length, 3);
  let count = 0;
  await assert.rejects(
    loadSsu(async () => {
      count++;
      throw new Error('denied', { cause: { code: '42501' } });
    }),
    /denied/
  );
  assert.equal(count, 1);
  await assert.rejects(
    loadSsu(async () => ({ branches: [] })),
    /mandat/
  );
});
test('Excel tidak memuat nama dan cadangan parameter tidak dapat menimpa master atau nominal', async () => {
  const d = withPolicy(sample());
  const parameters = parameterBackup(d);
  assert.ok(!JSON.stringify(parameters).includes('Nama rahasia'));
  assert.ok(!JSON.stringify(parameters).includes('3512345'));
  const next = applyBackup(d, {
    version: 2,
    parameters: { ...parameters, staff: [], jobs: [], gap: 8 },
  });
  assert.equal(next.gap, 8);
  assert.equal(next.staff.length, 1);
  assert.equal(next.jobs.length, 1);
  assert.equal(calculate(next)[0].pay, 3512345);
  assert.throws(() => applyBackup(d, { version: 1, d: { staff: [] } }));
  const report = await workbook(d).text();
  assert.ok(!report.includes('Nama rahasia'));
  assert.ok(report.includes('3512345'));
  assert.ok(!report.includes('NaN'));
});
test('Tanpa konfigurasi HRIS tidak ada UMK, skala, bobot, wilayah tebakan atau grade palsu', async () => {
  const d = fromWorkspace(sample(), date);
  assert.equal(d.umk[0], '');
  assert.equal(d.gap, '');
  assert.equal(d.jobs[0].l.length, 0);
  const [p] = calculate(d);
  assert.deepEqual(
    [p.a, p.t, p.g, p.target, p.under, p.newpay],
    [null, null, null, null, null, null]
  );
  assert.equal(p.pay, 3512345);
  assert.throws(() => workbook(d));
});
