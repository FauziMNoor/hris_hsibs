import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installStaffingBudget } from './staffing-budget-db.mjs';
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
  const migration = readFileSync('db/hris/61_thp_period_locks.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  const budgetSql = readFileSync('db/hris/62_payroll_budget.sql', 'utf8');
  await db.exec(budgetSql);
  await db.exec(budgetSql);
  const budget = (m = jan) => rpc('hris_payroll_budget($1)', [m]);
  const reportSql = readFileSync('db/hris/63_payroll_report.sql', 'utf8');
  await db.exec(reportSql);
  await db.exec(reportSql);
  await installStaffingBudget(db);
  const report = (branchId = emp, month = jan) =>
    rpc('hris_payroll_report($1,$2)', [month, branchId]);
  await db.exec('set role anon');
  await assert.rejects(() => report(), deny);
  await assert.rejects(() => budget(), deny);
  await db.exec('reset role');
  await db.exec('set role authenticated');
  const lock = (ids = { [emp]: row.id }, basis = 'Rekap final TU') =>
    rpc('hris_lock_thp_period($1,$2,$3,$4)', [emp, jan, JSON.stringify(ids), basis]);
  const print = (id, person = emp) => rpc('hris_thp_print($1,$2)', [id, person]);
  await actor(manager);
  await assert.rejects(() => budget(), deny);
  await assert.rejects(() => report(), deny);
  await assert.rejects(() => lock(), deny);
  await assert.rejects(() => db.query('select * from hris.hris_thp_locks'), deny);
  await actor(director);
  await assert.rejects(() => budget('2029-11-02'), /bulan anggaran/);
  assert.equal((await budget()).summary.total, null);
  await assert.rejects(() => report(), /belum dikunci/);
  await assert.rejects(() => report(null), deny);
  await assert.rejects(() => report(emp, '2029-11-02'), /bulan anggaran/);
  await assert.rejects(() => lock(undefined, '  '), /dasar penguncian/);
  await assert.rejects(() => lock({}), /Keputusan THP berubah/);
  await db.exec('begin');
  const locked = await lock();
  const branch = locked.branches.find((b) => b.id === emp);
  assert.ok(branch.lockId);
  assert.equal(branch.draft, false);
  const calendar = await rpc('hris_period_workspace($1)', [jan]);
  assert.equal(calendar.branches.find((b) => b.id === emp).lockId, branch.lockId);
  assert.equal(find(calendar, 'approved').stale, false);
  const sheet = await print(branch.lockId);
  assert.equal(sheet.items.total, expected.total);
  assert.equal(sheet.items.checks.lines.length, 15);
  assert.ok(!sheet.items.checks.input && !sheet.basis);
  await db.exec('reset role');
  assert.equal(
    (
      await db.query(
        "select count(*) n from hris.hris_audit_events where object_table='hris_thp_locks'"
      )
    ).rows[0].n,
    1
  );
  await db.query("update public.kepegawaian set status='inactive' where id=$1", [emp]);
  const frozen = await rpc('hris_staffing_pay($1,$2)', [emp, jan]);
  assert.equal(frozen.source, 'locked');
  assert.equal(frozen.cost, expected.gross + expected.employer + expected.benefitCost);
  await db.exec('set role authenticated');
  assert.equal((await read()).employees.find((x) => x.id === emp).projection.total, expected.total);
  assert.deepEqual(await print(branch.lockId), sheet);
  await actor(admin);
  const partial = await budget();
  const cost = expected.gross + expected.employer + expected.benefitCost;
  const detail = await report();
  assert.equal(detail.lockId, branch.lockId);
  assert.equal(detail.cost, cost);
  assert.equal(detail.rows[0].name, sheet.name);
  assert.equal(detail.rows[0].thp, expected.total);
  assert.equal(detail.rows.length, 1);
  assert.ok(!JSON.stringify(detail).includes('Bukti TU'));
  assert.equal(partial.summary.included, 1);
  assert.equal(partial.summary.total, cost);
  assert.equal(partial.summary.employees, 1);
  assert.equal(partial.branches.find((b) => b.id === director).total, null);
  assert.equal(partial.summary.previous, null);
  assert.ok(!JSON.stringify(partial).includes(row.id));
  // Cabang kedua dan bulan pembanding di basis data lokal.
  await db.exec('reset role');
  const fixture = async (b, month) => {
    const plan = await db.query(
      `insert into hris.hris_thp_plans
      (pegawai_id,cabang_id,employee_name,period,items,total,basis,status,proposed_by,decided_by,decided_at)
      values ($1,$1,'Uji rahasia',$2,$3,$4,'Uji','approved',$5,$6,now()) returning id`,
      [b, month, JSON.stringify({ ...sample, formula: 'thp-v1' }), sample.total, admin, director]
    );
    await db.query(
      `with l as (
      insert into hris.hris_thp_locks(cabang_id,branch_name,period,locked_by,basis)
      values ($1,'Cabang snapshot',$2,$3,'Uji') returning id
    ) insert into hris.hris_thp_locked_items(lock_id,plan_id,pegawai_id,period)
      select id,$4,$1,$2 from l`,
      [b, month, director, plan.rows[0].id]
    );
  };
  await fixture(director, jan);
  await fixture(emp, '2029-10-01');
  await fixture(director, '2029-10-01');
  await db.query(
    "insert into hris.hris_access_grants(user_id,permission,cabang_id) values ($1,'wage.nominal.read',$2)",
    [manager, director]
  );
  await db.exec('set role authenticated');
  const full = await budget();
  const otherCost = 8000000 + 390000 + 200000;
  assert.equal(full.summary.total, cost + otherCost);
  assert.equal(full.summary.previous, 2 * otherCost);
  assert.equal(full.summary.employees, 2);
  assert.equal(full.summary.thp, expected.total + sample.total);
  await actor(manager);
  const scoped = await budget();
  assert.equal(scoped.branches.length, 1);
  assert.equal(scoped.branches[0].name, 'Cabang snapshot');
  assert.equal(scoped.summary.total, otherCost);
  assert.ok(!JSON.stringify(scoped).includes('Uji rahasia'));
  assert.equal((await budget(feb)).summary.total, null);
  const scopedReport = await report(director);
  assert.equal(scopedReport.rows.length, 1);
  assert.equal(scopedReport.rows[0].refund, 123000);
  assert.equal(scopedReport.taxReturn, 250000);
  assert.equal(scopedReport.cuts, 910000);
  assert.equal(scopedReport.thp, 7340000);
  assert.equal(scopedReport.cost, scoped.summary.total);
  await assert.rejects(() => report(emp), deny);
  console.log('Payroll 63 · rincian terkunci, rekonsiliasi, cabang dan mandat OK');
  console.log('Payroll 62 · cakupan, bruto, BPJS, fasilitas, subtotal dan pembanding OK');
  await db.exec('rollback');
  await db.exec('begin');
  const final = (await lock()).branches.find((b) => b.id === emp);
  await db.exec('savepoint locked');
  await assert.rejects(() => lock(), /sudah dikunci/);
  await db.exec('rollback to locked');
  await assert.rejects(() => print(final.lockId, manager), deny);
  await db.exec('rollback to locked');
  await actor(manager);
  await assert.rejects(() => print(final.lockId), deny);
  await db.exec('rollback to locked;reset role;set role anon;savepoint anonymous');
  await assert.rejects(() => print(final.lockId), deny);
  await db.exec('rollback to anonymous');
  await assert.rejects(() => lock(), deny);
  await db.exec('rollback to locked');
  await actor(admin);
  await assert.rejects(
    () => act('submit', null, input, expected, 'Ralat', row.id),
    /sudah dikunci/
  );
  await db.exec('rollback to locked');
  await actor(admin);
  await assert.rejects(
    () => rpc("hris_period_schedule($1,$2,'2029-11-23','2029-11-28','Revisi',3)", [emp, jan]),
    /sudah dikunci/
  );
  await db.exec('rollback to locked');
  await actor(admin);
  await assert.rejects(
    () =>
      rpc("hris_period_action('submit',$1,$1,$2,null,0,$3,$4,$5,'Uji','Ralat')", [
        emp,
        jan,
        validation.id,
        JSON.stringify(expected.checks.input),
        JSON.stringify(expected.checks),
      ]),
    /sudah dikunci/
  );
  console.log('Payroll 61 · finalisasi, hak akses, audit dan cetak snapshot OK');
  await db.exec('rollback');
  await actor(admin);
  const rev = find(
    await act('submit', null, input, expected, 'Pemeriksaan ulang', row.id),
    'proposed'
  );
  await assert.rejects(() => lock(), /masih terbuka/);
  await rpc("hris_period_schedule($1,$2,'2029-11-23','2029-11-28','Revisi',3)", [emp, jan]);
  await actor(director);
  await assert.rejects(() => act('approve', rev), /Validasi ulang/);
  assert.equal(find(await read(), 'approved').stale, true);
  await act('return', rev, null, null, 'Jadwal berubah');
  await assert.rejects(() => lock(), /sesuai sumber/);
  console.log(
    'Payroll 60 · 15 sumber, bruto, pengembalian pajak, nilai nonkas, THP, persetujuan pribadi dan audit OK'
  );
}
