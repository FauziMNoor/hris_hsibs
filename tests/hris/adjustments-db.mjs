import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';
import { approveOwnCorrection, testPersonalCorrection } from './payroll-exception-db.mjs';

export async function testAdjustments(db, actor, emp, admin, director, manager) {
  const migration = readFileSync('db/hris/53_payroll_adjustments.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const month = '2028-03-01',
    origin = '2028-02-01';
  const read = () => rpc('hris_adjustment_workspace($1)', [month]);
  const options = (m = origin, b = emp) => rpc('hris_adjustment_options($1,$2,$3)', [emp, b, m]);
  const deny = { code: '42501' };
  const act = (action, items = [], target = null, opts = {}) =>
    rpc('hris_adjustment_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      action,
      emp,
      opts.branch ?? emp,
      opts.month ?? month,
      target?.id ?? null,
      target?.revision ?? 0,
      opts.previous ?? null,
      JSON.stringify(items),
      opts.none ?? false,
      'SK uji',
      opts.reason ?? null,
    ]);
  const select = (w, status) => w.records.find((r) => r.status === status);
  await db.exec('set role anon');
  await assert.rejects(read, deny);
  await assert.rejects(options, deny);
  await assert.rejects(() => act('save'), deny);
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  await assert.rejects(read, deny);
  await assert.rejects(options, deny);
  await rpc("hris_save_payroll_component('RUMAH',0,'save',$1)", [
    JSON.stringify({
      ...blankDefinition(),
      kind: 'variable',
      name: 'Perumahan',
      method: 'amount',
      frequency: 'monthly',
      prorate: 'yes',
    }),
  ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_adjustment_plans'), deny);
  await assert.rejects(() => rpc('hris_adjustment_sources($1,$1,$2)', [emp, origin]), deny);
  const variable = (op, id = null, rev = 0, previous = null) =>
    rpc("hris_variable_action($1,$2,$2,$3,$4,$5,$6,$7,false,'SK','Uji revisi')", [
      op,
      emp,
      origin,
      id,
      rev,
      previous,
      JSON.stringify([{ code: 'RUMAH', date: origin, revision: 1, rate: 290000 }]),
    ]);
  const v = select(await variable('submit'), 'proposed');
  await actor(director);
  const approvedSource = select(await variable('approve', v.id, v.revision), 'approved');
  await actor(admin);
  const sources = await options();
  assert.equal(sources.find((s) => s.code === 'THR').parts[0].amount, 2300000);
  assert.equal(sources.find((s) => s.code === 'LEMBUR').parts[0].amount, 80924.86);
  const line = (code, mode, target) => {
    const source = sources.find((s) => s.code === code);
    assert.ok(source, code);
    return {
      source,
      baseId: source.parts[0].id,
      origin,
      mode,
      target,
      reason: 'Peninjauan',
      evidence: 'Dokumen TU',
      amount: 123,
    };
  };
  const prorate = { ...line('RUMAH', 'prorate'), method: 'calendar', days: [19], divisor: 29 };
  const arrears = line('@SSU', 'arrears', 4100000);
  const correction = line('MUTU', 'correction', 50000);
  assert.equal(correction.source.parts[0].amount, 100000);
  for (const [patch, why] of [
    [{ origin: '2028-04-01' }, /bulan asal/],
    [{ reason: ' ' }, /alasan/],
    [{ evidence: '' }, /bukti/],
    [{ source: { ...prorate.source, name: 'Lain' } }, /asal berubah/],
    [{ baseId: null }, /pembanding/],
    [{ divisor: 28 }, /Pembagi/],
    [{ days: [30] }, /melebihi/],
    [{ days: [29] }, /Selisih/],
    [{ method: 'work', divisor: 18 }, /melebihi/],
    [{ mode: 'arrears', target: 1 }, /positif/],
    [{ mode: 'correction', target: -1 }, /nominal/],
    [{ ...correction, mode: 'prorate' }, /izin prorata/],
  ])
    await assert.rejects(() => act('submit', [{ ...prorate, ...patch }]), why);
  await assert.rejects(() => act('submit', [prorate, prorate]), /ganda/);
  const work = select(await act('save', [{ ...prorate, method: 'work', divisor: 21 }]), 'draft');
  assert.equal(work.total, -27619.05);
  await act('discard', [], work);
  await assert.rejects(() => act('submit', []), /konfirmasi/);
  const empty = select(await act('save', [], null, { none: true }), 'draft');
  assert.equal(empty.total, 0);
  await act('discard', [], empty);
  const lines = [prorate, arrears, correction];
  const draft = select(await act('save', lines), 'draft');
  assert.deepEqual(
    draft.items.map((x) => x.amount),
    [-100000, 100000, -50000]
  );
  assert.equal(draft.total, -50000);
  const row = select(await act('submit', lines, draft), 'proposed');
  await db.exec(`begin; reset role;
    insert into public.cabang(id,cabang) values ('${manager}','Cabang uji');
    insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
    insert into hris.hris_access_grants(user_id,permission,cabang_id) values
      ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
    update public.kepegawaian set user_id='${director}' where id='${emp}';
    set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  assert.deepEqual(await options(origin, manager), []);
  await db.exec('savepoint scoped');
  await assert.rejects(options, deny);
  await db.exec('rollback to scoped');
  await assert.rejects(() => act('submit', lines), deny);
  await db.exec('rollback to scoped');
  await assert.rejects(() => act('submit', lines, null, { branch: manager }), /asal berubah/);
  await db.exec('rollback to scoped');
  // Dua keputusan asal terpisah untuk orang dan kode yang sama.
  await db.exec(`reset role;
    insert into hris.hris_variable_allowances
      (pegawai_id,cabang_id,employee_name,period,items,total,basis,status,proposed_by,decided_by,decided_at)
    select pegawai_id,'${manager}',employee_name,period,items,total,basis,status,proposed_by,decided_by,decided_at
      from hris.hris_variable_current where id='${approvedSource.id}';
    set role authenticated`);
  const [source] = await options(origin, manager);
  const other = { ...prorate, source, baseId: source.parts[0].id };
  assert.notEqual(other.baseId, prorate.baseId);
  await assert.rejects(() => act('submit', [other], null, { branch: manager }), /ganda/);
  await db.exec('rollback to scoped');
  await actor(director);
  await assert.rejects(() => act('approve', [], row), deny);
  await db.exec('rollback');
  await actor(admin);
  await assert.rejects(() => act('submit', lines, draft), /berubah/);
  await assert.rejects(() => act('approve', [], row), deny);
  await assert.rejects(() => act('return', [], row, { reason: 'uji' }), deny);
  await actor(director);
  const approved = select(await act('approve', [], row), 'approved');
  assert.equal(approved.stale, false);
  await actor(admin);
  await assert.rejects(() => act('submit', [correction], null, { month: '2028-04-01' }), /ganda/);
  const opts = { previous: approved.id, reason: 'Perbaikan' };
  const change = select(await act('submit', [prorate, arrears], null, opts), 'proposed');
  assert.equal(change.total, 0);
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'adjustment',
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
    'hris_adjustment_plans',
    (reason, target) => act('approve_self', [], target, { reason })
  );
  assert.equal(select(updated, 'replaced').total, -50000);
  assert.equal(select(updated, 'approved').items.length, 2);
  const pending = select(
    await act('submit', [prorate], null, { ...opts, previous: change.id }),
    'proposed'
  );
  const replacement = select(await variable('submit', null, 0, approvedSource.id), 'proposed');
  await actor(director);
  await variable('approve', replacement.id, replacement.revision);
  assert.equal(select(await read(), 'approved').stale, true);
  await assert.rejects(() => act('approve', [], pending), /asal berubah/);
  await act('return', [], pending, { reason: 'Periksa ulang' });
  console.log('Payroll 53 · prorata, rapel, koreksi, persetujuan pribadi, sumber dan audit OK');
}
