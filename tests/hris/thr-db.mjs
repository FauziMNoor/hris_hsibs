import assert from 'node:assert/strict';
import { approveOwnCorrection, testPersonalCorrection } from './payroll-exception-db.mjs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

export async function testThr(db, actor, emp, admin, director, manager) {
  await db.exec('reset role');
  await db.exec(
    "update public.kepegawaian set tanggal_awal_masuk='2027-09-01' where id='" +
      emp +
      "';set role anon"
  );
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const read = (n = 1) => rpc('hris_thr_workspace(2028,$1)', [n]);
  const deny = { code: '42501' };
  const form = {
    code: 'THR',
    revision: 1,
    holiday: 'fitri',
    date: '2028-03-01',
    start: '2027-09-01',
    payDate: '2028-02-23',
    contract: 'pkwtt',
    scheme: 'monthly',
    averageSource: 'Rekap uji',
    verified: true,
  };
  const act = (action, input = form, expected = null, opts = {}) =>
    rpc('hris_thr_action($1,$2,$3,2028,$4,$5,$6,$7,$8,$9,$10,$11)', [
      action,
      emp,
      opts.branch ?? emp,
      opts.cycle ?? 1,
      opts.target?.id ?? null,
      opts.target?.revision ?? 0,
      opts.previous ?? null,
      JSON.stringify(input),
      JSON.stringify(expected),
      'SK kalender dan pemeriksaan hak',
      opts.reason ?? null,
    ]);
  const preview = (changes = {}, opts) => act('preview', { ...form, ...changes }, null, opts);
  const find = (w, s) => w.records.find((r) => r.status === s);
  await assert.rejects(() => read(), deny);
  await assert.rejects(() => preview(), deny);
  await db.exec('reset role; set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), deny);
  await rpc("hris_save_payroll_component('THR',0,'save',$1)", [
    JSON.stringify({
      ...blankDefinition(),
      name: 'THR keagamaan',
      kind: 'thr',
      frequency: 'annual',
      method: 'rule',
    }),
  ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_thr_plans'), deny);
  const w = await read();
  assert.deepEqual(
    w.catalog.map((c) => c.code),
    ['THR']
  );
  assert.equal(w.employees.find((e) => e.id === emp).start, form.start);
  const half = await preview();
  assert.equal(half.deadline, '2028-02-23');
  assert.equal(half.months, 6);
  assert.equal(half.amount, 2000000);
  assert.equal(half.fixed, 0);
  assert.equal((await preview({ start: '2027-03-01', serviceNote: 'SK' })).amount, 4000000);
  assert.equal((await preview({ start: '2028-02-01', serviceNote: 'SK' })).amount, 333333.33);
  assert.equal((await preview({ start: '2028-01-31', serviceNote: 'SK' })).days, 1);
  assert.equal((await preview({ scheme: 'daily', average: '3000000' })).amount, 1500000);
  assert.equal(
    (
      await preview({
        scheme: 'output',
        average: '3000000',
        start: '2027-01-01',
        serviceNote: 'SK',
      })
    ).amount,
    3000000
  );
  assert.equal((await preview({ end: '2028-01-31', serviceNote: 'PHK' })).cutoff, '2028-01-31');
  for (const [patch, why] of [
    [{ start: '2028-02-02', serviceNote: 'SK' }, /satu bulan/],
    [{ start: '2027-01-01' }, /bukti/],
    [{ revision: 3 }, /versi/],
    [{ code: 'AJAR' }, /versi/],
    [{ verified: false }, /Konfirmasi/],
    [{ contract: 'pkwt', end: '2028-02-29', serviceNote: 'SK' }, /PHK/],
    [{ end: '2028-01-30', serviceNote: 'PHK' }, /PHK/],
    [{ extra: '-1' }, /negatif/],
    [{ extra: '1000' }, /lebih tinggi/],
    [{ scheme: 'daily', average: 123, averageSource: '' }, /dokumen/],
    [{ amount: 1 }, /isian/],
    [{ scheme: 'output', average: 123 }, /12 bulan/],
    [{ date: '2029-03-01' }, /tahun/],
  ])
    await assert.rejects(() => preview(patch), why);
  await assert.rejects(() => preview({}, { cycle: 2 }), /kedua/);
  await assert.rejects(() => act('submit', form, { ...half, amount: 1 }), /berubah/);
  const late = await preview({ payDate: '2028-02-24' });
  const draft = find(await act('save', late.input, late), 'draft');
  await assert.rejects(() => act('submit', late.input, late, { target: draft }), /H-7/);
  const proposed = find(await act('submit', form, half, { target: draft }), 'proposed');
  await assert.rejects(() => act('approve', null, null, { target: proposed }), deny);
  await assert.rejects(() => act('discard', null, null, { target: draft }), /berubah/);
  await db.exec(`begin; reset role;
    insert into public.cabang(id,cabang) values ('${manager}','Cabang lain');
    insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
    insert into hris.hris_access_grants(user_id,permission,cabang_id) values ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
    update public.kepegawaian set user_id='${director}' where id='${emp}'; set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  await db.exec('savepoint scoped');
  await assert.rejects(() => preview({}, { branch: manager }), /tercatat/);
  await db.exec('rollback to scoped');
  await actor(director);
  assert.equal(find(await read(), 'proposed').canDecide, false);
  await assert.rejects(() => act('approve', null, null, { target: proposed }), deny);
  await db.exec('rollback');
  await actor(director);
  const approved = find(await act('approve', null, null, { target: proposed }), 'approved');
  assert.equal(approved.total, half.amount);
  await actor(admin);
  await assert.rejects(() => preview(), /berubah/);
  const opts = { previous: approved.id };
  const higher = await preview({ extra: '300000', reason: 'PP lembaga' }, opts);
  await assert.rejects(() => act('submit', higher.input, higher, opts), /koreksi/);
  const change = find(
    await act('submit', higher.input, higher, { ...opts, reason: 'Perbaikan' }),
    'proposed'
  );
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'thr',
    change,
    read,
    (grantId, reason) => act('approve_personal', { grantId }, null, { reason, target: change })
  );
  const updated = await approveOwnCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    change,
    'hris_thr_plans',
    (reason, target) => act('approve_self', late.input, late, { reason, target })
  );
  assert.equal(find(updated, 'replaced').total, 2000000);
  assert.equal(find(updated, 'approved').total, 2300000);
  await actor(admin);
  const second = { date: '2028-12-29', payDate: '2028-12-20', repeatSource: 'Kalender uji' };
  await db.exec(`begin; reset role;
    insert into public.cabang(id,cabang) values ('${manager}','Cabang lain');
    insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
    insert into hris.hris_access_grants(user_id,permission,cabang_id) values ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
    set role authenticated`);
  await actor(manager);
  assert.equal(
    (await read(1)).employees.some((p) => p.id === emp),
    true
  );
  assert.deepEqual((await read(2)).employees, []);
  await assert.rejects(() => preview(second, { branch: manager, cycle: 2 }), /kedua/);
  await db.exec('rollback');
  await actor(admin);
  await assert.rejects(() => preview({ ...second, holiday: 'natal' }, { cycle: 2 }), /kedua/);
  const repeat = await preview(second, { cycle: 2 });
  const pending = find(await act('submit', repeat.input, repeat, { cycle: 2 }), 'proposed');
  await actor(manager);
  await rpc("hris_save_payroll_component('THR',1,'archive',null)");
  await actor(admin);
  await assert.rejects(
    () => act('approve_self', null, null, { target: pending, cycle: 2, reason: 'Verifikasi' }),
    /versi/
  );
  await actor(director);
  await assert.rejects(() => act('approve', null, null, { target: pending, cycle: 2 }), /versi/);
  await act('return', null, null, { target: pending, cycle: 2, reason: 'Pilih ulang' });
  console.log(
    'Payroll 44 · THR, prorata, H-7, PHK, upah rata-rata, koreksi, kejadian kedua dan mandat OK'
  );
}
