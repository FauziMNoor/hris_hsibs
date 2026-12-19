import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function testCalendar(db, actor, emp, admin, other, manager) {
  const sql = (name) => readFileSync('db/hris/' + name + '.sql', 'utf8');
  await db.exec(`reset role;
 create table public.akademik_setting_hari(tahun_ajaran_id uuid,hari_ke int,kategori text,is_active boolean);
 create table public.kelas(id uuid,cabang_id uuid,nama_kelas text,status text);
 create table public.rombel(id uuid,cabang_id uuid,rombel text,kelas text,status text);
 create table public.akademik_kalender(tahun_ajaran_id uuid,cabang_id uuid,tanggal_mulai date,tanggal_selesai date,
    kelas_ids text[],target_kelas text[],target_rombel text[],tipe text default 'lainnya',warna text,
    is_active boolean default true,is_libur boolean,is_libur_nasional boolean,is_hari_efektif boolean default false);
 insert into public.tahun_ajaran values ('${emp}','2027 / 2028','aktif','2027-07-01','2028-06-30');
 insert into public.kelas values ('${emp}','${emp}','11','aktif');
 insert into public.rombel values ('${emp}','${emp}','11A','11','aktif');`);
  await db.exec(sql('17_staffing_parameters'));
  await db.exec(sql('65_staffing_calendar'));
  await db.exec(sql('65_staffing_calendar'));
  const read = async (y = 2027) =>
    (await db.query('select hris.hris_staffing_calendar($1) v', [y])).rows[0].v;
  await db.exec('set role anon');
  await assert.rejects(() => read(), { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  assert.match((await read(2026)).issue, /Tahun ajaran/);
  assert.match((await read()).issue, /Hari KBM/);
  await db.exec(`reset role;
 insert into public.akademik_setting_hari select '${emp}',i,'kbm',true from generate_series(1,5) i;
 insert into public.akademik_setting_hari values ('${emp}',6,'lainnya',true),('${emp}',7,'kbm',false);
 set role authenticated;`);
  assert.match((await read()).scopes[0].issue, /Tidak ada entri/);
  await db.exec(`reset role;
 insert into public.akademik_kalender(tahun_ajaran_id,cabang_id,tanggal_mulai,tanggal_selesai,tipe,warna,is_hari_efektif,is_active)
 values ('${emp}',null,'2028-01-31','2028-02-02','libur','#22c55e',false,true),
 ('${emp}','${emp}','2028-02-02','2028-02-03','ujian',null,false,true),
 ('${emp}','${emp}','2028-02-05',null,'libur',null,false,true),
 ('${emp}','${emp}','2028-02-07',null,'kbm',null,true,true),
 ('${emp}','${emp}','2028-02-08',null,'lainnya','#22c55e',false,true),
 ('${emp}','${emp}','2028-02-09',null,'libur',null,false,false),
 ('${emp}','${other}','2028-02-10',null,'libur',null,false,true);
 insert into public.akademik_kalender(tahun_ajaran_id,cabang_id,tanggal_mulai,kelas_ids,target_kelas,target_rombel)
 values ('${emp}','${emp}','2028-02-11',array['${emp}'],null,null),
 ('${emp}','${emp}','2028-02-14',null,array['11'],null),
 ('${emp}','${emp}','2028-02-29',null,null,array['11A']);
 set role authenticated;`);
  const cal = await read();
  assert.deepEqual(cal.weekdays, [1, 2, 3, 4, 5]);
  assert.ok(cal.scopes.every((s) => s.branch === emp));
  const scope = (key) => cal.scopes.find((s) => s.scope === key + ':' + emp);
  assert.deepEqual(scope('branch').excluded[1], [31]);
  assert.deepEqual(scope('branch').excluded[2], [1, 2, 3]);
  assert.equal(scope('branch').days[2], 18);
  assert.deepEqual(scope('class').excluded[2], [1, 2, 3, 11, 14]);
  assert.equal(scope('rombel').days[2], 15);
  await actor(admin);
  const snap = { scope: 'rombel:' + emp, yearId: emp, days: scope('rombel').days };
  const save = (calendar, rev = 0) =>
    db.query("select hris.hris_save_staffing_parameters(2027,$1,null,$2,'workload','Guru',$3)", [
      emp,
      rev,
      JSON.stringify({ policy: { teacherCalendar: calendar } }),
    ]);
  await assert.rejects(() => save({ ...snap, days: { 2: 99 } }), /Kalender/);
  await save(snap);
  const proposal = (id, branch, calendar) =>
    db.query("select hris.hris_staffing_action('create',$1,$2)", [
      id,
      JSON.stringify({
        year: 2027,
        branchId: branch,
        jobId: emp,
        method: 'workload',
        owner: 'TU',
        tambahan: 1,
        effectiveMonth: 2,
        schedule: { startMonth: 2, endMonth: 3, interval: 1, academic: true },
        parameters: { policy: { teacherCalendar: calendar } },
      }),
    ]);
  await assert.rejects(() => proposal(manager, other, snap), /Kalender/);
  await proposal(manager, emp, snap);
  await db.exec(
    `reset role;insert into public.akademik_kalender(tahun_ajaran_id,tanggal_mulai) values ('${emp}','2028-02-15'); set role authenticated;`
  );
  await assert.rejects(() => save(snap, 1), /Kalender/);
  await assert.rejects(() => proposal(other, emp, snap), /Kalender/);
  const workspace = (await db.query('select hris.hris_staffing_workspace(2027) data')).rows[0].data;
  assert.equal(
    workspace.plans.find((p) => p.id === manager).parameters.policy.teacherCalendar.days[2],
    15
  );
  assert.equal((await read()).scopes.find((s) => s.scope === snap.scope).days[2], 14);
  await save(null, 1);
  console.log('Manpower 65 · kalender, cakupan, tahun kabisat, snapshot dan akses OK');
}
