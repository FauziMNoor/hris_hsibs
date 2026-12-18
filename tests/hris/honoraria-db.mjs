import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

export async function testHonoraria(db, actor, emp, admin, director, manager) {
  const migrate = readFileSync('db/hris/42_honoraria.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migrate);
  await db.exec(migrate);
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const month = '2028-02-01',
    next = '2028-03-01';
  const read = (m = month) => rpc('hris_honor_workspace($1)', [m]);
  const deny = { code: '42501' };
  const act = (action, items = [], target = null, opts = {}) =>
    rpc('hris_honor_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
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
  for (const [code, frequency, method, stack] of [
    ['AJAR', 'monthly', 'jp', 'review'],
    ['UJI', 'once', 'activity', 'yes'],
    ['PANITIA', 'once', 'hour', 'yes'],
    ['TAHUNAN', 'annual', 'amount', 'no'],
  ]) {
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), name: code, kind: 'honor', frequency, method, stack }),
    ]);
  }
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_honoraria'), deny);
  const workspace = await read();
  assert.deepEqual(
    workspace.catalog.map((c) => c.code),
    ['AJAR', 'PANITIA', 'TAHUNAN', 'UJI']
  );
  const jp = {
    code: 'AJAR',
    revision: 1,
    task: 'Mengajar tambahan',
    event: 'SK-1',
    qty: 4,
    rate: 25000,
    date: month,
    amount: 1,
  };
  const exam = { ...jp, code: 'UJI', task: 'Penguji tahfidz', event: 'UJIAN-2', qty: 1 };
  const team = { ...exam, code: 'PANITIA', task: 'Panitia', qty: 2.5 };
  for (const invalid of [
    { event: ' ' },
    { task: ' ' },
    { date: next },
    { revision: 9 },
    { qty: null },
    { rate: -1 },
    { code: 'PIKET' },
  ]) {
    await assert.rejects(() => act('save', [{ ...jp, ...invalid }]), /hris:/);
  }
  await assert.rejects(() => act('submit', [jp, { ...jp, event: ' sk-1 ' }]), /ganda/);
  await assert.rejects(() => act('save', [jp, { ...exam, event: jp.event }]), /rangkap/);
  await assert.rejects(() => act('save', [team, { ...exam, task: ' PANITIA ' }]), /rangkap/);
  const lines = [jp, exam, team, { ...jp, code: 'TAHUNAN', event: 'TA-1' }];
  const draft = select(await act('save', lines), 'draft');
  assert.equal(draft.total, 212500);
  assert.equal(draft.items[0].amount, 100000);
  const pending = select(await act('submit', lines, draft), 'proposed');
  await assert.rejects(() => act('discard', [], draft), /berubah/);
  await assert.rejects(() => act('approve', [], pending), deny);
  await db.exec(`begin;reset role;
 insert into public.cabang(id,cabang) values ('${manager}','Cabang lain');
 insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
 insert into hris.hris_access_grants(user_id,permission,cabang_id) values ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
 update public.kepegawaian set user_id='${director}' where id='${emp}';set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  await db.exec('savepoint scoped');
  await assert.rejects(() => act('submit', [jp]), deny);
  await db.exec('rollback to scoped');
  await assert.rejects(() => act('submit', [jp], null, { branch: manager }), /ganda/);
  await db.exec('rollback to scoped');
  await actor(director);
  assert.equal(select(await read(), 'proposed').canDecide, false);
  await assert.rejects(() => act('approve', [], pending), deny);
  await db.exec('rollback');
  await actor(director);
  const approved = select(await act('approve', [], pending), 'approved');
  assert.equal(approved.total, 212500);
  await actor(admin);
  const n = await read(next);
  assert.equal(n.records.length, 0);
  assert.equal(n.employees.find((p) => p.id === emp && p.branch === emp).previous, 212500);
  await assert.rejects(
    () => act('submit', [{ ...exam, date: next }], null, { month: next }),
    /ganda/
  );
  await assert.rejects(
    () => act('submit', [{ ...lines[3], date: next, event: 'TA-2' }], null, { month: next }),
    /ganda/
  );
  const repeat = select(await act('save', [{ ...jp, date: next }], null, { month: next }), 'draft');
  await act('discard', [], repeat, { month: next });
  const revision = { previous: approved.id, reason: 'Koreksi JP' };
  await assert.rejects(() => act('submit', [jp], null, { previous: approved.id }), /koreksi/);
  const submitted = select(await act('submit', [jp], null, revision), 'proposed');
  assert.equal(select(await read(), 'approved').total, 212500);
  await actor(director);
  const corrected = await act('approve', [], submitted);
  assert.equal(select(corrected, 'approved').total, 100000);
  assert.equal(select(corrected, 'replaced').total, 212500);
  await actor(admin);
  const stale = select(
    await act('submit', [exam], null, { ...revision, previous: submitted.id }),
    'proposed'
  );
  await actor(manager);
  await rpc("hris_save_payroll_component('UJI',1,'archive',null)");
  await actor(director);
  await assert.rejects(() => act('approve', [], stale), /diarsipkan/);
  await assert.rejects(() => act('return', [], stale), /alasan/);
  await act('return', [], stale, { reason: 'Periksa ulang' });
  console.log('Payroll 42 · honor, JP, rangkap, lintas cabang, riwayat, mandat OK');
}
