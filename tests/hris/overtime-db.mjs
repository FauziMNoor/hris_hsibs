import assert from 'node:assert/strict';
import { approveOwnCorrection, testPersonalCorrection } from './payroll-exception-db.mjs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

export async function testOvertime(db, actor, emp, admin, director, manager) {
  await db.exec('reset role');
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const month = '2028-02-01',
    prev = '2028-01-01';
  const read = (m = month) => rpc('hris_overtime_workspace($1)', [m]);
  const deny = { code: '42501' };
  const act = (action, items = [], target = null, opts = {}) =>
    rpc('hris_overtime_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      action,
      emp,
      opts.branch ?? emp,
      opts.month ?? month,
      target?.id ?? null,
      target?.revision ?? 0,
      opts.previous ?? null,
      JSON.stringify(items),
      opts.none ?? false,
      'Surat tugas uji',
      opts.reason ?? null,
    ]);
  const select = (workspace, status) => workspace.records.find((r) => r.status === status);
  await db.exec('set role anon');
  await assert.rejects(() => read(), deny);
  await assert.rejects(() => act('save'), deny);
  await db.exec('reset role; set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), deny);
  await rpc("hris_save_payroll_component('LEMBUR',0,'save',$1)", [
    JSON.stringify({
      ...blankDefinition(),
      name: 'Lembur',
      kind: 'overtime',
      frequency: 'monthly',
      method: 'hour',
    }),
  ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_overtime_plans'), deny);
  const w = await read();
  assert.deepEqual(
    w.catalog.map((c) => c.code),
    ['LEMBUR']
  );
  const line = {
    code: 'LEMBUR',
    revision: 1,
    day: 'work5',
    date: month,
    task: 'Persiapan ujian',
    consent: 'Bukti digital',
    verified: true,
    baseId: w.bases[0].id,
    fixedId: w.fixed[0].id,
    segments: [
      { start: '17:30', end: '18:00' },
      { start: '19:00', end: '20:30' },
    ],
    amount: 1,
    minutes: 2,
  };
  const long = {
    ...line,
    day: 'short6',
    segments: [
      { start: '08:00', end: '12:00' },
      { start: '12:30', end: '15:30' },
    ],
    meal: true,
  };
  for (const [changes, why] of [
    [{ baseId: null }, /pokok/],
    [{ fixedId: null }, /tunjangan/],
    [{ consent: '  ' }, /persetujuan/],
    [{ verified: false }, /istirahat/],
    [{ revision: 5 }, /komponen/],
    [{ day: 'short5' }, /pola/],
    [{ date: prev }, /bulan/],
    [{ segments: [...line.segments, ...line.segments] }, /tumpang/],
    [{ ...long, meal: false }, /konsumsi/],
    [long, /batas umum/],
  ])
    await assert.rejects(() => act('submit', [{ ...line, ...changes }]), why);
  await assert.rejects(() => act('save', [line, line]), /Gabungkan/);
  const draft = select(await act('save', [long]), 'draft');
  assert.equal(draft.items[0].weighted, 17 * 60);
  await assert.rejects(() => act('submit', [long], draft), /batas umum/);
  const four = { ...line, meal: true, segments: [{ start: '20:00', end: '24:00' }] };
  // 31 Jan 2028 Senin. Usulan bulan lain tetap mengisi batas minggu ini.
  const jan = select(
    await act('submit', [{ ...four, date: '2028-01-31' }], null, { month: prev }),
    'proposed'
  );
  const days = [1, 2, 3, 4].map((n) => ({ ...four, date: '2028-02-0' + n, day: 'rest6' }));
  await assert.rejects(() => act('submit', days, draft), /18 jam/);
  const proposed = select(await act('submit', [line, ...days.slice(1)], draft), 'proposed');
  assert.equal(proposed.items[0].minutes, 120);
  assert.equal(proposed.items[0].weighted, 210);
  assert.equal(proposed.items[0].base, 4000000);
  assert.equal(proposed.items[0].fixed, 0);
  assert.equal(proposed.items[0].amount, 80924.86);
  assert.equal(proposed.items[1].weighted, 480);
  await assert.rejects(() => act('discard', [], draft), /berubah/);
  await assert.rejects(() => act('approve', [], proposed), deny);
  await db.exec(`begin;reset role;
 insert into public.cabang(id,cabang) values ('${manager}','Cabang lain');
 insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
 insert into hris.hris_access_grants(user_id,permission,cabang_id) values ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
 update public.kepegawaian set user_id='${director}' where id='${emp}';set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  assert.deepEqual((await read()).bases, []);
  assert.deepEqual((await read()).fixed, []);
  await db.exec('savepoint scoped');
  await assert.rejects(() => act('submit', [line]), deny);
  await db.exec('rollback to scoped');
  await assert.rejects(() => act('submit', [line], null, { branch: manager }), /sudah tercatat/);
  await db.exec('rollback to scoped');
  await actor(director);
  assert.equal(select(await read(), 'proposed').canDecide, false);
  await assert.rejects(() => act('approve', [], proposed), deny);
  await db.exec('rollback');
  await actor(director);
  await act('approve', [], jan, { month: prev });
  const approved = select(await act('approve', [], proposed), 'approved');
  await actor(admin);
  const opts = { previous: approved.id, reason: 'Jadwal diubah' };
  const change = select(await act('submit', [line], null, opts), 'proposed');
  assert.equal(select(await read(), 'approved').total, approved.total);
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'overtime',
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
    'hris_overtime_plans',
    (reason, target) => act('approve_self', [long], target, { reason })
  );
  assert.equal(select(updated, 'approved').total, 80924.86);
  assert.equal(select(updated, 'replaced').total, approved.total);
  await actor(admin);
  const stale = select(
    await act('submit', [line], null, { ...opts, previous: change.id }),
    'proposed'
  );
  await actor(manager);
  await rpc("hris_save_payroll_component('LEMBUR',1,'archive',null)");
  await actor(admin);
  await assert.rejects(() => act('approve_self', [], stale, { reason: 'Verifikasi' }), /komponen/);
  await actor(director);
  await assert.rejects(() => act('approve', [], stale), /komponen/);
  await act('return', [], stale, { reason: 'Ubah komponen' });
  console.log('Payroll 43 · lembur, dasar upah, jenjang, batas lintas bulan, koreksi, mandat OK');
}
