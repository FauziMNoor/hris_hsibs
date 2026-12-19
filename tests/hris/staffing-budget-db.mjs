import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function installStaffingBudget(db) {
  const sql = (name) => readFileSync('db/hris/' + name + '.sql', 'utf8');
  await db.exec(`reset role;
 create table public.tahun_ajaran(id uuid,tahun_ajaran text,status text,tanggal_mulai date,tanggal_selesai date);
 create table public.bidang(bidang text);
 create table public.kesiswaan(id uuid,cabang_id uuid,status text,jenis_kelamin text);`);
  for (const name of [
    '11_staffing_workflow',
    '16_staffing_lembaga_scope',
    '21_staffing_allocation_services',
    '64_staffing_budget',
    '64_staffing_budget',
  ])
    await db.exec(sql(name));
}

export async function testStaffingBudget(db, actor, emp, admin, other, manager) {
  await db.exec('reset role');
  const input = {
    region: 'Kab. Purworejo',
    allowance: 100000,
    bpjs: 120000,
    thr: 2500000,
    thrMonth: 1,
    recruit: 350000,
    basis: 'Simulasi TU',
  };
  const read = async () => (await db.query('select hris.hris_staffing_budget(2029) v')).rows[0].v;
  const save = (rev, x = input) =>
    db.query('select hris.hris_save_staffing_budget($1,$2,$3)', [emp, rev, JSON.stringify(x)]);
  const deny = { code: '42501' };
  await db.exec('set role anon');
  await assert.rejects(() => read(), deny);
  await assert.rejects(() => save(0), deny);
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  await assert.rejects(() => read(), deny);
  await db.exec(`reset role;
 insert into hris.hris_staffing_proposals(id,cabang_id,jabatan_id,year,status,payload,created_by)
 values ('${emp}','${emp}','${emp}',2029,'approved','{"role":"Guru","tambahan":3,"effectiveMonth":11,"schedule":{"academic":true,"startMonth":9,"endMonth":1,"interval":2}}','${admin}');
 insert into hris.hris_candidates(id,proposal_id,name,stage,employee_id) values ('${emp}','${emp}','Uji','accepted','${emp}');
 insert into hris.hris_staffing_day_allocations(id,employee_id,cabang_id,jabatan_id,work_date,work_type,capacity_hours,allocated_hours,source_note)
 values (gen_random_uuid(),'${emp}','${emp}','${emp}','2029-11-01','FT',8,2,'Uji'),(gen_random_uuid(),'${emp}','${other}','${emp}','2029-11-01','FT',8,6,'Uji');
 insert into hris.hris_access_grants(user_id,permission)
 values ('${admin}','manpower.manage'),('${admin}','wage.draft') on conflict do nothing;
 set role authenticated;`);
  await assert.rejects(() => save(0), deny);
  await actor(admin);
  await assert.rejects(() => db.query('select * from hris.hris_staffing_budget_inputs'), deny);
  const before = await read();
  assert.equal(before.additions[0].wage, null);
  assert.equal(before.allocations.length, 2);
  await assert.rejects(() => save(0, { ...input, thr: null }), /nominal/);
  await save(0);
  assert.deepEqual((await read()).additions.map((v) => v.recruitment), [700000, 0]);
  await assert.rejects(() => save(0), /berubah/);
  await save(1, { ...input, recruit: 0 });
  const w = await read();
  assert.deepEqual(
    w.additions.map((a) => a.month),
    ['2029-11-01', '2030-01-01']
  );
  const [nov, jan] = w.additions;
  assert.equal(nov.quantity, 2);
  assert.equal(nov.revision, 2);
  assert.ok(nov.rate?.midpoint > 0, JSON.stringify(nov));
  assert.equal(nov.wage, 2 * (nov.rate.midpoint + 220000));
  assert.equal(jan.wage, 2 * (jan.rate.midpoint + 2720000));
  assert.equal(jan.recruitment, 0);
  assert.equal(jan.unallocated, 1);
  await db.exec('reset role');
  const source = (await db.query("select hris.hris_staffing_pay($1,'2029-11-01') v", [emp])).rows[0]
    .v;
  assert.ok(source.cost > 0);
  assert.equal(w.allocations.find((a) => a.branch === emp).cost, source.cost / 4);
  assert.equal(
    w.allocations.reduce((n, a) => n + a.cost, 0),
    source.cost
  );
  await db.exec(`insert into hris.hris_access_grants(user_id,permission,cabang_id)
    values ('${manager}','manpower.read','${emp}'),('${manager}','wage.nominal.read','${emp}') on conflict do nothing;
    set role authenticated;`);
  await actor(manager);
  const limited = await read();
  assert.equal(limited.allocations.length, 1);
  assert.equal(limited.allocations[0].cost, source.cost / 4);
  assert.equal(limited.additions[0].editable, false);
  await assert.rejects(() => save(2), deny);
  console.log('Manpower 64 · pembagian biaya, lowongan, revisi, mandat dan tahun ajaran OK');
}
