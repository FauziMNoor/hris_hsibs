import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

export async function testFixedAllowances(db, actor, employee, admin, director, manager, migration67) {
  const migration = readFileSync('db/hris/40_fixed_allowances.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const denied = { code: '42501' };
  const view = () => rpc('hris_fixed_workspace()');
  const form = () => rpc('hris_ssu_salary_form($1,$1)', [employee]);
  const one = { code: 'T_WALI', revision: 5, amount: 150000 };
  const two = { code: 'ASRAMA', revision: 1, amount: 50000 };
  const act = (op, row = null, items = [one, two], offset = 15, none = false, reason = null) =>
    rpc('hris_fixed_action($1,$2,$2,$3,$4,current_date+$5::integer,$6,$7,$8,$9)', [
      op,
      employee,
      row?.id ?? null,
      row?.revision ?? 0,
      offset,
      'SK Uji',
      JSON.stringify(items),
      none,
      reason,
    ]);
  const record = (w, status) =>
    w.records.find((r) => r.employee === employee && r.status === status);
  await db.exec('set role anon');
  await assert.rejects(view, denied);
  await assert.rejects(form, denied);
  await assert.rejects(() => act('submit'), denied);
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  await assert.rejects(view, denied);
  await db.exec('reset role;delete from auth.mfa_factors;set role authenticated');
  const add = (code, kind, revision = 0) =>
    rpc("hris_save_payroll_component($1,$2,'save',$3)", [
      code,
      revision,
      JSON.stringify({
        ...blankDefinition(),
        name: code,
        kind,
        frequency: 'monthly',
        method: 'amount',
      }),
    ]);
  await add('ASRAMA', 'fixed');
  await add('PIKET', 'variable');
  await actor(admin);
  await assert.rejects(() => act('save', null, [{ ...one, revision: 4 }], -1500), /Komponen/);
  await actor(manager);
  await add('T_WALI', 'fixed', 4);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_fixed_allowances'), denied);
  assert.deepEqual(
    (await view()).catalog.map((c) => c.code),
    ['ASRAMA', 'T_WALI']
  );
  await assert.rejects(() => act('save', null, []), /konfirmasi/);
  await assert.rejects(() => act('save', null, [one, one]), /unik/);
  await assert.rejects(() => act('save', null, [{ ...two, code: 'PIKET' }]), /Komponen/);
  await assert.rejects(() => act('save', null, [{ ...one, amount: 0 }]), /positif/);
  const draft = record(await act('save'), 'draft');
  assert.equal(draft.total, 200000);
  const pending = record(await act('submit', draft), 'proposed');
  await assert.rejects(() => act('submit', draft), /berubah/);
  await assert.rejects(() => act('approve', pending), denied);
  assert.deepEqual((await form()).allowances, []);
  await db.exec(`begin; reset role;
    insert into public.cabang(id,cabang) values ('${manager}','Cabang lainnya');
    insert into hris.hris_access_grants(user_id,permission,cabang_id) values
    ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
    update public.kepegawaian set user_id='${director}' where id='${employee}';
    set role authenticated`);
  await actor(manager);
  assert.deepEqual((await view()).records, []);
  await db.exec('savepoint scope');
  await assert.rejects(form, denied);
  await db.exec('rollback to scope');
  await assert.rejects(() => act('save'), denied);
  await db.exec('rollback to scope');
  await actor(director);
  assert.equal(record(await view(), 'proposed').canDecide, false);
  await db.exec('savepoint conflict');
  await assert.rejects(() => act('approve', pending), denied);
  await db.exec('rollback to conflict');
  await assert.rejects(() => act('return', pending, [], 15, false, 'Uji'), denied);
  await db.exec('rollback');
  await actor(director);
  assert.equal(record(await view(), 'proposed').canDecide, true);
  await assert.rejects(() => act('return', pending, [], 15, false, '  '), /Alasan/);
  const approved = record(await act('approve', pending, []), 'approved');
  assert.equal(approved.total, 200000);
  await assert.rejects(() => act('approve', pending), /berubah/);
  await actor(admin);
  const loaded = await form();
  assert.equal(loaded.allowances[0].items.length, 2);
  const preview = await rpc("hris_ssu_salary_checked($1,$1,'preview',$2,current_date+16)", [
    employee,
    loaded.revision,
  ]);
  assert.equal(preview.components.registered, 200000);
  const salary = (fixed) =>
    rpc(
      "hris_ssu_salary_checked($1,$1,'submit',$2,current_date+16,4000000,'Uji',$3,$4,'SK Uji',$5)",
      [employee, loaded.revision, preview.recommended, fixed, preview.components.floorId]
    );
  await assert.rejects(() => salary(0), /berbeda/);
  await db.exec('begin;reset role');
  await db.exec(migration67.replace(/^begin;|^commit;/gm, ''));
  await db.exec('set role authenticated');
  await rpc(
    "hris_ssu_salary_from_payroll($1,$1,'submit',$2,current_date+16,4000000,'Uji',$3,$4,$5)",
    [employee, loaded.revision, preview.recommended, approved.id, preview.components.floorId]
  );
  const submitted = await form();
  assert.equal(submitted.fixed, 200000);
  assert.equal(submitted.basis, 'SK Uji');
  await db.exec('rollback');
  await salary(200000);
  await assert.rejects(() => act('submit'), /setelah/);
  await assert.rejects(() => act('submit', null, [{ ...one, amount: 2000000 }], 16), /75 persen/);
  const excessive = record(await act('submit', null, [one], 16), 'proposed');
  await db.exec(`begin;reset role;update hris.hris_ssu_minimums set amount=5000000
    where region='Kab. Bekasi';set role authenticated`);
  await actor(director);
  await assert.rejects(() => act('approve', excessive), /minimum/);
  await db.exec('rollback');
  await actor(director);
  assert.equal(record(await view(), 'approved').to, null);
  await act('return', excessive, [], 16, false, 'Tinjau kembali');
  await actor(admin);
  const stale = record(await act('submit', null, [two], 16), 'proposed');
  await actor(manager);
  await rpc("hris_save_payroll_component('ASRAMA',1,'archive',null)");
  await actor(director);
  await assert.rejects(() => act('approve', stale), /Komponen/);
  await act('return', stale, [], 16, false, 'Katalog berubah');
  await actor(admin);
  const zero = record(await act('submit', null, [], 16, true), 'proposed');
  await actor(director);
  await act('approve', zero);
  const proposal = (await rpc('hris_ssu_review_queue()')).proposals[0];
  await assert.rejects(
    () => rpc('hris_approve_wage_decision($1)', [proposal.id]),
    /berbeda|berubah/
  );
  await actor(admin);
  const history = (await form()).allowances;
  assert.equal(history[0].total, 0);
  assert.equal(history[1].to, history[1].from);
  const workspace = await rpc('hris_ssu_workspace()');
  assert.equal(workspace.decisions.filter((x) => x.component === 'fixed_allowance').length, 2);
  console.log('Payroll 40 · draf, mandat, penetapan, revisi, nol dan integrasi SSU OK');
}
