import test from 'node:test';
import assert from 'node:assert/strict';
import { allowanceAt, allowanceTotal, fixedIssue } from '../../src/lib/hris/fixed-allowances.js';

test('Tunjangan berlaku inklusif sesuai tanggal, hanya keputusan yang disetujui', () => {
  const history = [
    { from: '2026-01-01', status: 'proposed', total: 1000 },
    { from: '2026-02-01', to: '2026-05-31', status: 'approved', total: 100 },
    { from: '2026-06-01', status: 'approved', total: 0 },
  ];
  assert.equal(allowanceAt(history, '2026-01-01'), undefined);
  assert.equal(allowanceAt(history, '2026-02-01').total, 100);
  assert.equal(allowanceAt(history, '2026-05-31').total, 100);
  assert.equal(allowanceAt(history, '2026-06-01').total, 0);
});
test('Tunjangan dibulatkan dalam sen, nominal kosong tidak dihitung nol', () => {
  assert.equal(allowanceTotal([], false), null);
  assert.equal(allowanceTotal([], true), 0);
  assert.equal(allowanceTotal([{ amount: '0,1' }, { amount: '0.20' }], false), 0.3);
  for (const amount of ['0', '-1', '1.000', '', '1e3', 'x'])
    assert.equal(allowanceTotal([{ amount }], false), null);
});
test('Validasi versi, duplikasi dan tanggal kebijakan master', () => {
  const catalog = [{ code: 'WALI', revision: 2, effective: '2026-02-01' }];
  const line = { code: 'WALI', revision: 2, amount: '200000' };
  const form = { lines: [line], from: '2026-02-01', basis: 'SK' };
  assert.equal(fixedIssue(form, catalog), '');
  for (const changes of [
    { basis: ' ' },
    { from: '2026-01-31' },
    { lines: [line, line] },
    { lines: [{ ...line, revision: 1 }] },
  ])
    assert.ok(fixedIssue({ ...form, ...changes }, catalog));
});
