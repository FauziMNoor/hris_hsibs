import test from 'node:test';
import assert from 'node:assert/strict';
import { examples, componentError } from '../../src/lib/hris/payroll-components.js';
import { variablePlan } from '../../src/lib/hris/variable-allowances.js';

const components = examples
  .filter((c) => c.kind === 'honor')
  .map((c) => ({ ...c, revision: 1, stack: 'review' }));
const line = {
  code: 'HONOR_JP',
  revision: 1,
  qty: '3',
  rate: '25000',
  date: '2026-08-10',
  task: 'Kelebihan JP kelas 9',
  event: ' sk-9 ',
};
const plan = (lines, catalog = components) =>
  variablePlan(lines, false, '2026-08', catalog, [], true);
test('Prakisi honor valid, tanpa nominal atau tarif lembaga', () => {
  assert.ok(components.some((c) => c.code === 'UJI_TAHFIDZ'));
  for (const c of components) {
    assert.equal(componentError(c.code, c), '');
    assert.equal(c.rate, undefined);
  }
});
test('Honor JP selalu perlu referensi dan uraian, termasuk untuk frekuensi bulanan', () => {
  assert.equal(plan([{ ...line, event: '  ' }]).total, null);
  assert.equal(plan([{ ...line, task: '' }]).total, null);
  const result = plan([line]);
  assert.equal(result.total, 75000);
  assert.equal(result.items[0].event, 'SK-9');
  assert.equal(result.items[0].task, line.task);
});
test('Peran rangkap hanya jika kode dan tugas berbeda serta kedua jenis mengizinkan', () => {
  const team = { ...line, code: 'PANITIA', task: 'Koordinator' };
  assert.match(plan([line, team]).error, /rangkap/);
  const permitted = components.map((c) => ({ ...c, stack: 'yes' }));
  assert.equal(plan([line, team], permitted).total, 150000);
  assert.equal(plan([line, { ...team, task: 'kelebihan  jp kelas 9' }], permitted).total, null);
  assert.equal(plan([line, { ...team, code: line.code }], permitted).total, null);
});
test('Dua penugasan berbeda dapat direkap tanpa menggandakan referensi', () => {
  assert.equal(plan([line, { ...line, event: 'SK-10' }]).total, 150000);
  assert.equal(plan([line, { ...line, event: 'SK-9' }]).total, null);
  assert.equal(variablePlan([], true, '2026-08', components, [], true).total, 0);
});
