import test from 'node:test';
import assert from 'node:assert/strict';
import {
  audit30,
  bands,
  budgetSignal,
  calculate,
  compare30,
  grade,
  path30,
  projections,
  restoreBackup,
  scale,
  score,
  sum,
  validate,
} from '../../src/lib/hris/calc/ssu.js';
import { base, rubric, initialBounds } from './ssu-fixture.js';
import { workbook, readWorkbook } from '../../src/lib/hris/ssu-files.js';

function demo() {
  let d = {
    date: '2026-12-17',
    umk: [...base],
    gap: 12,
    width: 40,
    step: 1,
    interval: 1,
    limit: 31,
    unit: 1,
    bonus: [0, 2, 4, 6, 8],
    bounds: [...initialBounds],
    budget: 200000000,
    growth: 4,
    budgetGrowth: 0,
    custom: false,
    factors: ['Pendidikan', 'Pengalaman', 'Tanggung jawab', 'Kompleksitas', 'Kondisi kerja'].map(
      (n, i) => ({ n, w: [20, 20, 25, 20, 15][i], r: rubric[i].slice() })
    ),
    jobs: [],
    staff: [],
  };
  [
    ['Petugas kebersihan', '11112', 3, 2525],
    ['Petugas dapur', '12113', 3, 2600],
    ['Staf TU', '22221', 2, 2875],
    ['Petugas keamanan', '21213', 3, 2750],
    ['Musyrif', '22224', 6, 2925],
    ['Musyrifah', '22224', 3, 3000],
    ['Muhafizh', '32232', 4, 3140],
    ['Guru Diniyah', '42232', 4, 3400],
    ['Guru Bahasa Inggris', '42232', 3, 3600],
    ['Guru IT', '42232', 3, 3700],
    ['Staf keuangan', '32332', 2, 3575],
    ['Guru senior', '43332', 2, 4150],
    ['Kepala Asrama', '33434', 1, 4600],
    ['Koordinator Tahfizh', '43433', 1, 4300],
    ['Kepala TU', '44442', 1, 4950],
    ['Wakakur', '44443', 1, 5100],
    ['Wakasis', '44444', 1, 5100],
    ['Kepala Sekolah', '45553', 1, 6500],
    ['Direktur Pendidikan', '55553', 1, 7800],
  ].forEach(([n, l, c, v], j) => {
    d.jobs.push({ n, l: [...l].map(Number) });
    for (let i = 0; i < c; i++) {
      let k = d.staff.length,
        a = i === 2 && j >= 4 && j <= 9 ? (j % 2 ? 2 : 1) : 0;
      d.staff.push({
        id: 'HS-' + String(k + 1).padStart(3, '0'),
        j,
        a,
        e: j < 6 ? 0 : j === 6 ? 1 : j >= 17 ? 3 : 2,
        start: 2026 - ((k * 7) % 5) + '-0' + ((k % 9) + 1) + '-01',
        pay: Math.round(((v + (((k * 13) % 7) - 3) * 65) * base[a]) / base[0] / 25) * 25000,
        fixed: (j > 11 ? 500 : 200) * 1000,
      });
    }
  });
  return d;
}

test('SSU HSIBS – hasil awal 45 pegawai sesuai simulator HTML 17 Desember 2026', () => {
  const policy = validate(demo()),
    rows = calculate(policy);
  assert.equal(rows.length, 45);
  assert.equal(policy.jobs.length, 19);
  assert.equal(sum(rows, 'pay'), 178400000);
  assert.equal(sum(rows, 'newpay'), 182267799);
  assert.equal(sum(rows, 'extra'), 3867799);
  assert.equal(rows.filter((x) => x.extra).length, 19);
  assert.ok(rows.every((x) => x.newpay >= x.pay && x.newpay >= x.target && x.target <= x.max));
});
test('Skor batas atas inklusif dan pembulatan berantai dari G1 per wilayah', () => {
  const d = demo(),
    job = { l: [1, 1, 3, 1, 1] };
  assert.equal(score(job, d), 150);
  assert.equal(grade(job, d), 0);
  assert.equal(grade({ l: [1, 1, 3, 1, 2] }, d), 1);
  d.unit = 1000;
  assert.equal(bands(d, 0)[0].min, 2402000);
  assert.equal(bands(d, 0)[1].min, 2690000);
  assert.equal(bands(d, 3)[0].min, 6000000);
  assert.deepEqual(scale(d, bands(d, 0)[0], 3, 2), { target: 2570000, capped: false });
});
test('Step dihitung pada ulang tahun penuh, dibatasi jumlah step dan maksimum', () => {
  const d = demo();
  d.interval = 2;
  d.limit = 2;
  const person = { ...d.staff[0], start: '2024-12-18', fixed: 900000, pay: 2000000 };
  d.staff = [person];
  assert.equal(calculate(d)[0].ratio, null);
  d.minBaseShare = 75;
  const [v] = calculate(d);
  assert.equal(v.years, 1);
  assert.equal(v.t, 0);
  assert.equal(v.ratio, true);
  assert.equal(v.under, false);
  d.date = '2026-12-18';
  assert.equal(calculate(d)[0].t, 1);
  assert.equal(calculate(d, 15)[0].t, 1);
  d.width = 1;
  assert.equal(calculate(d)[0].capped, true);
  assert.equal(calculate(d)[0].target, calculate(d)[0].max);
});
test('Uji 30 tahun memeriksa semua jadwal, grade, pendidikan, dan wilayah', () => {
  const d = demo();
  assert.deepEqual(
    compare30(d).map((x) => x.label),
    ['Aktif']
  );
  const plans = compare30(d, [
    { name: 'Skenario A', d },
    { name: 'Skenario B', d: { ...d, step: 2, interval: 2, limit: 16 } },
  ]);
  assert.deepEqual(
    plans.map((x) => x.label),
    ['Aktif', 'Skenario A', 'Skenario B']
  );
  assert.deepEqual(
    plans.map((x) => x.audit.pass),
    [160, 160, 160]
  );
  assert.deepEqual(
    plans.map((x) => x.final),
    [221056404, 221056404, 219907460]
  );
  const path = path30(d, bands(d, 0)[3], 2);
  assert.deepEqual([path.points[0], path.points[30], path.count], [3509567, 4521943, 30]);
  assert.equal(path30(plans[2].policy, bands(d, 0)[0], 2).count, 15);
  assert.equal(audit30({ ...d, interval: 4 }).pass, 0);
  assert.equal(audit30({ ...d, limit: 30 }).pass, 0);
  assert.equal(audit30({ ...d, unit: 10000, step: 0.01 }).pass, 0);
  assert.equal(audit30({ ...d, bounds: [180, 260, 340, 420, 500] }).n, 100);
});
test('Anggaran memisahkan plafon dan acuan, termasuk tahun dasar dan mode tanpa plafon', () => {
  const d = demo(),
    rows = projections(d);
  assert.deepEqual(
    rows.map((row) => row[1]),
    [182267799, 186471062, 193478167, 202071751, 211299816, 221056404]
  );
  assert.deepEqual(budgetSignal(d, rows), {
    breach: [2029, 202071751, 2424861012, -2071751],
    rate: 2.03,
  });
  assert.equal(budgetSignal(d, projections({ ...d, budgetGrowth: 2.03 })).breach, undefined);
  d.budget = 0;
  assert.equal(budgetSignal(d, projections(d)), null);
  assert.ok(projections(d).every((row) => row[3] === null));
});
test('Pemulihan menolak kode ganda, jabatan tidak valid, tanggal salah, batas dan bobot rusak', () => {
  const d = demo(),
    p = d.staff[0];
  const backup = { version: 1, d, snaps: [{ name: 'SSU', d: demo() }] };
  assert.deepEqual(restoreBackup(JSON.parse(JSON.stringify(backup))), backup);
  for (const invalid of [
    { date: '2026-02-30' },
    { staff: [p, { ...p, id: ' hs-001 ' }] },
    { staff: [{ ...p, start: '2027-01-01' }] },
    { staff: [{ ...p, j: 40 }] },
    { staff: [{ ...p, e: null }] },
    { budget: -1 },
    { width: 0 },
    { step: 1.111 },
    { bounds: [160, 150, 500] },
    { bounds: [150, 499] },
    { factors: d.factors.slice(1) },
  ]) {
    assert.throws(() => validate({ ...d, ...invalid }));
  }
  backup.snaps[0].d.interval = 0;
  assert.throws(() => restoreBackup(backup));
});
test('Excel – format SSU, kode sebagai teks dan ID HIBRO tidak ikut diekspor', async () => {
  const d = demo();
  d.staff[0].id = '=2+3';
  d.staff[0].sourceId = 'private-id';
  const xml = await workbook(d).text();
  assert.ok(!xml.includes('Pola lama'));
  for (const sheet of [
    'Pegawai',
    'Referensi',
    'Uji30',
    'Hasil',
    'Jabatan',
    'Matriks',
    'Anggaran',
    'Asumsi',
  ])
    assert.ok(xml.includes('name="' + sheet + '"'));
  assert.ok(xml.includes('<t>=2+3</t>'));
  assert.ok(!xml.includes('private-id'));
  assert.ok(!(await workbook(d, true).text()).includes('HS-002'));
  await assert.rejects(readWorkbook(new Blob(['invalid']), d), /xlsx/);
});
