# DDL schema `hris` — HRIS HSIBoardingSchool

Migrasi bertahap untuk schema `hris` di proyek Supabase HIBRO (keputusan D1, D2).
Semua tabel, view, fungsi, index, constraint, dan tipe berawalan `hris_`.

**Status: draf skema, belum diterapkan di Supabase.** ID HIBRO disimpan sebagai
referensi tanpa foreign key lintas skema agar migrasi tidak memasang trigger
pada tabel HIBRO. RPC nantinya memvalidasi master saat input dibuat; ID dan
snapshot tetap tersimpan saat master HIBRO berubah.

## Urutan menjalankan

| Berkas | Isi | Prasyarat |
|---|---|---|
| `00_preflight.sql` | Pemeriksaan read-only tabel/kolom/tipe HIBRO | — |
| `01_schema_helpers.sql` | Schema `hris`, enum, mandat akses, helper izin | Preflight lolos |
| `02_policy_job_grade.sql` | Kebijakan berversi, evaluasi jabatan, rentang grade | 01 |
| `03_wage.sql` | Rekomendasi upah + penetapan resmi + larangan periode tumpang tindih | 02 |
| `04_manpower.sql` | Skenario, populasi, aturan, jam mengajar manual per bulan, beban kerja, shift, kapasitas, alokasi | 02 |
| `05_results_budget.sql` | Hasil kebutuhan/gap + anggaran per baris | 04 |
| `06_audit_rls.sql` | Audit internal dan pencabutan akses langsung ke schema | 01–05 |
| `07_seed_contoh.sql` | Dua kebijakan contoh berstatus draft | 06; opsional, untuk pengembangan |
| `08_wage_rpc.sql` | RPC akses, master pegawai, rekomendasi, pengajuan, dan penetapan upah pokok | 06 |
| `09_teacher_workload_rpc.sql` | RPC daftar dan pembuatan skenario, input jam mengajar efektif bulanan | 08 |

Sebelum penerapan di Supabase, periksa `00_preflight.sql` dan hasil Q1–Q15 dari
[`VERIFIKASI-SQL.sql`](../../docs/analisis-excel/verifikasi-schema/VERIFIKASI-SQL.sql).
Keduanya berisi query baca. Bagian D preflight harus mengembalikan nol baris:
instalasi hanya untuk schema baru. Jika `hris` sudah ada, hentikan instalasi
dan tinjau isinya. Bagian E menampilkan event trigger global yang perlu diperiksa
karena dapat dijalankan oleh DDL, termasuk DDL pada schema baru.

Instalasi `01`–`06` hanya membuat objek di `hris`. Skrip tidak berisi `DROP`,
`TRUNCATE`, atau perintah penghapusan baris. Seluruh foreign key menunjuk ke
tabel HRIS, dengan `ON DELETE RESTRICT`. Nama tabel, tipe, fungsi, index,
trigger, dan constraint memakai awalan `hris_`; schema bernama `hris`.

Untuk proyek produksi, jalankan `01`–`06` sebagai **satu transaksi**, supaya
kesalahan atau benturan nama membatalkan seluruh instalasi. Dari root proyek
di PowerShell, siapkan teks SQL untuk satu kali Run di SQL Editor:

```powershell
$files = Get-ChildItem db/hris -Filter '*.sql' | Where-Object Name -Match '^0[1-6]_' | Sort-Object Name
if ($files.Count -ne 6) { throw 'Diperlukan enam berkas DDL (01–06).' }
$body = foreach ($file in $files) {
  (Get-Content -Raw -Encoding UTF8 -LiteralPath $file.FullName) -replace '(?m)^(begin|commit);[ \t]*\r?$', ''
}
("BEGIN;`n" + ($body -join "`n") + "`nCOMMIT;") | Set-Clipboard
```

Perintah PowerShell ini hanya menyalin teks SQL ke clipboard. `07_seed_contoh.sql`
terpisah untuk basis data pengembangan.

Prasyarat server: PostgreSQL 15+ karena memakai `NULLS NOT DISTINCT`.

## Uji integrasi Supabase

Uji pada proyek Supabase non-produksi dengan master HIBRO tiruan. Jalankan
preflight dan migrasi 01–06, lalu 08–09. Fungsi upah dan manpower memerlukan akses baca dari
owner migrasi ke `auth.mfa_factors`; akun dengan faktor terverifikasi harus
memakai sesi `aal2`. Tambahkan `hris` ke *Exposed schemas* pada API Settings
proyek uji agar Supabase JS dapat memanggil `.schema('hris')`.

Jalankan aplikasi dengan Node.js 22+ dan isi `VITE_SUPABASE_URL` serta
`VITE_SUPABASE_ANON_KEY` untuk proyek **uji**. Siapkan akun uji admin dan
Direktur dengan mandat berbeda, serta satu pegawai, jabatan, dan kebijakan
uji cabang. Jalankan alur pengajuan, tinjauan, pengembalian, penetapan, dan
revisi dari `/dashboard`. Uji juga akun tanpa mandat, cabang lain, anon,
dan akun MFA sebelum/sesudah verifikasi. Uji lokal dengan data tiruan
terpisah dari validasi Auth, RLS, dan PostgREST proyek Supabase.

Pengecekan read-only pada target HIBRO yang saat ini ada di `.env`:
Auth merespons HTTP 200 dan login email diaktifkan. PostgREST mengembalikan
`PGRST106` untuk schema `hris` dengan role anon, sehingga schema tersebut belum
tersedia melalui API untuk role itu. Ini belum membuktikan status instalasi
schema di database atau hasil login/MFA dengan akun sungguhan.

Untuk beban guru, buka `/dashboard/manpower`. Mandat `manpower.manage` per
cabang mengizinkan pembuatan skenario 12 bulan dan input jam efektif di
skenario draft. Mandat `manpower.read` mengizinkan pembacaan. Jam 0 yang
sengaja disimpan berbeda dari baris yang belum diisi. Salah cabang, di luar
horizon, dan perubahan pada skenario non-draft ditolak di server.

## Hak akses

Seluruh tabel mengaktifkan RLS saat dibuat. Setelah 08, `authenticated`
mendapat `USAGE` skema dan `EXECUTE` hanya untuk RPC yang tercantum di bawah.
Mandat HRIS diikat ke `auth.uid()`;
role, status, dan tautan pegawai dari HIBRO tidak memberi izin HRIS.

Rencana permission (disimpan di `hris.hris_access_grants`):

`policy.read`, `policy.manage`, `manpower.read`, `manpower.manage`,
`wage.draft`, `wage.nominal.read`, `wage.decide`,
`budget.read`, `budget.manage`, `audit.read`, `access.manage`.

Aturan:

- `cabang_id NULL` pada grant = berlaku seluruh lembaga.
- Tanpa grant = ditolak (fail-closed), termasuk bila UI menyembunyikan menu.
- Nominal individu memerlukan `wage.nominal.read`; menetapkan upah memerlukan
  `wage.decide` (D11: Direktur).
- Admin upah yang ditunjuk memakai `wage.draft`, bukan `wage.decide`.

Untuk pengujian, operator database menyiapkan mandat khusus akun uji langsung
di `hris_access_grants`. Fungsi rilis ini mendukung scope cabang/lembaga;
mandat dengan `bidang_id` belum aktif. Penetap perlu `wage.decide` lingkup
lembaga dan `wage.nominal.read` untuk cabang yang ditangani.

## Alur API upah pokok

1. `hris_get_access()` mengembalikan mandat aktif akun sendiri.
   `hris_get_wage_branches()` hanya mengembalikan cabang yang diizinkan.
2. `hris_get_wage_employees(cabang)` menampilkan data minimum pegawai aktif
   dalam cabang untuk pemegang `wage.draft`; tanpa nominal.
3. `hris_calculate_wage(pegawai, cabang, tanggal_berlaku)` menyimpan
   rekomendasi dari kebijakan upah aktif cabang, evaluasi jabatan, dan
   rentang grade. Perlu `wage.draft` dan `wage.nominal.read`. Siapkan ketiga
   data kebijakan dahulu di lingkungan uji. Pendidikan/tarif yang belum
   lengkap menghentikan perhitungan.
4. `hris_submit_wage_decision(id_usulan, id_kalkulasi, nominal, alasan, id_digantikan)`
   menyimpan usulan. Gunakan UUID usulan yang sama saat mengulang permintaan
   yang sama. Alasan wajib bila nominal berbeda dari rekomendasi.
5. Direktur meninjau `hris_get_wage_proposals(cabang)` lalu memanggil
   `hris_approve_wage_decision(id_usulan)`. Input dibaca ulang; draft yang
   berubah harus dihitung ulang. Revisi mengakhiri periode lama sehari
   sebelum penetapan baru dalam transaksi yang sama. Perubahan diaudit.
   Direktur juga dapat mengembalikan usulan dengan alasan melalui
   `hris_reject_wage_decision`. Penyusun melihat status dan alasan pada
   `hris_get_my_wage_proposals`; pemegang mandat nominal dapat melihat
   keputusan resmi melalui `hris_get_wage_history`.

## Pemetaan keputusan → objek

| Keputusan | Objek |
|---|---|
| D1/D2 proyek + schema | schema `hris`, seluruh tabel |
| D3 upah dulu | Fondasi upah di `02`–`03`; audit lintas modul terpasang di `06` |
| D4 angka contoh | `hris_policy_versions.is_example`; contoh tidak boleh `active` |
| D5 UMK per cabang | `hris_policy_versions.cabang_id` + `parameters.umk`; `hris_grade_ranges` |
| D6 jarak/lebar | `parameters.grade_gap`, `parameters.range_width` |
| D7 masa kerja | `hris_wage_calculations.service_basis_date`, `years_of_service` |
| D8 pendidikan | `parameters.education_rates`, `education_level`, `education_rate` |
| D9 satu jabatan | `hris_wage_calculations.jabatan_id` |
| D10 di atas maksimum | `salary_status` (`DI ATAS RENTANG`), tidak memotong nominal |
| D11 penetap | `wage.decide` + `hris_wage_decisions.decided_by` |
| D12/D13 guru | `service_key = 'guru'`, `requirement_kind = 'workload'` |
| D14 shift | `hris_shifts`, `hris_shift_assignments`, `min_staff` per shift |
| D15 kapasitas | `hris_employee_capacity`, `parameters` kapasitas |
| D16 JP | `parameters.jp_duration_source = 'akademik_setting_jp.durasi_menit'` |
| D17 kalender | Entri `tipe='libur'` HIBRO kandidat pembanding pertemuan; pemetaan tanggal dan scope perlu validasi |
| D18 pooling | `hris_staffing_rules.pool_keys`, `hris_allocations.competency_key` |
| D19 horizon/lead time | `hris_planning_scenarios.horizon_*`, `recruit_start_month` |
| D20 proyeksi | `hris_population_snapshots` + `hris_population_forecasts` |
| D21 gap | `hris_employee_capacity`, `hris_allocations`, `hris_staffing_results` |
| D22 komponen | `hris_budget_lines` (pokok, tunjangan, THR, iuran, rekrut) |
| D23 tarif lowongan | `source = 'vacancy_assumption'`, `vacancy_ref` |
| D24 prorata | `proration_days` |
| D25 beban guru manual | `hris_teacher_monthly_workloads`: jam efektif per guru/cabang/bulan/skenario; perubahan diaudit. RPC harus memvalidasi scope, master, dan horizon skenario |

## Yang sengaja belum ada

- Tabel tandingan pegawai/santri. Master tetap HIBRO.
- Angka rasio, UMK, jam, shift, dan bobot yang di-hardcode. Semua parameter.
- RPC pengelolaan kebijakan/mandat, tunjangan,
  `hris_calculate_staffing_scenario`, dan `hris_get_budget_projection`.
- Integrasi `pengajuan_cuti`: Q13 hanya mengidentifikasi tabel. Kapasitas
   tetap diisi manual sampai struktur, isi, dan pemetaan cuti terverifikasi.
- Validasi cakupan shift per kejadian, pemetaan JP ke sesi kalender, dan
  pemeriksaan bentrok penugasan.
- Bukti sumber per field. Kalkulasi menyimpan snapshot, versi formula, dan
  hash input yang diperiksa ulang saat penetapan.
