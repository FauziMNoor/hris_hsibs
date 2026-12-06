#!/usr/bin/env node
/**
 * Probe penutup: kolom yang belum teruji, tabel role, kolom absensi pegawai,
 * dan hitungan keterbacaan anon (indikasi RLS) tanpa menampilkan nilai pribadi.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(
  readFileSync('D:\\hibro\\.env', 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')])
);
const URL_BASE = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;
const HEADERS = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Accept-Profile': 'public', Prefer: 'count=exact' };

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
  const range = res.headers.get('content-range') ?? '';
  return { status: res.status, ok: res.ok, body, code: body?.code ?? null, total: range.split('/')[1] ?? null };
}

async function pool(items, worker, n = 6) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await worker(items[idx]);
      }
    })
  );
  return out;
}

const out = { generated_at: new Date().toISOString(), columns: [], roles: [], absensi: [], exposure: [] };

// 1. Kolom yang terlewat dari probe sebelumnya
const MISSED = {
  penugasan_musyrif: ['tingkat_kelas', 'kelas', 'kelas_id'],
  v_penugasan_musyrif: ['id', 'kepegawaian_id', 'nama_musyrif', 'kelas', 'tingkat_kelas', 'asrama', 'cabang', 'tahun_ajaran_id', 'status'],
  akademik_setting_jp: ['jp_ke', 'tipe', 'is_active'],
  kepegawaian: ['bidang', 'nip_hsinikn', 'nip_nasional'],
  kesiswaan: ['tanggal_masuk'],
  rombel: ['tahun_ajaran_id', 'kelas_id', 'kapasitas'],
  user_roles: ['role'],
  jabatan: ['sort_order', 'status'],
  tahun_ajaran: ['semester'],
  kelas: ['tingkat'],
  kepegawaian_pendidikan_formal: ['jurusan', 'nama_institusi', 'ipk'],
  kepegawaian_pendidikan_informal: ['jenis', 'nama'],
};
for (const [table, cols] of Object.entries(MISSED)) {
  for (const column of cols) {
    const res = await get(`${table}?select=${encodeURIComponent(column)}&limit=0`);
    out.columns.push({ table, column, exists: res.ok, code: res.code });
  }
}

// 2. Tabel role: cari nama tabel yang dirujuk user_roles.role_id
const roleTables = ['roles', 'role', 'master_role', 'hibro_roles', 'app_roles', 'user_role', 'role_permissions'];
const roleProbe = await pool(roleTables, async (t) => {
  const res = await get(`${t}?select=*&limit=0`);
  return { table: t, exists: res.ok, code: res.code };
});
out.roles = roleProbe;

// 3. Coba embed role_id untuk melihat tabel tujuannya (jika relasi dikenali)
const embedRole = await get('user_roles?select=role:role_id(*)&limit=0');
out.roles.push({ table: 'user_roles', embed: 'role:role_id(*)', ok: embedRole.ok, code: embedRole.code, message: embedRole.body?.message ?? null });

// 4. Kolom absensi pegawai (tabel ada, 0 baris terlihat)
const absCols = ['id', 'kepegawaian_id', 'tanggal', 'status', 'jam_masuk', 'jam_keluar', 'keterangan', 'jenis', 'shift_id', 'created_at', 'updated_at', 'lokasi', 'sumber'];
for (const column of absCols) {
  const res = await get(`absensi_pegawai?select=${encodeURIComponent(column)}&limit=0`);
  out.absensi.push({ column, exists: res.ok, code: res.code });
}

// 5. Keterbacaan anon = indikasi kebijakan RLS (hanya hitungan, bukan nilai)
const exposureTargets = [
  ['users_hibro', null],
  ['users_hibro', 'email'],
  ['users_hibro', 'no_hp'],
  ['users_hibro', 'kepegawaian_id'],
  ['kesiswaan', null],
  ['kesiswaan', 'nik'],
  ['kesiswaan', 'alamat_domisili'],
  ['asrama', null],
  ['kelas', null],
  ['tahun_ajaran', null],
  ['v_penugasan_musyrif', null],
  ['kepegawaian', null],
  ['kepegawaian_kontrak', null],
  ['absensi_pegawai', null],
];
for (const [table, col] of exposureTargets) {
  const filter = col ? `&${col}=not.is.null` : '';
  const res = await get(`${table}?select=id&limit=0${filter}`);
  out.exposure.push({ table, field: col ?? '(semua)', visible_rows: res.ok ? Number(res.total) : null, status: res.status });
}

writeFileSync(join(HERE, 'schema-probe-final.json'), `${JSON.stringify(out, null, 2)}\n`);

console.log('Kolom terlewat:');
for (const c of out.columns) console.log(`  ${c.exists ? 'ADA ' : '--  '} ${c.table}.${c.column}`);
console.log('\nTabel role:');
for (const r of out.roles) console.log(`  ${r.ok ? 'ADA ' : '--  '} ${r.table} ${r.embed ? r.embed + ' ' + (r.code ?? '') : ''}`);
console.log('\nAbsensi pegawai:');
console.log('  ada: ' + out.absensi.filter((a) => a.exists).map((a) => a.column).join(', '));
console.log('\nKeterbacaan anon:');
for (const e of out.exposure) console.log(`  ${e.table}.${e.field} = ${e.visible_rows}`);
