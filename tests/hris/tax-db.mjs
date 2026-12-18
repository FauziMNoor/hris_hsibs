import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples, blankDefinition } from '../../src/lib/hris/payroll-components.js';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testTax(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/55_tax_pph21.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  for (const [cat, cap] of [
    ['A', 5400000],
    ['B', 6200000],
    ['C', 6600000],
  ]) {
    for (const [amount, rate] of [
      [cap, 0],
      [cap + 1, 0.25],
      [2000000000, 34],
    ])
      assert.equal(await rpc('hris_tax_ter($1,$2)::float8', [cat, amount]), rate);
  }
  for (const [pkp, value] of [
    [60000000, 3000000],
    [250000000, 31500000],
    [500000000, 94000000],
    [5000001000, 1444000350],
  ])
    assert.equal(await rpc('hris_tax_annual($1)::float8', [pkp]), value);
  const jan = '2029-01-01',
    nov = '2029-11-01',
    dec = '2029-12-01';
  const deny = { code: '42501' };
  const find = (w, status) => w.records.find((r) => r.status === status);
  const profile = {
    start: 1,
    first: 11,
    end: 12,
    method: 'grossup',
    status: 'TK/0',
    verified: true,
    reference: 'Bukti TU',
    openingGross: 80000000,
    openingTax: 3000000,
    openingDeduction: 1000000,
  };
  const plan = { date: nov, zakat: 0, verified: true, reference: 'Bukti TU' };
  const api = (kind, month, input) => {
    const read = () => rpc('hris_tax_workspace($1,$2)', [month, kind]);
    const act = (op, row = null, v = input, expected = null, reason = null, previous = null) =>
      rpc('hris_tax_action($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
        op,
        emp,
        month,
        kind,
        row?.id ?? null,
        row?.revision ?? 0,
        previous,
        JSON.stringify(v),
        JSON.stringify(expected),
        'Dasar uji',
        reason,
      ]);
    return { act, read };
  };
  const pro = api('tax_profile', jan, profile),
    tax = api('pph21', nov, plan),
    last = api('pph21', dec, { ...plan, date: dec });
  await db.exec('set role anon');
  await assert.rejects(pro.read, deny);
  await assert.rejects(() => tax.act('preview'), deny);
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  await assert.rejects(tax.read, deny);
  for (const { code, ...def } of examples.filter((d) => ['PPH21', 'T_PAJAK'].includes(d.code))) {
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), ...def, tax: code === 'T_PAJAK' ? 'yes' : 'no' }),
    ]);
  }
  await rpc("hris_save_payroll_component('JKK_HSIBS',2,'restore',null)");
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_tax_plans'), deny);
  await assert.rejects(() => tax.act('preview'), /Profil/);
  for (const [status, category, total] of [
    ['TK/0', 'A', 54000000],
    ['TK/2', 'B', 63000000],
    ['K/3', 'C', 72000000],
  ]) {
    const res = await pro.act('preview', null, { ...profile, status });
    assert.equal(res.category, category);
    assert.equal(res.total, total);
  }
  await assert.rejects(() => pro.act('preview', null, { ...profile, status: 'TK/4' }), /PTKP/);
  await assert.rejects(() => pro.act('preview', null, { ...profile, openingTax: '' }), /saldo/);
  const flow = async ({ act, read }, input, kind) => {
    const expected = await act('preview');
    await assert.rejects(() => act('save', null, input, { ...expected, total: 999 }), /berubah/);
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
      kind,
      row,
      read,
      (grantId, reason) => act('approve_personal', row, { grantId }, null, reason)
    );
    const w = await approveOwnCorrection(
      db,
      actor,
      emp,
      admin,
      director,
      row,
      'hris_tax_plans',
      (reason, target) => act('approve_self', target, null, null, reason)
    );
    assert.equal(find(w, 'approved').stale, false);
    return expected;
  };
  await flow(pro, profile, 'tax_profile');
  await assert.rejects(() => tax.act('preview'), /BPJS/);
  for (const month of [nov, dec]) {
    for (const kind of ['health', 'employment']) {
      const input = {
        date: month,
        reference: 'Bukti',
        ...(kind === 'health'
          ? { programs: { JKN: 'no' } }
          : {
              programs: { JHT: 'yes', JP: 'yes', JKK: 'yes', JKM: 'yes', JKP: 'yes' },
              cap: '9000000',
              risk: '54',
            }),
      };
      const call = (op, row = null, expected = null) =>
        rpc("hris_bpjs_action($1,$2,$2,$3,$4,$5,$6,null,$7,$8,'TU',null)", [
          op,
          emp,
          month,
          kind,
          row?.id ?? null,
          row?.revision ?? 0,
          JSON.stringify(input),
          JSON.stringify(expected),
        ]);
      const row = find(await call('submit', null, await call('preview')), 'proposed');
      await actor(director);
      await call('approve', row);
      await actor(admin);
    }
  }
  await assert.rejects(() => last.act('preview'), /bulan 11/);
  await db.exec('begin');
  await actor(manager);
  await rpc("hris_save_payroll_component('UJI_PAJAK',0,'save',$1)", [
    JSON.stringify({
      ...blankDefinition(),
      name: 'Variabel uji',
      kind: 'variable',
      method: 'amount',
      frequency: 'monthly',
      tax: 'yes',
    }),
  ]);
  await actor(admin);
  const component = (op, row) =>
    rpc("hris_variable_action($1,$2,$2,$3,$4,$5,null,$6,false,'SK',null)", [
      op,
      emp,
      nov,
      row?.id ?? null,
      row?.revision ?? 0,
      JSON.stringify([{ code: 'UJI_PAJAK', date: nov, revision: 1, rate: 4000000 }]),
    ]);
  const extra = find(await component('submit'), 'proposed');
  await actor(director);
  await component('approve', extra);
  await actor(admin);
  const grossup = await tax.act('preview');
  assert.equal(grossup.rate, 1.5);
  assert.equal(grossup.total, Math.trunc(grossup.gross * 0.015));
  assert.equal(grossup.allowance, grossup.total);
  assert.equal(grossup.gross, 8033600 + grossup.allowance);
  await db.exec('rollback');
  await actor(admin);
  const result = await flow(tax, plan, 'pph21');
  assert.equal(result.gross, 4033600);
  assert.equal(result.deduction, 120000);
  assert.equal(result.total, 0);
  const final = await last.act('preview');
  assert.equal(final.last, true);
  assert.equal(final.priorGross, 84033600);
  assert.equal(final.priorTax, 3000000);
  assert.equal(final.pkp, 28423000);
  assert.equal(final.total, -1578850);
  const row = find(await last.act('submit', null, { ...plan, date: dec }, final), 'proposed');
  await actor(director);
  await last.act('approve', row);
  await actor(admin);
  const change = { ...profile, method: 'fixed' };
  const prev = find(await pro.read(), 'approved');
  const revised = find(
    await pro.act(
      'submit',
      null,
      change,
      await pro.act('preview', null, change),
      'Ubah metode',
      prev.id
    ),
    'proposed'
  );
  await actor(director);
  await pro.act('approve', revised);
  await actor(admin);
  assert.equal(find(await last.read(), 'approved').stale, true);
  const fixed = await tax.act('preview', null, { ...plan, allowance: 4000000 });
  assert.equal(fixed.total, 120504);
  console.log(
    'Payroll 55 · profil, PTKP, TER, BPJS, masa terakhir, pengembalian, mandat dan audit OK'
  );
}
