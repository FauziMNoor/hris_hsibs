-- ============================================================================
-- VERIFIKASI SCHEMA & KELENGKAPAN DATA HIBRO UNTUK HRIS
-- ============================================================================
-- Sifat   : READ-ONLY (hanya SELECT dari katalog & tabel). Tidak ada DDL/DML.
-- Cara    : Supabase Dashboard -> SQL Editor -> tempel SATU blok (Q1..Q14),
--           Run, lalu salin hasilnya. Setiap blok menghasilkan SATU result set
--           berkolom (bagian, item, nilai) agar mudah ditempel balik.
-- Alasan  : anon key + PostgREST hanya membuktikan nama tabel/kolom/FK.
--           Tipe, constraint, index, RLS, dan ISI DATA perlu SQL Editor.
-- Jangan  : jangan jalankan blok ini lewat aplikasi/anon key.
-- ============================================================================


-- ============================================================================
-- Q1. DAFTAR KOLOM LIVE (otoritatif: tipe, nullable, default)
-- ============================================================================
SELECT 'kolom' AS bagian,
       c.table_name || '.' || c.column_name AS item,
       c.data_type
         || COALESCE('(' || c.character_maximum_length || ')', '')
         || ' nullable=' || c.is_nullable
         || COALESCE(' default=' || c.column_default, '') AS nilai
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN (
    'kepegawaian', 'jabatan', 'bidang', 'cabang', 'kepegawaian_cabang', 'kepegawaian_bidang',
    'kepegawaian_pendidikan_formal', 'kepegawaian_pendidikan_informal', 'kepegawaian_kontrak',
    'users_hibro', 'user_roles', 'kesiswaan', 'kesiswaan_history', 'kelas', 'rombel', 'asrama',
    'tahun_ajaran', 'akademik_guru_mapel', 'akademik_jadwal', 'akademik_setting_jp',
    'akademik_kalender', 'penugasan_musyrif', 'absensi_pegawai'
  )
ORDER BY c.table_name, c.ordinal_position;


-- ============================================================================
-- Q2. PRIMARY KEY / UNIQUE / FOREIGN KEY / CHECK
-- ============================================================================
SELECT 'constraint' AS bagian,
       rel.relname || ' :: ' || con.conname AS item,
       con.contype::text
         || ' -> ' || COALESCE(confrel.relname, '-')
         || ' | ' || pg_get_constraintdef(con.oid) AS nilai
FROM pg_constraint con
JOIN pg_class rel ON rel.oid = con.conrelid
JOIN pg_namespace n ON n.oid = rel.relnamespace
LEFT JOIN pg_class confrel ON confrel.oid = con.confrelid
WHERE n.nspname = 'public'
  AND rel.relname IN (
    'kepegawaian', 'jabatan', 'bidang', 'cabang', 'kepegawaian_cabang', 'kepegawaian_bidang',
    'kepegawaian_pendidikan_formal', 'kepegawaian_pendidikan_informal', 'kepegawaian_kontrak',
    'users_hibro', 'user_roles', 'kesiswaan', 'kesiswaan_history', 'kelas', 'rombel', 'asrama',
    'tahun_ajaran', 'akademik_guru_mapel', 'akademik_jadwal', 'akademik_setting_jp',
    'akademik_kalender', 'penugasan_musyrif', 'absensi_pegawai'
  )
ORDER BY rel.relname, con.contype, con.conname;


-- ============================================================================
-- Q3. INDEX
-- ============================================================================
SELECT 'index' AS bagian,
       tablename || ' :: ' || indexname AS item,
       indexdef AS nilai
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'kepegawaian', 'kesiswaan', 'kesiswaan_history', 'akademik_jadwal', 'akademik_guru_mapel',
    'penugasan_musyrif', 'kepegawaian_kontrak', 'absensi_pegawai'
  )
ORDER BY tablename, indexname;


-- ============================================================================
-- Q4. RLS + POLICY
-- ============================================================================
SELECT 'rls' AS bagian,
       c.relname AS item,
       'rls=' || c.relrowsecurity || ' force=' || c.relforcerowsecurity AS nilai
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'kepegawaian', 'jabatan', 'bidang', 'cabang', 'kepegawaian_cabang', 'kepegawaian_bidang',
    'kepegawaian_pendidikan_formal', 'kepegawaian_pendidikan_informal', 'kepegawaian_kontrak',
    'users_hibro', 'user_roles', 'kesiswaan', 'kesiswaan_history', 'kelas', 'rombel', 'asrama',
    'tahun_ajaran', 'akademik_guru_mapel', 'akademik_jadwal', 'akademik_setting_jp',
    'akademik_kalender', 'penugasan_musyrif', 'absensi_pegawai'
  )
UNION ALL
SELECT 'policy' AS bagian,
       p.tablename || ' :: ' || p.policyname AS item,
       'cmd=' || p.cmd
         || ' roles=' || array_to_string(p.roles, ',')
         || ' using=' || COALESCE(p.qual, '-')
         || ' check=' || COALESCE(p.with_check, '-') AS nilai
FROM pg_policies p
WHERE p.schemaname = 'public'
  AND p.tablename IN (
    'kepegawaian', 'jabatan', 'bidang', 'cabang', 'kepegawaian_cabang', 'kepegawaian_bidang',
    'kepegawaian_pendidikan_formal', 'kepegawaian_pendidikan_informal', 'kepegawaian_kontrak',
    'users_hibro', 'user_roles', 'kesiswaan', 'kesiswaan_history', 'kelas', 'rombel', 'asrama',
    'tahun_ajaran', 'akademik_guru_mapel', 'akademik_jadwal', 'akademik_setting_jp',
    'akademik_kalender', 'penugasan_musyrif', 'absensi_pegawai'
  )
ORDER BY 1, 2;


-- ============================================================================
-- Q5. HAK AKSES TABEL UNTUK anon / authenticated
-- ============================================================================
SELECT 'grant' AS bagian,
       table_name || ' :: ' || grantee AS item,
       string_agg(privilege_type, ',' ORDER BY privilege_type) AS nilai
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
  AND table_name IN (
    'kepegawaian', 'kepegawaian_kontrak', 'kesiswaan', 'kesiswaan_history', 'users_hibro',
    'user_roles', 'akademik_jadwal', 'penugasan_musyrif', 'absensi_pegawai'
  )
GROUP BY table_name, grantee
ORDER BY table_name, grantee;


-- ============================================================================
-- Q6. KELENGKAPAN DATA KEPEGAWAIAN
-- ============================================================================
SELECT 'kepegawaian' AS bagian, 'total pegawai' AS item, count(*)::text AS nilai
FROM public.kepegawaian
UNION ALL
SELECT 'kepegawaian', 'status=' || COALESCE(status, '(null)'), count(*)::text
FROM public.kepegawaian GROUP BY status
UNION ALL
SELECT 'kepegawaian', 'status_kepegawaian=' || COALESCE(status_kepegawaian, '(null)'), count(*)::text
FROM public.kepegawaian GROUP BY status_kepegawaian
UNION ALL
SELECT 'kepegawaian', 'jabatan_id null', count(*)::text
FROM public.kepegawaian WHERE jabatan_id IS NULL
UNION ALL
SELECT 'kepegawaian', 'jabatan (teks) null', count(*)::text
FROM public.kepegawaian WHERE jabatan IS NULL OR btrim(jabatan) = ''
UNION ALL
SELECT 'kepegawaian', 'jabatan_id null tapi teks terisi', count(*)::text
FROM public.kepegawaian WHERE jabatan_id IS NULL AND jabatan IS NOT NULL AND btrim(jabatan) <> ''
UNION ALL
SELECT 'kepegawaian', 'tanggal_awal_masuk null', count(*)::text
FROM public.kepegawaian WHERE tanggal_awal_masuk IS NULL
UNION ALL
SELECT 'kepegawaian', 'tmt_pengangkatan null', count(*)::text
FROM public.kepegawaian WHERE tmt_pengangkatan IS NULL
UNION ALL
SELECT 'kepegawaian', 'tanggal_awal_masuk > tmt_pengangkatan', count(*)::text
FROM public.kepegawaian WHERE tanggal_awal_masuk > tmt_pengangkatan
UNION ALL
SELECT 'kepegawaian', 'sumber_gaji=' || COALESCE(sumber_gaji, '(null)'), count(*)::text
FROM public.kepegawaian GROUP BY sumber_gaji
UNION ALL
SELECT 'kepegawaian', 'nip_hsi duplikat', count(*)::text
FROM (SELECT nip_hsi FROM public.kepegawaian WHERE nip_hsi IS NOT NULL GROUP BY nip_hsi HAVING count(*) > 1) d
UNION ALL
SELECT 'kepegawaian', 'punya relasi cabang', count(DISTINCT kepegawaian_id)::text
FROM public.kepegawaian_cabang
UNION ALL
SELECT 'kepegawaian', 'punya relasi bidang', count(DISTINCT kepegawaian_id)::text
FROM public.kepegawaian_bidang
UNION ALL
SELECT 'kepegawaian', 'punya pendidikan formal', count(DISTINCT kepegawaian_id)::text
FROM public.kepegawaian_pendidikan_formal
UNION ALL
SELECT 'kepegawaian', 'tanpa pendidikan formal', count(*)::text
FROM public.kepegawaian k
WHERE NOT EXISTS (SELECT 1 FROM public.kepegawaian_pendidikan_formal p WHERE p.kepegawaian_id = k.id)
UNION ALL
SELECT 'kepegawaian', 'jenjang formal=' || COALESCE(jenjang, '(null)'), count(*)::text
FROM public.kepegawaian_pendidikan_formal GROUP BY jenjang
UNION ALL
SELECT 'kepegawaian', 'user_id (kolom lama) terisi', count(*)::text
FROM public.kepegawaian WHERE user_id IS NOT NULL
UNION ALL
SELECT 'kepegawaian', 'tautan users_hibro.kepegawaian_id terisi', count(*)::text
FROM public.users_hibro WHERE kepegawaian_id IS NOT NULL
UNION ALL
SELECT 'kepegawaian', 'tautan users_hibro ke pegawai tak ada', count(*)::text
FROM public.users_hibro u
WHERE u.kepegawaian_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.kepegawaian k WHERE k.id = u.kepegawaian_id);


-- ============================================================================
-- Q7. KONTRAK & NOMINAL (klaim "sumber upah lama")
-- ============================================================================
SELECT 'kontrak' AS bagian, 'total kontrak' AS item, count(*)::text AS nilai
FROM public.kepegawaian_kontrak
UNION ALL
SELECT 'kontrak', 'status=' || COALESCE(status, '(null)'), count(*)::text
FROM public.kepegawaian_kontrak GROUP BY status
UNION ALL
SELECT 'kontrak', 'jenis_kontrak=' || COALESCE(jenis_kontrak, '(null)'), count(*)::text
FROM public.kepegawaian_kontrak GROUP BY jenis_kontrak
UNION ALL
SELECT 'kontrak', 'gaji_kontrak terisi', count(*)::text
FROM public.kepegawaian_kontrak WHERE gaji_kontrak IS NOT NULL
UNION ALL
SELECT 'kontrak', 'tunjangan terisi', count(*)::text
FROM public.kepegawaian_kontrak WHERE tunjangan IS NOT NULL
UNION ALL
SELECT 'kontrak', 'gaji_kontrak=0', count(*)::text
FROM public.kepegawaian_kontrak WHERE gaji_kontrak = 0
UNION ALL
SELECT 'kontrak', 'rentang gaji_kontrak min..max',
       COALESCE(min(gaji_kontrak)::text, '-') || ' .. ' || COALESCE(max(gaji_kontrak)::text, '-')
FROM public.kepegawaian_kontrak
UNION ALL
SELECT 'kontrak', 'pegawai punya >1 kontrak', count(*)::text
FROM (SELECT kepegawaian_id FROM public.kepegawaian_kontrak GROUP BY kepegawaian_id HAVING count(*) > 1) d
UNION ALL
SELECT 'kontrak', 'kontrak aktif bertumpang tindih', count(*)::text
FROM public.kepegawaian_kontrak a
JOIN public.kepegawaian_kontrak b
  ON a.kepegawaian_id = b.kepegawaian_id
 AND a.id < b.id
 AND a.tanggal_mulai <= COALESCE(b.tanggal_selesai, 'infinity'::date)
 AND b.tanggal_mulai <= COALESCE(a.tanggal_selesai, 'infinity'::date);


-- ============================================================================
-- Q8. POPULASI SANTRI: STATUS, RELASI WAJIB, COVERAGE HISTORY
-- ============================================================================
SELECT 'santri' AS bagian, 'total baris kesiswaan' AS item, count(*)::text AS nilai
FROM public.kesiswaan
UNION ALL
SELECT 'santri', 'status=' || COALESCE(status, '(null)'), count(*)::text
FROM public.kesiswaan GROUP BY status
UNION ALL
SELECT 'santri', 'per cabang ' || COALESCE(c.cabang, '(tanpa cabang)'), count(*)::text
FROM public.kesiswaan k
LEFT JOIN public.cabang c ON c.id = k.cabang_id
GROUP BY c.cabang
UNION ALL
SELECT 'santri', 'kelas_id null (aktif)', count(*)::text
FROM public.kesiswaan WHERE status = 'aktif' AND kelas_id IS NULL
UNION ALL
SELECT 'santri', 'rombel_id null (aktif)', count(*)::text
FROM public.kesiswaan WHERE status = 'aktif' AND rombel_id IS NULL
UNION ALL
SELECT 'santri', 'asrama_id null (aktif)', count(*)::text
FROM public.kesiswaan WHERE status = 'aktif' AND asrama_id IS NULL
UNION ALL
SELECT 'santri', 'tahun_ajaran_id null (aktif)', count(*)::text
FROM public.kesiswaan WHERE status = 'aktif' AND tahun_ajaran_id IS NULL
UNION ALL
SELECT 'santri', 'tanggal_keluar terisi', count(*)::text
FROM public.kesiswaan WHERE tanggal_keluar IS NOT NULL
UNION ALL
SELECT 'santri', 'created_at min..max',
       COALESCE(min(created_at)::text, '-') || ' .. ' || COALESCE(max(created_at)::text, '-')
FROM public.kesiswaan
UNION ALL
SELECT 'santri', 'nis duplikat', count(*)::text
FROM (SELECT nis FROM public.kesiswaan WHERE nis IS NOT NULL GROUP BY nis HAVING count(*) > 1) d
UNION ALL
SELECT 'santri', 'history total baris', count(*)::text
FROM public.kesiswaan_history
UNION ALL
SELECT 'santri', 'history siswa unik', count(DISTINCT kesiswaan_id)::text
FROM public.kesiswaan_history
UNION ALL
SELECT 'santri', 'history per TA ' || t.tahun_ajaran, count(h.id)::text
FROM public.tahun_ajaran t
LEFT JOIN public.kesiswaan_history h ON h.tahun_ajaran_id = t.id
GROUP BY t.tahun_ajaran
UNION ALL
SELECT 'santri', 'aktif tanpa history di TA aktif', count(*)::text
FROM public.kesiswaan k
WHERE k.status = 'aktif'
  AND NOT EXISTS (
    SELECT 1 FROM public.kesiswaan_history h
    JOIN public.tahun_ajaran t ON t.id = h.tahun_ajaran_id
    WHERE h.kesiswaan_id = k.id AND t.status = 'aktif'
  )
UNION ALL
SELECT 'santri', 'aktif beda kelas vs history TA aktif', count(*)::text
FROM public.kesiswaan k
JOIN public.kesiswaan_history h ON h.kesiswaan_id = k.id
JOIN public.tahun_ajaran t ON t.id = h.tahun_ajaran_id AND t.status = 'aktif'
WHERE k.status = 'aktif' AND k.kelas_id IS DISTINCT FROM h.kelas_id
UNION ALL
SELECT 'santri', 'aktif beda asrama vs history TA aktif', count(*)::text
FROM public.kesiswaan k
JOIN public.kesiswaan_history h ON h.kesiswaan_id = k.id
JOIN public.tahun_ajaran t ON t.id = h.tahun_ajaran_id AND t.status = 'aktif'
WHERE k.status = 'aktif' AND k.asrama_id IS DISTINCT FROM h.asrama_id
UNION ALL
SELECT 'santri', 'jumlah per kelas (aktif) ' || COALESCE(kl.nama_kelas, '(tanpa kelas)'), count(*)::text
FROM public.kesiswaan k
LEFT JOIN public.kelas kl ON kl.id = k.kelas_id
WHERE k.status = 'aktif'
GROUP BY kl.nama_kelas
UNION ALL
SELECT 'santri', 'jumlah per asrama (aktif) ' || COALESCE(a.asrama, '(tanpa asrama)'), count(*)::text
FROM public.kesiswaan k
LEFT JOIN public.asrama a ON a.id = k.asrama_id
WHERE k.status = 'aktif'
GROUP BY a.asrama;


-- ============================================================================
-- Q9. PENUGASAN GURU / MUSYRIF / JADWAL
-- ============================================================================
SELECT 'penugasan' AS bagian, 'penugasan_musyrif total' AS item, count(*)::text AS nilai
FROM public.penugasan_musyrif
UNION ALL
SELECT 'penugasan', 'musyrif unik', count(DISTINCT kepegawaian_id)::text
FROM public.penugasan_musyrif
UNION ALL
SELECT 'penugasan', 'musyrif tanpa asrama', count(*)::text
FROM public.penugasan_musyrif WHERE asrama_id IS NULL
UNION ALL
SELECT 'penugasan', 'musyrif tanpa tingkat_kelas', count(*)::text
FROM public.penugasan_musyrif WHERE tingkat_kelas IS NULL
UNION ALL
SELECT 'penugasan', 'musyrif tanpa TA', count(*)::text
FROM public.penugasan_musyrif WHERE tahun_ajaran_id IS NULL
UNION ALL
SELECT 'penugasan', 'musyrif per TA ' || COALESCE(t.tahun_ajaran, '(null)'), count(p.id)::text
FROM public.penugasan_musyrif p
LEFT JOIN public.tahun_ajaran t ON t.id = p.tahun_ajaran_id
GROUP BY t.tahun_ajaran
UNION ALL
SELECT 'penugasan', 'musyrif duplikat (pegawai+asrama+TA)', count(*)::text
FROM (
  SELECT kepegawaian_id, asrama_id, tahun_ajaran_id
  FROM public.penugasan_musyrif
  GROUP BY kepegawaian_id, asrama_id, tahun_ajaran_id
  HAVING count(*) > 1
) d
UNION ALL
SELECT 'penugasan', 'musyrif per asrama ' || COALESCE(a.asrama, '(null)'), count(p.id)::text
FROM public.penugasan_musyrif p
LEFT JOIN public.asrama a ON a.id = p.asrama_id
GROUP BY a.asrama
UNION ALL
SELECT 'guru', 'akademik_guru_mapel baris', count(*)::text
FROM public.akademik_guru_mapel
UNION ALL
SELECT 'guru', 'guru unik (guru_mapel)', count(DISTINCT kepegawaian_id)::text
FROM public.akademik_guru_mapel
UNION ALL
SELECT 'guru', 'rombel terpakai (guru_mapel)', count(DISTINCT rombel_id)::text
FROM public.akademik_guru_mapel
UNION ALL
SELECT 'guru', 'guru_mapel per TA ' || COALESCE(t.tahun_ajaran, '(null)'), count(g.id)::text
FROM public.akademik_guru_mapel g
LEFT JOIN public.tahun_ajaran t ON t.id = g.tahun_ajaran_id
GROUP BY t.tahun_ajaran
UNION ALL
SELECT 'guru', 'guru_mapel tanpa kepegawaian valid', count(*)::text
FROM public.akademik_guru_mapel g
WHERE NOT EXISTS (SELECT 1 FROM public.kepegawaian k WHERE k.id = g.kepegawaian_id)
UNION ALL
SELECT 'jadwal', 'akademik_jadwal baris', count(*)::text
FROM public.akademik_jadwal
UNION ALL
SELECT 'jadwal', 'jadwal tanpa guru_id', count(*)::text
FROM public.akademik_jadwal WHERE guru_id IS NULL
UNION ALL
SELECT 'jadwal', 'guru_id tidak ada di kepegawaian', count(*)::text
FROM public.akademik_jadwal j
WHERE j.guru_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.kepegawaian k WHERE k.id = j.guru_id)
UNION ALL
SELECT 'jadwal', 'jadwal per TA ' || COALESCE(t.tahun_ajaran, '(null)'), count(j.id)::text
FROM public.akademik_jadwal j
LEFT JOIN public.tahun_ajaran t ON t.id = j.tahun_ajaran_id
GROUP BY t.tahun_ajaran
UNION ALL
SELECT 'jadwal', 'jadwal aktif', count(*)::text
FROM public.akademik_jadwal WHERE is_active
UNION ALL
SELECT 'sesi', 'setting_jp per cabang ' || COALESCE(c.cabang, '(null)'), count(s.id)::text
FROM public.akademik_setting_jp s
LEFT JOIN public.cabang c ON c.id = s.cabang_id
GROUP BY c.cabang
UNION ALL
SELECT 'sesi', 'durasi_menit min..max',
       COALESCE(min(durasi_menit)::text, '-') || ' .. ' || COALESCE(max(durasi_menit)::text, '-')
FROM public.akademik_setting_jp
UNION ALL
SELECT 'kalender', 'akademik_kalender baris', count(*)::text
FROM public.akademik_kalender
UNION ALL
SELECT 'kalender', 'kalender libur', count(*)::text
FROM public.akademik_kalender WHERE is_libur;


-- ============================================================================
-- Q10. AUTH: USER, ROLE, MANDAT
-- ============================================================================
SELECT 'auth' AS bagian, 'users_hibro total' AS item, count(*)::text AS nilai
FROM public.users_hibro
UNION ALL
SELECT 'auth', 'role=' || COALESCE(role, '(null)'), count(*)::text
FROM public.users_hibro GROUP BY role
UNION ALL
SELECT 'auth', 'user nonaktif', count(*)::text
FROM public.users_hibro WHERE is_active IS FALSE
UNION ALL
SELECT 'auth', 'user tanpa kepegawaian_id', count(*)::text
FROM public.users_hibro WHERE kepegawaian_id IS NULL
UNION ALL
SELECT 'auth', 'user tanpa role', count(*)::text
FROM public.users_hibro WHERE role IS NULL OR btrim(role) = ''
UNION ALL
SELECT 'auth', 'user_roles baris', count(*)::text
FROM public.user_roles
UNION ALL
SELECT 'auth', 'user_roles role_id null', count(*)::text
FROM public.user_roles WHERE role_id IS NULL
UNION ALL
SELECT 'auth', 'user_roles user_id tak ada di users_hibro', count(*)::text
FROM public.user_roles ur
WHERE NOT EXISTS (SELECT 1 FROM public.users_hibro u WHERE u.id = ur.user_id)
UNION ALL
SELECT 'auth', 'user dengan >1 role', count(*)::text
FROM (SELECT user_id FROM public.user_roles GROUP BY user_id HAVING count(*) > 1) d;


-- ============================================================================
-- Q11. TEMUAN TABEL/VIEW YANG MENYIMPAN role / permission
-- ============================================================================
SELECT 'tabel-role' AS bagian,
       table_name AS item,
       string_agg(column_name, ', ' ORDER BY ordinal_position) AS nilai
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (table_name ILIKE '%role%' OR column_name IN ('role_id', 'permissions', 'permission'))
GROUP BY table_name
ORDER BY table_name;


-- ============================================================================
-- Q12. SEMUA KOLOM BERNILAI UPAH DI SCHEMA public
-- (menjawab: apakah nominal gaji benar-benar hanya ada di kepegawaian_kontrak?)
-- ============================================================================
SELECT 'kolom-upah' AS bagian,
       table_name AS item,
       string_agg(column_name, ', ' ORDER BY ordinal_position) AS nilai
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    column_name ILIKE '%gaji%' OR column_name ILIKE '%upah%' OR column_name ILIKE '%salary%'
    OR column_name ILIKE '%tunjangan%' OR column_name ILIKE '%potongan%' OR column_name ILIKE '%honor%'
    OR column_name ILIKE '%insentif%'
  )
GROUP BY table_name
ORDER BY table_name;


-- ============================================================================
-- Q13. SEMUA TABEL YANG MERUJUK PEGAWAI (peta modul terkait kepegawaian)
-- ============================================================================
SELECT 'tabel-pegawai' AS bagian,
       table_name AS item,
       string_agg(column_name, ', ' ORDER BY ordinal_position) AS nilai
FROM information_schema.columns
WHERE table_schema = 'public'
  AND column_name IN ('kepegawaian_id', 'pegawai_id', 'employee_id')
GROUP BY table_name
ORDER BY table_name;


-- ============================================================================
-- Q14. DEFINISI VIEW v_penugasan_musyrif + FUNGSI TERKAIT
-- ============================================================================
SELECT 'view' AS bagian,
       viewname AS item,
       definition AS nilai
FROM pg_views
WHERE schemaname = 'public'
  AND viewname = 'v_penugasan_musyrif'
UNION ALL
SELECT 'fungsi' AS bagian,
       p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS item,
       'security_definer=' || p.prosecdef::text AS nilai
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'get_user_role_keys', 'get_setting_jp_publik', 'migrate_kesiswaan_kelas',
    'rekap_absensi_ujian', 'salin_ujian'
  )
ORDER BY 1, 2;


-- ============================================================================
-- Q15. LANJUTAN KECIL setelah hasil Q1-Q14 (ditambahkan 7 Des 2026)
-- (a) Kalender ternyata punya is_hari_efektif: hitung pemakaiannya.
-- (b) Jenjang pendidikan TERTINGGI per pegawai: dasar pemetaan D8.
-- ============================================================================
SELECT 'kalender' AS bagian, 'is_hari_efektif=true' AS item, count(*)::text AS nilai
FROM public.akademik_kalender WHERE is_hari_efektif
UNION ALL
SELECT 'kalender', 'is_hari_efektif=false', count(*)::text
FROM public.akademik_kalender WHERE NOT is_hari_efektif
UNION ALL
SELECT 'kalender', 'tipe=' || COALESCE(tipe, '(null)') || ' / efektif=' || is_hari_efektif::text, count(*)::text
FROM public.akademik_kalender GROUP BY tipe, is_hari_efektif
UNION ALL
SELECT 'kalender', 'rentang tanggal', min(tanggal_mulai)::text || ' .. ' || max(COALESCE(tanggal_selesai, tanggal_mulai))::text
FROM public.akademik_kalender
UNION ALL
SELECT 'pendidikan', 'pegawai punya baris pendidikan', count(DISTINCT kepegawaian_id)::text
FROM public.kepegawaian_pendidikan_formal
UNION ALL
SELECT 'pendidikan', 'jenjang tertinggi=' || COALESCE(jenjang, '(null)'), count(*)::text
FROM (
  SELECT DISTINCT ON (kepegawaian_id) kepegawaian_id, jenjang
  FROM public.kepegawaian_pendidikan_formal
  ORDER BY kepegawaian_id,
    CASE jenjang
      WHEN 'SD' THEN 1 WHEN 'SMP' THEN 2 WHEN 'SMA' THEN 3 WHEN 'SMK' THEN 3
      WHEN 'D1' THEN 4 WHEN 'D2' THEN 4 WHEN 'D3' THEN 5 WHEN 'D4' THEN 5
      WHEN 'S1' THEN 6 WHEN 'S2' THEN 7 WHEN 'S3' THEN 8 ELSE 0
    END DESC, tahun_lulus DESC NULLS LAST, id
) t
GROUP BY jenjang;
