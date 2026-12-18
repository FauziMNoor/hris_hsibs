import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition } from '../../src/lib/hris/payroll-components.js';

export async function testVariableAllowances(db, actor, emp, admin, director, manager) {
  const migration = readFileSync('db/hris/41_variable_allowances.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;

  const period = (
    await db.query(
      "select date_trunc('month',current_date+60)::date::text m,(date_trunc('month',current_date+60)+interval '1 month')::date::text n"
    )
  ).rows[0];
  const read = (m = period.m) => rpc('hris_variable_workspace($1)', [m]);
  const send = (action, items = null, row = null, options = {}) =>
    rpc('hris_variable_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
      action,
      emp,
      options.branch ?? emp,
      options.month ?? period.m,
      row?.id ?? null,
      row?.revision ?? 0,
      options.previous ?? null,
      JSON.stringify(items),
      options.none ?? false,
      'Dokumen uji',
      options.reason ?? null,
    ]);
  const find = (w, status) => w.records.find((r) => r.status === status);
  const denied = { code: '42501' };
  await db.exec('set role anon');
  await assert.rejects(() => read(), denied);
  await assert.rejects(() => send('save'), denied);
  await db.exec('reset role; set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), denied);
  for (const [code, method, frequency] of [
    ['JAGA', 'shift', 'monthly'],
    ['UJIAN', 'activity', 'once'],
    ['PERSEN', 'basePercent', 'monthly'],
    ['TAHUN', 'amount', 'annual'],
  ]) {
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), kind: 'variable', name: code, frequency, method }),
    ]);
  }
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_variable_current'), denied);
  const w = await read();
  assert.ok(w.catalog.every((c) => c.code !== 'T_WALI'));
  assert.equal(w.records.length, 0);
  const shift = { code: 'JAGA', revision: 1, date: period.m, qty: 2, rate: 15000 };
  const event = { ...shift, code: 'UJIAN', event: 'SK-1' };
  const percent = {
    ...shift,
    code: 'PERSEN',
    baseId: w.bases.find((x) => x.employee === emp).id,
    rate: 1.25,
  };
  await assert.rejects(() => send('submit', [{ ...shift, code: 'T_WALI' }]), /Komponen/);
  await assert.rejects(() => send('save', [{ ...shift, qty: undefined }]), /Kuantitas/);
  await assert.rejects(() => send('save', [{ ...shift, date: period.n }]), /Tanggal/);
  await assert.rejects(() => send('save', [{ ...percent, baseId: null }]), /Pokok/);
  await assert.rejects(() => send('save', [event, { ...event, event: ' sk-1 ' }]), /ganda/);
  await assert.rejects(() => send('save', []), /konfirmasi/);
  const lines = [shift, event, percent, { ...shift, code: 'TAHUN' }];
  const draft = find(await send('save', lines), 'draft');
  assert.equal(draft.total, 125000);
  const proposal = find(await send('submit', lines, draft), 'proposed');
  await assert.rejects(() => send('save', lines, draft), /berubah/);
  await assert.rejects(() => send('approve', [], proposal), denied);
  // Satu pegawai, dua cabang. Akun kedua tidak bisa membaca atau menggandakan pengajuan.
  await db.exec(`begin; reset role;
    insert into public.cabang(id,cabang) values ('${manager}','Cabang kedua');
    insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary)
      values ('${emp}','${manager}',false);
    insert into hris.hris_access_grants(user_id,permission,cabang_id) values
      ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
    update public.kepegawaian set user_id='${director}' where id='${emp}';
    set role authenticated`);
  await actor(manager);
  assert.deepEqual((await read()).records, []);
  assert.deepEqual((await read()).bases, []);
  await db.exec('savepoint scoped');
  await assert.rejects(() => send('submit', [shift]), denied);
  await db.exec('rollback to scoped');
  await assert.rejects(() => send('submit', [shift], null, { branch: manager }), /sudah diusulkan/);
  await db.exec('rollback to scoped');
  await actor(director);
  assert.equal(find(await read(), 'proposed').canDecide, false);
  await assert.rejects(() => send('approve', null, proposal), denied);
  await db.exec('rollback');
  await actor(director);
  await assert.rejects(() => send('return', null, proposal), /alasan/);
  const approval = find(await send('approve', [], proposal), 'approved');
  assert.equal(approval.total, 125000);
  await assert.rejects(() => send('approve', [], proposal), /berubah/);
  await actor(admin);
  const next = await read(period.n);
  assert.equal(next.records.length, 0);
  assert.equal(next.employees.find((e) => e.id === emp && e.branch === emp).previous, 125000);
  const annualMonth = period.m.slice(0, 4) + (period.m.endsWith('-01-01') ? '-02-01' : '-01-01');
  await assert.rejects(
    () =>
      send('submit', [{ ...shift, code: 'TAHUN', date: annualMonth }], null, {
        month: annualMonth,
      }),
    /periode/
  );
  await assert.rejects(
    () => send('submit', [{ ...event, date: period.n }], null, { month: period.n }),
    /kegiatan/
  );
  await assert.rejects(() => send('save', [shift]), /Keputusan/);
  await assert.rejects(() => send('save', [shift], null, { previous: approval.id }), /koreksi/);
  const opts = { previous: approval.id, reason: 'Ralat jumlah shift' };
  const revision = find(await send('submit', [shift], null, opts), 'proposed');
  assert.equal(find(await read(), 'approved').total, 125000);
  await actor(director);
  const corrected = await send('approve', null, revision);
  assert.equal(find(corrected, 'replaced').total, 125000);
  assert.equal(find(corrected, 'approved').total, 30000);
  await actor(admin);
  const zero = find(await send('submit', [], null, { month: period.n, none: true }), 'proposed');
  await actor(director);
  assert.equal(find(await send('approve', null, zero, { month: period.n }), 'approved').total, 0);
  await actor(admin);
  const stale = find(
    await send('submit', [shift], null, { ...opts, previous: revision.id }),
    'proposed'
  );
  await actor(manager);
  await rpc("hris_save_payroll_component('JAGA',1,'archive',null)");
  await actor(director);
  await assert.rejects(() => send('approve', null, stale), /diarsipkan/);
  await send('return', null, stale, { reason: 'Komponen telah diarsipkan' });
  console.log('Payroll 41 · kuantitas, persentase pokok, koreksi, periode, konflik, mandat OK');
}
