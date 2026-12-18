-- Sesudah 32. Audit baca saja dan pengaman keputusan gaji. Tidak memerlukan rubrik tertentu.
begin;
do $check$
begin
  if to_regprocedure('hris.hris_ssu_policy_board()') is null or
     to_regprocedure('hris.hris_ssu_policy_action(text,uuid,text,uuid)') is null then
    raise exception 'hris: Pasang migrasi 32 sebelum migrasi 34.';
  end if;
end $check$;
create or replace function hris.hris_ssu_readiness()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  workspace jsonb;
  policy jsonb;
  whole boolean;
  nominal boolean;
  controls jsonb;
  unlinked integer;
  mismatches integer;
  duplicates integer;
  stale integer;
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  workspace:=hris.hris_ssu_workspace();
  if jsonb_array_length(workspace->'branches')=0 then raise insufficient_privilege; end if;
  policy:=hris.hris_get_ssu_state();
  nominal:=hris.hris_has_permission('wage.nominal.read');
  whole:=nominal or hris.hris_has_permission('wage.draft') or hris.hris_has_permission('manpower.read')
    or hris.hris_has_permission('manpower.manage') or hris.hris_has_permission('manpower.review')
    or hris.hris_has_permission('manpower.approve');
  if whole then
    select count(*) into unlinked from public.kepegawaian k where k.status='active'
      and not exists(select from public.kepegawaian_cabang l join public.cabang b on b.id=l.cabang_id where l.kepegawaian_id=k.id);
  end if;
  if nominal then
    select count(*) into mismatches from hris.hris_wage_decisions d
      join public.kepegawaian k on k.id=d.pegawai_id and k.status='active'
      where d.status='approved' and d.component='base_salary'
        and today between d.effective_from and coalesce(d.effective_to,'infinity')
        and not exists(select from public.kepegawaian_cabang l where l.kepegawaian_id=d.pegawai_id and l.cabang_id=d.cabang_id);
    select count(*) into duplicates from (
      select pegawai_id,component from hris.hris_wage_decisions where status='approved'
        and today between effective_from and coalesce(effective_to,'infinity')
        and component in ('base_salary','fixed_allowance')
        group by pegawai_id,component having count(*)>1
    ) x;
    select count(*) into stale from hris.hris_wage_decisions d
      left join hris.hris_wage_calculations c on c.id=d.calculation_id
      left join hris.hris_policy_versions p on p.id=c.policy_version_id
      where d.status='proposed' and d.component='base_salary' and
        (p.status is distinct from 'active' or c.formula_version is distinct from 'ssu-v2' or c.is_stale);
  end if;
  if hris.hris_has_permission('access.manage') then
    with grants as (select * from hris.hris_access_grants where revoked_at is null and bidang_id is null
      and current_date between valid_from and coalesce(valid_to,'infinity'))
    select jsonb_build_object(
      'managers',(select count(distinct user_id) from grants where permission='policy.manage' and cabang_id is null),
      'deciders',(select count(distinct user_id) from grants where permission='policy.decide' and cabang_id is null),
      'separatePolicy',exists(select from grants a join grants b on a.user_id<>b.user_id
        where a.permission='policy.manage' and b.permission='policy.decide' and a.cabang_id is null and b.cabang_id is null),
      'bothWageRoles',(select count(distinct a.user_id) from grants a join grants b using(user_id)
        where a.permission='wage.draft' and b.permission='wage.decide' and b.cabang_id is null),
      'noReviewer',(select count(*) from public.cabang c where not exists (
        select from grants a join grants b using(user_id) where a.permission='wage.decide' and a.cabang_id is null
        and b.permission='wage.nominal.read' and (b.cabang_id is null or b.cabang_id=c.id)))
    ) into controls;
  end if;
  return jsonb_build_object('workspace',workspace,'state',policy,'date',today,'checked',now(),
    'whole',whole,'nominal',nominal,'unlinked',unlinked,'mismatches',mismatches,
    'duplicates',duplicates,'stale',stale,'controls',controls);
end $$;
revoke all on function hris.hris_ssu_readiness() from public,anon,authenticated;
grant execute on function hris.hris_ssu_readiness() to authenticated;

-- Pengusul adalah pemilik kalkulasi, diverifikasi oleh hris_submit_wage_decision.
create or replace function hris.hris_ssu_decision_conflict(employee uuid, proposer uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select auth.uid() is null or proposer is null or auth.uid()=proposer
    or exists(select from public.kepegawaian where id=employee and user_id=auth.uid())
    or exists(select from public.users_hibro where id=auth.uid() and kepegawaian_id=employee)
$$;
revoke all on function hris.hris_ssu_decision_conflict(uuid,uuid) from public,anon,authenticated;

create or replace function hris.hris_guard_ssu_wage_decision()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  calc hris.hris_wage_calculations%rowtype;
begin
  if new.component <> 'base_salary' then return new; end if;
  if tg_op='INSERT' and new.status='proposed' then
    perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || new.pegawai_id::text,0));
    if exists(select from hris.hris_wage_decisions where pegawai_id=new.pegawai_id
      and component=new.component and status='proposed' and id<>new.id) then
      raise exception 'hris: Masih ada usulan yang menunggu keputusan untuk pegawai ini.';
    end if;
  elsif tg_op='UPDATE' and old.status='proposed' and new.status in ('approved','rejected') then
    if hris.hris_ssu_decision_conflict(old.pegawai_id,
      (select calculated_by from hris.hris_wage_calculations where id=old.calculation_id)) then
      raise insufficient_privilege;
    end if;
    if new.status='rejected' and coalesce(new.rejection_reason,'') !~ '[^[:space:]]' then
      raise exception 'hris: Alasan pengembalian wajib diisi.';
    end if;
  else
    return new;
  end if;
  if new.status in ('proposed','approved') then
    select * into calc from hris.hris_wage_calculations where id=new.calculation_id;
    if new.official_salary <> calc.recommended_salary and coalesce(new.reason_for_difference,'') !~ '[^[:space:]]' then
      raise exception 'hris: Alasan selisih upah wajib diisi.';
    end if;
  end if;
  return new;
end $$;
revoke all on function hris.hris_guard_ssu_wage_decision() from public,anon,authenticated;
create or replace trigger hris_guard_ssu_wage_decision before insert or update of status
  on hris.hris_wage_decisions for each row execute function hris.hris_guard_ssu_wage_decision();

-- Hanya metadata instalasi. Tidak membaca daftar pegawai atau nilai gaji.
create or replace function hris.hris_ssu_system_checks()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not exists(select from hris.hris_get_access() where permission in
    ('policy.read','policy.manage','policy.decide','access.manage','wage.draft','wage.decide',
     'wage.nominal.read','manpower.read','manpower.manage','manpower.review','manpower.approve'))
  then raise insufficient_privilege; end if;
  return (
    with tables as (
      select name,to_regclass('hris.hris_'||name) rel from unnest(array[
        'ssu_revisions','ssu_scenarios','ssu_policy_requests','ssu_employee_regions','ssu_salary_drafts',
        'policy_versions','wage_decisions','wage_calculations','access_grants','audit_events']) as x(name)
    ), api as (
      select to_regprocedure('hris.hris_'||sig) f from unnest(array[
        'ssu_workspace()','get_ssu_state()','save_ssu_state(integer,jsonb,text,uuid)',
        'ssu_policy_board()','ssu_policy_action(text,uuid,text,uuid)','ssu_readiness()',
        'ssu_salary(uuid,uuid,text,integer,date,numeric,text,numeric)','ssu_review_queue()',
        'approve_wage_decision(uuid)','reject_wage_decision(uuid,text)','get_wage_history(uuid,uuid)']) as x(sig)
    )
    select jsonb_build_object(
      'api',(select bool_and(f is not null and has_function_privilege('authenticated',f,'EXECUTE')
        and not has_function_privilege('anon',f,'EXECUTE')) from api),
      'rls',(select bool_and(c.oid is not null and c.relrowsecurity
        and not has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE')
        and not has_table_privilege('authenticated',rel,'SELECT,INSERT,UPDATE,DELETE'))
        from tables left join pg_class c on c.oid=rel),
      'audit',(select bool_and(exists(select from pg_trigger where tgrelid=rel
        and tgenabled in ('O','A') and tgfoid=to_regprocedure('hris.hris_log_audit_event()')))
        from tables where name<>'audit_events'),
      'guard',(select bool_and(exists(select from pg_trigger where tgrelid=to_regclass('hris.hris_wage_decisions')
        and tgenabled in ('O','A') and tgfoid=to_regprocedure('hris.hris_'||fn)))
        from unnest(array['guard_ssu_wage_decision()','wage_decisions_check_overlap()']) x(fn))
    )
  );
end $$;
revoke all on function hris.hris_ssu_system_checks() from public,anon,authenticated;
grant execute on function hris.hris_ssu_system_checks() to authenticated;

create or replace function hris.hris_ssu_review_queue()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, pg_temp as $$
declare
  result jsonb;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  with allowed as (
    select id, cabang from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  )
  select jsonb_build_object(
    'branches',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',cabang) order by cabang,id)
      from allowed),'[]'::jsonb),
    'proposals',coalesce((select jsonb_agg(jsonb_build_object(
      'id',d.id,'branchId',b.id,'branch',b.cabang,'employee',d.employee_name_snapshot,
      'job',c.jabatan_name_snapshot,'grade',d.grade,'effective',d.effective_from,
      'recommended',c.recommended_salary,'amount',d.official_salary,'reason',d.reason_for_difference,
      'decisionConflict',hris.hris_ssu_decision_conflict(d.pegawai_id,c.calculated_by),
      'policyVersion',case when c.formula_version='ssu-v2' then p.version end,
      'policyStale',coalesce(c.formula_version<>'ssu-v2' or p.status<>'active' or p.id is null,true),
      'revision',d.supersedes_id is not null,'previous',old.official_salary
    ) order by d.created_at,d.id)
    from allowed b join hris.hris_wage_decisions d on d.cabang_id=b.id
    join hris.hris_wage_calculations c on c.id=d.calculation_id and c.cabang_id=b.id and c.pegawai_id=d.pegawai_id
    left join hris.hris_policy_versions p on p.id=c.policy_version_id
    left join hris.hris_wage_decisions old on old.id=d.supersedes_id and old.cabang_id=b.id
      and old.pegawai_id=d.pegawai_id and old.component=d.component and old.status='approved'
    where d.status='proposed' and d.component='base_salary'),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function hris.hris_ssu_review_queue() from public,anon,authenticated;
grant execute on function hris.hris_ssu_review_queue() to authenticated;
notify pgrst,'reload schema';
commit;
