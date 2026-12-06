-- Data pengembangan lokal. Tidak dapat diaktifkan atau dijadikan dasar penetapan.
begin;

insert into hris.hris_policy_versions
  (policy_kind, version, label, is_example, effective_from, parameters, basis_note)
values
  ('wage_structure', 1, 'CONTOH — struktur upah Excel', true, date '2027-01-01',
   '{"umk":5000000,"grade_gap":0.20,"range_width":0.40,"tenure_rate":0.04,
     "education_rates":{"SMA":0,"D3":0.05,"S1":0.10},
     "factor_weights":[0.20,0.20,0.25,0.20,0.15],
     "grade_min_scores":{"I":100,"II":181,"III":261,"IV":341,"V":421}}',
   'Angka workbook untuk uji paritas; bukan UMK cabang.'),
  ('capacity', 1, 'CONTOH — kapasitas FT/PT', true, date '2027-01-01',
   '{"ft_hours_per_day":8,"pt_hours_per_day":4,"effective_days":21,
     "availability":0.80,"buffer":0.10}',
   'Parameter sementara dari uji workbook; bukan kebijakan kapasitas resmi.')
on conflict (policy_kind, cabang_id, version) do nothing;

commit;
