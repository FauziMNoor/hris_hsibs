// Jalankan terpisah dengan node tests/hris/ssu-db.mjs dan @electric-sql/pglite.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { testPayrollComponents } from './payroll-components-db.mjs';
import { testFixedAllowances } from './fixed-allowances-db.mjs';
import { testVariableAllowances } from './variable-allowances-db.mjs';
import { testHonoraria } from './honoraria-db.mjs';
import { testOvertime } from './overtime-db.mjs';
import { testThr } from './thr-db.mjs';
import { testPayrollException } from './payroll-exception-db.mjs';
import { testBonuses } from './bonuses-db.mjs';
import { testAdjustments } from './adjustments-db.mjs';
import { testBpjs } from './bpjs-db.mjs';
import { testTax } from './tax-db.mjs';
import { testThp } from './thp-db.mjs';
import { testStaffingBudget } from './staffing-budget-db.mjs';
import { testCalendar } from './staffing-calendar-db.mjs';
import { testContracts } from './staffing-contracts-db.mjs';
import { testPeriods } from './periods-db.mjs';
import { testBenefits } from './benefits-db.mjs';
import { testRefunds } from './refunds-db.mjs';
import { testDeductions } from './deductions-db.mjs';
import { simulationParameters } from './ssu-fixture.js';
import { applyBackup } from '../../src/lib/hris/ssu-source.js';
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
  await db.exec(readFileSync('db/hris/30_ssu_employee_regions.sql', 'utf8'));
  const installer = readFileSync('db/hris/manual/isi_awal_ssu_2026.sql', 'utf8');
  await db.exec(installer);
  await db.exec(installer);
  const template = async () =>
    (await db.query('select hris.hris_ssu_initial_parameters_2026() as p')).rows[0].p;
  await db.exec('set role anon');
  await assert.rejects(template, { code: '42501' });
  await db.exec(`reset role; insert into hris.hris_access_grants(user_id,permission,cabang_id) values
('${manager}','policy.manage',null),('${reader}','policy.read',null),('${reader}','policy.manage','${job}');
set role authenticated;`);
  const read = async () =>
    (await db.query('select hris.hris_get_ssu_state() as data')).rows[0].data;
  const rpc = async (name, args) =>
    name === 'hris_save_ssu_parameters'
      ? (
          await db.query('select hris.hris_save_ssu_parameters($1,$2,$3) as data', [
            args.p_revision,
            args.p_config,
            JSON.stringify(args.p_minimums),
          ])
        ).rows[0].data
      : (
          await db.query('select hris.hris_save_ssu_state($1,$2,$3,$4) as data', [
            args.p_revision,
            args.p_config,
            args.p_name,
            args.p_archive,
          ])
        ).rows[0].data;
  await assert.rejects(read, { code: '42501' });
  await assert.rejects(template, { code: '42501' });
  await db.exec(`set app.actor='${reader}'`);
  await assert.rejects(template, { code: '42501' });
  await db.exec(`set app.actor='${manager}'`);
  const initial = await read();
  assert.equal(initial.revision, 0);
  const parameters = await template();
  const initialDraft = applyBackup({ jobs: [{ id: job }], staff: [] }, { version: 2, parameters });
  assert.deepEqual(initialDraft, {
    ...simulationParameters('2026-12-18'),
    minBaseShare: 75,
    jobs: [{ id: job, l: Array(5).fill(null) }],
  });
  assert.deepEqual(await read(), initial);
  await db.exec('begin');
  const firstConfig = await saveSsu(rpc, initial, initialDraft);
  assert.deepEqual(firstConfig.config.parameters, parameters);
  assert.deepEqual(await read(), firstConfig);
  await db.exec('rollback');
  const d = {
    ...simulationParameters('2026-12-18'),
    bounds: [200, 340, 500],
    jobs: [{ id: job, l: [1, 2, 3, 4, 5] }],
  };
  const saved = await saveSsu(rpc, initial, d, 'Asal');
  await assert.rejects(template, /sudah tersimpan/);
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
  await db.exec('reset role');
  const migration32 = readFileSync('db/hris/32_ssu_policy_approval.sql', 'utf8');
  await db.exec(migration32);
  await db.exec(migration32);
  const board = async () => (await db.query('select hris.hris_ssu_policy_board() b')).rows[0].b;
  const action = async (kind, id, reason = null, active = null) =>
    (
      await db.query('select hris.hris_ssu_policy_action($1,$2,$3,$4) b', [
        kind,
        id,
        reason,
        active,
      ])
    ).rows[0].b;
  await db.exec('set role anon');
  await assert.rejects(board, { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor(admin);
  assert.equal((await accessSettings()).supportsPolicyDecide, true);
  const permission = {
    action: 'grant',
    employeeId: reader,
    userId: reader,
    permission: 'policy.decide',
    branchId: null,
  };
  await assert.rejects(() => bulk([{ ...permission, branchId: job }]), { code: '22023' });
  await actor(manager);
  assert.equal((await read()).activePolicy, null);
  await assert.rejects(() => db.query('select * from hris.hris_ssu_policy_requests'), {
    code: '42501',
  });
  const incomplete = await saveSsu(rpc, await read(), initialDraft, 'Belum lengkap');
  await assert.rejects(() => action('submit', incomplete.scenarios[0].id), /Lengkapi/);
  const model = { ...initialDraft, jobs: [{ id: job, l: [5, 5, 5, 5, 5] }] };
  const scenario = (await saveSsu(rpc, await read(), model, 'Model A')).scenarios[0].id;
  const pendingPolicy = (await action('submit', scenario)).requests[0];
  await assert.rejects(() => action('submit', scenario), /sudah diajukan/);
  const locked = await read();
  await assert.rejects(() => saveSsu(rpc, locked, model, null, scenario), /diarsipkan/);
  await actor(reader);
  await assert.rejects(() => action('approve', pendingPolicy.id), { code: '42501' });
  await actor(admin);
  await bulk([permission]);
  await db.exec(
    `reset role;insert into hris.hris_access_grants(user_id,permission) values ('${manager}','policy.decide');set role authenticated`
  );
  await actor(manager);
  await assert.rejects(() => action('approve', pendingPolicy.id), { code: '42501' });
  await assert.rejects(() => action('return', pendingPolicy.id, 'Uji'), { code: '42501' });
  await actor(reader);
  await assert.rejects(() => action('return', pendingPolicy.id, ' '), /alasan/);
  assert.equal((await action('return', pendingPolicy.id, 'Revisi')).requests[0].reason, 'Revisi');
  await assert.rejects(() => action('approve', pendingPolicy.id), /diproses/);
  await actor(manager);
  const pending2 = (await action('submit', scenario)).requests[0];
  const other = (await saveSsu(rpc, await read(), { ...model, gap: 14 }, 'Model B')).scenarios[0]
    .id;
  await actor(reader);
  const oldHistory = await history(job, job);
  const activePolicy = (await action('approve', pending2.id)).requests[0];
  assert.equal(activePolicy.status, 'active');
  assert.deepEqual(await history(job, job), oldHistory);
  await actor(manager);
  assert.equal((await read()).activePolicy.config.parameters.gap, 12);
  assert.equal((await read()).config.parameters.gap, 14);
  const pending3 = (await action('submit', other)).requests[0];
  await actor(job);
  await assert.rejects(() => salary('preview', null), /berubah/);
  const rev = (await salary()).revision;
  await assert.rejects(() => salary('preview', rev), /wilayah/);
  await db.exec(
    `reset role; update hris.hris_ssu_employee_regions set region='Kab. Bekasi' where pegawai_id='${job}';set role authenticated`
  );
  const quote = await salary('preview', rev);
  assert.equal(quote.grade, 'G8');
  const { bands, scale } = await import('../../src/lib/hris/calc/ssu.js');
  assert.equal(quote.recommended, scale(model, bands(model, 2)[7], 0, 2).target);
  const propose = async () => {
    const revision = (await salary()).revision;
    const estimate = (
      await db.query("select hris.hris_ssu_salary($1,$1,'preview',$2,current_date+5) v", [
        job,
        revision,
      ])
    ).rows[0].v;
    await db.query("select hris.hris_ssu_salary($1,$1,'submit',$2,current_date+5,$3,null,$3)", [
      job,
      revision,
      estimate.recommended,
    ]);
    return estimate.recommended;
  };
  await propose();
  await actor(reader);
  const firstId = (await queue()).proposals[0].id;
  assert.equal((await queue()).proposals[0].policyStale, false);
  await assert.rejects(() => action('approve', pending3.id), /aktif berubah/);
  await action('approve', pending3.id, null, activePolicy.policyId);
  assert.equal((await queue()).proposals[0].policyStale, true);
  assert.deepEqual((await board()).requests.map((x) => x.status).sort(), [
    'active',
    'returned',
    'superseded',
  ]);
  assert.deepEqual(await history(job, job), oldHistory);
  await assert.rejects(
    () => db.query('select hris.hris_approve_wage_decision($1)', [firstId]),
    /input berubah/
  );
  await db.query("select hris.hris_reject_wage_decision($1,'Kebijakan berubah')", [firstId]);
  await actor(job);
  const newAmount = await propose();
  assert.notEqual(newAmount, quote.recommended);
  await actor(reader);
  const nextId = (await queue()).proposals[0].id;
  await db.query('select hris.hris_approve_wage_decision($1)', [nextId]);
  assert.equal(Number((await history(job, job))[0].official_salary), newAmount);
  await db.exec('reset role');
  await db.exec(migration32);
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from hris.hris_ssu_policy_requests where status='approved'"
      )
    ).rows[0].n,
    2
  );
  const migration33 = readFileSync('db/hris/33_ssu_job_rubric.sql', 'utf8');
  const rubric = async () => (await db.query('select hris.hris_ssu_job_rubric() r')).rows[0].r;
  const startRubric = async (r, f) =>
    (await db.query('select hris.hris_start_ssu_job_rubric($1,$2) s', [r, JSON.stringify(f)]))
      .rows[0].s;
  await db.exec('set role authenticated');
  await actor(manager);
  const before33 = await read();
  await db.exec('reset role');
  await db.exec(migration33);
  await db.exec(migration33);
  await db.exec('set role anon');
  await assert.rejects(rubric, { code: '42501' });
  await db.exec('reset role; set role authenticated');
  assert.deepEqual(await read(), before33);
  const factors = await rubric();
  assert.equal(factors.length, 8);
  assert.equal(
    factors.reduce((t, f) => t + f.w, 0),
    100
  );
  assert.ok(factors.every((f) => f.r.length === 5 && new Set(f.r).size === 5));
  await actor(reader);
  await assert.rejects(() => startRubric(before33.revision, factors), { code: '42501' });
  await actor(manager);
  const prior = await saveSsu(rpc, before33, model);
  await assert.rejects(() => startRubric(before33.revision, factors), /Revisi/);
  await assert.rejects(() => startRubric(prior.revision, []), /Rubrik berubah/);
  const fresh = await startRubric(prior.revision, factors);
  assert.deepEqual(fresh.activePolicy, prior.activePolicy);
  assert.deepEqual(fresh.scenarios.find((s) => s.revision === prior.revision).config, prior.config);
  assert.deepEqual(fresh.config.parameters, { ...prior.config.parameters, factors });
  assert.deepEqual(fresh.config.evaluations[job], Array(8).fill(null));
  const updatedModel = hydrateSsu(model, fresh.config);
  updatedModel.jobs[0].l = Array(8).fill(3);
  const rated = await saveSsu(rpc, fresh, updatedModel, 'Evaluasi HSIBS');
  await assert.rejects(() => startRubric(rated.revision, factors), /sudah digunakan/);
  assert.deepEqual(await read(), rated);
  const review = (await action('submit', rated.scenarios[0].id)).requests[0];
  await actor(reader);
  const confirmed = await action('approve', review.id, null, rated.activePolicy.id);
  assert.equal(confirmed.requests[0].config.parameters.factors.length, 8);
  await actor(job);
  assert.equal((await salary('preview', (await salary()).revision)).grade, 'G4');
  await db.exec('reset role');
  const migration34 = readFileSync('db/hris/34_ssu_readiness.sql', 'utf8');
  await db.exec(migration34);
  await db.exec(migration34);
  const audit = async () => (await db.query('select hris.hris_ssu_readiness() v')).rows[0].v;
  await db.exec('set role anon');
  await assert.rejects(audit, { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor('');
  await assert.rejects(audit, { code: '42501' });
  await actor(reader);
  const limitedAudit = await audit();
  assert.equal(limitedAudit.controls, null);
  assert.equal(limitedAudit.duplicates, null);
  await actor(admin);
  await db.exec(
    `reset role;insert into public.kepegawaian(id,status) values(gen_random_uuid(),'active');set role authenticated`
  );
  const fullAudit = await audit();
  assert.ok(fullAudit.unlinked >= 1);
  assert.equal(fullAudit.duplicates, 0);
  assert.equal(fullAudit.controls.separatePolicy, true);
  const { readiness } = await import('../../src/lib/hris/ssu-readiness.js');
  assert.equal(readiness(fullAudit).outcome, 'Belum siap');
  const system = async () => (await db.query('select hris.hris_ssu_system_checks() v')).rows[0].v;
  assert.deepEqual(await system(), { api: true, rls: true, audit: true, guard: true });
  await db.exec('reset role;set role anon');
  await assert.rejects(system, { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor('');
  await assert.rejects(system, { code: '42501' });
  await actor(admin);
  await db.exec(`begin;reset role;
    alter table hris.hris_wage_decisions disable trigger hris_guard_ssu_wage_decision;
    alter table hris.hris_ssu_scenarios disable row level security;
    alter table hris.hris_access_grants disable trigger hris_trg_audit;
    grant execute on function hris.hris_ssu_review_queue() to anon;
    set role authenticated`);
  assert.deepEqual(await system(), { api: false, rls: false, audit: false, guard: false });
  await db.exec(`rollback;reset role;
    insert into hris.hris_access_grants(user_id,permission) values
      ('${admin}','wage.draft'),('${job}','wage.decide') on conflict do nothing;
    set role authenticated`);
  const rev34 = (await salary()).revision;
  const amount34 = (
    await db.query("select hris.hris_ssu_salary($1,$1,'preview',$2,current_date+10) v", [
      job,
      rev34,
    ])
  ).rows[0].v.recommended;
  await assert.rejects(
    () =>
      db.query("select hris.hris_ssu_salary($1,$1,'submit',$2,current_date+10,$3,$4,$5)", [
        job,
        rev34,
        amount34 + 1,
        '\t\n',
        amount34,
      ]),
    /alasan selisih/i
  );
  await db.query("select hris.hris_ssu_salary($1,$1,'submit',$2,current_date+10,$3,null,$3)", [
    job,
    rev34,
    amount34,
  ]);
  const pending34 = (await queue()).proposals[0];
  assert.equal(pending34.decisionConflict, true);
  const approve34 = () => db.query('select hris.hris_approve_wage_decision($1)', [pending34.id]);
  const before34 = await history(job, job);
  await assert.rejects(approve34, { code: '42501' });
  await assert.rejects(
    () => db.query("select hris.hris_reject_wage_decision($1,'Revisi')", [pending34.id]),
    { code: '42501' }
  );
  assert.deepEqual(await history(job, job), before34);
  await actor(job);
  assert.equal((await queue()).proposals[0].decisionConflict, true);
  await assert.rejects(approve34, { code: '42501' });
  await actor(reader);
  assert.equal((await queue()).proposals[0].decisionConflict, false);
  await assert.rejects(
    () => db.query('select hris.hris_reject_wage_decision($1,$2)', [pending34.id, '\n\t']),
    /alasan/i
  );
  await approve34();
  assert.equal(Number((await history(job, job))[0].official_salary), amount34);
  const migration35 = readFileSync('db/hris/35_ssu_access.sql', 'utf8');
  await db.exec(`reset role;
    grant all on hris.hris_policy_versions, hris.hris_wage_decisions, hris.hris_wage_calculations,
      hris.hris_access_grants, hris.hris_audit_events to anon,authenticated;
    grant execute on function hris.hris_approve_wage_decision(uuid),
      hris.hris_reject_wage_decision(uuid,text), hris.hris_get_wage_history(uuid,uuid) to anon;
    set role authenticated`);
  assert.deepEqual(await system(), { api: false, rls: false, audit: true, guard: true });
  await db.exec('reset role');
  await db.exec(migration35);
  await db.exec(migration35);
  await db.exec('set role authenticated');
  assert.deepEqual(await system(), { api: true, rls: true, audit: true, guard: true });
  assert.equal(Number((await history(job, job))[0].official_salary), amount34);
  await assert.rejects(() => db.query('select * from hris.hris_wage_decisions'), { code: '42501' });
  await db.exec('reset role;set role anon');
  await assert.rejects(() => history(job, job), { code: '42501' });
  const migration36 = readFileSync('db/hris/36_ssu_governance.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration36);
  await db.exec(migration36);
  const call36 = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  const notice = () => call36('hris_ssu_notice($1,$1)', [job]);
  await db.exec('set role anon');
  await assert.rejects(notice, { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor(manager);
  assert.deepEqual(await system(), { api: true, rls: true, audit: true, guard: true });
  await assert.rejects(notice, { code: '42501' });
  const latest36 = await read();
  const copy36 = await saveSsu(rpc, latest36, updatedModel, 'Konsultasi');
  const sc36 = copy36.scenarios.find((s) => s.name === 'Konsultasi').id;
  const notes = {
    date: '2026-01-01',
    representative: 'Perwakilan',
    suggestions: 'Masukan',
    response: 'Tindak lanjut',
    reference: 'Berita acara',
  };
  const submit36 = (doc) =>
    call36("hris_ssu_policy_action_checked('submit',$1,null,null,$2,current_date+60)", [sc36, doc]);
  await assert.rejects(() => action('submit', sc36), /konsultasi/);
  await assert.rejects(() => submit36({ ...notes, response: ' ' }), /konsultasi/);
  const req36 = (await submit36(notes)).requests.find((x) => x.scenario === sc36);
  assert.deepEqual(req36.consultation, notes);
  await actor(reader);
  const active36 = (
    await action('approve', req36.id, null, latest36.activePolicy.id)
  ).requests.find((x) => x.status === 'active');
  assert.ok(active36.reviewOn);
  const review36 = () =>
    call36("hris_ssu_record_review($1,0,current_date+90,'Tinjauan')", [active36.id]);
  await assert.rejects(review36, { code: '42501' });
  const floor36 = (rev) =>
    call36(
      "hris_ssu_minimums_for_year(extract(year from current_date+15)::int,'Kab. Bekasi',4000000,'Uji', $1)",
      [rev]
    );
  await assert.rejects(() => floor36(0), { code: '42501' });
  await actor(manager);
  await review36();
  await assert.rejects(review36, /berubah/);
  await actor(admin);
  const checked36 = async (op, amt = null, fixed = null, preview = null) =>
    call36("hris_ssu_salary_checked($1,$1,$2,$3,current_date+15,$4,'Uji',$5,$6,'Bukti',$7)", [
      job,
      op,
      rev34 + 1,
      amt,
      preview?.recommended ?? null,
      fixed,
      preview?.components.floorId ?? null,
    ]);
  await assert.rejects(() => checked36('preview'), /Minimum resmi/);
  await actor(manager);
  await floor36(0);
  await assert.rejects(() => floor36(0), /berubah/);
  await actor(admin);
  assert.equal((await notice()).version, active36.version);
  const quote36 = await checked36('preview');
  const send36 = (amount, fixed) => checked36('submit', amount, fixed, quote36);
  await assert.rejects(() => send36(4000000, null), /tunjangan tetap/);
  await assert.rejects(() => send36(3999999, 0), /di bawah/);
  await assert.rejects(() => send36(2999999, 1000001), /75 persen/);
  await send36(3000000, 1000000);
  await actor(reader);
  const prop36 = (await queue()).proposals[0];
  assert.equal(prop36.components.fixed, 1000000);
  await actor(manager);
  await floor36(1);
  await actor(reader);
  await assert.rejects(() => call36('hris_approve_wage_decision($1)', [prop36.id]), /berubah/);
  await call36("hris_reject_wage_decision($1,'Acuan berubah')", [prop36.id]);
  await actor(admin);
  const fresh36 = await call36("hris_ssu_salary_checked($1,$1,'preview',$2,current_date+15)", [
    job,
    rev34 + 2,
  ]);
  await call36(
    "hris_ssu_salary_checked($1,$1,'submit',$2,current_date+15,4000000,'Uji',$3,0,'Tanpa tunjangan tetap',$4)",
    [job, rev34 + 2, fresh36.recommended, fresh36.components.floorId]
  );
  await actor(reader);
  await call36('hris_approve_wage_decision($1)', [(await queue()).proposals[0].id]);
  assert.equal(Number((await history(job, job))[0].official_salary), 4000000);
  const migration37 = readFileSync('db/hris/37_ssu_parameter_minimums.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration37);
  await db.exec(migration37);
  await db.exec('set role authenticated');
  await actor(manager);
  const before37 = await read();
  const draft37 = hydrateSsu(updatedModel, before37.config);
  draft37.date = '2031-01-01';
  draft37.umk = [3000001, 3100000, 3200000, 3300000];
  const first = { region: 'Kab. Purworejo', amount: 3000000.5, revision: 0, source: 'SK uji' };
  const second = { region: 'Kab. Sukabumi', amount: 3100000, revision: 0, source: 'SK uji' };
  const save37 = (items) => saveSsu(rpc, before37, draft37, null, null, items);
  const list37 = () => call36('hris_ssu_minimums_for_year(2031)');
  await actor(reader);
  await assert.rejects(() => save37([first]), { code: '42501' });
  await actor(manager);
  await assert.rejects(() => save37([first, { ...second, revision: 1 }]), /berubah/);
  await assert.rejects(() => save37([{ ...first, amount: 3100000 }]), /tidak cocok/);
  await assert.rejects(() => save37([first, first]), /duplikasi/);
  assert.deepEqual(await list37(), []);
  assert.equal((await read()).revision, before37.revision);
  const saved37 = await save37([first, second]);
  const official37 = await list37();
  assert.equal(official37.length, 2);
  assert.equal(official37.find((x) => x.region === first.region).amount, first.amount);
  assert.deepEqual(saved37.activePolicy, before37.activePolicy);
  await saveSsu(
    rpc,
    saved37,
    { ...draft37, umk: [3300000, 3300000, 3300000, 3300000] },
    'Eksperimen'
  );
  assert.deepEqual(await list37(), official37);
  // Pengajuan yang sudah menunggu sebelum migrasi tetap bisa ditinjau.
  const sc38 = (await read()).scenarios.find((x) => x.name === 'Eksperimen').id;
  const submit38 = () =>
    call36("hris_ssu_policy_action_checked('submit',$1,null,null,$2,current_date+60)", [
      sc38,
      notes,
    ]);
  const req38 = (await submit38()).requests.find((x) => x.scenario === sc38);
  const migration38 = readFileSync('db/hris/38_ssu_director_exception.sql', 'utf8');
  const ops38 = readFileSync('db/hris/ops/ssu_director_exception.sql', 'utf8');
  const setDirector = (id, op = 'aktifkan') =>
    db.exec(
      ops38
        .replace('uuid := null', "uuid := '" + id + "'")
        .replace('tindakan text := null', "tindakan text := '" + op + "'")
        .replace('dasar text := null', "dasar text := 'Uji penunjukan'")
    );
  await db.exec(`reset role;
    insert into auth.users values ('${manager}','manager@example.invalid');
    insert into public.kepegawaian(id,nama_lengkap,status) values ('${manager}','Direktur uji','active');
    insert into public.users_hibro values ('${manager}','${manager}',true);`);
  await db.exec(migration38);
  await db.exec(migration38);
  await assert.rejects(() => db.exec(ops38), /Isi UID/);
  await assert.rejects(() => setDirector(reader), /policy.manage/);
  const self38 = (reason = 'Keputusan Direktur', initial = active36.policyId) =>
    action('approve_self', req38.id, reason, initial);
  const exception38 = (uid, revoke = null, changes = [], employee = uid) =>
    call36('hris_save_ssu_director_access($1,$2,$3,$4)', [
      uid,
      employee,
      revoke,
      JSON.stringify(changes),
    ]);
  const special38 = (data) => data.grants.find((g) => g.permission === 'policy.self_approve');
  await db.exec('set role anon');
  await assert.rejects(() => exception38(manager), { code: '42501' });
  await assert.rejects(board, { code: '42501' });
  await assert.rejects(() => self38(), { code: '42501' });
  await db.exec('reset role;set role authenticated');
  await actor(admin);
  await assert.rejects(() => bulk([{ ...permission, permission: 'policy.self_approve' }]), {
    code: '22023',
  });
  await assert.rejects(() => setDirector(manager), { code: '42501' });
  assert.equal((await accessSettings()).supportsPolicySelfApprove, true);
  await assert.rejects(() => exception38(reader), /Kelola Struktur/);
  await assert.rejects(() => exception38(manager, null, [], reader), /pegawai aktif/);
  const decision38 = { ...permission, employeeId: manager, userId: manager };
  const base38 = (await accessSettings()).grants.find(
    (g) => g.userId === manager && g.permission === 'policy.decide'
  );
  await bulk([{ action: 'revoke', id: base38.id }]);
  await assert.rejects(() => exception38(manager, null, [decision38], reader), /pegawai aktif/);
  assert.ok(
    !(await accessSettings()).grants.some(
      (g) => g.userId === manager && g.permission === 'policy.decide'
    )
  );
  const assigned38 = special38(await exception38(manager, null, [decision38]));
  assert.equal(assigned38.userId, manager);
  assert.equal(assigned38.branchId, null);
  await assert.rejects(() => exception38(reader, assigned38.id), /sudah berubah/);
  await assert.rejects(() => bulk([{ action: 'revoke', id: assigned38.id }]), { code: '22023' });
  const revised38 = (await accessSettings()).grants.find(
    (g) => g.userId === manager && g.permission === 'policy.decide'
  );
  await bulk([{ action: 'revoke', id: revised38.id }]);
  assert.equal(special38(await accessSettings()), undefined);
  await bulk([decision38]);
  await actor(manager);
  await assert.rejects(() => exception38(manager), { code: '42501' });
  assert.equal((await board()).canSelfApprove, false);
  await assert.rejects(() => self38(), { code: '42501' });
  await db.exec('reset role');
  await db.exec(`insert into hris.hris_access_grants(user_id,permission)
    values ('${reader}','policy.manage'),('${manager}','access.manage');set role authenticated`);
  const own38 = special38(await exception38(manager));
  assert.equal(own38.active, true);
  await assert.rejects(() => exception38(reader), /sudah diberikan/);
  assert.equal((await board()).canSelfApprove, true);
  await assert.rejects(() => action('approve', req38.id, null, active36.policyId), {
    code: '42501',
  });
  await assert.rejects(() => action('return', req38.id, 'Uji'), { code: '42501' });
  for (const invalid of [null, ' \n\t ', 'x'.repeat(1001)])
    await assert.rejects(() => self38(invalid), { code: '22023' });
  await assert.rejects(() => self38('Uji', null), /aktif berubah/);
  await actor(reader);
  assert.equal((await board()).canSelfApprove, false);
  await assert.rejects(() => self38(), { code: '42501' });
  await actor(manager);
  assert.equal(special38(await exception38(manager, own38.id, [], null)), undefined);
  await assert.rejects(() => self38(), { code: '42501' });
  await db.exec('reset role');
  await setDirector(manager);
  await assert.rejects(() => setDirector(reader), /sudah ada/);
  await db.exec(`update hris.hris_access_grants set valid_from=current_date+1
    where user_id='${manager}' and permission='policy.decide';set role authenticated`);
  assert.equal((await board()).canSelfApprove, false);
  await assert.rejects(() => self38(), { code: '42501' });
  await db.exec(`reset role;update hris.hris_access_grants set valid_from=current_date
    where user_id='${manager}' and permission='policy.decide';set role authenticated`);
  const approved38 = (await self38()).requests.find((q) => q.id === req38.id);
  assert.equal(approved38.status, 'active');
  assert.equal(approved38.selfApproved, true);
  assert.equal(approved38.reason, 'Keputusan Direktur');
  await assert.rejects(() => self38(), /diproses/);
  await db.exec('reset role');
  await setDirector(manager, 'cabut');
  await db.exec(migration38);
  const evidence38 = (
    await db.query(
      `select actor_user_id, after_data from hris.hris_audit_events
    where object_table='hris_ssu_policy_requests' and object_id=$1 and action='approve'`,
      [req38.id]
    )
  ).rows;
  const audit38 = (
    await db.query(
      `select actor_user_id,after_data from hris.hris_audit_events
    where object_table='hris_access_grants' and object_id=$1 and action='create'`,
      [own38.id]
    )
  ).rows[0];
  assert.equal(audit38.actor_user_id, manager);
  assert.equal(audit38.after_data.granted_by, manager);
  assert.equal(evidence38.length, 1);
  assert.equal(evidence38[0].actor_user_id, manager);
  assert.equal(evidence38[0].after_data.decided_by, manager);
  assert.equal(evidence38[0].after_data.submitted_by, manager);
  assert.ok(evidence38[0].after_data.self_approval_grant_id);
  assert.equal(evidence38[0].after_data.reason, approved38.reason);
  await db.exec('set role authenticated');
  assert.deepEqual(await system(), { api: true, rls: true, audit: true, guard: true });
  assert.equal((await board()).canSelfApprove, false);
  const next38 = await saveSsu(rpc, await read(), updatedModel, 'Jalur biasa');
  const other38 = next38.scenarios.find((s) => s.name === 'Jalur biasa').id;
  const normal38 = (
    await call36("hris_ssu_policy_action_checked('submit',$1,null,null,$2,current_date+60)", [
      other38,
      notes,
    ])
  ).requests.find((x) => x.scenario === other38);
  await actor(reader);
  const ordinary38 = (await action('approve', normal38.id, null, approved38.policyId)).requests;
  assert.equal(ordinary38.find((x) => x.id === normal38.id).selfApproved, false);
  assert.equal(ordinary38.find((x) => x.id === req38.id).selfApproved, true);
  assert.equal(Number((await history(job, job))[0].official_salary), 4000000);
  console.log('SSU 24–38 + UMK, draf atomik dan pengecualian Direktur OK');
  await testPayrollComponents(db, actor, manager);
  const migration67 = readFileSync('db/hris/67_ssu_payroll_allowances.sql', 'utf8');
  await testFixedAllowances(db, actor, job, admin, reader, manager, migration67);
  await testVariableAllowances(db, actor, job, admin, reader, manager);
  await testHonoraria(db, actor, job, admin, reader, manager);
  const migration45 = readFileSync('db/hris/45_ssu_salary_exception.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration45);
  await db.exec(migration45);
  await db.exec('set role authenticated');
  await actor(reader);
  const pending45 = (await queue()).proposals[0];
  const own45 = (id, why = 'Alasan Direktur') =>
    call36('hris_ssu_approve_own_salary($1,$2)', [id, why]);
  await assert.rejects(() => own45(pending45.id), { code: '42501' });
  await call36("hris_reject_wage_decision($1,'Perbarui komponen')", [pending45.id]);
  await actor(admin);
  // Uji pada data SSU yang masih tersedia, lalu pulihkan urutan historis 45–66.
  await db.exec('reset role;begin');
  await db.exec(migration67.replace(/^begin;|^commit;/gm, ''));
  await db.exec('set role anon');
  const salary67 = (op, rev, day, id = null, quote = null, amount = 4000000) =>
    call36("hris_ssu_salary_from_payroll($1,$1,$2,$3,current_date+$4::int,$5,'Uji',$6,$7,$8)",
      [job, op, rev, day, amount, quote?.recommended, id, quote?.components.floorId]);
  await db.exec('savepoint anon67');
  await assert.rejects(() => salary67('save', 0, 1), { code: '42501' });
  await db.exec('rollback to anon67;reset role;set role authenticated');
  await actor(admin);
  const form67 = await call36('hris_ssu_salary_form($1,$1)', [job]);
  const revision67 = (await salary67('save', form67.revision, 14)).revision;
  const quote67 = await salary67('preview', revision67, 17);
  const zero67 = quote67.components.allowanceId;
  assert.ok(zero67);
  assert.equal(quote67.components.registered, 0);
  const reject67 = async (fn, error) => {
    await db.exec('savepoint denied67');
    await assert.rejects(fn, error);
    await db.exec('rollback to denied67');
  };
  await reject67(() => call36("hris_ssu_salary_checked($1,$1,'save')", [job]), { code: '42501' });
  await reject67(() => salary67('submit', revision67, 14, zero67, quote67), /Tetapkan tunjangan/);
  await reject67(() => salary67('submit', revision67, 15, zero67, quote67), /berubah/);
  await reject67(() => salary67('submit', revision67, 17, zero67, quote67, 1), /minimum/);
  const paid67 = await salary67('preview', revision67, 15);
  const paidId = paid67.components.allowanceId;
  await db.exec('savepoint paid67');
  await db.exec(`reset role;
    update hris.hris_ssu_minimums set amount=100000 where region='Kab. Bekasi';
    set role authenticated`);
  await reject67(() => salary67('submit', revision67, 15, paidId, paid67, 599999), /75 persen/);
  await db.exec('rollback to paid67');
  assert.ok((await salary67('submit', revision67, 17, zero67, quote67)).submitted);
  await db.exec('rollback;set role authenticated');
  await actor(admin);
  const rev45 = (await call36('hris_ssu_salary_form($1,$1)', [job])).revision;
  const quote45 = await call36("hris_ssu_salary_checked($1,$1,'preview',$2,current_date+17)", [
    job,
    rev45,
  ]);
  await call36(
    "hris_ssu_salary_checked($1,$1,'submit',$2,current_date+17,4000000,'Uji',$3,0,'SK Uji',$4)",
    [job, rev45, quote45.recommended, quote45.components.floorId]
  );
  await db.exec(`reset role;
    insert into hris.hris_access_grants(user_id,permission) values
      ('${admin}','wage.decide'),('${admin}','policy.manage'),('${admin}','policy.decide') on conflict do nothing;
    set role authenticated`);
  const ownRequest = async () => (await queue()).proposals[0];
  const proposal45 = await ownRequest();
  assert.equal(proposal45.ownProposal, true);
  assert.equal(proposal45.canApproveOwn, false);
  await assert.rejects(() => own45(proposal45.id), { code: '42501' });
  await db.exec(`reset role;
    insert into hris.hris_access_grants(user_id,permission) values ('${admin}','policy.self_approve');
    set role authenticated`);
  assert.equal((await ownRequest()).canApproveOwn, true);
  await assert.rejects(() => own45(proposal45.id, '   '), /alasan/);
  await assert.rejects(() => call36('hris_approve_wage_decision($1)', [proposal45.id]), {
    code: '42501',
  });
  await db.exec(
    `begin;reset role;update public.kepegawaian set user_id='${admin}' where id='${job}';set role authenticated`
  );
  assert.equal((await ownRequest()).canApproveOwn, false);
  await assert.rejects(() => own45(proposal45.id), { code: '42501' });
  await db.exec('rollback');
  const migration49 = readFileSync('db/hris/49_ssu_personal_salary.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migration49);
  await db.exec(migration49);
  await db.exec(`set role authenticated;begin;reset role;
    insert into auth.users values ('${admin}','admin@example.invalid');
    update public.users_hibro set id='${admin}' where kepegawaian_id='${job}';
    update public.kepegawaian set user_id='${admin}' where id='${job}';set role authenticated`);
  const change49 = (id = null) =>
    call36("hris_save_personal_salary_access($1,$2,$3,false,null,'[]')", [admin, job, id]);
  const approve49 = (id, reason = 'Dasar penetapan pribadi') =>
    call36('hris_ssu_approve_personal_salary($1,$2,$3)', [proposal45.id, reason, id]);
  const deny49 = async (fn, error = { code: '42501' }) => {
    await db.exec('savepoint denied');
    await assert.rejects(fn, error);
    await db.exec('rollback to denied');
  };
  assert.equal((await ownRequest()).personalGrantId, null);
  await deny49(() => approve49(job));
  await actor(reader);
  await deny49(() => change49());
  await actor(admin);
  const settings49 = await change49();
  const grant49 = settings49.grants.find((g) => g.permission === 'wage.personal_approve').id;
  assert.equal((await ownRequest()).personalGrantId, grant49);
  assert.equal((await ownRequest()).canApproveOwn, false);
  await deny49(() => own45(proposal45.id));
  await deny49(() => call36('hris_approve_wage_decision($1)', [proposal45.id]));
  await deny49(() => approve49(grant49, '  '), /alasan/);
  await db.exec(`savepoint mapping;reset role;
    update public.users_hibro set is_active=false where id='${admin}';set role authenticated`);
  await deny49(() => approve49(grant49));
  await db.exec('rollback to mapping');
  await db.exec(`savepoint revoke;reset role;update hris.hris_access_grants set revoked_at=now()
    where user_id='${admin}' and permission='wage.decide';set role authenticated`);
  assert.ok(
    !(await call36('hris_staffing_access_settings()')).grants.some((g) => g.id === grant49)
  );
  await db.exec('rollback to revoke');
  await change49(grant49);
  await deny49(() => approve49(grant49));
  await change49();
  await deny49(() => approve49(grant49));
  const active49 = (await ownRequest()).personalGrantId;
  assert.equal(await approve49(active49), proposal45.id);
  await db.exec('reset role');
  const audit49 = (
    await db.query(
      "select after_data from hris.hris_audit_events where object_table='hris_ssu_salary_exceptions' and object_id=$1",
      [proposal45.id]
    )
  ).rows[0].after_data;
  assert.equal(audit49.personal, true);
  assert.equal(audit49.grant_id, active49);
  assert.equal(audit49.actor_id, admin);
  assert.equal(audit49.reason, 'Dasar penetapan pribadi');
  await db.exec('rollback');
  console.log('SSU 49 · mandat gaji pribadi, pencabutan dan audit OK');
  assert.equal(await own45(proposal45.id), proposal45.id);
  await db.exec('reset role');
  const audit45 = await db.query(
    "select after_data from hris.hris_audit_events where object_table='hris_ssu_salary_exceptions' and object_id=$1",
    [proposal45.id]
  );
  assert.equal(audit45.rows[0].after_data.reason, 'Alasan Direktur');
  console.log('SSU 45 · persetujuan Direktur, konflik penerima dan audit OK');
  await testPayrollException(db, actor, job, admin, reader);
  await db.exec('reset role');
  for (const name of [
    '43_overtime',
    '44_thr',
    '47_overtime_thr_director_exception',
    '51_personal_overtime_thr',
  ]) {
    const sql = readFileSync('db/hris/' + name + '.sql', 'utf8');
    await db.exec(sql);
    await db.exec(sql);
  }
  await testOvertime(db, actor, job, admin, reader, manager);
  await testThr(db, actor, job, admin, reader, manager);
  console.log('Payroll 47 + 51 · pengecualian Direktur dan mandat pribadi lembur dan THR OK');
  await testBonuses(db, actor, job, admin, reader, manager);
  await testAdjustments(db, actor, job, admin, reader, manager);
  await testBpjs(db, actor, job, admin, reader, manager);
  await testTax(db, actor, job, admin, reader, manager);
  await testDeductions(db, actor, job, admin, reader, manager);
  await testRefunds(db, actor, job, admin, reader, manager);
  await testBenefits(db, actor, job, admin, reader, manager);
  await testPeriods(db, actor, job, admin, reader, manager);
  await testThp(db, actor, job, admin, reader, manager);
  await testStaffingBudget(db, actor, job, admin, reader, manager);
  await testCalendar(db, actor, job, admin, reader, manager);
  await testContracts(db, actor, job, admin, manager);
  await db.exec('reset role');
  await db.exec(migration67);
  await db.exec(migration67);
  console.log('SSU 67 · sumber Payroll, draf, mandat, minimum, perubahan dan nol eksplisit OK');
} catch (error) {
  console.error(
    error.message,
    error.detail,
    error.where,
    error.position,
    error.query?.slice(Number(error.position) - 90, Number(error.position) + 120),
    error.stack?.slice(0, 300)
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
