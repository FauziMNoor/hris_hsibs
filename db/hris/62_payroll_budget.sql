-- 62 setelah 61. Rekap bulanan dari keputusan THP terkunci, tanpa mutasi payroll.
begin;
do $$
begin
  if to_regclass('hris.hris_thp_locked_items') is null then
    raise exception 'hris: Pasang SQL 61 sebelum 62.';
  end if;
end $$;

create or replace function hris.hris_payroll_budget(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior date;
  report jsonb;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01'
    or extract(day from p_month)<>1 then raise exception 'hris: Periksa bulan anggaran.'; end if;
  prior:=(p_month-interval '1 month')::date;

  -- Cabang historis tetap terbaca dengan mandat yang masih berlaku.
  with branches as materialized (
    select coalesce(l.cabang_id,b.id) as id,coalesce(l.branch_name,b.cabang) as name,
      l.locked_at as locked_at
    from public.cabang b full join (select * from hris.hris_thp_locks where period=p_month) l
      on l.cabang_id=b.id
    where hris.hris_has_permission('wage.nominal.read',coalesce(l.cabang_id,b.id))
  ), costs as (
    -- SQL 61 menjamin satu baris per pegawai per bulan, termasuk pegawai lintas cabang.
    -- Jangan join ke penugasan HIBRO atau menjumlahkan ulang baris rincian komponen.
    select l.cabang_id,l.period,i.id,
      (a.items->>'fixed')::numeric as fixed,
      (a.items->>'extra')::numeric as extra,
      (a.items->>'allowance')::numeric as allowance,
      (a.items->>'adjustment')::numeric as adjustment,
      (a.items->>'gross')::numeric as gross,
      (a.items->>'employer')::numeric as employer,
      (a.items->>'benefitCost')::numeric as facilities,
      a.total as thp
    from branches b join hris.hris_thp_locks l on l.cabang_id=b.id and l.period in (prior,p_month)
    left join hris.hris_thp_locked_items i on i.lock_id=l.id and i.period=l.period
    left join hris.hris_thp_plans a on a.id=i.plan_id and a.pegawai_id=i.pegawai_id
      and a.cabang_id=l.cabang_id and a.period=l.period and a.status='approved'
      and a.items->>'formula'='thp-v1'
  ), monthly as (
    select cabang_id,period,count(*) as employees,sum(fixed) as fixed,sum(extra) as extra,
      sum(allowance) as allowance,sum(adjustment) as adjustment,sum(gross) as gross,
      sum(employer) as employer,sum(facilities) as facilities,sum(thp) as thp,
      sum(gross+employer+facilities) as total
    from costs group by cabang_id,period
    having bool_and(id is not null and thp is not null and employer is not null and facilities is not null
      and (gross=fixed+extra+allowance+adjustment) is true)
  ), summary as (
    select b.id,b.name,b.locked_at as "lockedAt",count(*) as branches,
      count(m.total) as included,sum(m.employees) as employees,
      sum(m.fixed) as fixed,sum(m.extra) as extra,sum(m.allowance) as allowance,
      sum(m.adjustment) as adjustment,sum(m.gross) as gross,sum(m.employer) as employer,
      sum(m.facilities) as facilities,sum(m.thp) as thp,sum(m.total) as total,
      -- Selisih gabungan hanya bila seluruh cabang terpilih lengkap di kedua bulan.
      case when count(*)=count(m.total) and count(*)=count(p.total) then sum(p.total) end as previous
    from branches b
    left join monthly m on m.cabang_id=b.id and m.period=p_month
    left join monthly p on p.cabang_id=b.id and p.period=prior
    group by grouping sets ((b.id,b.name,b.locked_at),())
  )
  select jsonb_build_object('month',p_month,
    'branches',jsonb_agg(to_jsonb(s) order by s.name,s.id) filter(where s.id is not null),
    'summary',(select to_jsonb(t) from summary t where t.id is null))
  into report from summary s;
  if report->'branches'='null'::jsonb then raise insufficient_privilege; end if;
  return report;
end $$;

revoke all on function hris.hris_payroll_budget(date) from public,anon,authenticated;
grant execute on function hris.hris_payroll_budget(date) to authenticated;
notify pgrst,'reload schema';
commit;
