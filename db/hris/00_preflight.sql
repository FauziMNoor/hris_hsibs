-- ============================================================================
-- HRIS HSIBoardingSchool
-- 00 — Pemeriksaan awal (READ-ONLY)
-- ============================================================================
-- Jalankan ini lebih dulu. Semua query di bawah hanya membaca katalog.
-- Tidak ada DDL/DML dan tidak menyentuh data HIBRO.
--
-- Periksa semua status `MISSING`/`PERIKSA` sebelum integrasi Supabase.
-- Pemeriksaan ini melengkapi Q1–Q15; tidak membuktikan cakupan atau izin akses.
-- ============================================================================

select current_setting('server_version_num')::integer >= 150000 as hris_supported_version;
select to_regprocedure('auth.uid()') is not null as hris_auth_uid_available;
select to_regprocedure('auth.jwt()') is not null
   and to_regclass('auth.mfa_factors') is not null
   and has_table_privilege(to_regclass('auth.mfa_factors'), 'SELECT') as hris_mfa_available;

-- A. Tabel sumber untuk integrasi harus ada.
select
  t.name as required_table,
  case when c.relname is null then 'MISSING' else 'ok' end as status
from (values
  ('kepegawaian'), ('jabatan'), ('cabang'), ('bidang'),
  ('kepegawaian_cabang'), ('kepegawaian_kontrak'),
  ('kesiswaan'), ('kelas'), ('rombel'), ('asrama'), ('tahun_ajaran'),
  ('akademik_jadwal'), ('akademik_setting_jp'), ('akademik_kalender'),
  ('penugasan_musyrif'), ('users_hibro')
) as t(name)
left join pg_class c
  on c.relname = t.name
 and c.relnamespace = 'public'::regnamespace
 and c.relkind in ('r','v','m','p')
order by 2 desc, 1;

-- B. Tipe ID yang direncanakan untuk referensi master HRIS.
select
  v.table_name,
  v.column_name,
  c.udt_name,
  case when c.column_name is null then 'MISSING'
       when c.udt_name = 'uuid' then 'ok' else 'PERIKSA' end as status
from (values
  ('kepegawaian','id'), ('kepegawaian','jabatan_id'), ('jabatan','id'),
  ('cabang','id'), ('bidang','id'), ('kelas','id'), ('rombel','id'),
  ('asrama','id'), ('tahun_ajaran','id'), ('kesiswaan','id'),
  ('kesiswaan','cabang_id'), ('kesiswaan','kelas_id'), ('kesiswaan','rombel_id'),
  ('kesiswaan','asrama_id'), ('kesiswaan','tahun_ajaran_id'),
  ('users_hibro','id'), ('users_hibro','kepegawaian_id')
) as v(table_name, column_name)
left join information_schema.columns c
  on c.table_schema = 'public' and c.table_name = v.table_name and c.column_name = v.column_name
order by 1, 2;

-- C. Kolom yang wajib ada untuk join dan snapshot.
select
  v.table_name,
  v.column_name,
  case when c.column_name is null then 'MISSING' else 'ok' end as status
from (values
  ('kepegawaian','id'), ('kepegawaian','tanggal_awal_masuk'), ('kepegawaian','tmt_pengangkatan'),
  ('kepegawaian','jabatan_id'), ('kepegawaian','cabang'),
  ('kepegawaian_cabang','kepegawaian_id'), ('kepegawaian_cabang','cabang_id'),
  ('kepegawaian_kontrak','kepegawaian_id'), ('kepegawaian_kontrak','gaji_kontrak'),
  ('kepegawaian_kontrak','tunjangan'), ('kepegawaian_kontrak','tanggal_mulai'),
  ('kepegawaian_kontrak','tanggal_selesai'),
  ('kepegawaian_pendidikan_formal','kepegawaian_id'), ('kepegawaian_pendidikan_formal','jenjang'),
  ('kesiswaan','id'), ('kesiswaan','cabang_id'), ('kesiswaan','tahun_ajaran_id'),
  ('kesiswaan','tanggal_keluar'),
  ('akademik_jadwal','guru_id'), ('akademik_jadwal','jp_mulai'), ('akademik_jadwal','jp_selesai'),
  ('akademik_jadwal','cabang_id'), ('akademik_jadwal','tahun_ajaran_id'),
  ('akademik_setting_jp','durasi_menit'), ('akademik_setting_jp','tahun_ajaran_id'),
  ('akademik_kalender','tanggal_mulai'), ('akademik_kalender','tanggal_selesai'),
   ('akademik_kalender','tipe'), ('akademik_kalender','is_hari_efektif'),
  ('penugasan_musyrif','kepegawaian_id'), ('penugasan_musyrif','asrama_id'),
  ('users_hibro','id'), ('users_hibro','kepegawaian_id'), ('users_hibro','is_active')
) as v(table_name, column_name)
left join information_schema.columns c
  on c.table_schema = 'public'
 and c.table_name = v.table_name
 and c.column_name = v.column_name
order by 3 desc, 1, 2;

-- D. Instalasi baru memerlukan schema hris belum ada (hasil harus nol baris).
select
  n.nspname as schema_name,
  count(c.oid) as object_count
from pg_namespace n
left join pg_class c on c.relnamespace = n.oid
where n.nspname = 'hris'
group by n.nspname;

-- E. Inventaris event trigger yang dapat bereaksi terhadap DDL di semua schema.
-- Tinjau trigger aktif di proyek tujuan sebelum menjalankan instalasi.
select evtname, evtevent, evtenabled, evttags, evtfoid::regprocedure as handler
from pg_catalog.pg_event_trigger
where evtenabled <> 'D'
order by evtevent, evtname;
