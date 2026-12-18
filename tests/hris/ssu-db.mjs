// Jalankan terpisah dengan node tests/hris/ssu-db.mjs dan @electric-sql/pglite.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { simulationParameters } from './ssu-fixture.js';
import { serializeSsu, hydrateSsu, saveSsu } from '../../src/lib/hris/ssu-persistence.js';

const db = new PGlite();
const job = '10000000-0000-4000-8000-000000000001';
const manager = '10000000-0000-4000-8000-000000000002';
const reader = '10000000-0000-4000-8000-000000000003';
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal1"}'::jsonb$$;
create table auth.mfa_factors(user_id uuid,status text);
create table auth.users(id uuid,email text);
create table public.users_hibro(id uuid,kepegawaian_id uuid,is_active boolean);
create table public.cabang(id uuid,cabang text);
create table public.kepegawaian(id uuid,nama_lengkap text,jabatan_id uuid,status text,tanggal_awal_masuk date,user_id uuid);
create table public.kepegawaian_cabang(cabang_id uuid,kepegawaian_id uuid,is_primary boolean);
create table public.jabatan(id uuid,jabatan text,cabang_id uuid);
create table public.kepegawaian_pendidikan_formal(kepegawaian_id uuid,jenjang text,tahun_lulus int);
insert into public.jabatan values ('${job}','Guru',null);`);
  for (const n of [
    '01',
    '02',
    '03',
    '04',
    '05',
    '06',
    '08',
    '12',
    '13',
    '23',
    '24',
    '24',
    '25',
    '25',
  ]) {
    const file = readdirSync('db/hris').find((f) => f.startsWith(n + '_'));
    await db.exec(readFileSync('db/hris/' + file, 'utf8'));
  }
  await db.exec(`insert into hris.hris_access_grants(user_id,permission,cabang_id) values
('${manager}','policy.manage',null),('${reader}','policy.read',null),('${reader}','policy.manage','${job}');
set role authenticated;`);
  const read = async () =>
    (await db.query('select hris.hris_get_ssu_state() as data')).rows[0].data;
  const rpc = async (name, args) =>
    (
      await db.query('select hris.hris_save_ssu_state($1,$2,$3,$4) as data', [
        args.p_revision,
        args.p_config,
        args.p_name,
        args.p_archive,
      ])
    ).rows[0].data;
  await assert.rejects(read, { code: '42501' });
  await db.exec(`set app.actor='${manager}'`);
  const initial = await read();
  assert.equal(initial.revision, 0);
  const d = {
    ...simulationParameters('2026-12-18'),
    bounds: [200, 340, 500],
    jobs: [{ id: job, l: [1, 2, 3, 4, 5] }],
  };
  const saved = await saveSsu(rpc, initial, d, 'Asal');
  assert.deepEqual(await read(), saved);
  assert.deepEqual(hydrateSsu(d, saved.config), d);
  await assert.rejects(() => saveSsu(rpc, initial, d), /Revisi/);
  for (const patch of [
    { staff: [] },
    { evaluations: {} },
    { evaluations: { [job]: [1, 2, 3, 4, 6] } },
    { parameters: { ...saved.config.parameters, bounds: [350, 300, 500] } },
    { parameters: { ...saved.config.parameters, factors: [] } },
  ]) {
    await assert.rejects(() =>
      rpc('', {
        p_revision: 1,
        p_config: { ...serializeSsu(d), ...patch },
        p_archive: null,
        p_name: null,
      })
    );
  }
  await assert.rejects(() => saveSsu(rpc, saved, d, ' '));
  assert.deepEqual(await read(), saved);
  const next = await saveSsu(rpc, saved, { ...d, gap: 14 });
  assert.equal(next.scenarios[0].config.parameters.gap, 12);
  assert.equal(next.config.parameters.gap, 14);
  await db.exec(`set app.actor='${reader}'`);
  assert.equal((await read()).canManage, false);
  await assert.rejects(() => saveSsu(rpc, next, d), { code: '42501' });
  await assert.rejects(() => db.query('select * from hris.hris_ssu_revisions'), { code: '42501' });
  await db.exec(`set app.actor='${job}'`);
  assert.equal((await read()).config, undefined);
  await db.exec(`set app.actor='${manager}'`);
  const archived = await saveSsu(rpc, next, d, null, next.scenarios[0].id);
  assert.equal(archived.scenarios.length, 0);
  assert.deepEqual(archived.config, next.config);
  await db.exec('reset role; set role anon');
  await assert.rejects(read, { code: '42501' });
  await db.exec('reset role');
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from hris.hris_audit_events where object_table like 'hris_ssu_%'"
      )
    ).rows[0].n,
    5
  );
  const admin = '10000000-0000-4000-8000-000000000004';
  await db.exec(`insert into auth.users values ('${job}','test@example.invalid');
    insert into public.kepegawaian(id,nama_lengkap,status) values ('${job}','Uji','active');
    insert into public.users_hibro values ('${job}','${job}',true);
    insert into public.cabang values ('${job}','Cabang uji');
    insert into hris.hris_access_grants(user_id,permission) values ('${admin}','access.manage');
    set role authenticated;`);
  const actor = (id) => db.exec(`set app.actor='${id}'`);
  const add = async (permission, branch = null) =>
    (
      await db.query('select hris.hris_add_staffing_access_for_employee($1,$1,$2,$3) as data', [
        job,
        permission,
        branch,
      ])
    ).rows[0].data;
  const edit = async (id, permission, branch = null, revoke = false) =>
    (
      await db.query('select hris.hris_save_staffing_access($1,null,$2,$3,$4) as data', [
        id,
        permission,
        branch,
        revoke,
      ])
    ).rows[0].data;
  await actor(manager);
  await assert.rejects(() => add('policy.manage'), { code: '42501' });
  await actor(admin);
  await assert.rejects(() => add('policy.manage', job), { code: '22023' });
  await assert.rejects(() => add('access.manage'), { code: '22023' });
  await assert.rejects(() => add('wage.nominal.read'), { code: '22023' });
  const settings = await add('policy.manage');
  assert.equal(settings.supportsPolicy, true);
  const grant = settings.grants.find((g) => g.userId === job);
  assert.equal(grant.branchId, null);
  assert.equal(grant.permission, 'policy.manage');
  await assert.rejects(() => add('policy.manage'), { code: '22023' });
  await assert.rejects(() => edit(grant.id, 'policy.read', job), { code: '22023' });
  await actor(job);
  assert.equal((await read()).canManage, true);
  await actor(admin);
  await edit(grant.id, 'policy.read');
  await actor(job);
  assert.equal((await read()).canManage, false);
  assert.equal((await read()).canRead, true);
  await actor(admin);
  const removed = await edit(grant.id, 'policy.read', null, true);
  assert.ok(!removed.grants.some((g) => g.id === grant.id));
  assert.ok(
    (await add('manpower.read', job)).grants.some(
      (g) => g.branchId === job && g.permission === 'manpower.read'
    )
  );
  await actor(job);
  assert.equal((await read()).canRead, false);
  await db.exec('reset role');
  const migration = readFileSync('db/hris/26_wage_nominal_access.sql', 'utf8');
  await db.exec(migration);
  await db.exec(migration);
  // Dua cabang dengan dua keputusan sah, hanya dalam database uji.
  await db.exec(`
    insert into public.cabang values ('${reader}','Cabang kedua');
    insert into public.kepegawaian(id,nama_lengkap,status) values ('${reader}','Uji kedua','active');
    insert into public.kepegawaian_cabang select id,id,true from public.cabang;
    insert into hris.hris_policy_versions(policy_kind,cabang_id,version,label,status,effective_from,approved_by,approved_at)
      select 'wage_structure',id,1,'Uji','active',current_date,'${admin}',now() from public.cabang;
    insert into hris.hris_wage_calculations(pegawai_id,employee_name_snapshot,cabang_id,policy_version_id,
        recommended_salary,result_status,formula_version,input_hash)
      select cabang_id,'Uji',cabang_id,id,100,'ok','uji','uji' from hris.hris_policy_versions;
    insert into hris.hris_wage_decisions(pegawai_id,employee_name_snapshot,cabang_id,official_salary,
      calculation_id,effective_from,status,decided_by,decided_at)
      select pegawai_id,'Uji',cabang_id,recommended_salary,id,current_date,'approved','${admin}',now()
      from hris.hris_wage_calculations;
    set role authenticated;`);
  const nominal = 'wage.nominal.read';
  const visible = async () =>
    (await db.query('select hris.hris_ssu_workspace() as data')).rows[0].data.decisions
      .map((x) => x.cabang_id)
      .sort();
  assert.deepEqual(await visible(), []);
  await assert.rejects(() => add(nominal, job), { code: '42501' });
  await actor(admin);
  await assert.rejects(() => add('wage.decide'), { code: '22023' });
  await assert.rejects(() => add('wage.draft'), { code: '22023' });
  await assert.rejects(() => add(nominal, admin), { code: '22023' });
  await assert.rejects(
    () =>
      db.query("select hris.hris_save_staffing_access(null,'test@example.invalid',$1,null,false)", [
        nominal,
      ]),
    { code: '22023' }
  );
  const granted = await add(nominal, job);
  assert.equal(granted.supportsNominal, true);
  const id = granted.grants.find((g) => g.permission === nominal).id;
  await assert.rejects(() => add(nominal, job), { code: '22023' });
  await actor(job);
  assert.deepEqual(await visible(), [job]);
  await actor(admin);
  await edit(id, nominal, reader);
  await actor(job);
  assert.deepEqual(await visible(), [reader]);
  await actor(admin);
  await edit(id, nominal, null);
  await actor(job);
  assert.deepEqual(await visible(), [job, reader]);
  await actor(admin);
  await edit(id, nominal, null, true);
  await actor(job);
  assert.deepEqual(await visible(), []);
  await db.exec('reset role');
  const migration27 = readFileSync('db/hris/27_wage_draft_access.sql', 'utf8');
  await db.exec(migration27);
  await db.exec(migration27);
  const {
    rows: [previous],
  } = await db.query('select id from hris.hris_wage_decisions where cabang_id=$1', [job]);
  const {
    rows: [calculation],
  } = await db.query(
    `
    insert into hris.hris_wage_calculations(pegawai_id,employee_name_snapshot,cabang_id,policy_version_id,
      recommended_salary,result_status,formula_version,input_hash,calculated_by,effective_on)
    select cabang_id,'Uji',cabang_id,id,120,'ok','uji','uji',$1,current_date+1
    from hris.hris_policy_versions where cabang_id=$1 returning id`,
    [job]
  );
  await db.exec('set role authenticated');
  const draft = 'wage.draft';
  const submit = (reason) =>
    db.query('select hris.hris_submit_wage_decision(gen_random_uuid(),$1,125,$2,$3) as id', [
      calculation.id,
      reason,
      previous.id,
    ]);
  await assert.rejects(() => add(draft, job), { code: '42501' });
  await actor(admin);
  await assert.rejects(() => add('wage.decide'), { code: '22023' });
  await assert.rejects(() => add(draft, admin), { code: '22023' });
  await assert.rejects(
    () =>
      db.query("select hris.hris_save_staffing_access(null,'test@example.invalid',$1,null,false)", [
        draft,
      ]),
    { code: '22023' }
  );
  const draftSettings = await add(draft, job);
  assert.equal(draftSettings.supportsWageDraft, true);
  const draftId = draftSettings.grants.find((g) => g.permission === draft).id;
  await assert.rejects(() => add(draft, job), { code: '22023' });
  await actor(job);
  assert.deepEqual(await visible(), []);
  await assert.rejects(() => submit('Uji'), { code: '42501' });
  await actor(admin);
  await add(nominal, job);
  await edit(draftId, draft, reader);
  await actor(job);
  await assert.rejects(() => submit('Uji'), { code: '42501' });
  await actor(admin);
  await edit(draftId, draft, null);
  await actor(job);
  await assert.rejects(() => submit(null), { code: '23514' });
  const {
    rows: [proposal],
  } = await submit('Uji revisi');
  await assert.rejects(
    () => db.query('select hris.hris_approve_wage_decision($1)', [proposal.id]),
    { code: '42501' }
  );
  await actor(admin);
  await edit(draftId, draft, null, true);
  await actor(job);
  await assert.rejects(() => submit('Uji'), { code: '42501' });
  assert.deepEqual(await visible(), [job]);
  await db.exec('reset role');
  const decisions = await db.query(
    'select status,official_salary::int as amount from hris.hris_wage_decisions where cabang_id=$1 order by effective_from',
    [job]
  );
  assert.deepEqual(decisions.rows, [
    { status: 'approved', amount: 100 },
    { status: 'proposed', amount: 125 },
  ]);
  const migration28 = readFileSync('db/hris/28_ssu_salary_drafts.sql', 'utf8');
  await db.exec(migration28);
  await db.exec(migration28);
  await db.exec(`
    insert into hris.hris_access_grants(user_id,permission) values ('${admin}','wage.decide'),('${admin}','wage.nominal.read');
    set role authenticated;`);
  const salary = async (
    action = 'load',
    revision = null,
    amount = 135,
    reason = 'Uji',
    expected = null,
    branch = job
  ) =>
    (
      await db.query('select hris.hris_ssu_salary($1,$2,$3,$4,current_date+2,$5,$6,$7) as data', [
        job,
        branch,
        action,
        revision,
        amount,
        reason,
        expected,
      ])
    ).rows[0].data;
  await assert.rejects(() => salary(), { code: '42501' });
  await actor(admin);
  await add(draft, job);
  await actor(job);
  assert.equal((await salary()).pending.amount, 125);
  await assert.rejects(() => salary('save', 0), /menunggu/);
  await actor(admin);
  await db.query("select hris.hris_reject_wage_decision($1,'Uji')", [proposal.id]);
  await actor(job);
  await assert.rejects(() => salary('load', null, 135, null, null, reader), { code: '42501' });
  await assert.rejects(() => salary('save', 0, 0), /Nominal/);
  await salary('save', 0);
  assert.equal((await salary()).draft.amount, 135);
  await assert.rejects(() => salary('save', 0, 136), /berubah/);
  await salary('save', 1, 140);
  await assert.rejects(() => salary('preview', 2), /jabatan atau tanggal/);
  assert.equal((await salary()).draft.amount, 140);
  await db.exec(`reset role;
    update public.kepegawaian set jabatan_id='${job}',tanggal_awal_masuk=current_date-100 where id='${job}';
    insert into public.kepegawaian_pendidikan_formal values ('${job}','S1',2024);
    update hris.hris_policy_versions set parameters='{"education_rates":{"S1":0},"tenure_rate":0}' where cabang_id='${job}';
    insert into hris.hris_job_evaluations(cabang_id,jabatan_id,jabatan_name_snapshot,factor_1,factor_2,factor_3,factor_4,factor_5,policy_version_id,score,grade)
      select cabang_id,'${job}','Guru',1,1,1,1,1,id,100,'I' from hris.hris_policy_versions where cabang_id='${job}';
    insert into hris.hris_grade_ranges(policy_version_id,grade,min_salary,midpoint_salary,max_salary)
      select id,'I',120,150,180 from hris.hris_policy_versions where cabang_id='${job}';
    set role authenticated;`);
  assert.equal((await salary('preview', 2)).recommended, 120);
  await assert.rejects(() => salary('submit', 2, 140, 'Uji', 121), /berubah/);
  await assert.rejects(() => salary('submit', 2, 140, null, 120), { code: '23514' });
  assert.equal((await salary('submit', 2, 140, 'Uji', 120)).submitted, true);
  const submitted = await salary();
  assert.equal(submitted.pending.amount, 140);
  assert.equal(submitted.history[0].amount, 100);
  assert.equal(submitted.draft, null);
  await assert.rejects(() => salary('submit', 2, 140, 'Uji', 120), /menunggu/);
  await assert.rejects(() => db.query('select * from hris.hris_ssu_salary_drafts'), {
    code: '42501',
  });
  await db.exec('reset role');
  const migration29 = readFileSync('db/hris/29_ssu_wage_decisions.sql', 'utf8');
  await db.exec(migration29);
  await db.exec(migration29);
  const latest = (await db.query('select decision_id from hris.hris_ssu_salary_drafts')).rows[0];
  await db.exec(`insert into auth.users values ('${reader}','director@example.invalid');
    insert into public.users_hibro values ('${reader}','${reader}',true);`);
  const queue = async () =>
    (await db.query('select hris.hris_ssu_review_queue() as data')).rows[0].data;
  const giveDirector = async (permission, branch = null) =>
    (
      await db.query('select hris.hris_add_staffing_access_for_employee($1,$1,$2,$3) as data', [
        reader,
        permission,
        branch,
      ])
    ).rows[0].data;
  await db.exec('set role authenticated');
  await actor(job);
  await assert.rejects(queue, { code: '42501' });
  await assert.rejects(() => giveDirector('wage.decide'), { code: '42501' });
  await actor(admin);
  await assert.rejects(() => giveDirector('wage.decide', job), { code: '22023' });
  await assert.rejects(
    () =>
      db.query(
        "select hris.hris_save_staffing_access(null,'director@example.invalid','wage.decide',null,false)"
      ),
    { code: '22023' }
  );
  const decisionSettings = await giveDirector('wage.decide');
  assert.equal(decisionSettings.supportsWageDecide, true);
  const directorGrant = decisionSettings.grants.find(
    (g) => g.userId === reader && g.permission === 'wage.decide'
  );
  assert.equal(directorGrant.branchId, null);
  await assert.rejects(() => edit(directorGrant.id, 'wage.decide', job), { code: '22023' });
  await actor(reader);
  assert.deepEqual((await queue()).branches, []);
  await actor(admin);
  await giveDirector(nominal, reader);
  await actor(reader);
  assert.deepEqual((await queue()).proposals, []);
  await assert.rejects(
    () => db.query('select hris.hris_approve_wage_decision($1)', [latest.decision_id]),
    { code: '42501' }
  );
  await assert.rejects(
    () => db.query("select hris.hris_reject_wage_decision($1,'Uji')", [latest.decision_id]),
    { code: '42501' }
  );
  await actor(admin);
  await giveDirector(nominal, job);
  await actor(reader);
  const incoming = await queue();
  assert.equal(incoming.proposals.length, 1);
  assert.equal(incoming.proposals[0].previous, 100);
  assert.equal(incoming.proposals[0].amount, 140);
  assert.equal(incoming.proposals[0].recommended, 120);
  assert.equal(incoming.proposals[0].id, latest.decision_id);
  await assert.rejects(
    () => db.query("select hris.hris_reject_wage_decision($1,'  ')", [latest.decision_id]),
    { code: '23514' }
  );
  await db.query("select hris.hris_reject_wage_decision($1,'Periksa kembali')", [
    latest.decision_id,
  ]);
  await actor(job);
  const returned = await salary();
  assert.equal(returned.rejection, 'Periksa kembali');
  assert.equal(returned.draft.amount, 140);
  await salary('submit', returned.revision, 130, 'Koreksi', 120);
  await db.exec('reset role');
  const corrected = (await db.query('select decision_id from hris.hris_ssu_salary_drafts')).rows[0];
  await db.exec('set role authenticated');
  await actor(reader);
  assert.equal((await queue()).proposals[0].amount, 130);
  await db.query('select hris.hris_approve_wage_decision($1)', [corrected.decision_id]);
  assert.deepEqual((await queue()).proposals, []);
  await actor(admin);
  await edit(directorGrant.id, 'wage.decide', null, true);
  await actor(reader);
  await assert.rejects(queue, { code: '42501' });
  await assert.rejects(
    () => db.query('select hris.hris_approve_wage_decision($1)', [corrected.decision_id]),
    { code: '42501' }
  );
  await actor(job);
  const approved = await salary();
  assert.equal(approved.pending, null);
  assert.deepEqual(
    approved.history.map((x) => x.amount),
    [130, 100]
  );
  assert.ok(approved.history[1].to < approved.history[0].from);
  const history = async (branch, employee) =>
    (await db.query('select * from hris.hris_get_wage_history($1,$2)', [branch, employee])).rows;
  await actor(reader);
  assert.deepEqual(
    (await history(job, job)).map((row) => Number(row.official_salary)),
    [130, 100]
  );
  assert.deepEqual(await history(job, reader), []);
  await actor(job);
  await assert.rejects(() => history(reader, reader), { code: '42501' });
  await actor(manager);
  await assert.rejects(() => history(job, job), { code: '42501' });
  await db.exec('reset role');
  const migration30 = readFileSync('db/hris/30_ssu_employee_regions.sql', 'utf8');
  await db.exec(migration30);
  await db.exec(migration30);
  await db.exec('set role authenticated');
  const region = async (revision, name) =>
    (await db.query('select hris.hris_save_ssu_region($1,$2,$3) as value', [job, revision, name]))
      .rows[0].value;
  const mapped = async () =>
    (await db.query('select hris.hris_ssu_workspace() as data')).rows[0].data.employees.find(
      (e) => e.id === job
    );
  await assert.rejects(() => region(0, 'Kab. Bekasi'), { code: '42501' });
  await actor(reader);
  await assert.rejects(() => region(0, 'Kab. Bekasi'), { code: '42501' });
  await actor(job);
  assert.equal((await mapped()).region, null);
  await assert.rejects(() => region(0, 'Bekasi'), /tidak valid/);
  assert.equal((await region(0, 'Kota Bekasi')).revision, 1);
  assert.equal((await mapped()).region, 'Kota Bekasi');
  await assert.rejects(() => region(0, 'Kab. Bekasi'), /berubah/);
  await region(1, null);
  assert.equal((await mapped()).region, null);
  await db.exec(
    `reset role; insert into public.kepegawaian_cabang values ('${reader}','${job}',false); set role authenticated;`
  );
  assert.equal((await mapped()).can_map_region, false);
  await assert.rejects(() => region(2, 'Kab. Bekasi'), { code: '42501' });
  await actor(manager);
  const beforeShare = await read();
  const withShare = await saveSsu(rpc, beforeShare, { ...d, minBaseShare: 71.5 });
  assert.equal(withShare.config.parameters.minBaseShare, 71.5);
  await assert.rejects(() =>
    rpc('', {
      p_revision: withShare.revision,
      p_config: {
        ...withShare.config,
        parameters: { ...withShare.config.parameters, minBaseShare: 101 },
      },
      p_name: null,
      p_archive: null,
    })
  );
  await db.exec('reset role');
  const migration31 = readFileSync('db/hris/31_staffing_access_bulk.sql', 'utf8');
  await db.exec(migration31);
  await db.exec(migration31);
  await db.exec('set role authenticated;');
  const bulk = (changes) =>
    db.query('select hris.hris_save_staffing_access_bulk($1::jsonb) as data', [
      JSON.stringify(changes),
    ]);
  const accessSettings = async () =>
    (await db.query('select hris.hris_staffing_access_settings() as data')).rows[0].data;
  await actor(job);
  await assert.rejects(() => bulk([]), { code: '42501' });
  await actor(admin);
  await assert.rejects(() => bulk([]), { code: '22023' });
  await assert.rejects(() => bulk({ action: 'grant' }), { code: '22023' });
  await assert.rejects(
    () =>
      bulk([
        {
          action: 'grant',
          employeeId: reader,
          userId: reader,
          permission: 'access.manage',
          branchId: null,
        },
      ]),
    { code: '22023' }
  );
  await assert.rejects(
    () =>
      bulk([
        {
          action: 'grant',
          employeeId: reader,
          userId: job,
          permission: 'manpower.read',
          branchId: job,
        },
      ]),
    { code: '22023' }
  );
  const bulkGranted = (
    await bulk([
      {
        action: 'grant',
        employeeId: reader,
        userId: reader,
        permission: 'manpower.read',
        branchId: job,
      },
      {
        action: 'grant',
        employeeId: reader,
        userId: reader,
        permission: 'manpower.manage',
        branchId: job,
      },
      {
        action: 'grant',
        employeeId: reader,
        userId: reader,
        permission: 'wage.decide',
        branchId: null,
      },
    ])
  ).rows[0].data;
  assert.deepEqual(
    bulkGranted.grants
      .filter(
        (g) =>
          g.userId === reader &&
          ['manpower.read', 'manpower.manage', 'wage.decide'].includes(g.permission)
      )
      .map((g) => [g.permission, g.branchId])
      .sort(),
    [
      ['manpower.manage', job],
      ['manpower.read', job],
      ['wage.decide', null],
    ]
  );
  await assert.rejects(
    () =>
      bulk([
        {
          action: 'grant',
          employeeId: reader,
          userId: reader,
          permission: 'manpower.approve',
          branchId: job,
        },
        {
          action: 'grant',
          employeeId: reader,
          userId: reader,
          permission: 'manpower.manage',
          branchId: job,
        },
      ]),
    { code: '22023' }
  );
  assert.ok(
    !(await accessSettings()).grants.some(
      (g) => g.userId === reader && g.permission === 'manpower.approve'
    )
  );
  const bulkRead = bulkGranted.grants.find(
    (g) => g.userId === reader && g.permission === 'manpower.read' && g.branchId === job
  );
  const bulkRevoked = (await bulk([{ action: 'revoke', id: bulkRead.id }])).rows[0].data;
  assert.ok(!bulkRevoked.grants.some((g) => g.id === bulkRead.id));
  await assert.rejects(() => bulk([{ action: 'revoke', id: bulkRead.id }]), { code: '22023' });
  await db.exec('reset role; set role anon;');
  await assert.rejects(() => bulk([]), { code: '42501' });
  await db.exec('reset role; set role authenticated;');
  console.log('SSU 24–31 + riwayat gaji OK');
} catch (error) {
  console.error(error.message, error.detail, error.where, error.stack?.slice(0, 300));
  process.exitCode = 1;
} finally {
  await db.close();
}
