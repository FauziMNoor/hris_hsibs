-- Sesudah 29. Tidak ada penetapan wilayah otomatis dari nama cabang.
begin;
create table if not exists hris.hris_ssu_employee_regions (
  id uuid default gen_random_uuid() constraint hris_ssu_employee_regions_pkey primary key,
  pegawai_id uuid not null constraint hris_ssu_employee_regions_employee unique,
  region text constraint hris_ssu_employee_regions_valid check (
    region in ('Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi')),
  revision integer not null, updated_by uuid not null, updated_at timestamptz not null default now()
);
alter table hris.hris_ssu_employee_regions enable row level security;
revoke all on hris.hris_ssu_employee_regions from public,anon,authenticated;
create or replace trigger hris_ssu_region_audit after insert or update or delete
  on hris.hris_ssu_employee_regions for each row execute function hris.hris_log_audit_event();

-- Satu wilayah per pegawai berdampak pada seluruh penugasan.
create or replace function hris.hris_can_map_ssu_region(p_pegawai_id uuid)
returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select hris.hris_session_verified() and coalesce(bool_and(l.cabang_id is not null
    and hris.hris_has_permission('wage.draft',l.cabang_id)
    and hris.hris_has_permission('wage.nominal.read',l.cabang_id)),false)
  from public.kepegawaian k join public.kepegawaian_cabang l on l.kepegawaian_id=k.id
  where k.id=p_pegawai_id and k.status='active'
$$;

create or replace function hris.hris_save_ssu_region(p_pegawai_id uuid,p_revision integer,p_region text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  current_revision integer;
begin
  if not hris.hris_can_map_ssu_region(p_pegawai_id) then raise insufficient_privilege; end if;
  if p_region is not null and p_region not in ('Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi')
    then raise exception 'hris: Wilayah acuan tidak valid.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||p_pegawai_id::text,0));
  select revision into current_revision from hris.hris_ssu_employee_regions where pegawai_id=p_pegawai_id;
  if p_revision is distinct from coalesce(current_revision,0) then
    raise exception 'hris: Wilayah telah berubah. Muat ulang halaman.';
  end if;
  insert into hris.hris_ssu_employee_regions(pegawai_id,region,revision,updated_by)
    values(p_pegawai_id,p_region,p_revision+1,auth.uid())
    on conflict (pegawai_id) do update set region=excluded.region,revision=excluded.revision,
      updated_by=auth.uid(),updated_at=now();
  return jsonb_build_object('revision',p_revision+1);
end $$;
revoke all on function hris.hris_can_map_ssu_region(uuid),hris.hris_save_ssu_region(uuid,integer,text) from public,anon,authenticated;
grant execute on function hris.hris_save_ssu_region(uuid,integer,text) to authenticated;

create or replace function hris.hris_ssu_workspace()
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with permissions as (
    select c.id, c.cabang,
      hris.hris_has_permission('wage.nominal.read',c.id) as can_read,
      hris.hris_has_permission('wage.draft',c.id) as can_draft,
      (hris.hris_has_permission('manpower.read',c.id)
        or hris.hris_has_permission('manpower.manage',c.id)
        or hris.hris_has_permission('manpower.review',c.id)
        or hris.hris_has_permission('manpower.approve',c.id)) as can_list
    from public.cabang c where hris.hris_session_verified()
  ), branches as (
    select * from permissions where can_read or can_draft or can_list
  ), employees as (
    select distinct b.id as branch_id, k.id, k.nama_lengkap as name, k.jabatan_id,
      case when b.can_read then r.region end as region,
      case when b.can_read then coalesce(r.revision,0) end as region_revision,
      case when b.can_read and b.can_draft then hris.hris_can_map_ssu_region(k.id) else false end as can_map_region,
      case when b.can_read or b.can_draft then k.tanggal_awal_masuk end as start_date,
      case when b.can_read or b.can_draft then (
        select jsonb_agg(distinct e.jenjang) from public.kepegawaian_pendidikan_formal e
        where e.kepegawaian_id=k.id
      ) end as education
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_ssu_employee_regions r on r.pegawai_id=k.id
  ), jobs as (
    select j.id,j.jabatan as name,j.cabang_id as branch_id
    from public.jabatan j where exists (
      select 1 from branches b where b.id=j.cabang_id
      or (j.cabang_id is null and (b.can_read or b.can_draft
        or (select count(*) from branches)=(select count(*) from public.cabang)))
    )
  ), decisions as (
    select d.pegawai_id,d.cabang_id,d.component,d.official_salary,d.effective_from,d.effective_to
    from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.can_read
    where d.status='approved' and d.component in ('base_salary','fixed_allowance')
      and exists (select 1 from employees e where e.id=d.pegawai_id and e.branch_id=b.id)
  )
  select jsonb_build_object(
    'regions',true,
    'branches',coalesce((select jsonb_agg(b order by b.cabang) from branches b),'[]'),
    'jobs',coalesce((select jsonb_agg(j order by j.name,j.id) from jobs j),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'decisions',coalesce((select jsonb_agg(d) from decisions d),'[]')
  );
$$;
revoke all on function hris.hris_ssu_workspace() from public,anon,authenticated;
grant execute on function hris.hris_ssu_workspace() to authenticated;
-- Ambang pemeriksaan opsional. Revisi lama tetap valid tanpa angka pengganti.
create or replace function hris.hris_validate_ssu(c jsonb)
returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  p jsonb := c->'parameters';
  e jsonb := c->'evaluations';
  keys text[] := array['date','umk','gap','width','step','interval','limit','unit','bonus',
                       'bounds','budget','growth','budgetGrowth','factors'];
  x jsonb; prev integer := 99; total integer := 0;
begin
  if (jsonb_typeof(c)='object' and octet_length(c::text)<=1000000
      and c-array['parameters','evaluations']='{}'::jsonb
      and jsonb_typeof(e)='object' and jsonb_typeof(p)='object'
      and p ?& keys and (p-keys)-'minBaseShare'='{}'::jsonb
      and (not (p ? 'minBaseShare') or hris.hris_ssu_number(p->'minBaseShare',0,100,2))
      and p->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and (p->>'date')::date between date '1950-01-01' and date '2100-12-31'
      and hris.hris_ssu_number(p->'gap',0,30,2)
      and hris.hris_ssu_number(p->'width',1,120,2)
      and hris.hris_ssu_number(p->'step',0,12,2)
      and hris.hris_ssu_number(p->'growth',0,25,2)
      and hris.hris_ssu_number(p->'budgetGrowth',0,25,2)
      and hris.hris_ssu_number(p->'interval',1,10)
      and hris.hris_ssu_number(p->'limit',1,60)
      and hris.hris_ssu_number(p->'budget',0,1000000000000)
      and (p->'unit') in ('1'::jsonb,'100'::jsonb,'1000'::jsonb,'5000'::jsonb,'10000'::jsonb)
      and jsonb_array_length(p->'umk')=4 and jsonb_array_length(p->'bonus')=5
      and jsonb_array_length(p->'bounds') between 2 and 12
      and jsonb_array_length(p->'factors') between 1 and 12) is not true
    or exists(select from jsonb_array_elements(p->'umk') a where not hris.hris_ssu_number(a,100000,30000000))
    or exists(select from jsonb_array_elements(p->'bonus') a where not hris.hris_ssu_number(a,0,100,2))
    then raise exception 'hris: Parameter SSU tidak valid.'; end if;
  for x in select value from jsonb_array_elements(p->'bounds') loop
    if not hris.hris_ssu_number(x,prev+1,500) then raise exception 'hris: Batas grade harus meningkat.'; end if;
    prev := x::integer;
  end loop;
  if prev<>500 then raise exception 'hris: Batas terakhir harus 500.'; end if;
  for x in select value from jsonb_array_elements(p->'factors') loop
    if (jsonb_typeof(x)='object' and x-array['n','w','r']='{}'::jsonb
        and jsonb_typeof(x->'n')='string' and length(btrim(x->>'n')) between 1 and 149
        and hris.hris_ssu_number(x->'w',0,100) and jsonb_array_length(x->'r')=5) is not true
      or exists(select from jsonb_array_elements(x->'r') r where jsonb_typeof(r)<>'string'
        or length(btrim(r#>>'{}')) not between 1 and 149)
      then raise exception 'hris: Faktor atau rubrik tidak valid.'; end if;
    total := total+(x->'w')::integer;
  end loop;
  if total<>100 then raise exception 'hris: Jumlah bobot harus 100%%.'; end if;
  -- Jangan sampai penyimpanan dari daftar parsial menghapus penilaian cabang lain.
  if exists(select from public.jabatan j where not (e ? j.id::text))
     or exists(select from jsonb_object_keys(e) k where not exists(select from public.jabatan j where j.id::text=k))
    then raise exception 'hris: Daftar jabatan berubah atau tidak lengkap. Periksa cakupan semua cabang dan muat ulang.'; end if;
  for x in select value from jsonb_each(e) loop
    if jsonb_array_length(x) is distinct from jsonb_array_length(p->'factors')
      or exists(select from jsonb_array_elements(x) a where a<>'null'::jsonb and not hris.hris_ssu_number(a,1,5))
      then raise exception 'hris: Level evaluasi jabatan tidak valid.'; end if;
  end loop;
end $$;

revoke all on function hris.hris_validate_ssu(jsonb) from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
