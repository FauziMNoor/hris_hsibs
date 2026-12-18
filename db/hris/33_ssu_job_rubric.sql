-- Sesudah 32. Pemasangan hanya menyediakan usulan, tanpa mengubah revisi apa pun.
begin;
do $check$
begin
  if to_regprocedure('hris.hris_ssu_policy_board()') is null then
    raise exception 'Pasang migrasi 32 terlebih dahulu.';
  end if;
end $check$;

create or replace function hris.hris_ssu_job_rubric()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not hris.hris_session_verified() or not (hris.hris_has_permission('policy.read')
    or hris.hris_has_permission('policy.manage') or hris.hris_has_permission('policy.decide'))
    then raise insufficient_privilege; end if;
  return $rubric$
[
  {
    "n": "Keahlian jabatan",
    "w": 20,
    "r": [
      "Menjalankan langkah dasar setelah pengarahan dan demonstrasi.",
      "Menguasai prosedur dan alat kerja satu layanan, termasuk pemeriksaan hasil rutin.",
      "Menerapkan keahlian bidang secara mandiri, misalnya pedagogi, tajwid, pembinaan asrama, akuntansi atau perawatan teknis.",
      "Menangani kasus spesialis dan menjadi rujukan teknis bagi praktisi lain dalam satu bidang.",
      "Mengintegrasikan beberapa disiplin untuk merancang dan menguji standar keahlian lintas unit."
    ]
  },
  {
    "n": "Analisis dan keputusan",
    "w": 15,
    "r": [
      "Mengikuti instruksi rinci dan melaporkan setiap penyimpangan.",
      "Memilih prosedur baku untuk variasi kasus yang sudah dikenal.",
      "Menelaah beberapa sumber data dan menyesuaikan metode dalam batas kewenangan sendiri.",
      "Memutuskan penanganan kasus baru lintas fungsi saat bukti terbatas atau kebutuhan bertentangan.",
      "Menetapkan arah lembaga dalam ketidakpastian tinggi dengan konsekuensi jangka panjang yang sulit dibalik."
    ]
  },
  {
    "n": "Tanggung jawab hasil",
    "w": 15,
    "r": [
      "Bertanggung jawab atas satu tugas yang diperiksa sebelum digunakan.",
      "Menjamin ketepatan satu keluaran layanan sampai diterima pengguna.",
      "Menanggung hasil satu siklus layanan, seperti kemajuan satu kelas, pembinaan kelompok asrama atau penutupan buku unit.",
      "Menjamin mutu beberapa kelompok atau proses dalam satu unit dan bertanggung jawab atas perbaikannya.",
      "Bertanggung jawab akhir atas hasil pendidikan, pengasuhan atau keberlanjutan layanan lintas unit di tingkat lembaga."
    ]
  },
  {
    "n": "Perlindungan dan keselamatan",
    "w": 15,
    "r": [
      "Mematuhi batas interaksi, mengenali bahaya dan segera melapor sesuai prosedur.",
      "Melakukan kontrol pencegahan rutin, seperti verifikasi akses, higiene pangan atau pengamanan data santri.",
      "Bertanggung jawab langsung atas keselamatan kelompok atau area, melakukan respons awal dan serah terima sesuai prosedur.",
      "Mengoordinasikan perlindungan, rujukan dan tindak lanjut insiden lintas petugas atau layanan berdasarkan mandat formal.",
      "Memegang tanggung jawab akhir atas sistem perlindungan lembaga, pengendalian risiko dan evaluasi insiden serius."
    ]
  },
  {
    "n": "Komunikasi dan pembinaan",
    "w": 10,
    "r": [
      "Bertukar informasi faktual dengan rekan melalui format yang jelas.",
      "Menjelaskan prosedur kepada pengguna dan memastikan informasi dipahami.",
      "Menyesuaikan komunikasi untuk mengajar, membina adab, melatih keterampilan atau mendampingi perubahan perilaku.",
      "Memediasi konflik sensitif atau menyepakati rencana pendampingan dengan santri, wali dan pihak terkait.",
      "Merundingkan komitmen lintas lembaga dalam persoalan sensitif dengan kepentingan yang saling bertentangan."
    ]
  },
  {
    "n": "Koordinasi dan sumber daya",
    "w": 10,
    "r": [
      "Mengatur pekerjaan sendiri dan menjaga alat yang digunakan.",
      "Mengatur serah terima tugas, persediaan atau jadwal bersama sesuai ketentuan.",
      "Membagi tugas tim atau mengendalikan penggunaan sumber daya satu program dan memeriksa realisasinya.",
      "Menentukan prioritas personel, sarana atau anggaran beberapa program dalam satu unit.",
      "Menentukan alokasi sumber daya lintas unit dan mempertanggungjawabkan penggunaannya di tingkat lembaga."
    ]
  },
  {
    "n": "Upaya fisik, mental atau emosional",
    "w": 10,
    "r": [
      "Tugas ringan dengan kesempatan sering untuk menjeda dan memulihkan perhatian.",
      "Memerlukan konsentrasi atau tenaga berulang dalam sesi pendek dengan jeda teratur.",
      "Memerlukan fokus, tenaga fisik atau pengendalian emosi berkelanjutan selama beberapa sesi kerja setiap hari.",
      "Menuntut upaya intensif hampir sepanjang tugas dengan sedikit kesempatan pemulihan, seperti pengawasan aktif atau kerja fisik berat.",
      "Secara rutin menuntut kewaspadaan atau upaya sangat tinggi tanpa jeda yang dapat dipilih sendiri sampai ada petugas pengganti."
    ]
  },
  {
    "n": "Kondisi dan waktu kerja",
    "w": 5,
    "r": [
      "Lingkungan terkendali dan jadwal siang yang dapat diprediksi.",
      "Sesekali bekerja di luar ruang, di tempat bising atau di luar jadwal siang sebagai bagian tetap jabatan.",
      "Secara terjadwal menghadapi panas, kebisingan, paparan bahan kerja atau pergiliran pagi dan sore.",
      "Rutin bertugas malam atau menghadapi paparan lingkungan berat yang memerlukan perlindungan khusus.",
      "Pola kerja inti menggabungkan gangguan waktu istirahat berulang dan paparan lingkungan berat meski pengendalian telah diterapkan."
    ]
  }
]
$rubric$::jsonb;
end $$;

-- Menautkan revisi lama ke skenario sebelum mengganti rubrik draf.
-- Jabatan baru ikut muncul tanpa level. Riwayat lama tetap utuh.
create or replace function hris.hris_start_ssu_job_rubric(p_revision integer,p_factors jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  old_row hris.hris_ssu_revisions%rowtype;
  factors jsonb;
  levels jsonb;
  cfg jsonb;
begin
  perform hris.hris_require_wage_permission('policy.manage');
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  select * into old_row from hris.hris_ssu_revisions order by revision desc limit 1;
  if not found or old_row.revision is distinct from p_revision then
    raise exception 'hris: Revisi berubah atau parameter awal belum disimpan. Muat ulang SSU.';
  end if;
  factors:=hris.hris_ssu_job_rubric();
  if factors is distinct from p_factors then raise exception 'hris: Rubrik berubah. Tinjau kembali usulan.'; end if;
  if old_row.config#>'{parameters,factors}'=factors then
    raise exception 'hris: Rubrik ini sudah digunakan. Penilaian tetap dipertahankan.';
  end if;
  select jsonb_agg(null::int) into levels from generate_series(1,jsonb_array_length(factors));
  cfg:=jsonb_build_object('parameters',(old_row.config->'parameters')||jsonb_build_object('factors',factors),
    'evaluations',(select jsonb_object_agg(j.id::text,levels) from public.jabatan j));
  if cfg->'evaluations'='null'::jsonb then raise exception 'hris: Master jabatan belum tersedia.'; end if;
  if not exists(select from hris.hris_ssu_scenarios where revision=p_revision and archived_at is null) then
    insert into hris.hris_ssu_scenarios(name,revision) values('Sebelum rubrik HSIBS · revisi '||p_revision,p_revision);
  end if;
  return hris.hris_save_ssu_state(p_revision,cfg);
end $$;

revoke all on function hris.hris_ssu_job_rubric(),hris.hris_start_ssu_job_rubric(integer,jsonb) from public,anon,authenticated;
grant execute on function hris.hris_ssu_job_rubric(),hris.hris_start_ssu_job_rubric(integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
