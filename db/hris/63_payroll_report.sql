-- 63 setelah 62. Laporan satu cabang penggajian per bulan, hanya baca.
begin;
do $$
begin
  if to_regprocedure('hris.hris_payroll_budget(date)') is null then
    raise exception 'hris: Pasang SQL 62 sebelum 63.';
  end if;
end $$;

create or replace function hris.hris_payroll_report(p_month date,p_branch uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  budget jsonb;
  report jsonb;
begin
  if p_branch is null or hris.hris_session_verified() is not true
    or hris.hris_has_permission('wage.nominal.read',p_branch) is not true
    then raise insufficient_privilege; end if;

  -- Gunakan cakupan dan snapshot yang sama dengan rekap SQL 62.
  select b into budget from jsonb_array_elements(hris.hris_payroll_budget(p_month)->'branches') b
    where b->>'id'=p_branch::text;
  if budget is null or budget->>'lockedAt' is null then
    raise exception 'hris: Periode THP cabang ini belum dikunci.'; end if;
  if budget->>'total' is null then
    raise exception 'hris: Data terkunci belum lengkap. Periksa rekap anggaran.'; end if;

  -- Daftar kolom eksplisit. Jangan kirim bukti, catatan internal, mandat atau akun.
  with details as (
    select a.pegawai_id as employee,a.employee_name as name,
      (a.items->>'fixed')::numeric as fixed,(a.items->>'extra')::numeric as extra,
      (a.items->>'allowance')::numeric as allowance,(a.items->>'adjustment')::numeric as adjustment,
      (a.items->>'gross')::numeric as gross,(a.items->>'employee')::numeric as bpjs,
      (a.items->>'tax')::numeric as tax,(a.items->>'other')::numeric as other,
      (a.items->>'cuts')::numeric as cuts,(a.items->>'taxReturn')::numeric as "taxReturn",
      a.total as thp,i.previous_total as previous,(a.items->>'refund')::numeric as refund,
      (a.items->>'employer')::numeric as employer,(a.items->>'benefitCost')::numeric as facilities
    from hris.hris_thp_locks l
    join hris.hris_thp_locked_items i on i.lock_id=l.id and i.period=l.period
    join hris.hris_thp_plans a on a.id=i.plan_id and a.pegawai_id=i.pegawai_id
      and a.cabang_id=l.cabang_id and a.period=l.period and a.status='approved'
    where l.cabang_id=p_branch and l.period=p_month
  )
  select jsonb_build_object('month',p_month,'branch',p_branch,'name',budget->'name',
    'lockId',l.id,'lockedAt',l.locked_at,'gross',sum(d.gross),'cuts',sum(d.cuts),
    'taxReturn',sum(d."taxReturn"),'thp',sum(d.thp),'cost',sum(d.gross+d.employer+d.facilities),
    'rows',jsonb_agg(to_jsonb(d)||jsonb_build_object('cost',d.gross+d.employer+d.facilities)
      order by d.name,d.employee))
  into report from details d join hris.hris_thp_locks l on l.cabang_id=p_branch and l.period=p_month
  group by l.id,l.locked_at
  having count(*)=(budget->>'employees')::bigint and sum(d.thp)=(budget->>'thp')::numeric
    and sum(d.gross+d.employer+d.facilities)=(budget->>'total')::numeric
    and bool_and(d.refund is not null and (d.bpjs+d.tax+d.other=d.cuts) is true
      and (d.gross-d.cuts+d."taxReturn"=d.thp) is true);
  if report is null then raise exception 'hris: Rincian THP tidak sesuai dengan rekap terkunci.'; end if;
  return report;
end $$;
revoke all on function hris.hris_payroll_report(date,uuid) from public,anon,authenticated;
grant execute on function hris.hris_payroll_report(date,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
