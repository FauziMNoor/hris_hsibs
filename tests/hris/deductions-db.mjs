import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { examples, blankDefinition } from '../../src/lib/hris/payroll-components.js';
import { testPersonalCorrection, approveOwnCorrection } from './payroll-exception-db.mjs';

export async function testDeductions(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/56_deductions.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const jan = '2029-01-01',
    feb = '2029-02-01',
    mar = '2029-03-01';
  const loan = {
    code: 'KASBON',
    type: 'kasbon',
    ref: ' kb-1 ',
    balance: '1750000',
    rate: '1000000',
    start: jan,
    proof: 'PK 10',
    recipient: 'HSIBS',
    action: 'run',
  };
  const deposit = {
    code: 'TITIPAN',
    type: 'deposit',
    ref: 'T-1',
    rate: '100000',
    start: jan,
    end: mar,
    proof: 'SK',
    recipient: 'Yayasan',
    authority: 'Kuasa 1',
    action: 'run',
  };
  const coop = {
    ...deposit,
    code: 'KOPERASI',
    type: 'coopLoan',
    ref: 'K-1',
    balance: '300000',
    rate: '200000',
  };
  const input = {
    date: jan,
    wage: '2000000',
    available: '1800000',
    verified: true,
    none: false,
    lines: [loan, deposit, coop],
  };
  const read = (m = jan) => rpc('hris_deduction_workspace($1)', [m]);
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
    rpc('hris_deduction_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)', [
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
  for (const { code, ...def } of examples.filter((d) => d.kind === 'deduction'))
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), ...def }),
    ]);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_deduction_plans'), deny);
  for (const [patch, why] of [
    [{ verified: false }, /konfirmasi/],
    [{ lines: [] }, /nihil/],
    [{ wage: '1999999' }, /50 persen/],
    [{ wage: '5000000' }, /melampaui komponen/],
    [{ available: '1299999' }, /dana tersedia/],
    [{ lines: [loan, { ...loan, ref: 'KB-1' }] }, /unik/],
    [{ lines: [{ ...deposit, authority: ' ' }] }, /kuasa/],
    [{ lines: [{ ...loan, proof: '' }] }, /dokumen/],
    [{ lines: [{ ...loan, code: 'PPH21' }] }, /master/],
    [{ lines: [loan, { ...loan, ref: 'K-2' }] }, /50 persen/],
    [{ lines: [{ ...loan, balance: '0' }] }, /saldo/],
  ])
    await assert.rejects(() => preview({ ...input, ...patch }), why);
  const expected = await preview();
  assert.equal(expected.total, 1300000);
  assert.equal(expected.limited, 1000000);
  assert.equal(expected.third, 300000);
  assert.equal(expected.lines[0].remaining, 750000);
  assert.equal(expected.lines[0].lastAmount, 750000);
  assert.equal(expected.lines[0].finalMonth, feb);
  await assert.rejects(() => act('save', null, input, { ...expected, total: 3 }), /berubah/);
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
    'deduction',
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
    'hris_deduction_plans',
    (reason, target) => act('approve_self', target, null, null, reason)
  );
  const empty = { date: mar, verified: true, none: true, lines: [] };
  await assert.rejects(() => preview(empty, mar), /lanjutan/);
  const carry = (await read(feb)).employees.find((e) => e.id === emp).carry;
  assert.equal(carry[0].balance, '750000');
  const next = { ...input, date: feb, lines: carry };
  await assert.rejects(() => preview({ ...next, lines: carry.slice(1) }, feb), /dihapus/);
  await assert.rejects(
    () => preview({ ...next, lines: [{ ...carry[0], balance: '9' }] }, feb),
    /Saldo/
  );
  const lines = [carry[0], { ...carry[1], action: 'stop', note: 'Kuasa dicabut' }, carry[2]];
  await assert.rejects(
    () => preview({ ...next, lines: lines.map((x) => ({ ...x, note: '' })) }, feb),
    /alasan/
  );
  const pause = await preview(
    { ...next, lines: [{ ...carry[0], action: 'pause', note: 'Penundaan' }, ...lines.slice(1)] },
    feb
  );
  assert.equal(pause.next[0].balance, '750000');
  const last = await preview({ ...next, lines }, feb);
  assert.equal(last.total, 850000);
  assert.deepEqual(last.next, []);
  const final = find(
    await act('submit', null, { ...next, lines }, last, null, null, feb),
    'proposed'
  );
  await actor(director);
  await act('approve', final, null, null, null, null, feb);
  await actor(admin);
  assert.equal((await preview(empty, mar)).total, 0);
  await assert.rejects(
    () => preview({ ...input, date: mar, lines: [{ ...deposit, start: mar }] }, mar),
    /sudah dipakai/
  );
  const rev = { ...input, lines: [{ ...loan, balance: '1600000' }, deposit, coop] };
  const proposal = find(
    await act('submit', null, rev, await preview(rev), 'Koreksi saldo', row.id),
    'proposed'
  );
  await actor(director);
  await act('approve', proposal);
  assert.equal(find(await read(feb), 'approved').stale, true);
  console.log(
    'Payroll 56 · batas gabungan, kuasa, saldo, revisi, persetujuan pribadi dan audit OK'
  );
}
