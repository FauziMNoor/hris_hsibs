#!/usr/bin/env node
/**
 * Verifikasi struktur schema HIBRO lewat PostgREST (read-only, anon key).
 *
 * Yang dibuktikan:
 *   - tabel/view ada di schema public yang diekspos PostgREST
 *   - kolom tertentu ada (PostgREST memvalidasi kolom sebelum RLS)
 *   - relasi/FK dikenali PostgREST (embed `alias:kolom(...)`)
 *   - jumlah baris yang TERLIHAT oleh role anon (bukan total tabel)
 *
 * Yang TIDAK dibuktikan:
 *   - isi baris pada tabel yang dilindungi RLS
 *   - tipe kolom, constraint, index, trigger, policy, grant
 *   - kelengkapan/nilai data produksi
 * Verifikasi tipe/constraint/data memerlukan SQL Editor (lihat VERIFIKASI-SQL.sql).
 *
 * Jalankan: node probe-schema.mjs
 * Sumber kredensial: D:\hibro\.env (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = process.env.HIBRO_ENV ?? 'D:\\hibro\\.env';
const CONCURRENCY = 6;

function loadEnv(path) {
  const out = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = loadEnv(ENV_PATH);
const URL_BASE = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;
if (!URL_BASE || !KEY) throw new Error('VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY tidak ditemukan');

const HEADERS = {
  apikey: KEY,
  Authorization: `Bearer ${KEY}`,
  'Accept-Profile': 'public',
  Prefer: 'count=exact',
};

async function get(path) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: HEADERS });
  let body = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text.slice(0, 300);
    }
  }
  const range = res.headers.get('content-range') ?? '';
  const total = range.includes('/') ? range.split('/')[1] : null;
  return {
    status: res.status,
    ok: res.ok,
    code: body && typeof body === 'object' && !Array.isArray(body) ? body.code : null,
    message: body && typeof body === 'object' && !Array.isArray(body) ? body.message : null,
    total,
    body,
  };
}

// ---------------------------------------------------------------------------
// Target: tabel/view + kolom yang dipakai blueprint integrasi HRIS.
// Kolom yang tidak ada TIDAK otomatis berarti tidak dipakai kode; artinya
// pemetaan field harus disesuaikan / nama kolom di source berbeda.
// ---------------------------------------------------------------------------
const TABLES = {
  kepegawaian: [
    'id', 'nip_hsinikn', 'nip_hsi', 'nip_nasional', 'nama_lengkap', 'nama_panggilan',
    'tempat_lahir', 'tanggal_lahir', 'jenis_kelamin', 'agama', 'no_hp', 'email',
    'jabatan', 'jabatan_id', 'status', 'tanggal_awal_masuk', 'tmt_pengangkatan',
    'tanggal_masuk', 'tanggal_keluar', 'sumber_gaji', 'cabang', 'bidang', 'foto_url',
    'atasan_langsung_id', 'user_id', 'created_at', 'updated_at',
  ],
  jabatan: ['id', 'kode_jabatan', 'jabatan', 'cabang_id', 'sort_order', 'status'],
  bidang: ['id', 'kode_bidang', 'bidang', 'sort_order'],
  cabang: ['id', 'cabang', 'status'],
  kepegawaian_cabang: ['id', 'kepegawaian_id', 'cabang_id', 'is_primary', 'created_at'],
  kepegawaian_bidang: ['id', 'kepegawaian_id', 'bidang_id', 'is_primary', 'is_kepala'],
  kepegawaian_pendidikan_formal: [
    'id', 'kepegawaian_id', 'jenjang', 'jurusan', 'nama_institusi', 'tahun_lulus', 'ipk',
  ],
  kepegawaian_pendidikan_informal: ['id', 'kepegawaian_id', 'jenis', 'nama', 'tahun'],
  kepegawaian_kontrak: [
    'id', 'kepegawaian_id', 'nomor_kontrak', 'jenis_kontrak', 'tanggal_mulai',
    'tanggal_selesai', 'durasi_bulan', 'gaji_kontrak', 'tunjangan', 'status',
  ],
  users_hibro: ['id', 'kepegawaian_id', 'role', 'is_active', 'nama_lengkap', 'email'],
  user_roles: ['id', 'user_id', 'role', 'created_at'],
  kesiswaan: [
    'id', 'nis', 'nama_lengkap', 'status', 'kelas_id', 'rombel_id', 'asrama_id',
    'cabang_id', 'jenis_kelamin', 'tanggal_masuk', 'tanggal_keluar', 'angkatan_id',
  ],
  kesiswaan_history: [
    'id', 'kesiswaan_id', 'tahun_ajaran_id', 'kelas_id', 'rombel_id', 'asrama_id',
    'cabang_id', 'angkatan_id', 'status', 'catatan', 'created_at',
  ],
  kelas: ['id', 'nama_kelas', 'cabang_id', 'status', 'tingkat'],
  rombel: ['id', 'rombel', 'kelas', 'kelas_id', 'cabang_id', 'status', 'tahun_ajaran_id', 'kapasitas'],
  asrama: ['id', 'asrama', 'cabang', 'cabang_id', 'kapasitas', 'status'],
  tahun_ajaran: ['id', 'tahun_ajaran', 'status', 'is_archived', 'tanggal_mulai', 'tanggal_selesai', 'semester'],
  akademik_guru_mapel: [
    'id', 'kepegawaian_id', 'mata_pelajaran_id', 'tahun_ajaran_id', 'rombel_id', 'is_active',
  ],
  akademik_jadwal: [
    'id', 'guru_id', 'mata_pelajaran_id', 'rombel_id', 'tahun_ajaran_id', 'minggu_ke',
    'hari_ke', 'jp_mulai', 'jp_selesai', 'is_active', 'schedule_date', 'cabang_id',
  ],
  akademik_setting_jp: [
    'id', 'tahun_ajaran_id', 'cabang_id', 'kategori_id', 'jam_mulai', 'jam_selesai', 'jp_ke',
  ],
  akademik_kalender: [
    'id', 'tahun_ajaran_id', 'cabang_id', 'judul', 'tipe', 'tanggal_mulai', 'tanggal_selesai',
    'kelas_ids', 'is_libur_nasional',
  ],
  penugasan_musyrif: [
    'id', 'kepegawaian_id', 'kelas_id', 'tingkat_kelas', 'asrama_id', 'cabang_id',
    'tahun_ajaran_id', 'status', 'catatan', 'created_at',
  ],
  v_penugasan_musyrif: [
    'id', 'kepegawaian_id', 'nama_musyrif', 'kelas', 'tingkat_kelas', 'asrama', 'cabang',
    'tahun_ajaran_id', 'status',
  ],
};

// Kandidat tabel penggajian: dipakai menguji klaim "nominal gaji tidak ditemukan
// di HIBRO". Nama yang tidak ada hanya berarti nama itu tidak dipakai; bukan bukti
// tidak ada tabel payroll dengan nama lain.
const PAYROLL_CANDIDATES = [
  'kepegawaian_gaji', 'penggajian', 'payroll', 'slip_gaji', 'gaji', 'kepegawaian_upah',
  'kepegawaian_payroll', 'hris_upah', 'riwayat_gaji',
];

// Relasi: embed PostgREST hanya berhasil jika FK dikenali schema cache.
const RELATIONS = [
  ['kepegawaian', 'jabatan_rel:jabatan_id(jabatan)'],
  ['kepegawaian', 'atasan_rel:atasan_langsung_id(nama_lengkap)'],
  ['kepegawaian_cabang', 'cabang:cabang_id(cabang)'],
  ['kepegawaian_bidang', 'bidang:bidang_id(bidang)'],
  ['kepegawaian_pendidikan_formal', 'kepegawaian:kepegawaian_id(nama_lengkap)'],
  ['kepegawaian_kontrak', 'kepegawaian:kepegawaian_id(nama_lengkap)'],
  ['users_hibro', 'kepegawaian:kepegawaian_id(nama_lengkap)'],
  ['kesiswaan', 'kelas:kelas_id(nama_kelas)'],
  ['kesiswaan', 'rombel:rombel_id(rombel)'],
  ['kesiswaan', 'asrama:asrama_id(asrama)'],
  ['kesiswaan', 'cabang:cabang_id(cabang)'],
  ['kesiswaan_history', 'kesiswaan:kesiswaan_id(nis)'],
  ['kesiswaan_history', 'kelas:kelas_id(nama_kelas)'],
  ['kesiswaan_history', 'asrama:asrama_id(asrama)'],
  ['rombel', 'cabang:cabang_id(cabang)'],
  ['kelas', 'cabang:cabang_id(cabang)'],
  ['asrama', 'cabang:cabang_id(cabang)'],
  ['akademik_guru_mapel', 'kepegawaian:kepegawaian_id(nama_lengkap)'],
  ['akademik_guru_mapel', 'mata_pelajaran:mata_pelajaran_id(nama)'],
  ['akademik_guru_mapel', 'tahun_ajaran:tahun_ajaran_id(tahun_ajaran)'],
  ['akademik_guru_mapel', 'rombel:rombel_id(rombel)'],
  ['akademik_jadwal', 'guru:guru_id(nama_lengkap)'],
  ['akademik_jadwal', 'rombel:rombel_id(rombel)'],
  ['akademik_jadwal', 'mata_pelajaran:mata_pelajaran_id(nama)'],
  ['penugasan_musyrif', 'kepegawaian:kepegawaian_id(nama_lengkap)'],
  ['penugasan_musyrif', 'asrama:asrama_id(asrama)'],
];

async function pool(items, worker) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await worker(items[idx], idx);
      }
    })
  );
  return out;
}

function classify(err) {
  if (!err) return 'ok';
  if (err.code === 'PGRST205') return 'table-missing';
  if (err.code === '42703') return 'column-missing';
  if (err.code === 'PGRST200') return 'relation-missing';
  return `error:${err.code ?? 'unknown'}`;
}

const report = {
  generated_at: new Date().toISOString(),
  project_ref: new URL(URL_BASE).hostname.split('.')[0],
  method: 'PostgREST read-only probe (anon key)',
  limits: [
    'Jumlah baris = yang terlihat role anon, bukan total tabel',
    'Tipe kolom, constraint, FK arah, index, trigger, policy tidak terlihat',
    'Kolom yang tidak ada di probe bisa berarti nama berbeda, bukan tidak dipakai',
  ],
  tables: [],
  payroll_candidates: [],
  relations: [],
};

console.log(`Probe ${Object.keys(TABLES).length} tabel/view + ${RELATIONS.length} relasi...`);

const tableNames = Object.keys(TABLES);
const tableMeta = await pool(tableNames, async (name) => {
  const res = await get(`${name}?select=*&limit=0`);
  return { name, status: res.status, code: res.code, message: res.message, total: res.total, exists: res.ok };
});

const columnProbes = [];
for (const t of tableMeta) {
  if (!t.exists) continue;
  for (const col of TABLES[t.name]) columnProbes.push({ table: t.name, col });
}

const columnResults = await pool(columnProbes, async ({ table, col }) => {
  const res = await get(`${table}?select=${encodeURIComponent(col)}&limit=0`);
  return { table, column: col, status: res.status, code: res.code, exists: res.ok };
});

for (const t of tableMeta) {
  const cols = columnResults.filter((c) => c.table === t.name);
  report.tables.push({
    name: t.name,
    exists: t.exists,
    error: t.exists ? null : classify(t),
    error_message: t.exists ? null : t.message,
    visible_rows: t.exists ? Number(t.total) : null,
    columns_present: cols.filter((c) => c.exists).map((c) => c.column),
    columns_absent: cols.filter((c) => !c.exists).map((c) => c.column),
  });
}

const payroll = await pool(PAYROLL_CANDIDATES, async (name) => {
  const res = await get(`${name}?select=*&limit=0`);
  return { name, exists: res.ok, status: res.status, code: res.code, total: res.total };
});
report.payroll_candidates = payroll;

const relResults = await pool(RELATIONS, async ([table, embed]) => {
  const res = await get(`${table}?select=${embed}&limit=0`);
  return {
    table,
    embed,
    ok: res.ok,
    status: res.status,
    code: res.code,
    message: res.message,
  };
});
report.relations = relResults;

writeFileSync(join(HERE, 'schema-probe-report.json'), `${JSON.stringify(report, null, 2)}\n`);

// ---------------------------------------------------------------------------
// Ringkasan konsol
// ---------------------------------------------------------------------------
const present = report.tables.filter((t) => t.exists);
const missing = report.tables.filter((t) => !t.exists);
console.log(`\nTabel/view ada: ${present.length}/${report.tables.length}`);
for (const t of present) {
  const abs = t.columns_absent.length ? ` | kolom tidak ada: ${t.columns_absent.join(', ')}` : '';
  console.log(`  OK  ${t.name} (visible_rows=${t.visible_rows})${abs}`);
}
for (const t of missing) console.log(`  --  ${t.name} (${t.error}: ${t.error_message})`);

console.log('\nRelasi/FK dikenali:');
for (const r of report.relations) {
  console.log(`  ${r.ok ? 'OK ' : '-- '} ${r.table}.${r.embed}${r.ok ? '' : ` (${r.code})`}`);
}

console.log('\nKandidat tabel penggajian:');
for (const p of report.payroll_candidates) {
  console.log(`  ${p.exists ? 'ADA ' : '--  '} ${p.name}${p.exists ? ` (visible_rows=${p.total})` : ''}`);
}

console.log('\nLaporan JSON: schema-probe-report.json');
