#!/usr/bin/env node
/**
 * Kumpulkan kandidat nama kolom dari seluruh file SQL lokal HIBRO.
 * Hasilnya dipakai probe-schema-lanjutan.mjs untuk menguji mana yang benar-benar
 * ada di database. Ini hanya usulan nama; otoritas tetap schema live.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = 'D:\\hibro';
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next']);

const TARGETS = [
  'kepegawaian', 'jabatan', 'bidang', 'cabang', 'kepegawaian_cabang', 'kepegawaian_bidang',
  'kepegawaian_pendidikan_formal', 'kepegawaian_pendidikan_informal', 'kepegawaian_kontrak',
  'users_hibro', 'user_roles', 'kesiswaan', 'kesiswaan_history', 'kelas', 'rombel', 'asrama',
  'tahun_ajaran', 'akademik_guru_mapel', 'akademik_jadwal', 'akademik_setting_jp',
  'akademik_kalender', 'penugasan_musyrif',
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const p = join(dir, entry);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, out);
    else if (extname(p).toLowerCase() === '.sql') out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const candidates = Object.fromEntries(TARGETS.map((t) => [t, new Set()]));
const sources = Object.fromEntries(TARGETS.map((t) => [t, new Set()]));
const IGNORE = /^(primary|unique|constraint|foreign|check|exclude|like|--|\/\/)/i;

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const rel = file.replace(ROOT + '\\', '');

  // CREATE TABLE [IF NOT EXISTS] [public.]<table> ( ... );
  const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?"?([a-z0-9_]+)"?\s*\(/gi;
  let m;
  while ((m = createRe.exec(text))) {
    const table = m[1].toLowerCase();
    if (!candidates[table]) continue;
    // Ambil isi kurung seimbang
    let i = createRe.lastIndex;
    let depth = 1;
    let body = '';
    while (i < text.length && depth > 0) {
      const ch = text[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth > 0) body += ch;
      i++;
    }
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || IGNORE.test(line)) continue;
      const col = line.match(/^"?([a-z0-9_]+)"?\s+/i);
      if (col) {
        candidates[table].add(col[1].toLowerCase());
        sources[table].add(rel);
      }
    }
  }

  // ALTER TABLE [public.]<table> ADD COLUMN [IF NOT EXISTS] <col>
  const alterRe = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?"?([a-z0-9_]+)"?[\s\S]{0,80}?ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z0-9_]+)"?/gi;
  while ((m = alterRe.exec(text))) {
    const table = m[1].toLowerCase();
    if (!candidates[table]) continue;
    candidates[table].add(m[2].toLowerCase());
    sources[table].add(rel);
  }
}

const result = {};
for (const t of TARGETS) {
  result[t] = {
    candidates: [...candidates[t]].sort(),
    sources: [...sources[t]].sort().slice(0, 12),
    source_count: sources[t].size,
  };
}

writeFileSync(join(HERE, 'kolom-kandidat-sql.json'), `${JSON.stringify(result, null, 2)}\n`);

console.log(`SQL dipindai: ${files.length}`);
for (const t of TARGETS) {
  console.log(`${t} (${result[t].candidates.length} kandidat, ${result[t].source_count} file): ${result[t].candidates.join(', ')}`);
}
