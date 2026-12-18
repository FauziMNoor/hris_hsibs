-- Prasyarat 01–06 dan 08. Hanya membaca master HIBRO dan keputusan HRIS.
begin;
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
      case when b.can_read or b.can_draft then k.tanggal_awal_masuk end as start_date,
      case when b.can_read or b.can_draft then (
        select jsonb_agg(distinct e.jenjang) from public.kepegawaian_pendidikan_formal e
        where e.kepegawaian_id=k.id
      ) end as education
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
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
    'branches',coalesce((select jsonb_agg(b order by b.cabang) from branches b),'[]'),
    'jobs',coalesce((select jsonb_agg(j order by j.name,j.id) from jobs j),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'decisions',coalesce((select jsonb_agg(d) from decisions d),'[]')
  );
$$;
revoke all on function hris.hris_ssu_workspace() from public,anon,authenticated;
grant execute on function hris.hris_ssu_workspace() to authenticated;
commit;
