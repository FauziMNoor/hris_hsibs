import assert from 'node:assert/strict';
import test from 'node:test';
import { awardTotals } from '../../src/lib/hris/bonuses.js';
import { examples, componentError } from '../../src/lib/hris/payroll-components.js';
import { variablePlan } from '../../src/lib/hris/variable-allowances.js';

const masters = [
  { code: 'TU', revision: 1, frequency: 'monthly', method: 'basePercent', stack: 'yes' },
  { code: 'TAHUN', revision: 1, frequency: 'annual', method: 'amount', stack: 'yes' },
  { code: 'SESI', revision: 1, frequency: 'once', method: 'activity', stack: 'review' },
];
const incentive = {
  code: 'TU',
  revision: 1,
  award: 'incentive',
  periodFrom: '2028-01-01',
  periodTo: '2028-01-31',
  date: '2028-02-01',
  task: 'Layanan TU',
  event: ' sk  1 ',
  sourceType: 'policy',
  evidence: 'Berita acara',
  rate: '2.5',
};
const bonus = {
  ...incentive,
  code: 'TAHUN',
  award: 'bonus',
  sourceType: 'pp',
  event: 'PP-2',
  task: 'Kriteria tahunan',
  rate: '100000',
};
const bases = [{ from: '2028-01-01', id: 'base', amount: 4000000 }];
const plan = (lines, history = bases) =>
  variablePlan(lines, false, '2028-02', masters, history, false, true);

test('Prakisi program Insentif & Bonus hanya berupa contoh master tanpa tarif', () => {
  const awards = examples.filter((x) => x.kind === 'bonus');
  assert.equal(awards.length, 3);
  for (const x of awards) {
    assert.equal(componentError(x.code, x), '');
    assert.equal(x.rate, undefined);
  }
});
test('Dasar insentif dan bonus divalidasi menurut jenisnya', () => {
  assert.match(plan([{ ...incentive, sourceType: 'pp' }]).error, /kebijakan/);
  assert.match(plan([{ ...bonus, sourceType: 'policy' }]).error, /kebijakan/);
  assert.match(plan([{ ...bonus, evidence: '  ' }]).error, /bukti/);
  assert.match(plan([{ ...bonus, periodTo: '2028-02-02' }]).error, /Periode/);
  assert.match(plan([{ ...bonus, periodFrom: '2028-02-01' }]).error, /Periode/);
  assert.equal(plan([incentive], []).total, null);
});
test('Pratinjau insentif, bonus dan rekap memakai nominal sesuai metode dan jenis', () => {
  const p = plan([
    incentive,
    bonus,
    { ...incentive, code: 'SESI', event: 'SK-3', qty: '3', rate: '15000' },
  ]);
  assert.equal(p.total, 245000);
  assert.equal(p.items[0].event, 'SK 1');
  assert.equal(p.items[0].baseId, 'base');
  assert.equal(p.items[0].amount, undefined);
  assert.deepEqual(
    awardTotals(p.results.map((r) => ({ item: { ...r.input, amount: r.amount } }))).map(
      (g) => g.amount
    ),
    [145000, 100000]
  );
  assert.equal(awardTotals([])[0].amount, null);
  assert.equal(variablePlan([], true).total, 0);
});
test('Duplikat dan rangkap diperiksa mengikuti frekuensi dan izin kedua komponen', () => {
  assert.match(plan([incentive, { ...incentive, event: 'SK-2' }]).error, /ganda/);
  assert.match(plan([bonus, { ...bonus, event: 'SK-3' }]).error, /ganda/);
  assert.match(
    plan([incentive, { ...incentive, code: 'SESI', qty: '1', task: 'Kegiatan' }]).error,
    /ganda/
  );
  assert.equal(plan([incentive, { ...bonus, event: 'SK 1' }]).total, 200000);
});
