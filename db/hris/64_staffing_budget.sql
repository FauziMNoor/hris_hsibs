-- 64 setelah 63 dan 21. Anggaran alokasi pegawai dan usulan tenaga disetujui.
begin;
do $$
begin
  if to_regprocedure('hris.hris_payroll_report(date,uuid)') is null
    or to_regprocedure('hris.hris_can_view_staffing_branch(uuid)') is null
    then raise exception 'hris: Pasang SQL 21 dan 63 sebelum 64.'; end if;
end $$;

create table if not exists hris.hris_staffing_budget_inputs (
  id uuid constraint hris_staffing_budget_inputs_pk primary key default gen_random_uuid(),
  proposal_id uuid not null constraint hris_staffing_budget_proposal_fk references hris.hris_staffing_proposals(id),
  revision integer not null,
  assumptions jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid not null,
  constraint hris_staffing_budget_version unique(proposal_id,revision)
);
alter table hris.hris_staffing_budget_inputs enable row level security;
revoke all on hris.hris_staffing_budget_inputs from public,anon,authenticated;
create or replace trigger hris_staffing_budget_audit after insert on hris.hris_staffing_budget_inputs
  for each row execute function hris.hris_log_audit_event();

-- D23. Terapkan rumus rentang SSU 32 pada jabatan, tanpa membuat pegawai fiktif.
create or replace function hris.hris_staffing_midpoint(job uuid,mon date,region text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare cfg jsonb; p jsonb; levels jsonb; version_no integer; points numeric; grade_no int;
  idx int; unit numeric; lo numeric; hi numeric;
begin
  idx:=array_position(array['Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi'],region)-1;
  if idx is null then return null; end if;
  select v.parameters,v.version into cfg,version_no
    from hris.hris_policy_versions v join hris.hris_ssu_policy_requests q on q.policy_id=v.id
    where v.policy_kind='wage_structure' and v.cabang_id is null and not v.is_example
      and v.status in ('active','superseded') and q.status='approved'
      and mon between v.effective_from and coalesce(v.effective_to,'infinity')
    order by v.version desc limit 1;
  p:=cfg->'parameters';
  levels:=cfg->'evaluations'->(job::text);
  if jsonb_typeof(levels) is distinct from 'array' then return null; end if;
  if jsonb_array_length(levels)<>jsonb_array_length(p->'factors') or levels @> '[null]'::jsonb
    then return null; end if;
  select sum(x.level::int*(p->'factors'->(x.i::int-1)->>'w')::int) into points
    from jsonb_array_elements(levels) with ordinality x(level,i);
  select min(i)::int into grade_no from jsonb_array_elements(p->'bounds') with ordinality b(bound,i)
    where b.bound::int>=points;
  if grade_no is null then return null; end if;
  unit:=(p->>'unit')::numeric;
  lo:=ceil((p->'umk'->>idx)::numeric/unit)*unit;
  for i in 2..grade_no loop lo:=round(lo*(100+(p->>'gap')::numeric)/(100*unit))*unit; end loop;
  hi:=round(lo*(100+(p->>'width')::numeric)/(100*unit))*unit;
  return jsonb_build_object('grade','G'||grade_no,'version',version_no,'midpoint',round((lo+hi)/2));
end $$;
revoke all on function hris.hris_staffing_midpoint(uuid,date,text) from public,anon,authenticated;

-- Biaya payroll terkunci mengikuti 62. Keputusan THP terbuka harus masih sesuai
-- sumber. Tanpa THP, hanya tampilkan subtotal pokok dan tunjangan tetap sebulan penuh.
create or replace function hris.hris_staffing_pay(emp uuid,mon date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare a hris.hris_thp_plans%rowtype; frozen boolean; base numeric; allowance numeric; branch uuid;
begin
  select * into a from hris.hris_thp_current where pegawai_id=emp and period=mon;
  if a.id is not null then
    if hris.hris_has_permission('wage.nominal.read',a.cabang_id) is not true then return null; end if;
    frozen:=exists(select from hris.hris_thp_locked_items l
      where l.pegawai_id=emp and l.period=mon and l.plan_id=a.id);
    if frozen or (not exists(select from hris.hris_thp_plans where pegawai_id=emp and period=mon
        and status in ('draft','proposed')) and a.items-'input'=hris.hris_thp_projection(emp,a.cabang_id,mon)) then
      return jsonb_build_object('source',case when frozen then 'locked' else 'approved' end,
        'cost',(a.items->>'gross')::numeric+(a.items->>'employer')::numeric+(a.items->>'benefitCost')::numeric);
    end if;
  end if;
  select w.official_salary,w.cabang_id into base,branch from hris.hris_wage_decisions w
    where w.pegawai_id=emp and w.status='approved' and w.component='base_salary'
      and w.effective_from<=mon and coalesce(w.effective_to,'infinity')>=mon+interval '1 month - 1 day'
    order by w.effective_from desc limit 1;
  if base is null or hris.hris_has_permission('wage.nominal.read',branch) is not true then return null; end if;
  select f.total into allowance from hris.hris_fixed_approved f where f.pegawai_id=emp and f.cabang_id=branch
    and f.effective_from<=mon and coalesce(f.effective_to,'infinity')>=mon+interval '1 month - 1 day'
    order by f.effective_from desc limit 1;
  return jsonb_build_object('source',case when allowance is null then 'base' else 'fixed' end,
    'cost',case when allowance is null then base else base+allowance end);
end $$;
revoke all on function hris.hris_staffing_pay(uuid,date) from public,anon,authenticated;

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
  ), hours as (
    select a.employee_id as emp,date_trunc('month',a.work_date)::date as mon,
      a.cabang_id as branch,a.jabatan_id as job,sum(a.allocated_hours) as hrs
    from hris.hris_staffing_day_allocations a where a.work_date>=first_month and a.work_date<end_month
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
    select emp,mon,hris.hris_staffing_pay(emp,mon) as value from (select distinct emp,mon from scoped) x
  ), allocations as (
    select s.mon as month,s.branch,s.emp as employee,k.nama_lengkap as name,
      coalesce(j.jabatan,'Jabatan tidak tersedia') as role,
      s.hrs as hours,p.value->>'source' as source,
      round((p.value->>'cost')::numeric*s.running/s.total_hours,2)-
      round((p.value->>'cost')::numeric*(s.running-s.hrs)/s.total_hours,2) as cost
    from scoped s join pay p using(emp,mon) left join public.jabatan j on j.id=s.job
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
    'allocations',coalesce((select jsonb_agg(a order by a.month,a.role,a.employee) from allocations a),'[]'),
    'additions',coalesce((select jsonb_agg(v order by v.month,v.role,v.id) from additions v),'[]'))
  into result;
  if result->'branches'='null'::jsonb then raise insufficient_privilege; end if;
  return result;
end $$;

create or replace function hris.hris_save_staffing_budget(p_proposal uuid,p_revision integer,p_inputs jsonb)
returns integer language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare branch uuid; k text; rev integer;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  select cabang_id into branch from hris.hris_staffing_proposals where id=p_proposal and status='approved' for update;
  if not found or hris.hris_has_permission('manpower.manage',branch) is not true
    or hris.hris_has_permission('wage.nominal.read',branch) is not true
    or hris.hris_has_permission('wage.draft',branch) is not true then raise insufficient_privilege; end if;
  select coalesce(max(revision),0) into rev from hris.hris_staffing_budget_inputs where proposal_id=p_proposal;
  if rev is distinct from p_revision then raise exception 'hris: Asumsi berubah. Muat ulang.'; end if;
  if jsonb_typeof(p_inputs) is distinct from 'object'
    or p_inputs-array['region','allowance','bpjs','thr','thrMonth','recruit','basis']<>'{}'::jsonb
    or coalesce(p_inputs->>'region','') not in ('Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi')
    or jsonb_typeof(p_inputs->'basis') is distinct from 'string'
    or coalesce(p_inputs->>'basis','') !~ '[^[:space:]]' or length(p_inputs->>'basis')>500
    or coalesce(p_inputs->>'thrMonth','') !~ '^([1-9]|1[0-2])$'
    then raise exception 'hris: Periksa wilayah, bulan THR dan dasar asumsi.'; end if;
  foreach k in array array['allowance','bpjs','thr','recruit'] loop
    if jsonb_typeof(p_inputs->k) is distinct from 'number' or (p_inputs->>k) !~ '^[0-9]{1,12}$'
      then raise exception 'hris: Isi semua nominal dengan rupiah bulat nonnegatif.'; end if;
  end loop;
  insert into hris.hris_staffing_budget_inputs(proposal_id,revision,assumptions,created_by)
    values(p_proposal,rev+1,p_inputs,auth.uid());
  return rev+1;
end $$;
revoke all on function hris.hris_staffing_budget(integer),hris.hris_save_staffing_budget(uuid,integer,jsonb)
  from public,anon,authenticated;
grant execute on function hris.hris_staffing_budget(integer),hris.hris_save_staffing_budget(uuid,integer,jsonb)
  to authenticated;
notify pgrst,'reload schema';
commit;
