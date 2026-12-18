import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  blankDefinition,
  examples,
  latestComponents,
} from '../../src/lib/hris/payroll-components.js';

// Pakai database sementara beserta mandat dan peran tiruan dari ssu-db.
export async function testPayrollComponents(db, actor, manager) {
  const migration = readFileSync('db/hris/39_payroll_components.sql', 'utf8');
  const reader = '20000000-0000-4000-8000-000000000039';
  const denied = { code: '42501' };
  const catalog = async () => (await db.query('select hris.hris_payroll_catalog() c')).rows[0].c;
  const { code, ...example } = examples[0];
  const definition = { ...blankDefinition(), ...example, effective: '2028-02-29' };
  const write = async (rev, action = 'save', d = definition, identifier = code) =>
    (
      await db.query('select hris.hris_save_payroll_component($1,$2,$3,$4) c', [
        identifier,
        rev,
        action,
        d === null ? null : JSON.stringify(d),
      ])
    ).rows[0].c;
  await db.exec('reset role');
  await db.exec(migration);
  await db.exec(migration);
  await db.exec(`insert into hris.hris_access_grants(user_id,permission,cabang_id) values
    ('${reader}','policy.read',null),('${reader}','policy.manage','${manager}');
    set role anon`);
  await assert.rejects(catalog, denied);
  await assert.rejects(() => write(0), denied);
  await db.exec('reset role; set role authenticated');
  await actor('');
  await assert.rejects(catalog, denied);
  await assert.rejects(() => write(0), denied);
  await actor(reader);
  assert.deepEqual(await catalog(), { manage: false, items: [] });
  await assert.rejects(() => write(0), denied);
  await actor(manager);
  assert.deepEqual(await catalog(), { manage: true, items: [] });
  await assert.rejects(() => db.query('select * from hris.hris_payroll_components'), denied);
  await assert.rejects(() => db.exec('delete from hris.hris_payroll_components'), denied);
  for (const bad of [
    { name: '  ' },
    { source: null },
    { eligibility: undefined },
    { method: 'day' },
    { kind: 'thr' },
    { health: true },
    { tax: 'invalid' },
    { kind: 'unknown' },
    { frequency: 'once' },
    { salary: 1 },
    { effective: '2027-02-29' },
    { effective: 'today' },
  ])
    await assert.rejects(() => write(0, 'save', { ...definition, ...bad }), /hris:/);
  await assert.rejects(() => write(0, 'save', definition, 'a b'), /kode/);
  await assert.rejects(() => write(0, 'archive'), /status/);
  const created = await write(0);
  assert.deepEqual(created.items[0].definition, definition);
  await assert.rejects(() => write(0), /versi/);
  await assert.rejects(() => write(1), /perubahan/);
  const changed = {
    ...definition,
    name: 'Wali Kelas Uji',
    health: 'review',
    employment: 'no',
    stack: 'na',
  };
  await write(1, 'save', changed);
  await assert.rejects(() => write(1, 'archive'), /versi/);
  const archived = await write(2, 'archive', null);
  assert.ok(latestComponents(archived.items)[0].archived);
  await assert.rejects(() => write(3), /status/);
  await actor(reader);
  await assert.rejects(() => write(3, 'restore'), denied);
  await actor(manager);
  const restored = await write(3, 'restore', null);
  assert.deepEqual(
    restored.items.map((i) => i.revision),
    [4, 3, 2, 1]
  );
  assert.deepEqual(restored.items[0].definition, changed);
  assert.equal(restored.items[0].archived, false);
  assert.deepEqual(restored.items[3].definition, definition);
  await actor(reader);
  assert.deepEqual((await catalog()).items, restored.items);
  await db.exec('reset role');
  const audit = await db.query(
    "select actor_user_id from hris.hris_audit_events where object_table='hris_payroll_components'"
  );
  assert.deepEqual(
    audit.rows.map((row) => row.actor_user_id),
    Array(4).fill(manager)
  );
  await db.exec(
    `insert into auth.mfa_factors(user_id,status) values ('${manager}','verified'); set role authenticated`
  );
  await actor(manager);
  await assert.rejects(catalog, denied);
  await assert.rejects(() => write(4, 'archive'), denied);
  console.log('Payroll 39 · riwayat, audit, konflik, validasi, mandat dan MFA OK');
}
