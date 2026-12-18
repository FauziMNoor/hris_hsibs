import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blankDefinition,
  examples,
  groupOf,
  latestComponents,
  componentError,
  reviews,
} from '../../src/lib/hris/payroll-components.js';

test('Contoh HSIBS belum menentukan aturan atau nominal', () => {
  assert.equal(new Set(examples.map((e) => e.code)).size, examples.length);
  for (const { code, ...d } of examples) {
    const form = { ...blankDefinition(), ...d };
    assert.equal(componentError(code, form), '');
    for (const key of Object.keys(reviews)) assert.equal(form[key], 'review');
    assert.equal(form.amount, undefined);
  }
});

test('Katalog menampilkan revisi tertinggi termasuk arsip meski urutan respons berubah', () => {
  const earlier = { code: 'JI', revision: 1, definition: { name: 'Iuran' } };
  const archived = { ...earlier, revision: 2, archived: true };
  const bonus = { ...earlier, code: 'BO', definition: { name: 'Bonus' } };
  assert.deepEqual(latestComponents([archived, bonus, earlier]), [bonus, archived]);
  assert.deepEqual(latestComponents([earlier, bonus, archived]), [bonus, archived]);
});

test('Kelompok kas membedakan iuran pegawai, biaya lembaga, dan penggantian biaya', () => {
  for (const k of ['employee', 'tax', 'deduction']) assert.equal(groupOf(k), 'cut');
  for (const k of ['employer', 'benefit']) assert.equal(groupOf(k), 'cost');
  assert.equal(groupOf('refund'), 'refund');
  assert.equal(groupOf('thr'), 'income');
});

test('Nama dan kode wajib, THR tahunan, tunjangan tetap terpisah dari honor per kegiatan', () => {
  const fixed = examples[0];
  assert.ok(componentError('A!', fixed));
  assert.ok(componentError('AB', { ...fixed, name: '   ' }));
  assert.ok(componentError('AB', { ...fixed, method: 'activity' }));
  assert.ok(componentError('AB', { ...fixed, kind: 'thr' }));
  assert.equal(componentError('AB', { ...fixed, kind: 'thr', frequency: 'annual' }), '');
});
