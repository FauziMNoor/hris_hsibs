import assert from 'node:assert/strict';
import test from 'node:test';
import { simulationParameters } from './ssu-fixture.js';
import { grade } from '../../src/lib/hris/calc/ssu.js';
import {
  serializeSsu,
  hydrateSsu,
  saveSsu,
  loadSsuState,
} from '../../src/lib/hris/ssu-persistence.js';

const d = {
  ...simulationParameters('2026-12-18'),
  jobs: [
    { id: 'a', l: [1, 2, 3, 4, 5] },
    { id: 'b', l: [null, null, null, null, null] },
  ],
  staff: [{ name: 'Private', decisions: [{ amount: 1234567 }] }],
  bounds: [200, 350, 500],
};

test('SSU menyimpan level per UUID tanpa pegawai, memetakan jabatan baru dan urutan baru', () => {
  const config = serializeSsu(d);
  assert.doesNotMatch(JSON.stringify(config), /Private|1234567|staff/);
  const fresh = hydrateSsu({ ...d, jobs: [{ id: 'c' }, { id: 'a' }], staff: [] }, config);
  assert.deepEqual(fresh.jobs[0].l, Array(5).fill(null));
  assert.deepEqual(fresh.jobs[1].l, d.jobs[0].l);
  assert.equal(grade(fresh.jobs[1], fresh), 1);
  assert.deepEqual(fresh.staff, []);
});

test('SSU menolak simpan tanpa mandat dan tanpa konfirmasi revisi', async () => {
  await assert.rejects(saveSsu(assert.fail, { canManage: false }, d), /policy.manage/);
  await assert.rejects(
    saveSsu(async () => ({}), { canManage: true, revision: 1 }, d),
    /terkonfirmasi/
  );
});

test('SSU tanpa parameter ketika RPC 24 hilang, galat lain diteruskan', async () => {
  const rpc = (code) => async (name) => {
    if (name === 'hris_ssu_workspace')
      return { branches: [{ id: '1' }], jobs: [], employees: [], decisions: [] };
    throw new Error('gagal', { cause: { code } });
  };
  const result = await loadSsuState(rpc('PGRST202'));
  assert.deepEqual(result.d.bounds, []);
  assert.deepEqual(result.d.factors, []);
  assert.ok(result.d.umk.every((v) => v === ''));
  assert.throws(() => serializeSsu(result.d));
  assert.equal(result.state.missing, true);
  assert.equal(result.state.canManage, false);
  await assert.rejects(loadSsuState(rpc('42501')), /gagal/);
});
