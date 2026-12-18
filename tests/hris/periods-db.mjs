import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testPeriods(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/59_payroll_periods.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const jan = '2029-11-01',
    feb = '2029-12-01';
  const input = { verified: false, absent: {} };
  const read = (m = jan) => rpc('hris_period_workspace($1)', [m]);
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
    rpc('hris_period_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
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

  const schedule = (revision, cutoff = jan) =>
    rpc("hris_period_schedule($1,$2,$3,'2029-11-28','Surat TU',$4)", [emp, jan, cutoff, revision]);
  await assert.rejects(() => schedule(0), deny);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_period_plans'), deny);
  await assert.rejects(() => preview(), /jadwal/);
  await assert.rejects(() => schedule(0, feb), /tanggal/);
  const calendar = await schedule(0);
  assert.equal(calendar.employees.filter((x) => x.id === emp).length, 1);
  await assert.rejects(() => schedule(0), /berubah/);
  const first = await preview();
  assert.equal(first.lines.length, 15);
  assert.equal(first.ready, false);
  assert.equal(first.lines.find((x) => x.kind === 'benefit').state, 'stale');
  await assert.rejects(() => preview({ ...input, absent: { base: 'na' } }), /pernyataan/);
  await assert.rejects(() => act('submit', null, input, first), /belum lengkap/);
  const draft = find(await act('save', null, input, first), 'draft');
  await act('discard', draft);
  // Ralat fasilitas yang diarsipkan dan PPh 21 dengan keputusan resmi modul sumber.
  const fix = async (kind, items) => {
    const tax = kind === 'tax';
    const workspace = () =>
      rpc(tax ? "hris_tax_workspace($1,'pph21')" : 'hris_benefit_workspace($1)', [jan]);
    const current = find(await workspace(), 'approved');
    const change = (op, target, expected) =>
      rpc(
        'hris_' +
          kind +
          '_action($1,$2,$2,$3,' +
          (tax ? "'pph21'," : '') +
          '$4,$5,$6,$7,$8,$9,$10)',
        [
          op,
          emp,
          jan,
          target?.id ?? null,
          target?.revision ?? 0,
          current.id,
          JSON.stringify(items),
          JSON.stringify(expected ?? null),
          'Uji',
          'Ralat',
        ]
      );
    const proposal = find(await change('submit', null, await change('preview')), 'proposed');
    await actor(director);
    await change('approve', proposal);
    await actor(admin);
  };
  await fix('benefit', { verified: true, none: true, lines: [] });
  await fix('tax', {
    date: jan,
    verified: true,
    zakat: 0,
    allowance: 4000000,
    reference: 'Bukti TU',
  });
  const checks = await preview();
  const verified = {
    verified: true,
    absent: Object.fromEntries(
      checks.lines.filter((l) => l.state === 'unknown').map((l) => [l.kind, 'na'])
    ),
  };
  const expected = await preview(verified);
  assert.equal(expected.ready, true, JSON.stringify(expected.lines.map((l) => [l.kind, l.state])));
  assert.equal(expected.total, 15);
  await assert.rejects(() => act('submit', null, verified, { ...expected, total: 14 }), /berubah/);
  const pending = find(await act('submit', null, verified, expected), 'proposed');
  await schedule(1, '2029-11-20');
  await actor(director);
  await assert.rejects(() => act('approve', pending), /berubah/);
  await actor(admin);
  await act('withdraw', pending, null, null, 'Jadwal berubah');
  const row = find(await act('submit', null, verified, await preview(verified)), 'proposed');
  await assert.rejects(() => act('approve', row), deny);
  await assert.rejects(() => act('return', row, null, null, 'Uji'), deny);
  await testPersonalCorrection(
    db,
    actor,
    emp,
    admin,
    director,
    'period',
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
    'hris_period_plans',
    (reason, target) => act('approve_self', target, null, null, reason)
  );

  assert.equal(find(await read(), 'approved').stale, false);
  const none = JSON.stringify({ none: true, verified: true, lines: [] });
  const expense = (op, expected = null, target = null) =>
    rpc("hris_refund_action($1,$2,$2,$3,$4,$5,null,$6,$7,'Uji nihil',null)", [
      op,
      emp,
      jan,
      target?.id ?? null,
      target?.revision ?? 0,
      none,
      JSON.stringify(expected),
    ]);
  const spendingDraft = find(await expense('save', await expense('preview')), 'draft');
  const openCheck = await preview(verified);
  assert.equal(openCheck.ready, false);
  assert.equal(openCheck.lines.find((l) => l.kind === 'refund').state, 'pending');
  assert.equal(find(await read(), 'approved').stale, true);
  await expense('discard', null, spendingDraft);
  assert.equal(find(await read(), 'approved').stale, false);
  const zero = await preview({ ...verified, absent: { ...verified.absent, refund: 'none' } });
  assert.equal(zero.lines.find((l) => l.kind === 'refund').amount, 0);
  assert.equal(expected.lines.find((l) => l.kind === 'refund').amount, null);
  await schedule(2, '2029-11-21');
  assert.equal(find(await read(), 'approved').stale, true);
  console.log(
    'Payroll 59 · jadwal, 15 sumber, nihil, lintas cabang, revisi, mandat pribadi dan audit OK'
  );
}
