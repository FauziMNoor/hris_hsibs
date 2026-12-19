import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function testContracts(db, actor, emp, admin, manager) {
  const sql = readFileSync('db/hris/66_staffing_contracts.sql', 'utf8');
  await db.exec(`reset role;
    create table public.kepegawaian_kontrak(kepegawaian_id uuid,status text,tanggal_mulai date,tanggal_selesai date);
    update public.kepegawaian set tanggal_awal_masuk='2029-10-30' where id='${emp}';`);
  await db.exec(sql);
  await db.exec(sql);
  const read = async (rpc = 'workspace_with_contracts') =>
    (await db.query('select hris.hris_staffing_' + rpc + '(2029) v')).rows[0].v;
  await db.exec('set role anon');
  await assert.rejects(() => read(), { code: '42501' });
  await db.exec('reset role; set role authenticated');
  await actor(manager);
  await assert.rejects(() => db.query('select * from hris.hris_staffing_contract($1)', [emp]), {
    code: '42501',
  });
  assert.equal((await read()).contracts[emp].provisional, true);
  assert.equal((await read('budget')).allocations[0].provisional, true);
  await actor(admin);
  await db.exec('reset role');
  const insert = (date) =>
    db.query(
      `insert into hris.hris_staffing_day_allocations(id,employee_id,cabang_id,jabatan_id,work_date,work_type,capacity_hours,allocated_hours,source_note)
    values (gen_random_uuid(),$1,$1,$1,$2,'FT',8,2,'Uji')`,
      [emp, date]
    );
  const deny = (date) => assert.rejects(() => insert(date), /Periode kerja/);
  await deny('2029-10-29');
  await db.exec(`insert into public.kepegawaian_kontrak values
    ('${emp}','draft','2029-11-01',null),('${emp}','diputus','2029-11-01','2029-11-29'),
    ('${emp}','dibatalkan','2029-11-01',null),('${emp}','selesai','2029-11-15',null);`);
  await deny('2029-11-02');
  assert.equal((await read('budget')).excluded.length, 2);
  assert.equal((await read('budget')).allocations.length, 0);
  await db.exec(`insert into public.kepegawaian_kontrak values
    ('${emp}','diperpanjang','2029-10-01','2029-11-05'),
    ('${emp}','selesai','2029-11-05','2029-11-10'),
    ('${emp}','aktif','2029-11-12',null);`);
  await deny('2029-10-29');
  await insert('2029-11-10');
  await deny('2029-11-11');
  await insert('2029-11-12');
  assert.deepEqual((await read()).contracts[emp].periods, [
    { start: '2029-10-30', end: '2029-11-10' },
    { start: '2029-11-12', end: null },
  ]);
  const partial = (await read('budget')).allocations;
  assert.equal(partial[0].covered, 29);
  assert.equal(partial[0].calendar_days, 30);
  await db.exec(
    `insert into public.kepegawaian_kontrak values ('${emp}','aktif','2029-11-11','2029-11-11');`
  );
  const sum = (rows) => rows.reduce((acc, row) => acc + Math.round(row.cost * 100), 0);
  const full = sum((await read('budget')).allocations);
  assert.ok(full > 0);
  assert.equal(sum(partial), Math.round((full * 29) / 30));
  console.log('Manpower 66 · akses, tanggal masuk, perpanjangan, jeda dan anggaran OK');
}
