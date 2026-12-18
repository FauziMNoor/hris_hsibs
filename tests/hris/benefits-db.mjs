import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples, blankDefinition } from '../../src/lib/hris/payroll-components.js';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testBenefits(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/58_non_cash_benefits.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const jan = '2029-11-01',
    feb = '2029-12-01';
  const line = {
    code: 'F_MES',
    start: jan,
    end: '2029-11-30',
    ref: ' mes-1 ',
    description: 'Mes A',
    proof: 'SK 1',
    mode: 'shared',
    cost: '1000000',
    units: '3',
    capacity: '10',
    unit: 'malam',
    taxable: '120000',
    taxProof: 'Verifikasi TU',
  };
  const second = {
    code: 'F_MAKAN',
    start: jan,
    end: jan,
    ref: 'P-1',
    description: 'Paket makan',
    proof: 'SK 2',
    mode: 'goods',
    cost: '20000',
    value: '25000',
    taxable: '0',
    taxProof: 'Dasar uji',
  };
  const input = { verified: true, none: false, lines: [line, second] };
  const read = (m = jan) => rpc('hris_benefit_workspace($1)', [m]);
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
    rpc('hris_benefit_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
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
  for (const { code, ...def } of examples.filter((d) => d.kind === 'benefit'))
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), ...def }),
    ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_benefit_plans'), deny);

  const tax = () =>
    rpc("hris_tax_action('preview',$1,$1,$2,'pph21',null,0,null,$3)", [
      emp,
      jan,
      JSON.stringify({ date: jan, verified: true, zakat: 0, allowance: 4000000, reference: 'Uji' }),
    ]);
  const before = await tax();
  for (const [patch, why] of [
    [{ verified: false }, /konfirmasi/],
    [{ lines: [] }, /nihil/],
    [{ lines: [line, { ...line, ref: 'MES-1' }] }, /unik/],
    [{ lines: [line, { ...line, ref: 'MES-2' }] }, /rangkap/],
  ])
    await assert.rejects(() => preview({ ...input, ...patch }), why);
  for (const [patch, why] of [
    [{ end: feb }, /rentang/],
    [{ end: '2029-11-31' }, /tanggal/],
    [{ units: '11' }, /melampaui/],
    [{ capacity: '0' }, /pemakaian/],
    [{ taxable: '300001' }, /kena pajak/],
    [{ taxProof: ' ' }, /dasar/],
    [{ cost: '' }, /rupiah/],
    [{ code: 'KASBON' }, /master/],
    [{ proof: '' }, /bukti/],
    [{ amount: '9' }, /kolom/],
  ])
    await assert.rejects(() => preview({ ...input, lines: [{ ...line, ...patch }] }), why);
  const expected = await preview();
  assert.equal(expected.total, 320000);
  assert.equal(expected.value, 325000);
  assert.equal(expected.taxable, 120000);
  assert.equal(expected.lines[0].ref, 'MES-1');
  await assert.rejects(() => act('save', null, input, { ...expected, total: 3 }), /berubah/);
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
    'benefit',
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
    'hris_benefit_plans',
    (reason, target) => act('approve_self', target, null, null, reason)
  );
  const after = await tax();
  assert.equal(after.gross, before.gross + 120000);
  assert.equal(after.source.lines.at(-1).amount, 0);
  await db.exec(
    "begin; reset role; insert into public.kepegawaian values ('" +
      manager +
      "','Pemakai mes',null,'active',null,null); insert into public.kepegawaian_cabang values ('" +
      emp +
      "','" +
      manager +
      "',true); set role authenticated"
  );
  const other = (x) =>
    rpc("hris_benefit_action('preview',$1,$2,$3,null,0,null,$4)", [
      manager,
      emp,
      jan,
      JSON.stringify({ ...input, lines: [x] }),
    ]);
  assert.equal((await other({ ...line, units: '7' })).total, 700000);
  await assert.rejects(() => other({ ...line, units: '8' }), /pemakaian bersama/);
  await db.exec('rollback');
  await actor(admin);
  const changed = { ...input, lines: [{ ...line, units: '2' }] };
  const recalc = await preview(changed);
  assert.equal(recalc.total, 200000);
  await assert.rejects(() => act('submit', null, changed, recalc, '', row.id), /koreksi/);
  const rev = find(await act('submit', null, changed, recalc, 'Ralat alokasi', row.id), 'proposed');
  await actor(director);
  const result = await act('approve', rev);
  assert.equal(find(result, 'approved').total, 200000);
  assert.equal(find(result, 'replaced').id, row.id);
  await actor(admin);
  assert.equal((await tax()).gross, after.gross);
  const none = { verified: true, none: true, lines: [] };
  assert.equal((await preview(none, feb)).total, 0);
  await actor(manager);
  await rpc("hris_save_payroll_component($1,1,'archive',null)", [line.code]);
  await actor(admin);
  assert.equal(find(await read(), 'approved').stale, true);
  await assert.rejects(tax, /nonkas/);
  console.log('Payroll 58 · manfaat bersama, natura, PPh 21, revisi, mandat pribadi dan audit OK');
}
