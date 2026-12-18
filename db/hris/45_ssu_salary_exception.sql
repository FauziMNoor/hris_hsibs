-- Mandiri setelah 42. Tidak membutuhkan migrasi Payroll 43 dan 44.
begin;
set local lock_timeout='5s';

create table if not exists hris.hris_ssu_salary_exceptions (
  id uuid constraint hris_ssu_salary_exception_pk primary key
    constraint hris_ssu_salary_exception_decision_fk references hris.hris_wage_decisions(id),
  actor_id uuid not null,
  grant_id uuid not null constraint hris_ssu_salary_exception_grant_fk references hris.hris_access_grants(id),
  reason text not null constraint hris_ssu_salary_exception_reason check(reason ~ '[^[:space:]]' and length(reason)<=1000),
  recorded_at timestamptz not null default now()
);
alter table hris.hris_ssu_salary_exceptions enable row level security;
revoke all on hris.hris_ssu_salary_exceptions from public,anon,authenticated;
create or replace trigger hris_ssu_salary_exception_audit after insert on hris.hris_ssu_salary_exceptions
  for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_ssu_salary_recipient(emp uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select auth.uid() is null or emp is null
    or exists(select from public.kepegawaian where id=emp and user_id=auth.uid())
    or exists(select from public.users_hibro where id=auth.uid() and kepegawaian_id=emp)
$$;

create or replace function hris.hris_ssu_salary_exception_allowed(emp uuid, proposer uuid, branch uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select coalesce(auth.uid()=proposer and not hris.hris_ssu_salary_recipient(emp)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch),false)
$$;
revoke all on function hris.hris_ssu_salary_recipient(uuid),
  hris.hris_ssu_salary_exception_allowed(uuid,uuid,uuid) from public,anon,authenticated;

-- Hanya pengecualian tercatat dalam transaksi penetapan ini. Helper konflik
-- bersama dan seluruh modul tunjangan tetap menggunakan pengaman semula.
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
      (select calculated_by from hris.hris_wage_calculations where id=old.calculation_id)) and not (
        new.status='approved' and exists(
          select from hris.hris_ssu_salary_exceptions e
          join hris.hris_wage_calculations c on c.id=old.calculation_id
          where e.id=old.id and e.actor_id=auth.uid()
          and hris.hris_ssu_salary_exception_allowed(old.pegawai_id,c.calculated_by,old.cabang_id)
        )
      ) then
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
      'components',c.ssu_check,'decisionConflict',hris.hris_ssu_decision_conflict(d.pegawai_id,c.calculated_by),
      'ownProposal',c.calculated_by=auth.uid(),
      'recipientConflict',hris.hris_ssu_salary_recipient(d.pegawai_id),
      'canApproveOwn',hris.hris_ssu_salary_exception_allowed(d.pegawai_id,c.calculated_by,b.id),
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


create or replace function hris.hris_ssu_approve_own_salary(p_decision_id uuid,p_reason text)
returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  d hris.hris_wage_decisions%rowtype;
  proposer uuid;
  special uuid;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  select * into d from hris.hris_wage_decisions where id=p_decision_id;
  if not found or hris.hris_has_permission('wage.nominal.read',d.cabang_id) is not true
    then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||d.pegawai_id::text,0));
  select * into d from hris.hris_wage_decisions where id=p_decision_id for update;
  if not found or d.status<>'proposed' or d.component<>'base_salary'
    then raise exception 'hris: Usulan tidak tersedia. Muat ulang daftar.'; end if;
  select calculated_by into proposer from hris.hris_wage_calculations
    where id=d.calculation_id and pegawai_id=d.pegawai_id and cabang_id=d.cabang_id for share;
  perform id from hris.hris_access_grants where user_id=auth.uid() and revoked_at is null
    and permission in ('policy.manage','policy.decide','policy.self_approve','wage.decide','wage.nominal.read','wage.draft')
    order by id for share;
  select id into special from hris.hris_access_grants where user_id=auth.uid() and permission='policy.self_approve'
    and cabang_id is null and bidang_id is null and revoked_at is null
    and current_date between valid_from and coalesce(valid_to,'infinity');
  if special is null or not hris.hris_ssu_salary_exception_allowed(d.pegawai_id,proposer,d.cabang_id)
    then raise insufficient_privilege; end if;
  if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>1000
    then raise exception 'hris: Isi alasan persetujuan usulan sendiri (maksimal 1000 karakter).'; end if;
  insert into hris.hris_ssu_salary_exceptions(id,actor_id,grant_id,reason)
    values(d.id,auth.uid(),special,btrim(p_reason));
  -- RPC semula tetap memeriksa versi, nominal, periode, dan sumber upah.
  -- Kegagalan membatalkan catatan pengecualian beserta auditnya.
  return hris.hris_approve_wage_decision(d.id);
end $$;
revoke all on function hris.hris_ssu_approve_own_salary(uuid,text) from public,anon,authenticated;
grant execute on function hris.hris_ssu_approve_own_salary(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
