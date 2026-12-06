# Mesin hitung HRIS (upah & manpower dasar)

Status: **tahap awal selesai** — fungsi murni tanpa UI/database, diuji terhadap
baseline dan probe Excel. Belum terhubung ke HIBRO/Supabase, belum mencakup
gap kapasitas eksisting, konversi JP, proyeksi populasi, dan anggaran.

Berkas:

| Berkas | Isi |
|---|---|
| `src/lib/hris/calc/result.js` | bentuk hasil `ok`/`incomplete`/`invalid`, pembulatan Excel |
| `src/lib/hris/calc/wage.js` | skor jabatan, grade, struktur & skala upah, status gaji, simulasi UMK |
| `src/lib/hris/calc/manpower.js` | kapasitas, kebutuhan aktivitas, proyeksi bulanan, rasio, penggabungan |
| `src/lib/hris/calc/policy-examples.js` | **parameter contoh**, bukan kebijakan resmi |
| `tests/hris/wage.test.js` | 12 uji paritas upah |
| `tests/hris/manpower.test.js` | 13 uji paritas manpower |

Jalankan: `npm test` (Node `node:test`, tanpa dependensi tambahan).

## 1. Prinsip hasil

Semua fungsi mengembalikan objek:

```js
{ status: 'ok', value: ..., reasons: [] }
{ status: 'incomplete', value: null, reasons: [{ code, message }] }
{ status: 'invalid', value: null, reasons: [{ code, message }] }
```

- `incomplete`: input/parameter belum tersedia (mis. rasio belum ditetapkan,
  pendidikan belum dipetakan, kapasitas belum diisi).
- `invalid`: input ada tetapi tidak sah (mis. masa kerja negatif, level tidak
  dikenal, kapasitas nol, periode terbalik).

Ini menerapkan aturan proyek “input kosong/rasio nol/kapasitas nol ⇒ **belum
dapat dihitung**, bukan nol”. Pemanggil tidak boleh memperlakukan `value: null`
sebagai nol.

## 2. API upah (`wage.js`)

| Fungsi | Rumus/perilaku |
|---|---|
| `scoreJob(levels, weights)` | `ROUND(100 × Σ(level × bobot), 0)`; level 1–5, bobot total 1 |
| `gradeForScore(score, gradeTable)` | LOOKUP **batas bawah**; skor di luar 100–500 ditolak |
| `buildSalaryStructure({umk, gradeGap, rangeWidth, grades})` | minimum I = UMK; minimum berikutnya `ROUND(min × (1+jarak))`; maksimum `ROUND(min × (1+lebar))`; midpoint `ROUND((min+maks)/2)` |
| `individualSalaryScale({range, yearsOfService, education, policy})` | `MIN(maks, ROUND(min × (1 + kenaikan×masa + tambahan pendidikan)))` |
| `salaryStatus({salary, recommended, maximum})` | `DI BAWAH SKALA` → `DI ATAS RENTANG` → `SESUAI` |
| `compaRatio({salary, midpoint})` | `gaji / midpoint` |
| `simulateUmk({currentUmk, newUmk, headcountByGrade, policy})` | struktur lama/baru, total midpoint bulanan/tahunan, selisih |

Catatan:

- Pembulatan memakai `ROUND`/`ROUNDUP` Excel (setengah menjauhi nol), bukan
  `Math.round` mentah.
- `simulateUmk` selalu berlabel `basis: 'midpoint-estimate'`; hasilnya bukan
  payroll aktual dan tidak memuat THR/BPJS/pajak/tunjangan.

## 3. API manpower (`manpower.js`)

| Fungsi | Perilaku |
|---|---|
| `capacityForWorkType(type, policy, days?)` | `jam/hari × hari efektif × availability` |
| `activityRequirement(activity, policy)` | jam dasar → disesuaikan produktivitas → buffer → `ROUNDUP(jam/kapasitas)` |
| `activityActiveInMonth(activity, month)` | `mulai ≤ m ≤ selesai` dan `(m − mulai) mod interval = 0` |
| `projectMonthly({activities, policy, months?, pools?})` | jam per pool, headcount per bulan, puncak; pooling default FT/PT |
| `requiredByRatio({population, studentsPerStaff})` | `ceil(populasi / rasio)` |
| `combineRequirements({..., relation})` | `max` (layanan sama) atau `sum` (layanan berbeda); tanpa `relation` ⇒ incomplete |

Perilaku yang dipertahankan dari Excel:

- Formulir membulatkan **per aktivitas** (`Σ ROUNDUP`), proyeksi bulanan
  membulatkan **setelah pooling** jam. Dua tugas kecil bisa menjadi 2 orang di
  formulir tetapi 1 orang di proyeksi (probe M01).
- Jam aktivitas tidak berubah mengikuti hari kerja bulanan; hari kerja hanya
  mengubah kapasitas pembagi (M07).
- Pooling default hanya FT/PT. Pooling per kompetensi/lokasi/shift dapat
  diberikan eksplisit lewat `pools` dan `activity.poolKey` (M08), tetapi
  daftar kompetensinya masih keputusan kebijakan.

## 4. Paritas terhadap baseline/probe Excel

Diuji di `tests/hris/` dan lulus 25/25 (`npm test`).

| Probe Excel | Uji mesin |
|---|---|
| `baseline-score-support/head` | skor 165 (I) dan 435 (V) |
| `baseline-grade-*` | batas 100/180/181/…/500 dan penolakan 99/501 |
| `baseline-grade-V-min/max` | struktur lima grade sama persis |
| `baseline-pay-A`, `baseline-status-A/B/D` | skala 5,6 jt / 6,48 jt / 8,352 jt / 10,7136 jt + status |
| `same-job-S1-three-years` | skala 6,1 jt |
| `tenure-over-ten-capped` | skala berhenti di maksimum 7 jt |
| `salary-at-maximum` / `one-above-maximum` | `SESUAI` / `DI ATAS RENTANG` |
| `capacity-FT` / `capacity-PT` | 134,4 / 67,2 jam |
| `junior-with-buffer-hours` | 18,3333 jam (`10 / 0,6 × 1,1`) |
| `two-tasks-form-rounds-separately` / `monthly-pools-hours` | 2 / 1 |
| `periodic-*` | aktif Feb, Mei, Agu; nol Jan/Mar/Nov |
| Simulasi 120 pegawai (README §3.3) | 826.771.200 → 880.511.328, selisih 53.740.128 |

## 5. Perbedaan yang disengaja dari Excel

Ini bukan perubahan kebijakan, melainkan penerapan aturan “belum dapat
dihitung” dan penolakan input tidak sah.

| Perilaku Excel | Mesin | Alasan |
|---|---|---|
| Kapasitas 0 ⇒ kebutuhan 0 | `invalid` `KAPASITAS_NOL` | M02: nol menyembunyikan kesalahan konfigurasi |
| Pendidikan tak dikenal ⇒ fallback SMA | `incomplete` `PENDIDIKAN_TIDAK_DIPETAKAN` | U03: pemetaan SMP/SMK/D4/S2/S3 belum ditetapkan |
| Masa kerja −1 ⇒ skala di bawah minimum | `invalid` `MASA_KERJA_NEGATIF` | U04: input tidak sah tidak boleh menghasilkan nominal |
| Level tak dikenal ⇒ operator 0,3 | `invalid` `LEVEL_TIDAK_DIKENAL` | M03: jangan menebak produktivitas |
| Interval 0/negatif ⇒ dianggap 1 | `invalid` `INTERVAL_TIDAK_VALID` | M10: periode terbalik/interval salah tidak boleh menghasilkan nol diam-diam |
| Bobot faktor salah ⇒ hanya pesan | `invalid` `BOBOT_TIDAK_VALID` | U02: total bobot harus 1 sebelum dipakai |
| Skor di luar 100–500 ⇒ label `DI LUAR 100-500` | `invalid` `SKOR_DI_LUAR_RENTANG` | Skor bukan grade valid; UI menampilkan sebab |

Untuk meniru Excel pada uji paritas pendidikan, mesin menerima
`policy.fallbackEducationRate` secara **eksplisit** (mis. `0`); default tetap
strict.

## 6. Parameter contoh

`policy-examples.js` memuat UMK 5.000.000; jarak 20%; lebar 40%; kenaikan masa
kerja 4%; tambahan SMA/D3/S1 0/5/10%; bobot 20/20/25/20/15%; produktivitas
1/0,6/0,3; serta jam FT/PT, availability 0,8, buffer 10%, dan hari efektif
`21,20,22,…` dari probe Excel.

Semua angka tersebut **contoh**. Jangan menyebutnya kebijakan resmi atau
memakainya untuk penetapan upah sebelum pengguna mengunci parameter di
`KEPUTUSAN-BISNIS.md`.

## 7. Belum diimplementasikan (menunggu keputusan/data)

1. **Gap vs kapasitas eksisting** (`kebutuhan − tersedia`) per bulan/shift —
   butuh data kontrak, cuti, alokasi tugas lain, dan aturan unit kompatibel.
2. **Konversi JP → menit** untuk guru — butuh `akademik_setting_jp.durasi_menit`
   per tahun ajaran/cabang dan aturan sesi efektif.
3. **Minimum petugas asrama per shift** — `penugasan_musyrif` tidak menyimpan
   shift/jam; perlu data baru HRIS.
4. **Proyeksi populasi bulanan** (saldo awal + masuk − keluar) dan snapshot.
5. **Anggaran upah** (keputusan resmi vs asumsi lowongan, prorata, komponen).
6. **Versi kebijakan, penetapan, audit** — menunggu DDL `hris_*` dan hasil
   Q1–Q14.
