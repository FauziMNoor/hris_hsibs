Q1 :
[
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.tanggal",
    "nilai": "date nullable=NO default=CURRENT_DATE"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.waktu_absen",
    "nilai": "timestamp with time zone nullable=NO default=now()"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.jenis_absen",
    "nilai": "character varying(20) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.status",
    "nilai": "character varying(20) nullable=NO default='hadir'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.latitude",
    "nilai": "numeric nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.longitude",
    "nilai": "numeric nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.akurasi_lokasi",
    "nilai": "numeric nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.alamat_lokasi",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.foto_url",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.foto_path",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.catatan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.cabang",
    "nilai": "character varying(100) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.google_file_id",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.google_web_view_link",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.google_web_content_link",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.lokasi_valid",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "absensi_pegawai.jarak_dari_kantor",
    "nilai": "integer nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.mata_pelajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.tahun_ajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.rombel_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.is_primary",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.is_active",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_guru_mapel.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.tahun_ajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.semester_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.rombel_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.hari_ke",
    "nilai": "integer nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.jp_mulai",
    "nilai": "integer nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.jp_selesai",
    "nilai": "integer nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.mata_pelajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.guru_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.ruangan",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.catatan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.is_active",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.blok_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.minggu_ke",
    "nilai": "integer nullable=YES default=1"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.schedule_date",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.tujuan_pembelajaran",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.materi_pembelajaran",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_jadwal.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.tahun_ajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.semester_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.tanggal_mulai",
    "nilai": "date nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.tanggal_selesai",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.judul",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.deskripsi",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.tipe",
    "nilai": "character varying(30) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.subtipe",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.is_libur",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.target_kelas",
    "nilai": "ARRAY nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.target_rombel",
    "nilai": "ARRAY nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.warna",
    "nilai": "character varying(20) nullable=YES default='#1976d2'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.is_active",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.kategori_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.is_libur_nasional",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.kelas_ids",
    "nilai": "ARRAY nullable=YES default='{}'::text[]"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.is_hari_efektif",
    "nilai": "boolean nullable=NO default=false"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.kategori_default_id",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_kalender.kegiatan_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.tahun_ajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.jam_mulai",
    "nilai": "time without time zone nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.jam_selesai",
    "nilai": "time without time zone nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.durasi_menit",
    "nilai": "integer nullable=YES default=45"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.keterangan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.kategori_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "akademik_setting_jp.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "asrama.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "asrama.asrama",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "asrama.cabang",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "asrama.status",
    "nilai": "text nullable=NO default='aktif'::text"
  },
  {
    "bagian": "kolom",
    "item": "asrama.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "asrama.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "asrama.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "asrama.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "asrama.kapasitas",
    "nilai": "integer nullable=NO default=30"
  },
  {
    "bagian": "kolom",
    "item": "asrama.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "bidang.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "bidang.kode_bidang",
    "nilai": "character varying(50) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "bidang.bidang",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "bidang.sort_order",
    "nilai": "integer nullable=NO default=0"
  },
  {
    "bagian": "kolom",
    "item": "bidang.created_at",
    "nilai": "timestamp with time zone nullable=NO default=now()"
  },
  {
    "bagian": "kolom",
    "item": "bidang.updated_at",
    "nilai": "timestamp with time zone nullable=NO default=now()"
  },
  {
    "bagian": "kolom",
    "item": "cabang.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "cabang.cabang",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "cabang.lokasi",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "cabang.status",
    "nilai": "text nullable=NO default='aktif'::text"
  },
  {
    "bagian": "kolom",
    "item": "cabang.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "cabang.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "cabang.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "cabang.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.kode_jabatan",
    "nilai": "character varying(20) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.jabatan",
    "nilai": "character varying(100) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "jabatan.permissions",
    "nilai": "jsonb nullable=YES default='[]'::jsonb"
  },
  {
    "bagian": "kolom",
    "item": "kelas.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kelas.nama_kelas",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kelas.status",
    "nilai": "text nullable=NO default='aktif'::text"
  },
  {
    "bagian": "kolom",
    "item": "kelas.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kelas.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kelas.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kelas.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kelas.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nip_hsi",
    "nilai": "character varying(50) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_lengkap",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_panggilan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.tempat_lahir",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.tanggal_lahir",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.jenis_kelamin",
    "nilai": "character varying(20) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.agama",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.kebutuhan_khusus",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.no_hp",
    "nilai": "character varying(20) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.email",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.status_perkawinan",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_ibu_kandung",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_pasangan",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.pekerjaan_pasangan",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.alamat_lengkap",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.desa_kelurahan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.kecamatan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.kabupaten_kota",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.provinsi",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.kode_pos",
    "nilai": "character varying(10) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.tempat_tinggal",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.status_kepegawaian",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.cabang",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.lembaga_pengangkat",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.sk_pengangkatan",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.tmt_pengangkatan",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.sumber_gaji",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.deskripsi_pekerjaan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.npwp",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_bank",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nomor_rekening",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.nama_pemilik_rekening",
    "nilai": "character varying(255) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.status",
    "nilai": "character varying(20) nullable=YES default='active'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.jabatan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.jabatan_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.foto_url",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.signature_url",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.user_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.tanggal_awal_masuk",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.public_token",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian.atasan_langsung_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.bidang_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.is_primary",
    "nilai": "boolean nullable=NO default=false"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.is_kepala",
    "nilai": "boolean nullable=NO default=false"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_bidang.created_at",
    "nilai": "timestamp with time zone nullable=NO default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.cabang_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.is_primary",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_cabang.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.nomor_kontrak",
    "nilai": "character varying(100) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.jenis_kontrak",
    "nilai": "character varying(50) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.tanggal_mulai",
    "nilai": "date nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.tanggal_selesai",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.durasi_bulan",
    "nilai": "integer nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.gaji_kontrak",
    "nilai": "numeric nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.tunjangan",
    "nilai": "numeric nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.file_kontrak",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.status",
    "nilai": "character varying(50) nullable=YES default='aktif'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.perpanjangan_ke",
    "nilai": "integer nullable=YES default=1"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.kontrak_sebelumnya_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.catatan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.alasan_berakhir",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_kontrak.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.jenjang",
    "nilai": "character varying(50) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.nama_lembaga",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.tahun_lulus",
    "nilai": "integer nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_formal.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_informal.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_informal.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_informal.nama_lembaga",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_informal.tahun",
    "nilai": "integer nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kepegawaian_pendidikan_informal.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.nis",
    "nilai": "character varying(50) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.nisn",
    "nilai": "character varying(20) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.nama_lengkap",
    "nilai": "character varying(255) nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kelas_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.rombel_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.asrama_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.angkatan_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.nama_panggilan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.nik",
    "nilai": "character varying(20) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.jenis_kelamin",
    "nilai": "character varying(20) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.tempat_lahir",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.tanggal_lahir",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.suku_bangsa",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.anak_ke",
    "nilai": "smallint nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.jumlah_saudara",
    "nilai": "smallint nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.jumlah_saudara_tiri",
    "nilai": "smallint nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.bahasa_sehari_hari",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.alamat_domisili",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kelurahan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kecamatan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kabupaten_kota",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.provinsi",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kode_pos",
    "nilai": "character varying(10) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.anak_tinggal_dengan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.jarak_rumah_sekolah",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.berangkat_sekolah",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kendaraan_pribadi",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kondisi_penerangan",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kondisi_tempat_tinggal",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kamar_tidur",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.lingkungan_tempat_tinggal",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.kondisi_ruang_belajar",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.perlengkapan_belajar",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.pendamping_belajar",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.tanggal_keluar",
    "nilai": "date nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.dari_kelas",
    "nilai": "character varying(50) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.alasan_pindah",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.user_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.default_password",
    "nilai": "character varying(100) nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.must_change_password",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.status",
    "nilai": "character varying(20) nullable=YES default='aktif'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.foto_url",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.tahun_ajaran_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.google_file_id",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan.jalur_masuk",
    "nilai": "character varying(20) nullable=NO default='beasiswa'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.kesiswaan_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.tahun_ajaran_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.kelas_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.rombel_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.asrama_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.status",
    "nilai": "character varying(20) nullable=YES default='aktif'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.catatan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "kesiswaan_history.angkatan_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.kepegawaian_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.tingkat_kelas",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.asrama_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.tahun_ajaran_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.status",
    "nilai": "character varying(20) nullable=YES default='active'::character varying"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.catatan",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "penugasan_musyrif.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "rombel.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "rombel.rombel",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "rombel.kelas",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "rombel.status",
    "nilai": "text nullable=NO default='aktif'::text"
  },
  {
    "bagian": "kolom",
    "item": "rombel.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "rombel.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "rombel.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "rombel.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "rombel.cabang_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.tahun_ajaran",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.status",
    "nilai": "text nullable=NO default='nonaktif'::text"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.tanggal_mulai",
    "nilai": "date nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.tanggal_selesai",
    "nilai": "date nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "tahun_ajaran.is_archived",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.id",
    "nilai": "uuid nullable=NO default=gen_random_uuid()"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.user_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.role_id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.assigned_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.assigned_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.is_primary",
    "nilai": "boolean nullable=NO default=false"
  },
  {
    "bagian": "kolom",
    "item": "user_roles.created_at",
    "nilai": "timestamp with time zone nullable=NO default=now()"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.id",
    "nilai": "uuid nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.nama_lengkap",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.email",
    "nilai": "text nullable=NO"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.foto_url",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.no_hp",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.alamat",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.role",
    "nilai": "text nullable=YES default='teacher'::text"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.cabang",
    "nilai": "text nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.last_login",
    "nilai": "timestamp with time zone nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.is_active",
    "nilai": "boolean nullable=YES default=true"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.created_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.updated_at",
    "nilai": "timestamp with time zone nullable=YES default=now()"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.created_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.updated_by",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.jabatan_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.kepegawaian_id",
    "nilai": "uuid nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.mfa_enabled",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.mfa_enforced",
    "nilai": "boolean nullable=YES default=false"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.mfa_enrolled_at",
    "nilai": "timestamp with time zone nullable=YES"
  },
  {
    "bagian": "kolom",
    "item": "users_hibro.display_name",
    "nilai": "character varying(255) nullable=YES"
  }
]

Q2 :
[
  {
    "bagian": "constraint",
    "item": "absensi_pegawai :: absensi_pegawai_jenis_absen_check",
    "nilai": "c -> - | CHECK (((jenis_absen)::text = ANY ((ARRAY['masuk'::character varying, 'pulang'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "absensi_pegawai :: absensi_pegawai_status_check",
    "nilai": "c -> - | CHECK (((status)::text = ANY ((ARRAY['hadir'::character varying, 'terlambat'::character varying, 'izin'::character varying, 'sakit'::character varying, 'alpha'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "absensi_pegawai :: absensi_pegawai_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "absensi_pegawai :: absensi_pegawai_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "absensi_pegawai :: absensi_pegawai_kepegawaian_id_tanggal_jenis_absen_key",
    "nilai": "u -> - | UNIQUE (kepegawaian_id, tanggal, jenis_absen)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_mata_pelajaran_id_fkey",
    "nilai": "f -> akademik_mata_pelajaran | FOREIGN KEY (mata_pelajaran_id) REFERENCES akademik_mata_pelajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_rombel_id_fkey",
    "nilai": "f -> rombel | FOREIGN KEY (rombel_id) REFERENCES rombel(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_kepegawaian_id_mata_pelajaran_id_tahun__key",
    "nilai": "u -> - | UNIQUE (kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_hari_ke_check",
    "nilai": "c -> - | CHECK (((hari_ke >= 1) AND (hari_ke <= 7)))"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_minggu_ke_check",
    "nilai": "c -> - | CHECK (((minggu_ke >= 1) AND (minggu_ke <= 52)))"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_blok_id_fkey",
    "nilai": "f -> akademik_jadwal_blok | FOREIGN KEY (blok_id) REFERENCES akademik_jadwal_blok(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_guru_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (guru_id) REFERENCES kepegawaian(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_mata_pelajaran_id_fkey",
    "nilai": "f -> akademik_mata_pelajaran | FOREIGN KEY (mata_pelajaran_id) REFERENCES akademik_mata_pelajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_rombel_id_fkey",
    "nilai": "f -> rombel | FOREIGN KEY (rombel_id) REFERENCES rombel(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_semester_id_fkey",
    "nilai": "f -> semester | FOREIGN KEY (semester_id) REFERENCES semester(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_jadwal :: akademik_jadwal_unique_slot",
    "nilai": "u -> - | UNIQUE (tahun_ajaran_id, rombel_id, semester_id, hari_ke, jp_mulai, minggu_ke)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_kategori_id_fkey",
    "nilai": "f -> akademik_kalender_kategori | FOREIGN KEY (kategori_id) REFERENCES akademik_kalender_kategori(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_kegiatan_id_fkey",
    "nilai": "f -> kesiswaan_kegiatan | FOREIGN KEY (kegiatan_id) REFERENCES kesiswaan_kegiatan(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_semester_id_fkey",
    "nilai": "f -> semester | FOREIGN KEY (semester_id) REFERENCES semester(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_kalender :: akademik_kalender_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_setting_jp :: akademik_setting_jp_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_setting_jp :: akademik_setting_jp_kategori_id_fkey",
    "nilai": "f -> akademik_kategori_jp | FOREIGN KEY (kategori_id) REFERENCES akademik_kategori_jp(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "akademik_setting_jp :: akademik_setting_jp_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "akademik_setting_jp :: akademik_setting_jp_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "akademik_setting_jp :: akademik_setting_jp_tahun_cabang_jam_unique",
    "nilai": "u -> - | UNIQUE (tahun_ajaran_id, cabang_id, jam_mulai)"
  },
  {
    "bagian": "constraint",
    "item": "asrama :: asrama_status_check",
    "nilai": "c -> - | CHECK ((status = ANY (ARRAY['aktif'::text, 'nonaktif'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "asrama :: asrama_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "asrama :: asrama_updated_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (updated_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "asrama :: fk_asrama_cabang",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "asrama :: asrama_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "bidang :: bidang_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "bidang :: bidang_bidang_key",
    "nilai": "u -> - | UNIQUE (bidang)"
  },
  {
    "bagian": "constraint",
    "item": "bidang :: bidang_kode_bidang_key",
    "nilai": "u -> - | UNIQUE (kode_bidang)"
  },
  {
    "bagian": "constraint",
    "item": "cabang :: cabang_status_check",
    "nilai": "c -> - | CHECK ((status = ANY (ARRAY['aktif'::text, 'nonaktif'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "cabang :: cabang_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "cabang :: cabang_updated_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (updated_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "cabang :: cabang_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "jabatan :: jabatan_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "jabatan :: jabatan_created_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "jabatan :: jabatan_updated_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "jabatan :: jabatan_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "jabatan :: jabatan_kode_jabatan_key",
    "nilai": "u -> - | UNIQUE (kode_jabatan)"
  },
  {
    "bagian": "constraint",
    "item": "kelas :: kelas_status_check",
    "nilai": "c -> - | CHECK ((status = ANY (ARRAY['aktif'::text, 'nonaktif'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "kelas :: kelas_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kelas :: kelas_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kelas :: kelas_updated_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (updated_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kelas :: kelas_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: chk_atasan_bukan_diri_sendiri",
    "nilai": "c -> - | CHECK (((atasan_langsung_id IS NULL) OR (atasan_langsung_id <> id))) NOT VALID"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_jenis_kelamin_check",
    "nilai": "c -> - | CHECK (((jenis_kelamin)::text = ANY ((ARRAY['Laki-laki'::character varying, 'Perempuan'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_status_check",
    "nilai": "c -> - | CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'resigned'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_atasan_langsung_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (atasan_langsung_id) REFERENCES kepegawaian(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_created_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (created_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_jabatan_id_fkey",
    "nilai": "f -> jabatan | FOREIGN KEY (jabatan_id) REFERENCES jabatan(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_updated_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (updated_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_user_id_fkey",
    "nilai": "f -> users | FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_nip_hsi_key",
    "nilai": "u -> - | UNIQUE (nip_hsi)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian :: kepegawaian_public_token_key",
    "nilai": "u -> - | UNIQUE (public_token)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_bidang :: kepegawaian_bidang_bidang_id_fkey",
    "nilai": "f -> bidang | FOREIGN KEY (bidang_id) REFERENCES bidang(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_bidang :: kepegawaian_bidang_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_bidang :: kepegawaian_bidang_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_cabang :: kepegawaian_cabang_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_cabang :: kepegawaian_cabang_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_cabang :: kepegawaian_cabang_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_cabang :: unique_kepegawaian_cabang",
    "nilai": "u -> - | UNIQUE (kepegawaian_id, cabang_id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_jenis_kontrak_check",
    "nilai": "c -> - | CHECK (((jenis_kontrak)::text = ANY ((ARRAY['tetap'::character varying, 'kontrak'::character varying, 'honorer'::character varying, 'magang'::character varying, 'probation'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_status_check",
    "nilai": "c -> - | CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'aktif'::character varying, 'selesai'::character varying, 'diperpanjang'::character varying, 'diputus'::character varying, 'dibatalkan'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_created_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (created_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_kontrak_sebelumnya_id_fkey",
    "nilai": "f -> kepegawaian_kontrak | FOREIGN KEY (kontrak_sebelumnya_id) REFERENCES kepegawaian_kontrak(id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_updated_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (updated_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_nomor_kontrak_key",
    "nilai": "u -> - | UNIQUE (nomor_kontrak)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_pendidikan_formal :: kepegawaian_pendidikan_formal_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_pendidikan_formal :: kepegawaian_pendidikan_formal_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_pendidikan_informal :: kepegawaian_pendidikan_informal_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kepegawaian_pendidikan_informal :: kepegawaian_pendidikan_informal_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_jalur_masuk_check",
    "nilai": "c -> - | CHECK (((jalur_masuk)::text = ANY ((ARRAY['beasiswa'::character varying, 'reguler'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_status_check",
    "nilai": "c -> - | CHECK (((status)::text = ANY ((ARRAY['aktif'::character varying, 'nonaktif'::character varying, 'alumni'::character varying, 'lulus'::character varying, 'pindah'::character varying, 'keluar'::character varying, 'cuti'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_angkatan_id_fkey",
    "nilai": "f -> angkatan_santri | FOREIGN KEY (angkatan_id) REFERENCES angkatan_santri(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_asrama_id_fkey",
    "nilai": "f -> asrama | FOREIGN KEY (asrama_id) REFERENCES asrama(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_kelas_id_fkey",
    "nilai": "f -> kelas | FOREIGN KEY (kelas_id) REFERENCES kelas(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_rombel_id_fkey",
    "nilai": "f -> rombel | FOREIGN KEY (rombel_id) REFERENCES rombel(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_user_id_fkey",
    "nilai": "f -> users | FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan :: kesiswaan_nis_key",
    "nilai": "u -> - | UNIQUE (nis)"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_angkatan_id_fkey",
    "nilai": "f -> angkatan_santri | FOREIGN KEY (angkatan_id) REFERENCES angkatan_santri(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_asrama_id_fkey",
    "nilai": "f -> asrama | FOREIGN KEY (asrama_id) REFERENCES asrama(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_kelas_id_fkey",
    "nilai": "f -> kelas | FOREIGN KEY (kelas_id) REFERENCES kelas(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_kesiswaan_id_fkey",
    "nilai": "f -> kesiswaan | FOREIGN KEY (kesiswaan_id) REFERENCES kesiswaan(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_rombel_id_fkey",
    "nilai": "f -> rombel | FOREIGN KEY (rombel_id) REFERENCES rombel(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: kesiswaan_history_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "kesiswaan_history :: unique_siswa_tahun_ajaran",
    "nilai": "u -> - | UNIQUE (kesiswaan_id, tahun_ajaran_id)"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_status_check",
    "nilai": "c -> - | CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying])::text[])))"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_asrama_id_fkey",
    "nilai": "f -> asrama | FOREIGN KEY (asrama_id) REFERENCES asrama(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_created_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (created_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_tahun_ajaran_id_fkey",
    "nilai": "f -> tahun_ajaran | FOREIGN KEY (tahun_ajaran_id) REFERENCES tahun_ajaran(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_updated_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (updated_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "penugasan_musyrif :: penugasan_musyrif_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "rombel :: rombel_status_check",
    "nilai": "c -> - | CHECK ((status = ANY (ARRAY['aktif'::text, 'nonaktif'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "rombel :: rombel_cabang_id_fkey",
    "nilai": "f -> cabang | FOREIGN KEY (cabang_id) REFERENCES cabang(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "rombel :: rombel_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "rombel :: rombel_updated_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (updated_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "rombel :: rombel_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "tahun_ajaran :: tahun_ajaran_status_check",
    "nilai": "c -> - | CHECK ((status = ANY (ARRAY['aktif'::text, 'nonaktif'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "tahun_ajaran :: tahun_ajaran_tanggal_check",
    "nilai": "c -> - | CHECK ((tanggal_selesai > tanggal_mulai))"
  },
  {
    "bagian": "constraint",
    "item": "tahun_ajaran :: tahun_ajaran_created_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (created_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "tahun_ajaran :: tahun_ajaran_updated_by_fkey",
    "nilai": "f -> users_hibro | FOREIGN KEY (updated_by) REFERENCES users_hibro(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "tahun_ajaran :: tahun_ajaran_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "user_roles :: user_roles_assigned_by_fkey",
    "nilai": "f -> users | FOREIGN KEY (assigned_by) REFERENCES auth.users(id)"
  },
  {
    "bagian": "constraint",
    "item": "user_roles :: user_roles_user_id_fkey",
    "nilai": "f -> users | FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "user_roles :: user_roles_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "user_roles :: user_roles_user_id_role_id_key",
    "nilai": "u -> - | UNIQUE (user_id, role_id)"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: users_hibro_role_check",
    "nilai": "c -> - | CHECK ((role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'direktur_pendidikan'::text, 'kepala_sekolah'::text, 'kepala_asrama'::text, 'guru'::text, 'guru_ekskul'::text, 'musyrif'::text, 'staff'::text, 'santri'::text, 'wali_santri'::text])))"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: users_hibro_id_fkey",
    "nilai": "f -> users | FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: users_hibro_jabatan_id_fkey",
    "nilai": "f -> jabatan | FOREIGN KEY (jabatan_id) REFERENCES jabatan(id)"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: users_hibro_kepegawaian_id_fkey",
    "nilai": "f -> kepegawaian | FOREIGN KEY (kepegawaian_id) REFERENCES kepegawaian(id) ON DELETE SET NULL"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: users_hibro_pkey",
    "nilai": "p -> - | PRIMARY KEY (id)"
  },
  {
    "bagian": "constraint",
    "item": "users_hibro :: unique_kepegawaian_user",
    "nilai": "u -> - | UNIQUE (kepegawaian_id)"
  }
]

Q3 :
[
  {
    "bagian": "index",
    "item": "absensi_pegawai :: absensi_pegawai_kepegawaian_id_tanggal_jenis_absen_key",
    "nilai": "CREATE UNIQUE INDEX absensi_pegawai_kepegawaian_id_tanggal_jenis_absen_key ON public.absensi_pegawai USING btree (kepegawaian_id, tanggal, jenis_absen)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: absensi_pegawai_pkey",
    "nilai": "CREATE UNIQUE INDEX absensi_pegawai_pkey ON public.absensi_pegawai USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_cabang",
    "nilai": "CREATE INDEX idx_absensi_pegawai_cabang ON public.absensi_pegawai USING btree (cabang)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_google_file",
    "nilai": "CREATE INDEX idx_absensi_pegawai_google_file ON public.absensi_pegawai USING btree (google_file_id)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_jenis",
    "nilai": "CREATE INDEX idx_absensi_pegawai_jenis ON public.absensi_pegawai USING btree (jenis_absen)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_kepegawaian",
    "nilai": "CREATE INDEX idx_absensi_pegawai_kepegawaian ON public.absensi_pegawai USING btree (kepegawaian_id)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_location",
    "nilai": "CREATE INDEX idx_absensi_pegawai_location ON public.absensi_pegawai USING btree (latitude, longitude)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_lokasi_valid",
    "nilai": "CREATE INDEX idx_absensi_pegawai_lokasi_valid ON public.absensi_pegawai USING btree (lokasi_valid)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_status",
    "nilai": "CREATE INDEX idx_absensi_pegawai_status ON public.absensi_pegawai USING btree (status)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_tanggal",
    "nilai": "CREATE INDEX idx_absensi_pegawai_tanggal ON public.absensi_pegawai USING btree (tanggal)"
  },
  {
    "bagian": "index",
    "item": "absensi_pegawai :: idx_absensi_pegawai_waktu",
    "nilai": "CREATE INDEX idx_absensi_pegawai_waktu ON public.absensi_pegawai USING btree (waktu_absen)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_kepegawaian_id_mata_pelajaran_id_tahun__key",
    "nilai": "CREATE UNIQUE INDEX akademik_guru_mapel_kepegawaian_id_mata_pelajaran_id_tahun__key ON public.akademik_guru_mapel USING btree (kepegawaian_id, mata_pelajaran_id, tahun_ajaran_id, rombel_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: akademik_guru_mapel_pkey",
    "nilai": "CREATE UNIQUE INDEX akademik_guru_mapel_pkey ON public.akademik_guru_mapel USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: idx_akademik_guru_mapel_kepegawaian",
    "nilai": "CREATE INDEX idx_akademik_guru_mapel_kepegawaian ON public.akademik_guru_mapel USING btree (kepegawaian_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: idx_akademik_guru_mapel_mapel",
    "nilai": "CREATE INDEX idx_akademik_guru_mapel_mapel ON public.akademik_guru_mapel USING btree (mata_pelajaran_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: idx_akademik_guru_mapel_rombel",
    "nilai": "CREATE INDEX idx_akademik_guru_mapel_rombel ON public.akademik_guru_mapel USING btree (rombel_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_guru_mapel :: idx_akademik_guru_mapel_tahun",
    "nilai": "CREATE INDEX idx_akademik_guru_mapel_tahun ON public.akademik_guru_mapel USING btree (tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: akademik_jadwal_pkey",
    "nilai": "CREATE UNIQUE INDEX akademik_jadwal_pkey ON public.akademik_jadwal USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: akademik_jadwal_unique_slot",
    "nilai": "CREATE UNIQUE INDEX akademik_jadwal_unique_slot ON public.akademik_jadwal USING btree (tahun_ajaran_id, rombel_id, semester_id, hari_ke, jp_mulai, minggu_ke)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_blok",
    "nilai": "CREATE INDEX idx_akademik_jadwal_blok ON public.akademik_jadwal USING btree (blok_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_cabang",
    "nilai": "CREATE INDEX idx_akademik_jadwal_cabang ON public.akademik_jadwal USING btree (cabang_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_guru",
    "nilai": "CREATE INDEX idx_akademik_jadwal_guru ON public.akademik_jadwal USING btree (guru_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_hari",
    "nilai": "CREATE INDEX idx_akademik_jadwal_hari ON public.akademik_jadwal USING btree (hari_ke)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_mapel",
    "nilai": "CREATE INDEX idx_akademik_jadwal_mapel ON public.akademik_jadwal USING btree (mata_pelajaran_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_minggu",
    "nilai": "CREATE INDEX idx_akademik_jadwal_minggu ON public.akademik_jadwal USING btree (minggu_ke)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_rombel",
    "nilai": "CREATE INDEX idx_akademik_jadwal_rombel ON public.akademik_jadwal USING btree (rombel_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_semester",
    "nilai": "CREATE INDEX idx_akademik_jadwal_semester ON public.akademik_jadwal USING btree (semester_id)"
  },
  {
    "bagian": "index",
    "item": "akademik_jadwal :: idx_akademik_jadwal_tahun",
    "nilai": "CREATE INDEX idx_akademik_jadwal_tahun ON public.akademik_jadwal USING btree (tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_atasan_langsung",
    "nilai": "CREATE INDEX idx_kepegawaian_atasan_langsung ON public.kepegawaian USING btree (atasan_langsung_id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_jabatan",
    "nilai": "CREATE INDEX idx_kepegawaian_jabatan ON public.kepegawaian USING btree (jabatan)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_jabatan_id",
    "nilai": "CREATE INDEX idx_kepegawaian_jabatan_id ON public.kepegawaian USING btree (jabatan_id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_nama",
    "nilai": "CREATE INDEX idx_kepegawaian_nama ON public.kepegawaian USING btree (nama_lengkap)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_nip_hsinikn",
    "nilai": "CREATE INDEX idx_kepegawaian_nip_hsinikn ON public.kepegawaian USING btree (nip_hsi)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_status",
    "nilai": "CREATE INDEX idx_kepegawaian_status ON public.kepegawaian USING btree (status)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_status_kepegawaian",
    "nilai": "CREATE INDEX idx_kepegawaian_status_kepegawaian ON public.kepegawaian USING btree (status_kepegawaian)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_tanggal_awal_masuk",
    "nilai": "CREATE INDEX idx_kepegawaian_tanggal_awal_masuk ON public.kepegawaian USING btree (tanggal_awal_masuk)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: idx_kepegawaian_user_id",
    "nilai": "CREATE INDEX idx_kepegawaian_user_id ON public.kepegawaian USING btree (user_id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: kepegawaian_nip_hsi_key",
    "nilai": "CREATE UNIQUE INDEX kepegawaian_nip_hsi_key ON public.kepegawaian USING btree (nip_hsi)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: kepegawaian_pkey",
    "nilai": "CREATE UNIQUE INDEX kepegawaian_pkey ON public.kepegawaian USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian :: kepegawaian_public_token_key",
    "nilai": "CREATE UNIQUE INDEX kepegawaian_public_token_key ON public.kepegawaian USING btree (public_token)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: idx_kepegawaian_kontrak_jenis",
    "nilai": "CREATE INDEX idx_kepegawaian_kontrak_jenis ON public.kepegawaian_kontrak USING btree (jenis_kontrak)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: idx_kepegawaian_kontrak_kepegawaian_id",
    "nilai": "CREATE INDEX idx_kepegawaian_kontrak_kepegawaian_id ON public.kepegawaian_kontrak USING btree (kepegawaian_id)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: idx_kepegawaian_kontrak_nomor",
    "nilai": "CREATE INDEX idx_kepegawaian_kontrak_nomor ON public.kepegawaian_kontrak USING btree (nomor_kontrak)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: idx_kepegawaian_kontrak_status",
    "nilai": "CREATE INDEX idx_kepegawaian_kontrak_status ON public.kepegawaian_kontrak USING btree (status)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: idx_kepegawaian_kontrak_tanggal_selesai",
    "nilai": "CREATE INDEX idx_kepegawaian_kontrak_tanggal_selesai ON public.kepegawaian_kontrak USING btree (tanggal_selesai)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_nomor_kontrak_key",
    "nilai": "CREATE UNIQUE INDEX kepegawaian_kontrak_nomor_kontrak_key ON public.kepegawaian_kontrak USING btree (nomor_kontrak)"
  },
  {
    "bagian": "index",
    "item": "kepegawaian_kontrak :: kepegawaian_kontrak_pkey",
    "nilai": "CREATE UNIQUE INDEX kepegawaian_kontrak_pkey ON public.kepegawaian_kontrak USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_angkatan",
    "nilai": "CREATE INDEX idx_kesiswaan_angkatan ON public.kesiswaan USING btree (angkatan_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_asrama",
    "nilai": "CREATE INDEX idx_kesiswaan_asrama ON public.kesiswaan USING btree (asrama_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_cabang",
    "nilai": "CREATE INDEX idx_kesiswaan_cabang ON public.kesiswaan USING btree (cabang_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_jalur_masuk",
    "nilai": "CREATE INDEX idx_kesiswaan_jalur_masuk ON public.kesiswaan USING btree (jalur_masuk)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_kelas",
    "nilai": "CREATE INDEX idx_kesiswaan_kelas ON public.kesiswaan USING btree (kelas_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_nama",
    "nilai": "CREATE INDEX idx_kesiswaan_nama ON public.kesiswaan USING btree (nama_lengkap)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_nis",
    "nilai": "CREATE INDEX idx_kesiswaan_nis ON public.kesiswaan USING btree (nis)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_nisn",
    "nilai": "CREATE INDEX idx_kesiswaan_nisn ON public.kesiswaan USING btree (nisn)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_rombel",
    "nilai": "CREATE INDEX idx_kesiswaan_rombel ON public.kesiswaan USING btree (rombel_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_status",
    "nilai": "CREATE INDEX idx_kesiswaan_status ON public.kesiswaan USING btree (status)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_tahun_ajaran",
    "nilai": "CREATE INDEX idx_kesiswaan_tahun_ajaran ON public.kesiswaan USING btree (tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: idx_kesiswaan_user_id",
    "nilai": "CREATE INDEX idx_kesiswaan_user_id ON public.kesiswaan USING btree (user_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: kesiswaan_nis_key",
    "nilai": "CREATE UNIQUE INDEX kesiswaan_nis_key ON public.kesiswaan USING btree (nis)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan :: kesiswaan_pkey",
    "nilai": "CREATE UNIQUE INDEX kesiswaan_pkey ON public.kesiswaan USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_angkatan",
    "nilai": "CREATE INDEX idx_kesiswaan_history_angkatan ON public.kesiswaan_history USING btree (angkatan_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_cabang",
    "nilai": "CREATE INDEX idx_kesiswaan_history_cabang ON public.kesiswaan_history USING btree (cabang_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_kelas",
    "nilai": "CREATE INDEX idx_kesiswaan_history_kelas ON public.kesiswaan_history USING btree (kelas_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_rombel",
    "nilai": "CREATE INDEX idx_kesiswaan_history_rombel ON public.kesiswaan_history USING btree (rombel_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_siswa",
    "nilai": "CREATE INDEX idx_kesiswaan_history_siswa ON public.kesiswaan_history USING btree (kesiswaan_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: idx_kesiswaan_history_tahun",
    "nilai": "CREATE INDEX idx_kesiswaan_history_tahun ON public.kesiswaan_history USING btree (tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: kesiswaan_history_pkey",
    "nilai": "CREATE UNIQUE INDEX kesiswaan_history_pkey ON public.kesiswaan_history USING btree (id)"
  },
  {
    "bagian": "index",
    "item": "kesiswaan_history :: unique_siswa_tahun_ajaran",
    "nilai": "CREATE UNIQUE INDEX unique_siswa_tahun_ajaran ON public.kesiswaan_history USING btree (kesiswaan_id, tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_asrama",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_asrama ON public.penugasan_musyrif USING btree (asrama_id)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_cabang",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_cabang ON public.penugasan_musyrif USING btree (cabang_id)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_kelas",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_kelas ON public.penugasan_musyrif USING btree (tingkat_kelas)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_kepegawaian",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_kepegawaian ON public.penugasan_musyrif USING btree (kepegawaian_id)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_status",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_status ON public.penugasan_musyrif USING btree (status)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_tahun_ajaran",
    "nilai": "CREATE INDEX idx_penugasan_musyrif_tahun_ajaran ON public.penugasan_musyrif USING btree (tahun_ajaran_id)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: idx_penugasan_musyrif_unique",
    "nilai": "CREATE UNIQUE INDEX idx_penugasan_musyrif_unique ON public.penugasan_musyrif USING btree (kepegawaian_id, tahun_ajaran_id) WHERE ((status)::text = 'active'::text)"
  },
  {
    "bagian": "index",
    "item": "penugasan_musyrif :: penugasan_musyrif_pkey",
    "nilai": "CREATE UNIQUE INDEX penugasan_musyrif_pkey ON public.penugasan_musyrif USING btree (id)"
  }
]

Q4 :
[
  {
    "bagian": "policy",
    "item": "absensi_pegawai :: Admin dapat delete absensi",
    "nilai": "cmd=DELETE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "absensi_pegawai :: Admin dapat melihat semua absensi",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "absensi_pegawai :: Admin dapat update absensi",
    "nilai": "cmd=UPDATE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "absensi_pegawai :: Pegawai dapat insert absensi sendiri",
    "nilai": "cmd=INSERT roles=public using=- check=(kepegawaian_id IN ( SELECT kepegawaian.id\n   FROM kepegawaian\n  WHERE (kepegawaian.user_id = auth.uid())))"
  },
  {
    "bagian": "policy",
    "item": "absensi_pegawai :: Pegawai dapat melihat absensi sendiri",
    "nilai": "cmd=SELECT roles=public using=((kepegawaian_id IN ( SELECT kepegawaian.id\n   FROM kepegawaian\n  WHERE (kepegawaian.user_id = auth.uid()))) AND (NOT (EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text]))))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_guru_mapel :: Admin can manage akademik_guru_mapel",
    "nilai": "cmd=ALL roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_guru_mapel :: Authenticated can view akademik_guru_map",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_jadwal :: Authenticated can view akademik_jadwal",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_jadwal :: Staff can manage akademik_jadwal",
    "nilai": "cmd=ALL roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text, 'guru'::text, 'staff'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_kalender :: Admin can manage akademik_kalender",
    "nilai": "cmd=ALL roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_kalender :: Allow all for authenticated users on akade",
    "nilai": "cmd=ALL roles=authenticated using=true check=true"
  },
  {
    "bagian": "policy",
    "item": "akademik_kalender :: Authenticated can view akademik_kalender",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_setting_jp :: Admin can manage akademik_setting_jp",
    "nilai": "cmd=ALL roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "akademik_setting_jp :: Authenticated can view akademik_setting_",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Allow anon SELECT asrama",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Authenticated users can view asrama",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Super Admin and Admin can insert asrama",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Super Admin and Admin can update asrama",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "asrama :: Super Admin can delete asrama",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "bidang :: Admin can delete bidang",
    "nilai": "cmd=DELETE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "bidang :: Admin can insert bidang",
    "nilai": "cmd=INSERT roles=authenticated using=- check=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text])))))"
  },
  {
    "bagian": "policy",
    "item": "bidang :: Admin can update bidang",
    "nilai": "cmd=UPDATE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]))))) check=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text])))))"
  },
  {
    "bagian": "policy",
    "item": "bidang :: Authenticated users can view bidang",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow anon SELECT cabang",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow public read cabang",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Authenticated users can view cabang",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Super Admin and Admin can insert cabang",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Super Admin and Admin can update cabang",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "cabang :: Super Admin can delete cabang",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow authenticated users to delete jabatan",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow authenticated users to insert jabatan",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow authenticated users to read jabatan",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow authenticated users to update jabatan",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=true"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "jabatan :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow anon SELECT kelas",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow public read kelas",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Authenticated users can view kelas",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Super Admin and Admin can insert kelas",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Super Admin and Admin can update kelas",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "kelas :: Super Admin can delete kelas",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Users can delete kepegawaian",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Users can insert kepegawaian",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Users can update kepegawaian",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=true"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian :: Userscan view all kepegawaian",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_bidang :: Admin can delete kepegawaian_bidang",
    "nilai": "cmd=DELETE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_bidang :: Admin can insert kepegawaian_bidang",
    "nilai": "cmd=INSERT roles=authenticated using=- check=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text])))))"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_bidang :: Admin can update kepegawaian_bidang",
    "nilai": "cmd=UPDATE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text]))))) check=(EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text])))))"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_bidang :: Authenticated users can view kepegawaian_",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_cabang :: Authenticated users can view kepegawaian_",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_cabang :: Super Admin and Admin can delete kepegawa",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_cabang :: Super Admin and Admin can insert kepegawa",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_cabang :: Super Admin and Admin can update kepegawa",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_kontrak :: Allow authenticated users to delete kont",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_kontrak :: Allow authenticated users to insert kont",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_kontrak :: Allow authenticated users to read kontra",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_kontrak :: Allow authenticated users to update kont",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_pendidikan_formal :: Allow all operations on pendid",
    "nilai": "cmd=ALL roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_pendidikan_formal :: Users can manage pendidikan fo",
    "nilai": "cmd=ALL roles=authenticated using=true check=true"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_pendidikan_informal :: Allow all operations on pend",
    "nilai": "cmd=ALL roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "kepegawaian_pendidikan_informal :: Users can manage pendidikan ",
    "nilai": "cmd=ALL roles=authenticated using=true check=true"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Admin and Kepala Asrama can update kesiswaan",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text])"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Admin can delete kesiswaan",
    "nilai": "cmd=DELETE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Admin can insert kesiswaan",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Admin can view all kesiswaan",
    "nilai": "cmd=SELECT roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'staff'::text, 'guru'::text, 'kepala_asrama'::text, 'musyrif'::text, 'kepala_sekolah'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Allow anon SELECT kesiswaan for perizinan",
    "nilai": "cmd=SELECT roles=anon using=((status)::text = 'aktif'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Santri can update own data",
    "nilai": "cmd=UPDATE roles=public using=((user_id = auth.uid()) OR (EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text])))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Santri can view own data",
    "nilai": "cmd=SELECT roles=public using=((user_id = auth.uid()) OR (EXISTS ( SELECT 1\n   FROM users_hibro\n  WHERE ((users_hibro.id = auth.uid()) AND (users_hibro.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'kepala_sekolah'::text, 'guru'::text, 'staff'::text, 'guru_ekskul'::text])))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Siswa can update own data",
    "nilai": "cmd=UPDATE roles=public using=(auth.uid() = user_id) check=(auth.uid() = user_id)"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Siswa can view own data",
    "nilai": "cmd=SELECT roles=public using=(auth.uid() = user_id) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Super Admin can delete kesiswaan",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Wali can update anak data",
    "nilai": "cmd=UPDATE roles=public using=(EXISTS ( SELECT 1\n   FROM (kesiswaan_wali kw\n     JOIN wali_santri ws ON ((kw.wali_santri_id = ws.id)))\n  WHERE ((kw.kesiswaan_id = kesiswaan.id) AND (ws.user_id = auth.uid())))) check=(EXISTS ( SELECT 1\n   FROM (kesiswaan_wali kw\n     JOIN wali_santri ws ON ((kw.wali_santri_id = ws.id)))\n  WHERE ((kw.kesiswaan_id = kesiswaan.id) AND (ws.user_id = auth.uid()))))"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Wali can view anak data",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM (kesiswaan_wali kw\n     JOIN wali_santri ws ON ((kw.wali_santri_id = ws.id)))\n  WHERE ((kw.kesiswaan_id = kesiswaan.id) AND (ws.user_id = auth.uid())))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan :: Wali can view children data",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM (kesiswaan_wali kw\n     JOIN wali_santri ws ON ((kw.wali_santri_id = ws.id)))\n  WHERE ((kw.kesiswaan_id = kesiswaan.id) AND (ws.user_id = auth.uid())))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Admin can delete kesiswaan_history",
    "nilai": "cmd=DELETE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'admin_sekolah'::text, 'admin_yayasan'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Admin can insert kesiswaan_history",
    "nilai": "cmd=INSERT roles=public using=- check=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'admin_sekolah'::text, 'admin_yayasan'::text])))))"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Admin can update kesiswaan_history",
    "nilai": "cmd=UPDATE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text, 'admin_sekolah'::text, 'admin_yayasan'::text]))))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Admin can view all kesiswaan_history",
    "nilai": "cmd=SELECT roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'admin_sekolah'::text, 'admin_yayasan'::text, 'kepala_sekolah'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Guru can view kesiswaan_history",
    "nilai": "cmd=SELECT roles=public using=check_user_role(ARRAY['guru'::text, 'teacher'::text, 'staff'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Siswa can view own history",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM kesiswaan k\n  WHERE ((k.id = kesiswaan_history.kesiswaan_id) AND (k.user_id = auth.uid())))) check=-"
  },
  {
    "bagian": "policy",
    "item": "kesiswaan_history :: Wali can view anak history",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM (kesiswaan_wali kw\n     JOIN wali_santri ws ON ((kw.wali_santri_id = ws.id)))\n  WHERE ((kw.kesiswaan_id = kesiswaan_history.kesiswaan_id) AND (ws.user_id = auth.uid())))) check=-"
  },
  {
    "bagian": "policy",
    "item": "penugasan_musyrif :: Admin can insert penugasan musyrif",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text])"
  },
  {
    "bagian": "policy",
    "item": "penugasan_musyrif :: Admin can update penugasan musyrif",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text])"
  },
  {
    "bagian": "policy",
    "item": "penugasan_musyrif :: Admin can view all penugasan musyrif",
    "nilai": "cmd=SELECT roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text, 'kepala_asrama'::text, 'kepala_sekolah'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "penugasan_musyrif :: Musyrif can view their own penugasan",
    "nilai": "cmd=SELECT roles=public using=(check_user_role(ARRAY['musyrif'::text, 'teacher'::text]) AND (kepegawaian_id IN ( SELECT kepegawaian.id\n   FROM kepegawaian\n  WHERE (kepegawaian.user_id = auth.uid())))) check=-"
  },
  {
    "bagian": "policy",
    "item": "penugasan_musyrif :: Super Admin can delete penugasan musyrif",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Authenticated users can view rombel",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Super Admin and Admin can insert rombel",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Super Admin and Admin can update rombel",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "rombel :: Super Admin can delete rombel",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Allow delete for authenticated users",
    "nilai": "cmd=DELETE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Allow insert for authenticated users",
    "nilai": "cmd=INSERT roles=authenticated using=- check=true"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Allow public read tahun_ajaran",
    "nilai": "cmd=SELECT roles=anon using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Allow read access to authenticated users",
    "nilai": "cmd=SELECT roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Allow update for authenticated users",
    "nilai": "cmd=UPDATE roles=authenticated using=true check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Authenticated users can view tahun_ajaran",
    "nilai": "cmd=SELECT roles=public using=(auth.role() = 'authenticated'::text) check=-"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Super Admin and Admin can insert tahun_ajaran",
    "nilai": "cmd=INSERT roles=public using=- check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Super Admin and Admin can update tahun_ajaran",
    "nilai": "cmd=UPDATE roles=public using=check_user_role(ARRAY['super_admin'::text, 'admin'::text]) check=check_user_role(ARRAY['super_admin'::text, 'admin'::text])"
  },
  {
    "bagian": "policy",
    "item": "tahun_ajaran :: Super Admin can delete tahun_ajaran",
    "nilai": "cmd=DELETE roles=public using=check_user_role(ARRAY['super_admin'::text]) check=-"
  },
  {
    "bagian": "policy",
    "item": "user_roles :: user_roles_delete_admin",
    "nilai": "cmd=DELETE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text])) AND (u.is_active = true)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "user_roles :: user_roles_insert_admin",
    "nilai": "cmd=INSERT roles=authenticated using=- check=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text])) AND (u.is_active = true))))"
  },
  {
    "bagian": "policy",
    "item": "user_roles :: user_roles_select_admin",
    "nilai": "cmd=SELECT roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text])) AND (u.is_active = true)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "user_roles :: user_roles_select_own",
    "nilai": "cmd=SELECT roles=authenticated using=(user_id = auth.uid()) check=-"
  },
  {
    "bagian": "policy",
    "item": "user_roles :: user_roles_update_admin",
    "nilai": "cmd=UPDATE roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = ANY (ARRAY['super_admin'::text, 'admin'::text])) AND (u.is_active = true)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Admin can manage users in same cabang",
    "nilai": "cmd=ALL roles=authenticated using=((EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = 'admin'::text) AND (u.cabang = users_hibro.cabang)))) AND (role <> 'super_admin'::text)) check=((EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = 'admin'::text) AND (u.cabang = users_hibro.cabang)))) AND (role <> 'super_admin'::text))"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Admin can update users in same cabang",
    "nilai": "cmd=UPDATE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = 'admin'::text) AND (u.cabang = users_hibro.cabang) AND (users_hibro.role <> 'super_admin'::text)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Admin can view users in same cabang",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro u\n  WHERE ((u.id = auth.uid()) AND (u.role = 'admin'::text) AND (u.cabang = users_hibro.cabang)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Enable insert for authenticated users",
    "nilai": "cmd=INSERT roles=public using=- check=(auth.uid() = id)"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Only Super Admin can delete users",
    "nilai": "cmd=DELETE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Only Super Admin can insert users",
    "nilai": "cmd=INSERT roles=public using=- check=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text))))"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Super Admin can update all users",
    "nilai": "cmd=UPDATE roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Super Admin can view all users",
    "nilai": "cmd=SELECT roles=public using=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Super admin can manage all users",
    "nilai": "cmd=ALL roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text)))) check=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text))))"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Super admin can view all users",
    "nilai": "cmd=SELECT roles=authenticated using=(EXISTS ( SELECT 1\n   FROM users_hibro users_hibro_1\n  WHERE ((users_hibro_1.id = auth.uid()) AND (users_hibro_1.role = 'super_admin'::text)))) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Users can update own profile limited",
    "nilai": "cmd=UPDATE roles=public using=(auth.uid() = id) check=((auth.uid() = id) AND (role = ( SELECT users_hibro_1.role\n   FROM users_hibro users_hibro_1\n  WHERE (users_hibro_1.id = auth.uid()))) AND (cabang = ( SELECT users_hibro_1.cabang\n   FROM users_hibro users_hibro_1\n  WHERE (users_hibro_1.id = auth.uid()))) AND (is_active = ( SELECT users_hibro_1.is_active\n   FROM users_hibro users_hibro_1\n  WHERE (users_hibro_1.id = auth.uid()))))"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: Users can view own profile",
    "nilai": "cmd=SELECT roles=public using=(auth.uid() = id) check=-"
  },
  {
    "bagian": "policy",
    "item": "users_hibro :: users_hibro_select_own",
    "nilai": "cmd=SELECT roles=public using=(auth.uid() = id) check=-"
  },
  {
    "bagian": "rls",
    "item": "absensi_pegawai",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "akademik_guru_mapel",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "akademik_jadwal",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "akademik_kalender",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "akademik_setting_jp",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "asrama",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "bidang",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "cabang",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "jabatan",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kelas",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian_bidang",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian_cabang",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian_kontrak",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian_pendidikan_formal",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kepegawaian_pendidikan_informal",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kesiswaan",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "kesiswaan_history",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "penugasan_musyrif",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "rombel",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "tahun_ajaran",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "user_roles",
    "nilai": "rls=true force=false"
  },
  {
    "bagian": "rls",
    "item": "users_hibro",
    "nilai": "rls=false force=false"
  }
]

Q5 :
[
  {
    "bagian": "grant",
    "item": "absensi_pegawai :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "absensi_pegawai :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "akademik_jadwal :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "akademik_jadwal :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kepegawaian :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kepegawaian :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kepegawaian_kontrak :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kepegawaian_kontrak :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kesiswaan :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kesiswaan :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kesiswaan_history :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "kesiswaan_history :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "penugasan_musyrif :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "penugasan_musyrif :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "user_roles :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "user_roles :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "users_hibro :: anon",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  },
  {
    "bagian": "grant",
    "item": "users_hibro :: authenticated",
    "nilai": "DELETE,INSERT,REFERENCES,SELECT,TRIGGER,TRUNCATE,UPDATE"
  }
]

Q6 :
[
  {
    "bagian": "kepegawaian",
    "item": "total pegawai",
    "nilai": "72"
  },
  {
    "bagian": "kepegawaian",
    "item": "status=active",
    "nilai": "56"
  },
  {
    "bagian": "kepegawaian",
    "item": "status=resigned",
    "nilai": "16"
  },
  {
    "bagian": "kepegawaian",
    "item": "status_kepegawaian=kontrak",
    "nilai": "47"
  },
  {
    "bagian": "kepegawaian",
    "item": "status_kepegawaian=tetap",
    "nilai": "22"
  },
  {
    "bagian": "kepegawaian",
    "item": "status_kepegawaian=(null)",
    "nilai": "3"
  },
  {
    "bagian": "kepegawaian",
    "item": "jabatan_id null",
    "nilai": "2"
  },
  {
    "bagian": "kepegawaian",
    "item": "jabatan (teks) null",
    "nilai": "3"
  },
  {
    "bagian": "kepegawaian",
    "item": "jabatan_id null tapi teks terisi",
    "nilai": "2"
  },
  {
    "bagian": "kepegawaian",
    "item": "tanggal_awal_masuk null",
    "nilai": "0"
  },
  {
    "bagian": "kepegawaian",
    "item": "tmt_pengangkatan null",
    "nilai": "3"
  },
  {
    "bagian": "kepegawaian",
    "item": "tanggal_awal_masuk > tmt_pengangkatan",
    "nilai": "2"
  },
  {
    "bagian": "kepegawaian",
    "item": "sumber_gaji=(null)",
    "nilai": "3"
  },
  {
    "bagian": "kepegawaian",
    "item": "sumber_gaji=Lainnya",
    "nilai": "2"
  },
  {
    "bagian": "kepegawaian",
    "item": "sumber_gaji=Yayasan",
    "nilai": "67"
  },
  {
    "bagian": "kepegawaian",
    "item": "nip_hsi duplikat",
    "nilai": "0"
  },
  {
    "bagian": "kepegawaian",
    "item": "punya relasi cabang",
    "nilai": "72"
  },
  {
    "bagian": "kepegawaian",
    "item": "punya relasi bidang",
    "nilai": "54"
  },
  {
    "bagian": "kepegawaian",
    "item": "punya pendidikan formal",
    "nilai": "32"
  },
  {
    "bagian": "kepegawaian",
    "item": "tanpa pendidikan formal",
    "nilai": "40"
  },
  {
    "bagian": "kepegawaian",
    "item": "jenjang formal=SMA",
    "nilai": "24"
  },
  {
    "bagian": "kepegawaian",
    "item": "jenjang formal=S1",
    "nilai": "25"
  },
  {
    "bagian": "kepegawaian",
    "item": "jenjang formal=SMP",
    "nilai": "18"
  },
  {
    "bagian": "kepegawaian",
    "item": "jenjang formal=SD",
    "nilai": "17"
  },
  {
    "bagian": "kepegawaian",
    "item": "jenjang formal=S2",
    "nilai": "2"
  },
  {
    "bagian": "kepegawaian",
    "item": "user_id (kolom lama) terisi",
    "nilai": "65"
  },
  {
    "bagian": "kepegawaian",
    "item": "tautan users_hibro.kepegawaian_id terisi",
    "nilai": "65"
  },
  {
    "bagian": "kepegawaian",
    "item": "tautan users_hibro ke pegawai tak ada",
    "nilai": "0"
  }
]

Q7 :
[
  {
    "bagian": "kontrak",
    "item": "total kontrak",
    "nilai": "0"
  },
  {
    "bagian": "kontrak",
    "item": "gaji_kontrak terisi",
    "nilai": "0"
  },
  {
    "bagian": "kontrak",
    "item": "tunjangan terisi",
    "nilai": "0"
  },
  {
    "bagian": "kontrak",
    "item": "gaji_kontrak=0",
    "nilai": "0"
  },
  {
    "bagian": "kontrak",
    "item": "rentang gaji_kontrak min..max",
    "nilai": "- .. -"
  },
  {
    "bagian": "kontrak",
    "item": "pegawai punya >1 kontrak",
    "nilai": "0"
  },
  {
    "bagian": "kontrak",
    "item": "kontrak aktif bertumpang tindih",
    "nilai": "0"
  }
]