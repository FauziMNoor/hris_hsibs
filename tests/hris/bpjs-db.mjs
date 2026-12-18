import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankDefinition, bpjsComponents } from '../../src/lib/hris/payroll-components.js';
import { approveOwnCorrection, testPersonalCorrection } from './payroll-exception-db.mjs';

export async function testBpjs(db, actor, emp, admin, director, manager) {
  const sql = readFileSync('db/hris/54_bpjs.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(sql);
  await db.exec(sql);
  await db.exec(`insert into hris.hris_ssu_minimums(region,wage_year,amount,source,revision)
 select region,2028,4500000,'SK uji',99 from hris.hris_ssu_employee_regions where pegawai_id='${emp}'`);
  const rpc = async (sql, args) => (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const month = '2028-02-01';
  const deny = { code: '42501' };
  const find = (w, status) => w.records.find((r) => r.status === status);
  await db.exec('set role authenticated');
  await actor(manager);
  for (const { code, ...d } of bpjsComponents)
    await rpc("hris_save_payroll_component($1,0,'save',$2)", [
      code,
      JSON.stringify({ ...blankDefinition(), ...d }),
    ]);
  for (const scheme of ['health', 'employment']) {
    const health = scheme === 'health';
    const read = () => rpc('hris_bpjs_workspace($1,$2)', [month, scheme]);
    const input = {
      date: month,
      reference: 'SK dan edaran uji',
      ...(health
        ? { programs: { JKN: 'yes' } }
        : {
            programs: { JHT: 'yes', JP: 'yes', JKK: 'yes', JKM: 'yes', JKP: 'yes' },
            cap: '3000000',
            risk: '54',
          }),
    };
    const act = (
      action,
      row = null,
      items = input,
      expected = null,
      reason = null,
      previous = null,
      branch = emp
    ) =>
      rpc('hris_bpjs_action($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [
        action,
        emp,
        branch,
        month,
        scheme,
        row?.id ?? null,
        row?.revision ?? 0,
        previous,
        JSON.stringify(items),
        JSON.stringify(expected),
        'Verifikasi TU',
        reason,
      ]);
    await db.exec('reset role;set role anon');
    await assert.rejects(read, deny);
    await assert.rejects(() => act('preview'), deny);
    await db.exec('reset role;set role authenticated');
    await actor(manager);
    await assert.rejects(read, deny);
    await actor(admin);
    await assert.rejects(() => db.query('select * from hris.hris_bpjs_plans'), deny);
    await assert.rejects(() => act('preview', null, { ...input, programs: {} }), /kepesertaan/);
    await assert.rejects(() => act('preview', null, { ...input, reference: ' ' }), /rujukan/);
    await assert.rejects(() => act('preview', null, { ...input, date: '2028-03-01' }), /Tanggal/);
    if (!health) {
      await assert.rejects(() => act('preview', null, { ...input, risk: '0' }), /risiko/);
      await assert.rejects(() => act('preview', null, { ...input, cap: '' }), /plafon/);
    }
    const result = await act('preview');
    assert.equal(result.employee, health ? 45000 : 110000);
    assert.equal(result.employer, health ? 180000 : 241600);
    assert.equal(result.lines.length, health ? 2 : 6);
    await db.exec(`begin; reset role;
      update hris.hris_fixed_allowances set status='draft',decided_by=null,decided_at=null,
        self_approval_grant_id=null,self_approval_reason=null
        where id='${result.source.fixedId}'; set role authenticated`);
    await assert.rejects(() => act('preview'), /tunjangan tetap/);
    await db.exec('rollback');
    if (health) {
      await db.exec(`begin; reset role;
        update hris.hris_ssu_minimums set amount=13000000 where id='${result.source.minimumId}';
        set role authenticated`);
      const capped = await act('preview');
      assert.equal(capped.employee, 120000);
      assert.equal(capped.employer, 480000);
      await db.exec('rollback');
    }
    await assert.rejects(() => act('save', null, input, { ...result, employee: 1 }), /berubah/);
    const draft = find(await act('save', null, input, result), 'draft');
    const row = find(await act('submit', draft, input, result), 'proposed');
    await assert.rejects(() => act('approve', row), deny);
    await assert.rejects(() => act('return', row, null, null, 'Tolak'), deny);
    await actor(director);
    const approved = find(await act('approve', row), 'approved');
    assert.equal(approved.stale, false);
    await actor(admin);
    const inactive = {
      date: month,
      reference: 'Surat pengecualian',
      programs: Object.fromEntries(Object.keys(input.programs).map((k) => [k, 'no'])),
    };
    const zero = await act('preview', null, inactive);
    assert.equal(zero.employee + zero.employer, 0);
    await db.exec(`begin; reset role;
      insert into public.cabang(id,cabang) values ('${manager}','Cabang uji');
      insert into public.kepegawaian_cabang(kepegawaian_id,cabang_id,is_primary) values ('${emp}','${manager}',false);
      insert into hris.hris_access_grants(user_id,permission,cabang_id) values
        ('${manager}','wage.nominal.read','${manager}'),('${manager}','wage.draft','${manager}');
      set role authenticated`);
    await actor(manager);
    assert.deepEqual((await read()).records, []);
    await assert.rejects(
      () => act('submit', null, inactive, zero, null, null, manager),
      /cabang lain/
    );
    await db.exec('rollback');
    await actor(admin);
    const change = find(
      await act('submit', null, input, result, 'Perbaikan bukti', approved.id),
      'proposed'
    );
    await testPersonalCorrection(
      db,
      actor,
      emp,
      admin,
      director,
      scheme,
      change,
      read,
      (grantId, reason) => act('approve_personal', change, { grantId }, null, reason)
    );
    const w = await approveOwnCorrection(
      db,
      actor,
      emp,
      admin,
      director,
      change,
      'hris_bpjs_plans',
      (reason, target) => act('approve_self', target, null, null, reason)
    );
    assert.equal(find(w, 'replaced').id, approved.id);
    const pending = find(
      await act('submit', null, input, result, 'Pembaruan', change.id),
      'proposed'
    );
    await actor(manager);
    await rpc("hris_save_payroll_component($1,1,'archive',null)", [
      health ? 'JKN_PEG' : 'JKK_HSIBS',
    ]);
    await actor(director);
    assert.equal(find(await read(), 'approved').stale, true);
    await assert.rejects(() => act('approve', pending), /Master Komponen/);
    await act('return', pending, null, null, 'Periksa master');
  }
  console.log(
    'Payroll 54 · BPJS Kesehatan dan Ketenagakerjaan, iuran, plafon, mandat pribadi dan audit OK'
  );
}
