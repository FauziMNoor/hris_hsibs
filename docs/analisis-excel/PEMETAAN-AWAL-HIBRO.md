# Pemetaan awal HIBRO untuk HRIS pondok

Status: pemeriksaan terbatas source code, bukan verifikasi schema/data database live.
Pemetaan lanjutan source dan rancangan tabel/API tersedia dalam
[`BLUEPRINT-INTEGRASI-HRIS.md`](BLUEPRINT-INTEGRASI-HRIS.md).
Verifikasi schema live (tabel/kolom/relasi) sudah dijalankan read-only dan
hasilnya ada di [`verifikasi-schema/VERIFIKASI-SCHEMA.md`](verifikasi-schema/VERIFIKASI-SCHEMA.md);
verifikasi tipe/constraint/RLS/isi data menunggu `verifikasi-schema/VERIFIKASI-SQL.sql`.

Temuan verifikasi yang mengubah pemetaan awal:
- `kepegawaian` memakai `nip_hsi` (bukan `nip_hsinikn`/`nip_nasional`), punya
  `status` + `status_kepegawaian`, dan tidak menyimpan tanggal keluar.
- `rombel` live tanpa `tahun_ajaran_id`/`kelas_id`/`kapasitas`; `kelas` tanpa
  `tingkat`.
- `penugasan_musyrif` live memakai `tingkat_kelas` (tanpa `kelas_id`), tanpa
  shift/jam.
- `akademik_setting_jp` memakai `durasi_menit` (tanpa `jp_ke`).
- `kesiswaan` tidak punya tanggal masuk; `absensi_pegawai` harian tanpa jam.
- Definisi `kepegawaian_kontrak` memuat `gaji_kontrak` dan `tunjangan`; isi
  nominalnya belum diperiksa (menunggu Q7).
- File migrasi/SQL lokal **tidak** mencerminkan schema live; jangan jadikan acuan.

## Yang sudah terlihat dari kode

| Kebutuhan HRIS | Bukti di HIBRO | Catatan |
|---|---|---|
| Identitas pegawai | `src/actions/kepegawaian-actions-v2.js`: tabel `kepegawaian`, field `id` | Kandidat penghubung utama, bukan pencocokan nama |
| Jabatan aktual | `src/sections/kepegawaian/kepegawaian-kepegawaian.jsx:190–209`: tabel `jabatan`, `id`, `jabatan`, `kode_jabatan` | Form mengambil master DB; jangan memakai konstanta saja |
| Konteks guru/asrama | File form yang sama:122–153: saran Guru → kurikulum; Musyrif → keasramaan | Saran UI, bukan bukti pembagian wajib semua pegawai |
| Multi-cabang | File form yang sama:155–188: `kepegawaian_cabang`, `cabang_id`, `is_primary` | Satu orang bisa memiliki beberapa cabang |
| Multi-bidang | File form yang sama:88–120: `kepegawaian_bidang`, `bidang_id`, `is_primary`, `is_kepala` | Lingkup akses/perencanaan tidak cukup satu string unit |
| Tanggal acuan masa kerja | File form yang sama:275–276,323–324: `tanggal_awal_masuk`, `tmt_pengangkatan` | Dua tanggal berbeda, pilihan kebijakan belum ditentukan |
| Pendidikan | `src/actions/kepegawaian-actions-v2.js:162–188`: `kepegawaian_pendidikan_formal` dan informal | Jenjang formal terhubung melalui `kepegawaian_id` |
| Role ganda | `src/utils/role-utils.js`: `user.role` dan `user.roles`, sumber disebut `users_hibro`/`user_roles` | Role aplikasi tidak sama dengan jabatan atau kewenangan melihat upah |
| Referensi jabatan pondok | `src/constants/kepegawaian-options.js`: Guru, Kepala Asrama, Musyrif/ah, Waka Diniyyah dll. | Konstanta dapat berbeda dari master DB aktual |
| Sumber gaji | Form dan actions: `sumber_gaji` | Menyatakan sumber pendanaan, bukan nominal gaji |
| Keuangan pegawai | `src/sections/kepegawaian/kepegawaian-keuangan.jsx:20–25`: NPWP/rekening | Bagian yang diperiksa belum menunjukkan nominal gaji; tidak membuktikan ketiadaan di modul lain |

## Pertanyaan teknis yang perlu dituntaskan

1. Query/schema aktif kepegawaian, konsistensi NIP lama/baru, dan keterkaitan auth user.
2. Representasi jabatan pada `kepegawaian`: ID/kode/nama, termasuk kompatibilitas data lama.
3. Penugasan guru (mapel/kelas/periode) dan musyrif/musyrifah (asrama/periode).
4. Pegawai rangkap tugas, lintas cabang, dan kapasitas yang sudah dialokasikan.
5. Sumber gaji pokok aktual dan riwayatnya di modul lain/database, jika tersedia.
6. Hak akses database/API, role aktual, dan pola integrasi yang sudah digunakan OKR.
7. Kelengkapan pendidikan serta tanggal masa kerja; jangan mengganti data kosong
   dengan nilai yang diam-diam menghasilkan penetapan resmi.

## Urutan tindak lanjut

Audit sumber data dan autentikasi → matriks field serta kepemilikan data →
rancangan entitas dan izin HRIS → mesin hitung tervalidasi → halaman kerja dan
alur penetapan → pengujian integrasi.

Model manpower perlu mengakomodasi JP guru, jadwal/kehadiran asrama, dan
kompetensi/waktu yang kompatibel. Formula Excel tetap menjadi baseline;
tambahan model khas pondok dicatat sebagai keputusan produk tersendiri.
