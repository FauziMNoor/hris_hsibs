import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSalaryHistory } from '../../src/lib/hris/ssu-history.js';

const branches = [
  { id: 'a', name: 'Cabang A' },
  { id: 'b', name: 'Cabang B' },
];
const record = (from, to, amount) => ({
  pegawai_id: 'p',
  effective_from: from,
  effective_to: to,
  official_salary: amount,
});

test('Riwayat hanya meminta UUID pegawai yang dipilih, mengurutkan mutasi cabang dan menghitung selisih', async () => {
  const rpc = async (name, args) => {
    assert.equal(name, 'hris_get_wage_history');
    assert.equal(args.p_pegawai_id, 'p');
    return args.p_cabang_id === 'a'
      ? [record('2024-01-01', '2024-02-29', '100.00')]
      : [record('2024-03-01', '2024-05-31', 120), record('2024-06-01', null, 90)];
  };
  const rows = await loadSalaryHistory(rpc, 'p', branches, '2024-05-31');
  assert.deepEqual(
    rows.map((x) => [x.status, x.change, x.percent]),
    [
      ['future', -30, -25],
      ['current', 20, 20],
      ['past', null, null],
    ]
  );
  assert.equal(rows[2].branch, 'Cabang A');
});

test('Riwayat tidak mengarang selisih untuk periode terputus, nominal tetap, atau data kosong', async () => {
  const rows = await loadSalaryHistory(
    async () => [
      record('2025-01-01', '2025-01-31', 100),
      record('2025-03-01', '2025-03-31', 150),
      record('2025-04-01', null, 150),
    ],
    'p',
    branches.slice(0, 1),
    '2025-02-01'
  );
  assert.deepEqual(
    rows.map((x) => x.change),
    [0, null, null]
  );
  assert.ok(!rows.some((x) => x.status === 'current'));
  assert.deepEqual(await loadSalaryHistory(async () => [], 'p', branches, '2025-01-01'), []);
});

test('Riwayat menolak UUID kosong, hasil pegawai lain dan kegagalan izin cabang', async () => {
  await assert.rejects(loadSalaryHistory(assert.fail, null, branches, '2025-01-01'));
  await assert.rejects(
    loadSalaryHistory(async () => [record('2025-01-01', null, 100)], 'q', branches, '2025-01-01')
  );
  await assert.rejects(
    loadSalaryHistory(
      async () => {
        throw new Error('ditolak');
      },
      'p',
      branches,
      '2025-01-01'
    ),
    /ditolak/
  );
});
