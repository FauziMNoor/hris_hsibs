# Mesin hitung HRIS (upah & manpower)

Status: **dua tahap selesai** — (1) upah + manpower dasar, teruji terhadap
baseline/probe Excel; (2) proyeksi populasi, konversi JP guru, coverage shift,
gap vs kapasitas eksisting, dan anggaran upah, teruji terhadap spesifikasi
(model baru HRIS, bukan baseline Excel). Belum terhubung ke HIBRO/Supabase;
semua data (snapshot, jadwal, penugasan, alokasi) diberikan pemanggil.

Catatan 7 Des 2026: `gap.js` sudah dipakai `/dashboard/manpower` untuk
menampilkan proyeksi bulanan + gap + perkiraan mulai rekrut. Parameter D15/D19
disimpan pada skenario, alokasi FTE per guru per bulan disimpan ke
`hris_employee_capacity`/`hris_allocations`, dan hasil per bulan disimpan ke
`hris_staffing_results` lewat `hris_save_teacher_projection` dalam satu
transaksi (`10_manpower_projection_rpc.sql`). Mesin tetap murni. Database
memeriksa jam tercatat terhadap sumbernya dan menandai hasil berbasis jam
tercatat sebagai basi saat sumber berubah. Beban, kapasitas, dan alokasi
adalah input perencanaan HRIS.

Berkas:

| Berkas | Isi |
|---|---|
| `src/lib/hris/calc/result.js` | bentuk hasil `ok`/`incomplete`/`invalid`, `partial()` hasil parsial, pembulatan Excel |
| `src/lib/hris/calc/wage.js` | skor jabatan, grade, struktur & skala upah, status gaji, simulasi UMK |
| `src/lib/hris/calc/manpower.js` | kapasitas, kebutuhan aktivitas, proyeksi bulanan, rasio, penggabungan |
| `src/lib/hris/calc/population.js` | proyeksi populasi bulanan (saldo awal + masuk − keluar) |
| `src/lib/hris/calc/jp.js` | konversi beban JP guru ke jam per bulan |
| `src/lib/hris/calc/shift.js` | coverage shift asrama: minimum petugas per shift |
| `src/lib/hris/calc/gap.js` | kapasitas tersedia, gap per bulan/pool, waktu mulai rekrut |
| `src/lib/hris/calc/budget.js` | anggaran upah: prorata, komponen, lowongan, rekrut, pembagian unit |
| `src/lib/hris/calc/policy-examples.js` | **parameter contoh**, bukan kebijakan resmi |
| `tests/hris/wage.test.js` | 12 uji paritas upah |
| `tests/hris/manpower.test.js` | 13 uji paritas manpower |
| `tests/hris/population.test.js` | 6 uji spesifikasi proyeksi populasi |
| `tests/hris/jp.test.js` | 8 uji spesifikasi konversi JP |
| `tests/hris/shift.test.js` | 6 uji spesifikasi coverage shift |
| `tests/hris/gap.test.js` | 10 uji spesifikasi gap & rekrut |
| `tests/hris/budget.test.js` | 13 uji spesifikasi anggaran |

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

Fungsi agregat baru (populasi, JP, gap, anggaran) memakai `partial()`:
`value` tetap berisi **hasil parsial** (bagian yang berhasil dihitung) saat
status bukan `ok`, dengan `reasons` menjelaskan bagian yang belum bisa.
Pemanggil hanya boleh memakai `value` sebagai angka final bila status `ok`;
`value: null` atau bagian `null` di dalamnya tidak boleh dibaca sebagai nol.

Ini menerapkan aturan proyek "input kosong/rasio nol/kapasitas nol/JP tak
terpetakan ⇒ **belum dapat dihitung**, bukan nol".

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

## 3. API manpower dasar (`manpower.js`)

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

## 4. API proyeksi populasi (`population.js`) — D20

| Fungsi | Perilaku |
|---|---|
| `projectPopulation({initial, months})` | `saldo + penerimaan + transfer masuk − kelulusan − keluar − transfer keluar` per bulan |
| `populationAtMonth(projection, month)` | saldo pada bulan tertentu |

Aturan:

- Bulan tanpa asumsi → saldo dibawa (`carryForward: true`) dan dilaporkan di
  `coverage`; bukan populasi nol.
- Transfer internal antar unit bernilai neto nol pada total lembaga; mesin
  tidak menebak scope, `netInternalTransfer` dilaporkan apa adanya.
- Populasi negatif → `invalid` `POPULASI_NEGATIF`, proyeksi bulan berikutnya
  berhenti (`halted`).
- Asumsi harus bilangan bulat ≥ 0; pecahan/negatif → `ASUMSI_BULANAN_TIDAK_VALID`.

## 5. API konversi JP guru (`jp.js`) — D16/D17

| Fungsi | Perilaku |
|---|---|
| `jpCountInSlot({jpStart, jpEnd})` | jumlah JP per slot jadwal, **inklusif** |
| `scheduleMinutes({sessions, durationMinutes})` | `Σ JP × durasi_menit` per minggu |
| `teacherWeeklyLoad({sessions, durationMinutes})` | menit + jam (60 menit) per minggu per guru |
| `effectiveWeeks({weeks, holidayWeeks})` | `minggu − minggu libur`; libur > total ⇒ invalid |
| `monthlyTeacherHours({weeklyMinutes, weeks, holidayWeeks})` | `menit mingguan × minggu efektif / 60` |
| `projectTeacherHours({durationMinutes, teachers, months})` | jam per guru per bulan, total, guru tanpa jadwal |

Aturan:

- `durationMinutes` berasal dari `akademik_setting_jp.durasi_menit` per tahun
  ajaran/cabang; belum ditetapkan ⇒ `DURASI_JP_TIDAK_DITETAPKAN`, bukan nol.
- Guru tanpa baris jadwal tidak dianggap beban nol: id terkumpul di
  `teachersWithoutSchedule` agar pemanggil menandai "belum dapat dihitung".
- **Konvensi slot inklusif adalah asumsi teknis** (`jp_mulai..jp_selesai`,
  JP 1 s.d. 3 = 3 JP). Perlu konfirmasi semantics HIBRO saat data live masuk.
- Minggu efektif/libur diberikan pemanggil (dari `akademik_kalender`);
  resolusi kalender per kelas belum dibangun (menunggu hasil Q9).

## 6. API coverage shift (`shift.js`) — D14

| Fungsi | Perilaku |
|---|---|
| `dailyStaffRequired({minStaffPerShift})` | `Σ minimum per shift` (satu orang satu shift per hari) |
| `monthlyShiftLoad({minStaffPerShift, days})` | person-shift per bulan |
| `shiftCoverageGaps({minStaffPerShift, availableByShift})` | `max(0, minimum − tersedia)` per shift |
| `checkShiftAssignments({minStaffPerShift, days, assignments})` | pelanggaran coverage per hari/shift; orang dua shift sehari ditolak |

Konsep shift dibangun (D14); jumlah shift/jam/minimum petugas adalah parameter
aplikasi. Total jam bulanan tidak membuktikan kecukupan per shift — kecukupan
diperiksa per shift per hari.

## 7. API gap & rekrut (`gap.js`) — D18/D19/D21

| Fungsi | Perilaku |
|---|---|
| `staffAvailability({staff, policy, days})` | `Σ FTE × kapasitas − cuti` per pool; headcount unik dipisah dari alokasi FTE |
| `gapProjection({months, staff, policy, pools})` | per bulan/pool: kebutuhan, tersedia, `gapHours = max(0, need − avail)` (pool sama), gap FTE eksak, `ceil` tambahan orang, surplus, kekurangan pertama |
| `recruitmentStart({shortfallMonthIndex, leadTimeMonths, monthLabels})` | mulai rekrut = bulan kebutuhan − lead time |

Aturan:

- Keanggotaan unit ≠ ketersediaan: FTE alokasi wajib eksplisit; kosong ⇒
  `ALOKASI_TIDAK_TERSEDIA`/`FTE_TIDAK_TERSEDIA` (incomplete).
- Total FTE per orang ≤ 1; lebih ⇒ `ALOKASI_MELEBIHI_SATU_FTE` (kapasitas
  orang yang sama tidak dihitung penuh berulang). Id duplikat ditolak.
- `max(0, kebutuhan − tersedia)` hanya dihitung dalam pool yang sama
  (kompetensi/FT/PT sejenis — D18); tipe kerja alokasi yang tidak cocok dengan
  pool ditolak `POOL_TIPE_KERJA_TIDAK_COCOK`.
- Kebutuhan pool yang belum dihitung ⇒ `KEBUTUHAN_BELUM_TERHITUNG`, bukan gap
  nol. Lead time belum ditetapkan ⇒ `LEAD_TIME_BELUM_DITETAPKAN`.

## 8. API anggaran upah (`budget.js`) — D21–D24

| Fungsi | Perilaku |
|---|---|
| `prorataFactor({monthDays, daysEmployed})` | hari kalender (D24); tanpa tanggal masuk/keluar = bulan penuh |
| `monthCostForPerson({person, month, monthDays, componentsPolicy})` | pokok + tunjangan + THR + BPJS per pegawai per bulan, prorata, pembagian unit proporsional |
| `vacancyCost({vacancies, salaryStructure, monthDays, startDay})` | `headcount × midpoint` berlabel asumsi (D23) |
| `recruitmentCost({hires, costPerHire})` | `hires × tarif`; tarif kosong ⇒ incomplete kecuali tidak ada rekrut |
| `budgetProjection({months, staff, componentsPolicy, salaryStructure})` | per bulan: eksisting + lowongan + rekrut; total, kelengkapan komponen, pegawai tanpa upah resmi |

Aturan:

- Biaya eksisting hanya dari nominal resmi yang efektif bulan itu; pegawai
  tanpa keputusan resmi dikeluarkan dari total dan dilaporkan
  (`KEBIJAKAN_UPAH_BELUM_EFEKTIF`), bukan dihitung nol. Total bulan yang
  masih ada pegawai seperti itu = `null` (belum dapat dihitung).
- Komponen belum ditetapkan (tunjangan/THR/tarif THR/BPJS/basis BPJS/biaya
  rekrut) ditandai di `componentsIncomplete` + alasan
  `KOMPONEN_ANGGARAN_BELUM_LENGKAP`, bukan dianggap nol diam-diam.
- Orang dibayar sekali: id duplikat ditolak; pegawai multi-unit dibagi
  proporsional dengan total porsi = 1; residu pembulatan dilaporkan.
- THR hanya pada bulan kebijakan THR; BPJS memakai basis eksplisit
  (`pokok` atau `pokok+tunjangan`), basis tak dikenal ditolak.
- Pembulatan ROUND Excel per komponen per pegawai per bulan.
- Hasil selalu berlabel `basis: 'keputusan-resmi + asumsi-midpoint'`.

## 9. Paritas terhadap baseline/probe Excel

Diuji di `tests/hris/wage.test.js` + `tests/hris/manpower.test.js`, lulus 25/25.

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

Modul tahap 2 (populasi/JP/shift/gap/anggaran) tidak punya baseline Excel —
diuji terhadap spesifikasi 42 uji, termasuk kasus fail-closed
(populasi negatif, durasi JP kosong, minimum shift kosong, FTE > 1,
kebutuhan belum dihitung, pegawai tanpa upah resmi, komponen belum lengkap).

## 10. Perbedaan yang disengaja dari Excel

Ini bukan perubahan kebijakan, melainkan penerapan aturan "belum dapat
dihitung" dan penolakan input tidak sah.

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

## 11. Parameter contoh

`policy-examples.js` memuat UMK 5.000.000; jarak 20%; lebar 40%; kenaikan masa
kerja 4%; tambahan SMA/D3/S1 0/5/10%; bobot 20/20/25/20/15%; produktivitas
1/0,6/0,3; jam FT/PT, availability 0,8, buffer 10%; hari efektif `21,20,22,…`
dari probe Excel; durasi JP 40 menit; lead time 3 bulan (D19); shift contoh
2/1/1; komponen anggaran contoh (THR bulan 3 tarif 1, BPJS 10% basis pokok,
biaya rekrut 1 jt).

Semua angka tersebut **contoh** (D4: boleh untuk seed/uji berlabel CONTOH).
Jangan menyebutnya kebijakan resmi atau memakainya untuk penetapan upah
sebelum pengguna mengunci parameter di `KEPUTUSAN-BISNIS.md`/aplikasi.

## 12. Belum diimplementasikan

1. **Pemetaan kalender HIBRO → minggu efektif/libur per kelas** — mesin
   menerima angka minggu/libur. Q15 menemukan 24 entri `tipe='libur'`.
   Pengaruhnya pada pertemuan harus divalidasi per tanggal dan scope;
   input jam efektif bulanan tetap manual (D25).
2. **Agregat data live** (snapshot populasi, jadwal, penugasan, alokasi FTE,
   nominal resmi) — data dasarnya sudah terpetakan (Q6–Q10: 72 pegawai,
   `tanggal_awal_masuk` 100%, pendidikan 32/72, `kepegawaian_kontrak` kosong,
   `guru_id` jadwal NULL); sisanya menunggu DDL `hris_*` + RPC berscope.
3. **Versi kebijakan, penetapan, audit** — menunggu DDL `hris_*` (hasil
   Q1–Q14 sudah lengkap dan tercatat).
4. **Atribusi beban JP per guru** — Q9: seluruh 18.311 baris `akademik_jadwal`
   memiliki `guru_id` NULL. **D25 = B: jam mengajar per guru diinput manual di
   HRIS** (data milik HRIS, berversi); mesin JP tetap dipakai untuk validasi
   beban per rombel. Aturan memilih `durasi_menit` (15–300, per kategori)
   untuk slot tertentu juga belum ditetapkan.
