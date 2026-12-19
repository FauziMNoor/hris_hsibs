-- Setelah 65. Hanya tanggal dan status HIBRO, tanpa nominal kontrak.
begin;

-- Rentang kanonis [awal, akhir+1). Satukan perpanjangan yang bersambung atau tumpang tindih.
create or replace function hris.hris_staffing_contract(emp uuid)
returns table(periods datemultirange, provisional boolean)
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  with source as (
    select k.status,k.tanggal_awal_masuk as joined,c.n,c.ranges
    from (select emp as id) x left join public.kepegawaian k using(id)
    cross join lateral (
      select count(*) as n,range_agg(case
        when t.tanggal_mulai is not null and (
          (t.status in ('aktif','selesai','diperpanjang') and t.tanggal_selesai>=t.tanggal_mulai)
          or (t.status='aktif' and t.tanggal_selesai is null))
        then daterange(t.tanggal_mulai,t.tanggal_selesai,'[]') end) as ranges
      from public.kepegawaian_kontrak t where t.kepegawaian_id=x.id
    ) c
  )
  select case when status is distinct from 'active' then '{}'::datemultirange
    when n=0 and joined is not null then datemultirange(daterange(joined,null))
    else coalesce(ranges,'{}'::datemultirange) * datemultirange(daterange(joined,null)) end,
    n=0 and status is not distinct from 'active' and joined is not null
  from source
$$;

create or replace function hris.hris_check_staffing_contract()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not exists(select from hris.hris_staffing_contract(new.employee_id) c where c.periods @> new.work_date) then
    raise exception 'hris: Periode kerja HIBRO tidak mencakup tanggal %. Periksa status, tanggal masuk dan kontrak.',new.work_date;
  end if;
  return new;
end $$;

drop trigger if exists hris_staffing_contract_guard on hris.hris_staffing_day_allocations;
create trigger hris_staffing_contract_guard before insert or update on hris.hris_staffing_day_allocations
  for each row execute function hris.hris_check_staffing_contract();

create or replace function hris.hris_staffing_workspace_with_contracts(p_year integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare data jsonb; contracts jsonb;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  data:=hris.hris_staffing_workspace_with_services(p_year);
  -- Batasi identitas persis ke hasil RPC bermandat.
  with ids as (
    select (e->>'id')::uuid as emp from jsonb_array_elements(data->'employees') e
    union select (a->>'employee_id')::uuid from jsonb_array_elements(data->'allocations') a
  )
  select jsonb_object_agg(emp,jsonb_build_object('provisional',c.provisional,'periods',
    coalesce((select jsonb_agg(jsonb_build_object('start',lower(r),'end',upper(r)-1) order by lower(r))
      from unnest(c.periods) r),'[]'))) into contracts
  from ids cross join lateral hris.hris_staffing_contract(emp) c where emp is not null;
  return data || jsonb_build_object('contracts',coalesce(contracts,'{}'));
end $$;

create or replace function hris.hris_staffing_budget(p_year integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare first_month date; end_month date; result jsonb;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  if p_year is null or p_year not between 2024 and 2099 then raise exception 'hris: Periksa tahun ajaran.'; end if;
  first_month:=make_date(p_year,7,1);
  end_month:=make_date(p_year+1,7,1);
  with branches as materialized (
    select b.id,b.cabang as name from public.cabang b where hris.hris_can_view_staffing_branch(b.id)
      and hris.hris_has_permission('wage.nominal.read',b.id)
    union all select null::uuid,'Seluruh lembaga' where hris.hris_can_view_staffing_branch(null)
      and hris.hris_has_permission('wage.nominal.read',null)
  ), days as materialized (
    select employee_id,cabang_id,jabatan_id,work_date,allocated_hours
    from hris.hris_staffing_day_allocations where work_date>=first_month and work_date<end_month
  ), contracts as materialized (
    select employee_id,c.* from (select distinct employee_id from days) d
    cross join lateral hris.hris_staffing_contract(d.employee_id) c
  ), checked as materialized (
    select a.*,c.periods @> a.work_date as eligible from days a join contracts c using(employee_id)
  ), excluded as (
    select date_trunc('month',work_date)::date as month,cabang_id as branch,count(*) as entries
    from checked join branches b on b.id=cabang_id where not eligible group by 1,2
  ), hours as (
    select a.employee_id as emp,date_trunc('month',a.work_date)::date as mon,
      a.cabang_id as branch,a.jabatan_id as job,sum(a.allocated_hours) as hrs
    from checked a where eligible
    group by 1,2,3,4
  ), shares as (
    -- Penyebut mencakup semua penugasan sebelum filter. Selisih kumulatif
    -- menjaga jumlah rupiah persis sama dengan biaya pegawai.
    select h.*,sum(hrs) over(partition by emp,mon) as total_hours,
      sum(hrs) over(partition by emp,mon order by branch,job) as running
    from hours h
  ), scoped as materialized (
    select s.* from shares s join branches b on b.id=s.branch
  ), pay as materialized (
    select emp,mon,c.provisional,(mon+interval '1 month')::date-mon as calendar_days,
      (select sum(upper(r)-lower(r)) from unnest(c.periods *
        datemultirange(daterange(mon,(mon+interval '1 month')::date))) r) as covered,
      hris.hris_staffing_pay(emp,mon) as value from (select distinct emp,mon from scoped) x
    join contracts c on c.employee_id=x.emp
  ), priced as (
    -- D24 hanya untuk estimasi tarif bulanan. Jangan prorata ulang payroll.
    select emp,mon,provisional,covered,calendar_days,value->>'source' as source,
      case when value->>'source' in ('fixed','base')
        then round((value->>'cost')::numeric*covered/calendar_days,2)
        else (value->>'cost')::numeric end as cost from pay
  ), allocations as (
    select s.mon as month,s.branch,s.emp as employee,k.nama_lengkap as name,
      coalesce(j.jabatan,'Jabatan tidak tersedia') as role,
      s.hrs as hours,p.provisional,p.covered,p.calendar_days,p.source,
      round(p.cost*s.running/s.total_hours,2)-
      round(p.cost*(s.running-s.hrs)/s.total_hours,2) as cost
    from scoped s join priced p using(emp,mon) left join public.jabatan j on j.id=s.job
    left join public.kepegawaian k on k.id=s.emp
  ), plans as (
    select p.id,p.cabang_id as branch,p.jabatan_id as job,p.payload->>'role' as role,
      p.payload->'schedule' as sched,(p.payload->>'effectiveMonth')::int as effective,
      make_date(p.year,case when (p.payload#>>'{schedule,academic}')::boolean then 7 else 1 end,1) as origin,
      (p.payload->>'tambahan')::int as seats,
      (select count(*) from hris.hris_candidates c where c.proposal_id=p.id and c.employee_id is not null) as linked,
      v.assumptions,coalesce(v.revision,0) as revision,
      hris.hris_has_permission('manpower.manage',p.cabang_id) and
        hris.hris_has_permission('wage.draft',p.cabang_id) as editable
    from hris.hris_staffing_proposals p join branches b on b.id is not distinct from p.cabang_id
    left join lateral (select revision,assumptions from hris.hris_staffing_budget_inputs
      where proposal_id=p.id order by revision desc limit 1) v on true
    where p.status='approved' and p.year between p_year and p_year+1
  ), scheduled as (
    select p.*, (origin+n*interval '1 month')::date as mon,
      min(n) over(partition by p.id)=n as hiring
    from plans p cross join generate_series(0,11) n
    cross join lateral (select extract(month from origin)::int as m) o
    cross join lateral (select mod((sched->>'startMonth')::int-o.m+12,12) as start_idx) s
    where n between start_idx and mod((sched->>'endMonth')::int-o.m+12,12)
      and n>=mod(effective-o.m+12,12) and mod(n-start_idx,(sched->>'interval')::int)=0
  ), vacancies as materialized (
    select id,branch,role,mon as month,seats,linked,greatest(0,seats-linked) as quantity,
      assumptions,revision,editable,hiring,
      hris.hris_staffing_midpoint(job,mon,assumptions->>'region') as rate,
      (select count(*) from hris.hris_candidates c where c.proposal_id=s.id and c.employee_id is not null
        and not exists(select from hours h where h.emp=c.employee_id and h.mon=s.mon)) as unallocated
    from scheduled s where mon>=first_month and mon<end_month
  ), additions as (
    select v.*,case when quantity=0 then 0 else quantity*((rate->>'midpoint')::numeric+
      (assumptions->>'allowance')::numeric+(assumptions->>'bpjs')::numeric+
      case when extract(month from month)=(assumptions->>'thrMonth')::int
        then (assumptions->>'thr')::numeric else 0 end) end as wage,
      case when hiring and quantity>0 then quantity*(assumptions->>'recruit')::numeric else 0 end as recruitment
    from vacancies v
  )
  select jsonb_build_object('year',p_year,
    'branches',(select jsonb_agg(b order by b.name) from branches b),
    'excluded',coalesce((select jsonb_agg(e) from excluded e),'[]'),
    'allocations',coalesce((select jsonb_agg(a order by a.month,a.role,a.employee) from allocations a),'[]'),
    'additions',coalesce((select jsonb_agg(v order by v.month,v.role,v.id) from additions v),'[]'))
  into result;
  if result->'branches'='null'::jsonb then raise insufficient_privilege; end if;
  return result;
end $$;

revoke all on function hris.hris_staffing_contract(uuid),hris.hris_check_staffing_contract(),
  hris.hris_staffing_workspace_with_contracts(integer),hris.hris_staffing_budget(integer) from public,anon,authenticated;
grant execute on function hris.hris_staffing_workspace_with_contracts(integer),hris.hris_staffing_budget(integer) to authenticated;
notify pgrst,'reload schema';
commit;
