import test from 'node:test';
import assert from 'node:assert/strict';
import { loadReadiness, readiness } from '../../src/lib/hris/ssu-readiness.js';
import { serializeSsu } from '../../src/lib/hris/ssu-persistence.js';
import { simulationParameters } from './ssu-fixture.js';

function sample() {
  const date = '2026-12-18';
  const config = serializeSsu({
    ...simulationParameters(date),
    minBaseShare: 75,
    budget: 1000000,
    jobs: [{ id: 'j', l: [1, 1, 1, 1, 1] }],
  });
  const workspace = {
    regions: true,
    branches: ['a', 'b'].map((id) => ({ id, cabang: id, can_read: true })),
    jobs: [{ id: 'j', name: 'Guru' }],
    employees: ['a', 'b'].map((branch_id) => ({
      branch_id,
      id: 'p',
      name: 'Pegawai',
      jabatan_id: 'j',
      education: ['S1'],
      region: 'Kab. Bekasi',
      region_revision: 1,
      start_date: '2020-01-01',
    })),
    decisions: [
      {
        pegawai_id: 'p',
        cabang_id: 'a',
        official_salary: 2000000,
        effective_from: date,
        component: 'base_salary',
      },
    ],
  };
  return {
    date,
    workspace,
    state: {
      canRead: true,
      policyWorkflow: true,
      config,
      revision: 1,
      activePolicy: { effective: date, config, version: 1, name: 'A' },
    },
    whole: true,
    nominal: true,
    duplicates: 0,
    unlinked: 0,
    mismatches: 0,
  };
}
const get = (r, name) => r.checks.find((c) => c.label === name);
test('Audit menghitung orang unik dan menunda cek komponen kosong, anggaran memakai target', () => {
  const r = readiness(sample());
  assert.equal(r.employees, 1);
  assert.equal(get(r, 'Porsi pokok').status, 'unknown');
  assert.equal(get(r, 'Di bawah acuan wilayah').status, 'unknown');
  assert.equal(get(r, 'Plafon pokok bulanan').status, 'block');
  assert.equal(get(r, 'Pokok di bawah target').items.length, 1);
});
test('Mandat master saja tidak membocorkan data upah atau menuduh pendidikan kosong', () => {
  const data = sample();
  data.workspace.branches.forEach((b) => {
    b.can_read = false;
  });
  data.nominal = false;
  data.state = { canRead: false };
  const r = readiness(data);
  for (const name of [
    'Gaji pokok berlaku',
    'Pendidikan',
    'Wilayah acuan',
    'Tanggal masuk',
    'Kebijakan SSU berlaku',
  ]) {
    assert.equal(get(r, name).status, 'unknown');
    assert.deepEqual(get(r, name).items, []);
  }
  assert.equal(r.version, null);
  assert.equal(get(r, 'Plafon pokok bulanan'), undefined);
});
test('Periode bertumpang tindih memblokir, penetapan masa depan tidak terhitung', () => {
  const data = sample();
  const base = data.workspace.decisions[0];
  data.workspace.decisions.push({ ...base, cabang_id: 'b', effective_from: '2026-12-19' });
  assert.equal(get(readiness(data), 'Penetapan ganda yang terlihat').status, 'ok');
  data.workspace.decisions[1].effective_from = data.date;
  const r = readiness(data);
  assert.equal(get(r, 'Penetapan ganda yang terlihat').status, 'block');
  assert.equal(get(r, 'Plafon pokok bulanan').status, 'unknown');
});
test('Draf tidak menggantikan kebijakan aktif dan pendidikan kosong berbeda dari jenjang asing', () => {
  const data = sample();
  data.workspace.employees.forEach((p) => {
    p.education = ['X'];
  });
  data.state.activePolicy = null;
  const r = readiness(data);
  assert.equal(get(r, 'Kebijakan SSU berlaku').status, 'block');
  assert.match(get(r, 'Pendidikan').detail, /1 jenjang/);
  assert.equal(get(r, 'Target kebijakan'), undefined);
});
test('Penolakan RPC tidak membuka jalur baca tambahan', async () => {
  const calls = [];
  await assert.rejects(
    () =>
      loadReadiness(async (name) => {
        calls.push(name);
        throw new Error('ditolak');
      }),
    /ditolak/
  );
  assert.deepEqual(calls, ['hris_ssu_readiness']);
});
test('Mode terbatas mengenali konflik pemisahan tugas dan tidak menyatakan audit lengkap', async () => {
  const { workspace, state } = sample();
  const r = await loadReadiness(async (name) => {
    if (name === 'hris_ssu_readiness') throw new Error('missing', { cause: { code: 'PGRST202' } });
    return {
      hris_ssu_workspace: workspace,
      hris_get_ssu_state: state,
      hris_get_access: [{ permission: 'access.manage', cabang_id: null }],
      hris_staffing_access_settings: {
        branches: workspace.branches,
        grants: ['policy.manage', 'policy.decide', 'wage.draft', 'wage.decide'].map(
          (permission) => ({ permission, userId: 'u', active: true })
        ),
      },
    }[name];
  });
  assert.equal(r.limited, true);
  assert.equal(get(r, 'Pemisahan pengaju kebijakan dan Direktur').status, 'block');
  assert.equal(get(r, 'Perangkapan mandat gaji').status, 'review');
  assert.equal(get(r, 'Pegawai tanpa cabang').status, 'unknown');
});
