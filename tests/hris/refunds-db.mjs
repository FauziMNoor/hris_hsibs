import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples, blankDefinition } from '../../src/lib/hris/payroll-components.js';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testRefunds(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/57_reimbursements.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const jan = '2029-01-01',
    feb = '2029-02-01';
  const line = {
    code: 'DINAS_TRANSPORT',
    date: '2028-12-10',
    ref: ' nota-1 ',
    vendor: 'Uji',
    assignment: 'ST 1',
    purpose: 'Kunjungan',
    actual: '200000',
    eligible: '180000',
    advance: '100000',
    advanceRef: 'PJ1',
    note: 'Batas surat tugas',
  };
  const second = {
    ...line,
    ref: 'NOTA-2',
    code: 'DINAS_INAP',
    advance: '190000',
    advanceRef: 'PJ2',
  };
  const input = { verified: true, none: false, lines: [line, second] };
  const read = (m = jan) => rpc('hris_refund_workspace($1)', [m]);
  const act = (
    op,
    row = null,
    v = input,
    expected = null,
    reason = null,
    previous = null,
    m = jan,
    b = emp
  ) =>
    rpc('hris_refund_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      op,
      emp,
      b,
      m,
      row?.id ?? null,
      row?.revision ?? 0,
      previous,
      JSON.stringify(v),
      JSON.stringify(expected),
      'Bukti TU',
      reason,
    ]);
  const find = (w, status) => w.records.find((r) => r.status === status);
  const preview = (v = input, mon = jan) => act('preview', null, v, null, null, null, mon);
  const deny = { code: '42501' };
  await db.exec('set role anon');
  await assert.rejects(() => read(), deny);
  await assert.rejects(() => preview(), deny);
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), deny);
  for (const { code, ...def } of examples.filter((d) => d.kind === 'refund'))
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), ...def }),
    ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_refund_plans'), deny);

  for (const [patch, why] of [
    [{ verified: false }, /konfirmasi/],
    [{ lines: [] }, /nihil/],
    [{ lines: [line, { ...line, ref: 'NOTA-1' }] }, /unik/],
  ])
    await assert.rejects(() => preview({ ...input, ...patch }), why);
  for (const [patch, why] of [
    [{ date: feb }, /melewati/],
    [{ date: '2028-02-31' }, /tanggal/],
    [{ actual: '0' }, /positif/],
    [{ eligible: '200001' }, /melebihi/],
    [{ note: ' ' }, /alasan/],
    [{ advanceRef: '' }, /panjar/],
    [{ advance: '' }, /rupiah/],
    [{ code: 'KASBON' }, /master/],
    [{ assignment: '' }, /penugasan/],
    [{ amount: '9' }, /kolom/],
  ])
    await assert.rejects(() => preview({ ...input, lines: [{ ...line, ...patch }] }), why);
  const expected = await preview();
  assert.equal(expected.total, 80000);
  assert.equal(expected.excess, 10000);
  assert.equal(expected.eligible, 360000);
  assert.equal(expected.lines[0].ref, 'NOTA-1');
  await assert.rejects(() => act('save', null, input, { ...expected, total: 3 }), /berubah/);
  const draft = find(await act('save', null, input, expected), 'draft');
  const row = find(await act('submit', draft, input, expected), 'proposed');
  await assert.rejects(() => preview(input, feb), /sudah diajukan/);
  await assert.rejects(() => act('approve', row), deny);
  await assert.rejects(() => act('return', row, null, null, 'Uji'), deny);
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'refund',
    row,
    read,
    (grantId, reason) => act('approve_personal', row, { grantId }, null, reason)
  );
  await approveOwnCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    row,
    'hris_refund_plans',
    (reason, target) => act('approve_self', target, null, null, reason)
  );
  await assert.rejects(() => preview(input, feb), /sudah diajukan/);
  const changed = { ...input, lines: [{ ...line, advance: '0', advanceRef: '' }] };
  const recalc = await preview(changed);
  assert.equal(recalc.total, 180000);
  await assert.rejects(() => act('submit', null, changed, recalc, '', row.id), /koreksi/);
  const rev = find(await act('submit', null, changed, recalc, 'Ralat panjar', row.id), 'proposed');
  await actor(director);
  const result = await act('approve', rev);
  assert.equal(find(result, 'approved').total, 180000);
  assert.equal(find(result, 'replaced').id, row.id);
  await actor(admin);
  assert.equal((await preview({ ...input, lines: [second] }, feb)).excess, 10000);
  const none = { verified: true, none: true, lines: [] };
  assert.equal((await preview(none, feb)).total, 0);
  await actor(manager);
  await rpc("hris_save_payroll_component($1,1,'archive',null)", [line.code]);
  await actor(admin);
  assert.equal(find(await read(), 'approved').stale, true);
  console.log('Payroll 57 · bukti unik, panjar, revisi, mandat pribadi dan audit OK');
}
