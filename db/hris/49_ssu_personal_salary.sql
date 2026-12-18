-- Sesudah 45. Mandat gaji pribadi tidak diberikan otomatis.
begin;
set local lock_timeout='5s';
alter table hris.hris_access_grants add column if not exists personal_employee_id uuid;
alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission='wage.personal_approve' then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);
create unique index if not exists hris_uq_personal_salary_approver
  on hris.hris_access_grants(permission) where permission='wage.personal_approve' and revoked_at is null;
alter table hris.hris_ssu_salary_exceptions add column if not exists personal boolean not null default false;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
    'supportsPolicyDecide', true, 'supportsPolicy', true, 'supportsNominal', true, 'supportsWageDraft', true, 'supportsWageDecide', true,
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.cabang) order by c.cabang)
      from public.cabang c
    ), '[]'),
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'userId', g.user_id, 'email', u.email, 'permission', g.permission,
        'branchId', g.cabang_id, 'validFrom', g.valid_from, 'validTo', g.valid_to,
        'active', g.valid_from <= current_date and (g.valid_to is null or g.valid_to >= current_date)
      ) order by u.email, g.permission, g.id)
      from hris.hris_access_grants g
      left join auth.users u on u.id = g.user_id
      where (hris.hris_managed_grant(g.permission,g.cabang_id)
        or (g.permission in ('policy.self_approve','wage.personal_approve') and g.cabang_id is null))
        and g.bidang_id is null and g.revoked_at is null
    ), '[]')
  );
end;
$$;

create or replace function hris.hris_revoke_personal_salary()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.revoked_at is not null or new.permission<>old.permission
     or new.user_id<>old.user_id or new.cabang_id is not null or new.bidang_id is not null then
    update hris.hris_access_grants set revoked_at=now()
      where permission='wage.personal_approve' and user_id=old.user_id and revoked_at is null;
  end if;
  return null;
end $$;
revoke all on function hris.hris_revoke_personal_salary() from public,anon,authenticated;
create or replace trigger hris_trg_revoke_personal_salary
  after update on hris.hris_access_grants for each row
  when (old.permission in ('policy.self_approve','wage.decide') and old.revoked_at is null
    and old.cabang_id is null and old.bidang_id is null)
  execute function hris.hris_revoke_personal_salary();

create or replace function hris.hris_save_personal_salary_access(
  p_user_id uuid, p_employee_id uuid, p_revoke_id uuid, p_add_director boolean, p_director_revoke_id uuid, p_changes jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  expires date;
  total integer;
begin
  perform hris.hris_require_access_manager();
  if p_user_id is null or jsonb_typeof(p_changes) is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(p_changes)>499 then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  if p_revoke_id is not null then
    update hris.hris_access_grants set revoked_at=now()
      where id=p_revoke_id and user_id=p_user_id and permission='wage.personal_approve'
        and cabang_id is null and bidang_id is null and revoked_at is null;
    if not found then
      raise exception 'hris: Pengecualian sudah berubah. Muat ulang Pengaturan Mandat.' using errcode='22023';
    end if;
  end if;
  if p_add_director or p_director_revoke_id is not null then
    perform hris.hris_save_ssu_director_access(p_user_id,p_employee_id,p_director_revoke_id,p_changes);
  elsif jsonb_array_length(p_changes)>0 then
    perform hris.hris_save_staffing_access_bulk(p_changes);
  end if;
  if p_revoke_id is null then
    if not exists (select from hris.hris_staffing_employee_accounts
                   where employee_id=p_employee_id and user_id=p_user_id) then
      raise exception 'hris: Pilih pegawai aktif dengan akun HIBRO yang terhubung.' using errcode='22023';
    end if;
    select count(distinct permission),min(valid_to) into total,expires from (
      select permission,valid_to from hris.hris_access_grants
      where user_id=p_user_id and permission in ('policy.manage','policy.decide','policy.self_approve','wage.decide')
        and cabang_id is null and bidang_id is null and revoked_at is null
        and current_date between valid_from and coalesce(valid_to,'infinity')
      order by id for share
    ) locked_grants;
    if total<>4 then
      raise exception 'hris: Aktifkan Pengecualian Direktur dan penetapan gaji untuk akun ini.' using errcode='22023';
    end if;
    insert into hris.hris_access_grants(user_id,personal_employee_id,permission,valid_to,reason,granted_by)
      values(p_user_id,p_employee_id,'wage.personal_approve',expires,
        'Persetujuan gaji pokok pribadi Direktur melalui Pengaturan Mandat',auth.uid());
  end if;
  return hris.hris_staffing_access_settings();
exception when unique_violation then
  raise exception 'hris: Pengecualian Direktur sudah diberikan. Cabut mandat sebelumnya terlebih dahulu.' using errcode='22023';
end $$;
revoke all on function hris.hris_staffing_access_settings(),
  hris.hris_save_personal_salary_access(uuid,uuid,uuid,boolean,uuid,jsonb) from public,anon,authenticated;
grant execute on function hris.hris_staffing_access_settings(),
  hris.hris_save_personal_salary_access(uuid,uuid,uuid,boolean,uuid,jsonb) to authenticated;

create or replace function hris.hris_ssu_personal_salary_grant(emp uuid, proposer uuid, branch uuid)
returns uuid language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select g.id from hris.hris_access_grants g
  where g.user_id=auth.uid() and g.user_id=proposer and g.personal_employee_id=emp
    and g.permission='wage.personal_approve' and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_ssu_personal_salary_grant(uuid,uuid,uuid) from public,anon,authenticated;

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
          and ((not e.personal and hris.hris_ssu_salary_exception_allowed(old.pegawai_id,c.calculated_by,old.cabang_id))
            or (e.personal and e.grant_id=hris.hris_ssu_personal_salary_grant(old.pegawai_id,c.calculated_by,old.cabang_id)))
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
      'personalGrantId',hris.hris_ssu_personal_salary_grant(d.pegawai_id,c.calculated_by,b.id),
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


create or replace function hris.hris_ssu_approve_personal_salary(p_decision_id uuid,p_reason text,p_grant_id uuid)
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
    and permission in ('wage.personal_approve','policy.manage','policy.decide','policy.self_approve','wage.decide','wage.nominal.read','wage.draft')
    order by id for share;
  special:=hris.hris_ssu_personal_salary_grant(d.pegawai_id,proposer,d.cabang_id);
  if special is null or special is distinct from p_grant_id then raise insufficient_privilege; end if;
  if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>1000
    then raise exception 'hris: Isi alasan persetujuan usulan sendiri (maksimal 1000 karakter).'; end if;
  insert into hris.hris_ssu_salary_exceptions(id,actor_id,grant_id,reason,personal)
    values(d.id,auth.uid(),special,btrim(p_reason),true);
  -- RPC semula tetap memeriksa versi, nominal, periode, dan sumber upah.
  -- Kegagalan membatalkan catatan pengecualian beserta auditnya.
  return hris.hris_approve_wage_decision(d.id);
end $$;
revoke all on function hris.hris_ssu_approve_personal_salary(uuid,text,uuid) from public,anon,authenticated;
grant execute on function hris.hris_ssu_approve_personal_salary(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
