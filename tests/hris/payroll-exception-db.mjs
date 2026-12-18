import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export async function testPersonalCorrection(
  db,
  actor,
  emp,
  admin,
  other,
  kind,
  row,
  read,
  approve
) {
  const permission = 'wage.personal_' + kind;
  const otherPermission =
    {
      thr: 'wage.personal_overtime',
      health: 'wage.personal_employment',
      employment: 'wage.personal_health',
      tax_profile: 'wage.personal_pph21',
      pph21: 'wage.personal_tax_profile',
    }[kind] ?? 'wage.personal_thr';
  const change = async (items) =>
    (
      await db.query(
        "select hris.hris_save_personal_payroll_access($1,$2,$3,false,null,'[]') settings",
        [admin, emp, JSON.stringify(items)]
      )
    ).rows[0].settings;
  const deny = async (fn, error = { code: '42501' }) => {
    await db.exec('savepoint denied');
    await assert.rejects(fn, error);
    await db.exec('rollback to denied');
  };
  const current = async () => (await read()).records.find((r) => r.id === row.id);
  await db.exec(`begin;reset role;
    insert into auth.users values ('${admin}','admin@example.invalid');
    update public.users_hibro set id='${admin}' where kepegawaian_id='${emp}';
    update public.kepegawaian set user_id='${admin}' where id='${emp}';set role authenticated`);
  const grant = { action: 'grant', permission };
  await actor(other);
  await deny(() => change([grant]));
  await actor(admin);
  const settings = await change([{ action: 'grant', permission: otherPermission }]);
  assert.equal(settings.supportsPersonalOvertimeThr, true);
  if (kind === 'bonus') assert.equal(settings.supportsPersonalBonus, true);
  if (kind === 'adjustment') assert.equal(settings.supportsPersonalAdjustment, true);
  if (kind === 'deduction') assert.equal(settings.supportsPersonalDeduction, true);
  if (kind === 'refund') assert.equal(settings.supportsPersonalRefund, true);
  if (kind === 'benefit') assert.equal(settings.supportsPersonalBenefit, true);
  if (kind === 'period') assert.equal(settings.supportsPersonalPeriod, true);
  if (kind === 'thp') assert.equal(settings.supportsPersonalThp, true);
  if (['employment', 'health'].includes(kind)) assert.equal(settings.supportsPersonalBpjs, true);
  assert.equal((await current()).personalGrantId, null);
  await deny(() =>
    approve(settings.grants.find((g) => g.permission === otherPermission).id, 'Uji')
  );
  await change([grant]);
  const personal = await current();
  const id = personal.personalGrantId;
  assert.ok(
    id &&
      personal.recipientConflict &&
      personal.ownProposal &&
      !personal.canApproveOwn &&
      !personal.canDecide
  );
  await deny(() => approve(id, '   '), /alasan/);
  await deny(() => approve(id, 'x'.repeat(1001)), /alasan/);
  await actor(other);
  await deny(() => approve(id, 'Uji'));
  await actor(admin);
  await change([{ action: 'revoke', permission, id }]);
  await change([grant]);
  await deny(() => approve(id, 'Uji'));
  const active = (await current()).personalGrantId;
  const reason = 'Verifikasi pribadi';
  const result = await approve(active, reason);
  const approved = result.records.find((r) => r.id === row.id);
  assert.equal(approved.status, 'approved');
  assert.equal(approved.personalApproved, true);
  assert.equal(approved.selfApprovalReason, reason);
  assert.equal(approved.correction, row.correction);
  assert.equal(approved.total, row.total);
  await db.exec('reset role');
  const audit = await db.query(
    "select after_data from hris.hris_audit_events where object_table=$1 and object_id=$2 and action='approve'",
    [
      'hris_' +
        (['employment', 'health'].includes(kind)
          ? 'bpjs'
          : ['tax_profile', 'pph21'].includes(kind)
            ? 'tax'
            : kind) +
        '_plans',
      row.id,
    ]
  );
  assert.equal(audit.rows[0].after_data.self_approval_grant_id, active);
  assert.equal(audit.rows[0].after_data.self_approval_reason, reason);
  assert.equal(audit.rows[0].after_data.decided_by, admin);
  await db.exec('rollback');
}

export async function approveOwnCorrection(db, actor, emp, admin, other, row, table, approve) {
  const deny = { code: '42501' };
  const reason = 'Pemeriksaan Direktur';
  assert.equal(row.canDecide, false);
  assert.equal(row.canApproveOwn, true);
  await assert.rejects(() => approve('  ', row), /alasan/);
  await assert.rejects(() => approve(reason, { ...row, revision: 0 }), /berubah/);
  await actor(other);
  await assert.rejects(() => approve(reason, row), deny);
  await actor(admin);
  for (const mutation of [
    "update public.kepegawaian set user_id='" + admin + "' where id='" + emp + "'",
    "update hris.hris_access_grants set revoked_at=now() where user_id='" +
      admin +
      "' and permission='policy.self_approve' and revoked_at is null",
  ]) {
    await db.exec('begin;reset role;' + mutation + ';set role authenticated');
    await assert.rejects(() => approve(reason, row), deny);
    await db.exec('rollback');
  }
  const result = await approve(reason, row);
  const approved = result.records.find((r) => r.id === row.id);
  assert.equal(approved.total, row.total);
  assert.equal(approved.correction, row.correction);
  assert.equal(approved.selfApproved, true);
  assert.equal(approved.selfApprovalReason, reason);
  await assert.rejects(() => approve(reason, row), /berubah/);
  await db.exec('reset role');
  const evidence = await db.query(
    "select after_data from hris.hris_audit_events where object_table=$1 and object_id=$2 and action='approve'",
    [table, row.id]
  );
  assert.equal(evidence.rows.length, 1);
  assert.ok(evidence.rows[0].after_data.self_approval_grant_id);
  assert.equal(evidence.rows[0].after_data.self_approval_reason, reason);
  await db.exec('set role authenticated');
  return result;
}

export async function testPayrollException(db, actor, emp, admin, other) {
  const migrate = readFileSync('db/hris/46_payroll_director_exception.sql', 'utf8');
  await db.exec('reset role');
  await db.exec(migrate);
  await db.exec(migrate);
  const sql50 = readFileSync('db/hris/50_personal_payroll.sql', 'utf8');
  await db.exec(sql50);
  await db.exec(sql50);
  const deny = { code: '42501' };
  const rpc = async (sql, args = []) =>
    (await db.query('select hris.' + sql + ' v', args)).rows[0].v;
  for (const [kind, table] of [
    ['fixed', 'fixed_allowances'],
    ['variable', 'variable_allowances'],
    ['honor', 'honoraria'],
  ]) {
    const fixed = kind === 'fixed';
    const line = {
      code: kind === 'variable' ? 'UJIAN' : 'AJAR',
      revision: 1,
      date: '2030-08-01',
      qty: 2,
      rate: 15000,
      event: 'SK-46',
      task: 'Tugas pengujian',
    };
    const read = () =>
      rpc('hris_' + kind + '_workspace(' + (fixed ? '' : "date '2030-08-01'") + ')');
    const call = (action, row, reason = 'Dasar Direktur') =>
      rpc(
        'hris_' +
          kind +
          '_action(' +
          (fixed
            ? "$1,$2,$2,$3,$4,current_date+20,'SK',$6,true,$5"
            : "$1,$2,$2,date '2030-08-01',$3,$4,null,$6,false,'SK',$5") +
          ')',
        [
          action,
          emp,
          row?.id ?? null,
          row?.revision ?? 0,
          reason,
          JSON.stringify(
            action === 'approve_personal'
              ? { grantId: row.personalGrantId }
              : fixed
                ? []
                : [{ ...line, rate: row ? 999999 : line.rate }]
          ),
        ]
      );
    await db.exec('reset role;set role anon');
    await assert.rejects(() => call('approve_self'), deny);
    await db.exec('reset role;set role authenticated');
    await actor(admin);
    await assert.rejects(() => db.query('select * from hris.hris_' + table), deny);
    await assert.rejects(() => rpc("hris_payroll_self_grant($1,$2,$1,'uji')", [emp, admin]), deny);
    const pending = (w) => w.records.find((r) => r.status === 'proposed');
    const row = pending(await call('submit'));
    assert.equal(row.canDecide, false);
    assert.equal(row.canApproveOwn, true);
    await assert.rejects(() => call('approve', row), deny);
    await assert.rejects(() => call('return', row), deny);
    await assert.rejects(() => call('approve_self', row, '  '), /alasan/);
    await assert.rejects(() => call('approve_self', row, 'x'.repeat(1001)), /alasan/);
    await assert.rejects(() => call('approve_self', { ...row, revision: 0 }), /berubah/);
    await actor(other);
    assert.equal(pending(await read()).canDecide, true);
    await assert.rejects(() => call('approve_self', row), deny);
    await actor(admin);
    for (const mutation of [
      "update public.kepegawaian set user_id='" + admin + "' where id='" + emp + "'",
      "update hris.hris_access_grants set revoked_at=now() where user_id='" +
        admin +
        "' and permission='policy.self_approve' and revoked_at is null",
    ]) {
      await db.exec('begin;reset role;' + mutation + ';set role authenticated');
      assert.equal(pending(await read()).canApproveOwn, false);
      await assert.rejects(() => call('approve_self', row), deny);
      await db.exec('rollback');
    }
    await db.exec(`begin;reset role;
      insert into auth.users values ('${admin}','admin@example.invalid');
      update public.users_hibro set id='${admin}' where kepegawaian_id='${emp}';
      update public.kepegawaian set user_id='${admin}' where id='${emp}';set role authenticated`);
    const change = (changes) =>
      rpc("hris_save_personal_payroll_access($1,$2,$3,false,null,'[]')", [
        admin,
        emp,
        JSON.stringify(changes),
      ]);
    const reject = async (fn, error = deny) => {
      await db.exec('savepoint denied');
      await assert.rejects(fn, error);
      await db.exec('rollback to denied');
    };
    const permission = 'wage.personal_' + kind;
    const grant = { action: 'grant', permission };
    const otherPermission = kind === 'fixed' ? 'wage.personal_variable' : 'wage.personal_fixed';
    await actor(other);
    await reject(() => change([grant]));
    await actor(admin);
    const settings = await change([
      { action: 'grant', permission: otherPermission },
      { action: 'grant', permission: 'wage.personal_approve' },
    ]);
    assert.equal(settings.supportsPersonalPayroll, true);
    assert.equal(pending(await read()).personalGrantId, null);
    await reject(() =>
      call('approve_personal', {
        ...row,
        personalGrantId: settings.grants.find((g) => g.permission === otherPermission).id,
      })
    );
    await change([grant]);
    const personal = pending(await read());
    assert.ok(personal.personalGrantId);
    assert.ok(personal.recipientConflict && personal.ownProposal && !personal.canApproveOwn);
    await reject(() => call('approve_self', personal));
    await reject(() => call('approve', personal));
    await reject(() => call('return', personal));
    await reject(() => call('approve_personal', personal, '  '), /alasan/);
    await reject(() => call('approve_personal', { ...personal, revision: 0 }), /berubah/);
    await change([{ action: 'revoke', permission, id: personal.personalGrantId }]);
    await change([grant]);
    await reject(() => call('approve_personal', personal));
    const current = pending(await read());
    const approved = (await call('approve_personal', current)).records.find((r) => r.id === row.id);
    assert.equal(approved.personalApproved, true);
    assert.equal(approved.total, row.total);
    await db.exec('reset role');
    const log = (
      await db.query(
        "select after_data from hris.hris_audit_events where object_table=$1 and object_id=$2 and action='approve'",
        ['hris_' + table, row.id]
      )
    ).rows[0].after_data;
    assert.equal(log.self_approval_grant_id, current.personalGrantId);
    assert.equal(log.self_approval_reason, 'Dasar Direktur');
    assert.equal(log.decided_by, admin);
    await db.exec('rollback');
    const decision = (await call('approve_self', row)).records.find((r) => r.id === row.id);
    assert.equal(decision.status, 'approved');
    assert.equal(decision.selfApproved, true);
    assert.equal(decision.selfApprovalReason, 'Dasar Direktur');
    assert.equal(decision.total, row.total);
    assert.equal(decision.total, fixed ? 0 : 30000);
    await assert.rejects(() => call('approve_self', row), /berubah/);
    await db.exec('reset role');
    const audit = await db.query(
      "select after_data from hris.hris_audit_events where object_table=$1 and object_id=$2 and action='approve'",
      ['hris_' + table, row.id]
    );
    assert.equal(audit.rows.length, 1);
    assert.equal(audit.rows[0].after_data.self_approval_reason, 'Dasar Direktur');
    assert.ok(audit.rows[0].after_data.self_approval_grant_id);
  }
  console.log(
    'Payroll 46 + 50 · pengecualian Direktur pada tiga modul, pencabutan, konflik dan audit OK'
  );
}
