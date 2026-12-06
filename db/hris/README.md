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
| `04_manpower.sql` | Skenario, populasi, aturan, beban kerja, shift, kapasitas, alokasi | 02 |
| `05_results_budget.sql` | Hasil kebutuhan/gap + anggaran per baris | 04 |
| `06_audit_rls.sql` | Audit internal dan pencabutan akses langsung ke schema | 01–05 |
| `07_seed_contoh.sql` | Dua kebijakan contoh berstatus draft | 06; opsional, untuk pengembangan |

Sebelum penerapan di Supabase, periksa `00_preflight.sql` dan hasil Q1–Q14 dari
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

## Hak akses

Seluruh tabel mengaktifkan RLS saat dibuat. `anon` dan `authenticated` belum
mempunyai akses tabel, fungsi, atau skema. Akses dibuka per RPC setelah signature
role HIBRO, scope cabang/bidang/pegawai, dan alur penetapan diverifikasi.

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

Mandat Direktur dan admin upah dapat dikonfigurasi setelah RPC siap. Mandat
administratif tidak memberikan kewenangan menetapkan upah.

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
| D17 kalender | `hris_population_snapshots.period_month`, kalender dibaca dari HIBRO |
| D18 pooling | `hris_staffing_rules.pool_keys`, `hris_allocations.competency_key` |
| D19 horizon/lead time | `hris_planning_scenarios.horizon_*`, `recruit_start_month` |
| D20 proyeksi | `hris_population_snapshots` + `hris_population_forecasts` |
| D21 gap | `hris_employee_capacity`, `hris_allocations`, `hris_staffing_results` |
| D22 komponen | `hris_budget_lines` (pokok, tunjangan, THR, iuran, rekrut) |
| D23 tarif lowongan | `source = 'vacancy_assumption'`, `vacancy_ref` |
| D24 prorata | `proration_days` |

## Yang sengaja belum ada

- Tabel tandingan pegawai/santri. Master tetap HIBRO.
- Angka rasio, UMK, jam, shift, dan bobot yang di-hardcode. Semua parameter.
- RPC transaksional (`hris_calculate_wage`, `hris_approve_wage_decision`,
  `hris_calculate_staffing_scenario`, `hris_get_budget_projection`). RPC
  ditulis setelah Q1–Q14 dan uji otorisasi, karena memerlukan signature RPC
  HIBRO yang terverifikasi.
- Validasi cakupan shift per kejadian, pemetaan JP ke sesi kalender, dan
  pemeriksaan bentrok penugasan.
- Bukti sumber per field dan pemeriksaan ulang perubahan master ketika menyetujui
  draft. Kalkulasi saat ini menyimpan kolom snapshot, versi formula dan hash input.
