-- Pemeriksaan agregat khusus operator database. Tidak membaca identitas atau nominal individu.
-- Kemiripan dengan angka simulator adalah petunjuk untuk verifikasi, bukan bukti asal.
with configs as (
  select revision,config->'parameters' p,config->'evaluations' e from hris.hris_ssu_revisions
), current_config as (select * from configs order by revision desc limit 1)
select
  (select count(*) from configs) as revisions,
  (select count(*) from hris.hris_ssu_scenarios where archived_at is null) as scenarios,
  (select count(*) from hris.hris_policy_versions where policy_kind='wage_structure' and is_example) as example_policies,
  (select count(*) from hris.hris_policy_versions where policy_kind='wage_structure' and not is_example and status='active' and current_date between effective_from and coalesce(effective_to,'infinity')) as active_policies,
  (select count(*) from hris.hris_wage_decisions where status='approved' and component='base_salary') as approved,
  (select p->'umk'='[2401962,3831926,5938885,5999443]'::jsonb from current_config) as matches_sample_umk,
  (select p @> '{"gap":12,"width":40,"step":1,"interval":1,"limit":31,"growth":4}' and p->'bounds'='[150,200,250,300,350,400,450,500]'::jsonb and p->'bonus'='[0,2,4,6,8]'::jsonb from current_config) as matches_simulator,
  (select p @> '{"gap":20,"width":40,"step":4,"interval":1,"limit":30}' and p->'bounds'='[180,260,340,420,500]'::jsonb from current_config) as matches_excel,
  (select count(*) from current_config cross join lateral jsonb_each(e) v where not (v.value @> '[null]'::jsonb)) as evaluated;
