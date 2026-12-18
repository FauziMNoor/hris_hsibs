-- Opsional, jalankan setelah migrasi 30 di SQL Editor Supabase HRIS.
-- Menyediakan isian awal saja. Simpan melalui form SSU dengan mandat policy.manage.
-- UMK 2026 berurutan: Kab. Purworejo (dibulatkan ke atas), Kab. Sukabumi,
-- Kab. Bekasi, Kota Bekasi. Kepgub Jateng 100.3.3.1/505 Tahun 2025 dan
-- https://jdih.jabarprov.go.id/page/eksekusi_download/32/2025kg00320862.pdf
-- Ambang 75% berlaku terhadap pokok + tunjangan tetap (PP 36/2021 Pasal 7).
-- Struktur, bobot dan proyeksi adalah usulan internal simulator SSU 30 tahun.
begin;
do $check$
begin
  if to_regprocedure('hris.hris_save_ssu_region(uuid,integer,text)') is null then
    raise exception 'Pasang migrasi 30 SSU terlebih dahulu.';
  end if;
end
$check$;

create or replace function hris.hris_ssu_initial_parameters_2026()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, pg_temp as $function$
begin
  if hris.hris_session_verified() is not true
     or hris.hris_has_permission('policy.manage') is not true then
    raise insufficient_privilege;
  end if;
  if exists (select 1 from hris.hris_ssu_revisions) then
    raise exception 'hris: Konfigurasi SSU sudah tersimpan. Muat ulang halaman.';
  end if;
  return $params$
{
  "date": "2026-12-18",
  "umk": [2401962, 3831926, 5938885, 5999443],
  "gap": 12,
  "width": 40,
  "step": 1,
  "interval": 1,
  "limit": 31,
  "unit": 1,
  "bonus": [0, 2, 4, 6, 8],
  "bounds": [150, 200, 250, 300, 350, 400, 450, 500],
  "budget": 0,
  "growth": 4,
  "budgetGrowth": 0,
  "factors": [
    {
      "n": "Pendidikan",
      "w": 20,
      "r": [
        "SMP ke bawah",
        "SMA atau SMK",
        "D3",
        "S1",
        "S2 ke atas"
      ]
    },
    {
      "n": "Pengalaman",
      "w": 20,
      "r": [
        "Kurang dari 1 tahun",
        "1 sampai 3 tahun",
        "3 sampai 5 tahun",
        "5 sampai 8 tahun",
        "Lebih dari 8 tahun"
      ]
    },
    {
      "n": "Tanggung jawab",
      "w": 25,
      "r": [
        "Tugas rutin, diawasi langsung",
        "Tugas sendiri, dilaporkan ke atasan",
        "Mengatur tim kecil atau satu lingkup kerja",
        "Mengatur unit dan anggaran kecil",
        "Bertanggung jawab atas divisi atau keputusan strategis"
      ]
    },
    {
      "n": "Kompleksitas",
      "w": 20,
      "r": [
        "Prosedur tetap, sedikit variasi",
        "Prosedur tetap dengan beberapa variasi",
        "Perlu analisis dan memilih dari beberapa cara",
        "Masalah lintas fungsi, perlu penilaian mandiri",
        "Keputusan kompleks, dampak besar, minim pedoman"
      ]
    },
    {
      "n": "Kondisi kerja",
      "w": 15,
      "r": [
        "Kantor, risiko rendah",
        "Kantor dengan tekanan waktu",
        "Lapangan atau shift, risiko sedang",
        "Lapangan berisiko, kerja shift malam",
        "Lingkungan berisiko tinggi, perlu APD khusus"
      ]
    }
  ],
  "minBaseShare": 75
}
$params$::jsonb;
end
$function$;
revoke all on function hris.hris_ssu_initial_parameters_2026() from public, anon, authenticated;
grant execute on function hris.hris_ssu_initial_parameters_2026() to authenticated;
notify pgrst, 'reload schema';
commit;
