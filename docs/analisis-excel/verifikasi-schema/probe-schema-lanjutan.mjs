#!/usr/bin/env node
/**
 * Probe lanjutan: uji SEMUA kandidat kolom (dari SQL lokal + dugaan tambahan)
 * terhadap schema live, dan ambil daftar kolom otoritatif untuk tabel yang
 * barisnya terbaca anon (select=* pada 1 baris).
 *
 * Output: schema-live-kolom.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENV_PATH = process.env.HIBRO_ENV ?? 'D:\\hibro\\.env';
const CONCURRENCY = 6;

const env = Object.fromEntries(
  readFileSync(ENV_PATH, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')])
);
const URL_BASE = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;
const HEADERS = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Accept-Profile': 'public' };

async function get(path) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, { headers: HEADERS });
  const text = await res.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text.slice(0, 200);
    }
  }
  return { status: res.status, ok: res.ok, body, code: body?.code ?? null };
}

// Dugaan tambahan untuk kolom yang belum ketemu namanya di SQL lokal.
const EXTRA = {
  kepegawaian: ['nip', 'nik', 'tanggal_berhenti', 'tanggal_resign', 'tanggal_mulai_kerja', 'status_aktif'],
  kepegawaian_pendidikan_formal: [
    'program_studi', 'gelar', 'nilai', 'tahun_masuk', 'kota', 'file_ijazah', 'ijazah_url',
    'akreditasi', 'institusi', 'nama_institusi', 'jurusan', 'ipk',
  ],
  kepegawaian_pendidikan_informal: [
    'nama_kegiatan', 'kegiatan', 'penyelenggara', 'sertifikat', 'file_sertifikat',
    'keterangan', 'jenis_kegiatan', 'jenis', 'nama',
  ],
  user_roles: ['role_key', 'role_name', 'role', 'roles', 'nama_role'],
  rombel: ['tahun_ajaran', 'kapasitas', 'jumlah_siswa', 'wali_kelas_id', 'tingkat'],
  akademik_setting_jp: ['jp', 'sesi', 'urutan', 'nama', 'is_active', 'durasi_menit'],
  kesiswaan: ['tanggal_masuk', 'tanggal_daftar', 'tgl_masuk', 'tanggal_bergabung'],
  jabatan: ['level', 'grade', 'kategori', 'is_active'],
  tahun_ajaran: ['semester', 'is_active'],
  kepegawaian_kontrak: ['nominal', 'upah', 'periode'],
  penugasan_musyrif: ['kelas', 'jumlah_santri', 'shift'],
  asrama: ['jenis_kelamin', 'gedung'],
  kelas: ['tingkat', 'urutan'],
};

const TABLES_EXTRA = [
  'kepegawaian_tunjangan', 'kepegawaian_potongan', 'absensi_pegawai', 'presensi_pegawai',
  'kepegawaian_absensi', 'v_kepegawaian', 'v_kepegawaian_lengkap',
];

const candidates = JSON.parse(readFileSync(join(HERE, 'kolom-kandidat-sql.json'), 'utf8'));

async function pool(items, worker) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await worker(items[idx]);
      }
    })
  );
  return out;
}

const tables = [...new Set([...Object.keys(candidates), ...Object.keys(EXTRA), ...TABLES_EXTRA])];

const tableExists = await pool(tables, async (t) => {
  const res = await get(`${t}?select=*&limit=0`);
  return { table: t, exists: res.ok, code: res.code, status: res.status };
});

const probes = [];
for (const t of tableExists) {
  if (!t.exists) continue;
  const cols = new Set([...(candidates[t.table]?.candidates ?? []), ...(EXTRA[t.table] ?? [])]);
  for (const col of cols) probes.push({ table: t.table, column: col });
}

const colResults = await pool(probes, async ({ table, column }) => {
  const res = await get(`${table}?select=${encodeURIComponent(column)}&limit=0`);
  return { table, column, exists: res.ok, code: res.code };
});

// Kolom otoritatif dari baris nyata (hanya tabel yang terbaca anon).
const sampleKeys = await pool(
  tableExists.filter((t) => t.exists),
  async ({ table }) => {
    const res = await get(`${table}?select=*&limit=1`);
    const row = Array.isArray(res.body) ? res.body[0] : null;
    return { table, sampled: Boolean(row), keys: row ? Object.keys(row).sort() : [] };
  }
);

const out = { generated_at: new Date().toISOString(), tables: [] };
for (const t of tableExists) {
  const cols = colResults.filter((c) => c.table === t.table);
  const sample = sampleKeys.find((s) => s.table === t.table);
  out.tables.push({
    name: t.table,
    exists: t.exists,
    code: t.exists ? null : t.code,
    sampled_row: sample?.sampled ?? false,
    live_columns: cols.filter((c) => c.exists).map((c) => c.column).sort(),
    absent_candidates: cols.filter((c) => !c.exists).map((c) => c.column).sort(),
    sample_keys: sample?.keys ?? [],
    sql_candidate_count: candidates[t.table]?.candidates.length ?? 0,
  });
}

writeFileSync(join(HERE, 'schema-live-kolom.json'), `${JSON.stringify(out, null, 2)}\n`);

for (const t of out.tables) {
  if (!t.exists) {
    console.log(`-- ${t.name} TIDAK ADA (${t.code})`);
    continue;
  }
  const authoritative = t.sampled_row ? ` | otoritatif(${t.sample_keys.length} kolom): ${t.sample_keys.join(', ')}` : '';
  console.log(`\n## ${t.name}`);
  console.log(`   ada (${t.live_columns.length}): ${t.live_columns.join(', ')}`);
  if (t.absent_candidates.length) console.log(`   tidak ada: ${t.absent_candidates.join(', ')}`);
  if (authoritative) console.log(`  ${authoritative}`);
}
