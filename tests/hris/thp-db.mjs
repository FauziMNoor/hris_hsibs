import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testThp(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/60_thp_projections.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const jan = '2029-11-01',
    feb = '2029-12-01';
  const input = { verified: true };
  const read = (m = jan) => rpc('hris_thp_workspace($1)', [m]);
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
    rpc('hris_thp_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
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

  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_thp_plans'), deny);
  await assert.rejects(() => rpc('hris_thp_projection($1,$1,$2)', [emp, jan]), deny);
  await assert.rejects(() => preview(), /Validasi ulang/);
  await assert.rejects(() => preview(input, feb), /belum disetujui/);
  const period = async (op, target = null, expected = null) =>
    rpc("hris_period_action($1,$2,$2,$3,$4,$5,$6,$7,$8,'Uji','Ralat jadwal')", [
      op,
      emp,
      jan,
      target?.id ?? null,
      target?.revision ?? 0,
      original.id,
      JSON.stringify(original.items.input),
      JSON.stringify(expected),
    ]);
  const original = find(await rpc('hris_period_workspace($1)', [jan]), 'approved');
  const validation = find(await period('submit', null, await period('preview')), 'proposed');
  await actor(director);
  await period('approve', validation);
  await actor(admin);
  await assert.rejects(() => preview({ verified: true, total: 10 }), /Konfirmasi/);
  const expected = await preview();
  assert.equal(expected.validationId, validation.id);
  assert.equal(expected.gross, 8000000);
  assert.equal(expected.allowance, 4000000);
  assert.equal(expected.tax, 120504);
  assert.equal(expected.total, 8000000 - 120504 - expected.employee);
  assert.equal(expected.ready, true);
  assert.equal((await read()).employees.find((x) => x.id === emp).projection.total, expected.total);
  await db.exec('reset role');
  const compute = (checks) => rpc('hris_thp_amounts($1)', [JSON.stringify(checks)]);
  const checks = structuredClone(expected.checks);
  const set = (key, amount, info = {}) =>
    Object.assign(
      checks.lines.find((l) => l.kind === key),
      { amount, state: 'approved', info }
    );
  set('pph21', -250000, { allowance: 0 });
  set('health', 200000, { employee: 40000, employer: 160000 });
  set('employment', 350000, { employee: 120000, employer: 230000 });
  set('adjustment', -500000);
  set('variable', 50000);
  set('overtime', 150000);
  set('honor', 100000);
  set('thr', 4000000);
  set('bonus', 200000);
  set('deduction', 750000);
  set('refund', 123000);
  set('benefit', 200000, { value: 250000, taxable: 50000 });
  const sample = await compute(checks);
  assert.equal(sample.gross, 8000000);
  assert.equal(sample.cuts, 910000);
  assert.equal(sample.taxReturn, 250000);
  assert.equal(sample.total, 7340000);
  assert.equal(sample.cashWithRefund, 7463000);
  assert.equal(sample.noncash, 250000);
  assert.equal(sample.employer, 390000);
  set('deduction', 9999999);
  assert.equal((await compute(checks)).ready, false);
  checks.lines[0] = checks.lines[1];
  await assert.rejects(() => compute(checks), /ganda/);
  await db.exec('set role authenticated');
  await actor(admin);
  await assert.rejects(() => act('submit', null, input, { ...expected, total: 1 }), /berubah/);
  const draft = find(await act('save', null, input, expected), 'draft');
  const row = find(await act('submit', draft, input, expected), 'proposed');
  await assert.rejects(() => act('approve', row), deny);
  await assert.rejects(() => act('return', row, null, null, 'Uji'), deny);
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'thp',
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
    'hris_thp_plans',
    (reason, target) => act('approve_self', target, null, null, reason)
  );

  assert.equal(find(await read(), 'approved').stale, false);
  const rev = find(
    await act('submit', null, input, expected, 'Pemeriksaan ulang', row.id),
    'proposed'
  );
  await rpc("hris_period_schedule($1,$2,'2029-11-23','2029-11-28','Revisi',3)", [emp, jan]);
  await actor(director);
  await assert.rejects(() => act('approve', rev), /Validasi ulang/);
  assert.equal(find(await read(), 'approved').stale, true);
  console.log(
    'Payroll 60 · 15 sumber, bruto, pengembalian pajak, nilai nonkas, THP, persetujuan pribadi dan audit OK'
  );
}
