import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

import { approveOwnCorrection, testPersonalCorrection } from './payroll-exception-db.mjs';

export async function testBonuses(db, actor, emp, admin, director, manager) {
  const migrate = readFileSync('db/hris/48_incentives_bonuses.sql', 'utf8');
  await db.exec('reset role');
  const personal = readFileSync('db/hris/52_personal_bonus.sql', 'utf8');
  await assert.rejects(() => db.exec(personal), /migrasi 48/);
  await db.exec('rollback');
  await db.exec(migrate);
  await db.exec(migrate);
  await db.exec(personal);
  await db.exec(personal);
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const month = '2028-02-01',
    next = '2028-03-01';
  const read = (m = month) => rpc('hris_bonus_workspace($1)', [m]);
  const deny = { code: '42501' };
  const act = (action, items = [], target = null, opts = {}) =>
    rpc('hris_bonus_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      action,
      emp,
      opts.branch ?? emp,
      opts.month ?? month,
      target?.id ?? null,
      target?.revision ?? 0,
      opts.previous ?? null,
      JSON.stringify(items),
      opts.none ?? false,
      'SK program uji',
      opts.reason ?? null,
    ]);
  const select = (workspace, status) => workspace.records.find((r) => r.status === status);
  await db.exec('set role anon');
  await assert.rejects(() => read(), deny);
  await assert.rejects(() => act('save'), deny);
  await db.exec('reset role; set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), deny);
  for (const [code, frequency, method] of [
    ['MUTU', 'monthly', 'basePercent'],
    ['PENGHARGAAN', 'once', 'activity'],
    ['TAHUN_BONUS', 'annual', 'amount'],
  ]) {
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({
        ...blankDefinition(),
        name: code,
        kind: 'bonus',
        method,
        frequency,
        stack: 'yes',
      }),
    ]);
  }
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_bonus_plans'), deny);
  const w = await read();
  assert.deepEqual(
    w.catalog.map((x) => x.code),
    ['MUTU', 'PENGHARGAAN', 'TAHUN_BONUS']
  );
  const line = {
    code: 'MUTU',
    revision: 1,
    award: 'incentive',
    date: month,
    periodFrom: '2028-01-01',
    periodTo: '2028-01-31',
    task: 'Layanan TU terverifikasi',
    event: ' sk-1 ',
    sourceType: 'policy',
    evidence: 'Rekap TU',
    baseId: w.bases[0].id,
    rate: 2.5,
    amount: 1,
  };
  const bonus = {
    ...line,
    award: 'bonus',
    code: 'TAHUN_BONUS',
    periodFrom: '2027-02-01',
    event: 'PP-2',
    sourceType: 'pp',
    task: 'Kriteria terpenuhi',
    evidence: 'Laporan keuangan',
    rate: 200000,
  };
  const once = {
    ...line,
    code: 'PENGHARGAAN',
    task: 'Pembinaan',
    event: 'SK-3',
    qty: 3,
    rate: 10000,
  };
  for (const [patch, why] of [
    [{ award: 'bonus' }, /kebijakan/],
    [{ sourceType: 'pk' }, /kebijakan/],
    [{ task: ' ' }, /kriteria/],
    [{ evidence: ' ' }, /bukti/],
    [{ event: '' }, /rujukan/],
    [{ periodTo: '2028-02-02' }, /berurutan/],
    [{ periodFrom: month }, /berurutan/],
    [{ baseId: null }, /Pokok/],
    [{ code: 'AJAR' }, /Komponen/],
    [{ revision: 2 }, /Komponen/],
    [{ rate: 0 }, /nominal/],
  ])
    await assert.rejects(() => act('submit', [{ ...line, ...patch }]), why);
  await assert.rejects(() => act('submit', [line, { ...line, event: 'SK-2' }]), /ganda/);
  await assert.rejects(
    () => act('submit', [line, { ...once, event: 'SK-1', task: line.task }]),
    /ganda/
  );
  const draft = select(await act('save', [line, bonus, once]), 'draft');
  assert.equal(draft.total, 330000);
  assert.equal(draft.items[0].event, 'SK-1');
  assert.equal(draft.items[0].base, 4000000);
  const proposal = select(await act('submit', [line, bonus, once], draft), 'proposed');
  await assert.rejects(() => act('approve', [], proposal), deny);
  await assert.rejects(() => act('return', [], proposal, { reason: 'Tolak' }), deny);
  await db.exec(`begin;reset role;
 insert into public.cabang(id,cabang) values ('${manager}','Cabang lain');
 insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
 insert into hris.hris_access_grants(user_id,permission,cabang_id) values ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
 update public.kepegawaian set user_id='${director}' where id='${emp}';set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  await db.exec('savepoint scoped');
  await assert.rejects(() => act('submit', [line]), deny);
  await db.exec('rollback to scoped');
  await assert.rejects(() => act('submit', [line], null, { branch: manager }), /ganda/);
  await db.exec('rollback to scoped');
  await actor(director);
  assert.equal(select(await read(), 'proposed').canDecide, false);
  await assert.rejects(() => act('approve', [], proposal), deny);
  await db.exec('rollback');
  await actor(director);
  const approved = select(await act('approve', [], proposal), 'approved');
  assert.equal(approved.total, 330000);
  await actor(admin);
  for (const item of [line, bonus, once])
    await assert.rejects(
      () => act('submit', [{ ...item, date: next }], null, { month: next }),
      /ganda/
    );
  const newLine = { ...line, date: next, periodFrom: month, periodTo: '2028-02-29' };
  const duplicate = {
    ...line,
    date: next,
    periodFrom: bonus.periodFrom,
    task: bonus.task,
    event: bonus.event,
  };
  await assert.rejects(() => act('submit', [duplicate], null, { month: next }), /ganda/);
  const another = select(await act('save', [newLine], null, { month: next }), 'draft');
  await act('discard', [], another, { month: next });
  const opts = { previous: approved.id, reason: 'Perbaikan bukti' };
  const change = select(await act('submit', [line, bonus], null, opts), 'proposed');
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'bonus',
    change,
    read,
    (grantId, reason) => act('approve_personal', { grantId }, change, { reason })
  );
  const updated = await approveOwnCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    change,
    'hris_bonus_plans',
    (reason, target) => act('approve_self', [], target, { reason })
  );
  assert.equal(select(updated, 'approved').total, 300000);
  assert.equal(select(updated, 'replaced').total, 330000);
  const stale = select(await act('submit', [newLine], null, { month: next }), 'proposed');
  await actor(manager);
  await rpc("hris_save_payroll_component('MUTU',1,'archive',null)");
  await actor(admin);
  await assert.rejects(
    () => act('approve_self', [], stale, { month: next, reason: 'Verifikasi' }),
    /diarsipkan/
  );
  await actor(director);
  await act('return', [], stale, { month: next, reason: 'Periksa master' });
  console.log(
    'Payroll 48 + 52 · insentif dan bonus, bukti, frekuensi, rangkap, koreksi, persetujuan pribadi dan audit OK'
  );
}
