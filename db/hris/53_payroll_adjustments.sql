-- Sesudah 52. Penyesuaian rencana, tanpa mengubah penetapan asal.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_bonus') is null
    then raise exception 'hris: Pasang migrasi 52 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_adjustment
  on hris.hris_access_grants(permission) where permission='wage.personal_adjustment' and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment') and user_id=old.user_id and revoked_at is null;
  end if;
  return null;
end $$;
revoke all on function hris.hris_revoke_personal_salary() from public,anon,authenticated;
create or replace trigger hris_trg_revoke_personal_salary
  after update on hris.hris_access_grants for each row
  when (old.permission in ('policy.self_approve','wage.decide') and old.revoked_at is null
    and old.cabang_id is null and old.bidang_id is null)
  execute function hris.hris_revoke_personal_salary();


-- Perubahan mandat pribadi, pengecualian Direktur dan mandat biasa satu transaksi.
create or replace function hris.hris_save_personal_payroll_access(
  p_user_id uuid,p_employee_id uuid,p_personal jsonb,p_add_director boolean,
  p_director_revoke_id uuid,p_changes jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  expires date;
  total integer;
  item jsonb;
begin
  perform hris.hris_require_access_manager();
  if p_user_id is null or jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_typeof(p_personal) is distinct from 'array'
    or (p_add_director and p_director_revoke_id is not null)
    then raise invalid_parameter_value; end if;
  if jsonb_array_length(p_personal) not between 1 and 8 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment') or coalesce(item->>'action','') not in ('grant','revoke')
      then raise invalid_parameter_value; end if;
    if item->>'action'='revoke' then
      update hris.hris_access_grants set revoked_at=now()
        where id=(item->>'id')::uuid and user_id=p_user_id and permission=item->>'permission' and revoked_at is null;
      if not found then raise exception 'hris: Mandat berubah. Muat ulang Pengaturan Mandat.'; end if;
    end if;
  end loop;
  if p_add_director or p_director_revoke_id is not null then
    perform hris.hris_save_ssu_director_access(p_user_id,p_employee_id,p_director_revoke_id,p_changes);
  elsif jsonb_array_length(p_changes)>0 then
    perform hris.hris_save_staffing_access_bulk(p_changes);
  end if;
  if p_personal @> '[{"action":"grant"}]' then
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
      select p_user_id,p_employee_id,x->>'permission',expires,
        'Persetujuan penghasilan pribadi Direktur melalui Pengaturan Mandat',auth.uid()
      from jsonb_array_elements(p_personal) x where x->>'action'='grant';
  end if;
  return hris.hris_staffing_access_settings();
exception when unique_violation then
  raise exception 'hris: Mandat sudah diberikan. Muat ulang Pengaturan Mandat.';
end $$;
revoke all on function hris.hris_save_personal_payroll_access(uuid,uuid,jsonb,boolean,uuid,jsonb) from public,anon,authenticated;
grant execute on function hris.hris_save_personal_payroll_access(uuid,uuid,jsonb,boolean,uuid,jsonb) to authenticated;

create or replace function hris.hris_personal_payroll_grant(emp uuid, proposer uuid, branch uuid, mandate text)
returns uuid language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select g.id from hris.hris_access_grants g
  where g.user_id=auth.uid() and g.user_id=proposer and g.personal_employee_id=emp
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_adjustment_plans (
  id uuid constraint hris_adjustment_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_adjustment_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_adjustment_plans_previous references hris.hris_adjustment_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_adjustment_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_adjustment_self_evidence check (
    (self_approval_grant_id is null and self_approval_reason is null and
      (status<>'approved' or decided_by<>proposed_by))
    or (status='approved' and decided_by=proposed_by and self_approval_grant_id is not null
      and self_approval_reason is not null and self_approval_reason ~ '[^[:space:]]'
      and length(self_approval_reason)<=1000)
  ),
  decided_by uuid,
  decided_at timestamptz,
  rejection text,
  updated_at timestamptz not null default now(),
  constraint hris_adjustment_plans_total check(jsonb_typeof(items)='array' and (items<>'[]'::jsonb or total=0)),
  constraint hris_adjustment_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_adjustment_open on hris.hris_adjustment_plans(period,pegawai_id,cabang_id)
  where status in ('draft','proposed');
create unique index if not exists hris_adjustment_replaced on hris.hris_adjustment_plans(previous_id)
  where status='approved';
create index if not exists hris_adjustment_month on hris.hris_adjustment_plans(period,cabang_id);
create index if not exists hris_adjustment_employee on hris.hris_adjustment_plans(pegawai_id,period);
alter table hris.hris_adjustment_plans enable row level security;
revoke all on hris.hris_adjustment_plans from public,anon,authenticated;
create or replace trigger hris_adjustment_audit after insert or update or delete on hris.hris_adjustment_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_adjustment_current as
  select a.* from hris.hris_adjustment_plans a where a.status='approved' and not exists(
    select from hris.hris_adjustment_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_adjustment_current from public,anon,authenticated;

-- Rincian per kode dan bulan. Versi master mengikuti keputusan asal, termasuk
-- bila kode sudah diarsipkan. Satu keputusan dapat memuat beberapa kegiatan.
create or replace function hris.hris_adjustment_sources(emp uuid, branch uuid, origin date)
returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  with period_end as (select (origin+interval '1 month')::date-1 as last_day),
  plans as (
    select id,items,greatest(origin,effective_from) as starts,least(last_day,effective_to) as ends
    from hris.hris_fixed_approved,period_end
    where pegawai_id=emp and cabang_id=branch and effective_from<=last_day
      and coalesce(effective_to,'infinity')>=origin and items is not null
    union all
    select id,items,origin,last_day from hris.hris_variable_current,period_end
      where pegawai_id=emp and cabang_id=branch and period=origin
    union all
    select id,items,origin,last_day from hris.hris_honor_current,period_end
      where pegawai_id=emp and cabang_id=branch and period=origin
    union all
    select id,items,origin,last_day from hris.hris_overtime_current,period_end
      where pegawai_id=emp and cabang_id=branch and period=origin
    union all
    select id,items,origin,last_day from hris.hris_bonus_current,period_end
      where pegawai_id=emp and cabang_id=branch and period=origin
    union all
    select id,jsonb_build_array((details->'input')||jsonb_build_object('amount',total)),origin,last_day
      from hris.hris_thr_current,period_end where pegawai_id=emp and cabang_id=branch
        and (details->>'payDate')::date between origin and last_day
  ), parts as (
    select p.id,p.starts,p.ends,c.code,c.revision,c.definition->>'name' as name,
      c.definition->>'kind' as kind,c.definition->>'prorate' as prorate,
      c.definition->>'frequency'='monthly' and c.definition->>'prorate'='yes'
        and c.definition->>'kind' in ('fixed','variable','honor','bonus') as allowed,
      sum((item->>'amount')::numeric) as amount
    from plans p cross join lateral jsonb_array_elements(p.items) item
      join hris.hris_payroll_components c on c.code=item->>'code' and c.revision=(item->>'revision')::int
    group by p.id,p.starts,p.ends,c.id
    union all
    select id,greatest(origin,effective_from),least(last_day,effective_to),'@SSU',null,
      'Gaji pokok','base_salary',null,true,official_salary
    from hris.hris_wage_decisions,period_end
    where pegawai_id=emp and cabang_id=branch and status='approved' and component='base_salary'
      and effective_from<=last_day and coalesce(effective_to,'infinity')>=origin
  ), sources as (
    select code,(array_agg(name order by starts desc,id))[1] as name,
      bool_and(allowed) and sum(ends-starts+1)<=max(last_day-origin+1) as "canProrate",
      jsonb_agg(jsonb_build_object('id',id,'from',starts,'to',ends,'revision',revision,
        'kind',kind,'amount',amount,'prorate',prorate) order by starts,id) as parts
    from parts,period_end group by code
  )
  select coalesce(jsonb_agg(s order by code),'[]') from sources s
$$;
revoke all on function hris.hris_adjustment_sources(uuid,uuid,date) from public,anon,authenticated;

create or replace function hris.hris_adjustment_options(p_employee uuid,p_branch uuid,p_origin date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  perform hris.hris_require_permission('wage.draft',p_branch);
  if p_origin is null or p_origin not between date '1950-01-01' and date '2100-12-01'
    or extract(day from p_origin)<>1 then raise exception 'hris: Periksa bulan asal.'; end if;
  if not exists(select from public.kepegawaian k join public.kepegawaian_cabang l on l.kepegawaian_id=k.id
    where k.id=p_employee and l.cabang_id=p_branch and k.status='active') then raise insufficient_privilege; end if;
  return hris.hris_adjustment_sources(p_employee,p_branch,p_origin);
end $$;
revoke all on function hris.hris_adjustment_options(uuid,uuid,date) from public,anon,authenticated;
grant execute on function hris.hris_adjustment_options(uuid,uuid,date) to authenticated;

-- Satu selisih akhir per pegawai, kode dan bulan asal di semua cabang.
-- Dipanggil di bawah kunci pegawai yang sama dengan keputusan sumber.
create or replace function hris.hris_adjustment_lines(
  emp uuid, branch uuid, month_start date, lines jsonb, skip_id uuid, prior_id uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  item jsonb; src jsonb; part jsonb; origin date; mode text; adjusted numeric;
  original numeric; denominator integer; n integer; total_days integer; idx integer;
  details jsonb:='[]'; extra jsonb;
begin
  for item in select value from jsonb_array_elements(lines) loop
    if coalesce(item->>'origin','') !~ '^[0-9]{4}-[0-9]{2}-01$'
      then raise exception 'hris: Periksa bulan asal.'; end if;
    origin:=(item->>'origin')::date;
    mode:=coalesce(item->>'mode','');
    if mode not in ('prorate','arrears','correction') or origin not between date '1950-01-01' and month_start
      or (mode='arrears' and origin=month_start)
      then raise exception 'hris: Periksa jenis dan bulan asal. Rapel harus dari bulan sebelumnya.'; end if;
    select value into src from jsonb_array_elements(hris.hris_adjustment_sources(emp,branch,origin))
      where value=item->'source';
    if src is null then raise exception 'hris: Keputusan asal berubah atau tidak tersedia. Periksa ulang komponen.'; end if;
    if exists(select from (select details as list union all
        select a.items from hris.hris_adjustment_plans a where a.pegawai_id=emp
          and a.id is distinct from skip_id and a.id is distinct from prior_id
          and (a.status in ('draft','proposed') or exists(select from hris.hris_adjustment_current c where c.id=a.id))
      ) other cross join lateral jsonb_array_elements(other.list) x
      where x->>'origin'=item->>'origin' and x#>>'{source,code}'=src->>'code')
      then raise exception 'hris: Penyesuaian ganda. Periksa usulan atau revisi keputusan untuk kode dan bulan asal tersebut.'; end if;
    if exists(select from unnest(array['reason','evidence']) k where jsonb_typeof(item->k) is distinct from 'string'
      or (item->>k) !~ '[^[:space:]]' or length(item->>k)>500)
      then raise exception 'hris: Isi alasan dan bukti per baris hingga 500 karakter.'; end if;
    select (value->>'amount')::numeric into original from jsonb_array_elements(src->'parts')
      where value->>'id'=item->>'baseId';
    if original is null then raise exception 'hris: Pilih nominal pembanding dari keputusan asal.'; end if;
    extra:='{}';
    if mode='prorate' then
      if src->>'canProrate'<>'true' or coalesce(item->>'method','') not in ('calendar','work')
        then raise exception 'hris: Periksa izin prorata versi master dan metode hitung.'; end if;
      if jsonb_typeof(item->'days') is distinct from 'array'
        or jsonb_array_length(item->'days')<>jsonb_array_length(src->'parts')
        or coalesce(item->>'divisor','') !~ '^[1-9][0-9]?$'
        then raise exception 'hris: Periksa hari hak dan pembagi.'; end if;
      denominator:=(item->>'divisor')::integer;
      if denominator>(origin+interval '1 month')::date-origin or
        (item->>'method'='calendar' and denominator<>(origin+interval '1 month')::date-origin)
        then raise exception 'hris: Pembagi tidak sesuai bulan asal.'; end if;
      adjusted:=0; total_days:=0; idx:=0;
      for part in select value from jsonb_array_elements(src->'parts') loop
        if coalesce(item->'days'->>idx,'') !~ '^[0-9]{1,2}$' then raise exception 'hris: Isi jumlah hari hak.'; end if;
        n:=(item->'days'->>idx)::integer;
        if n>(part->>'to')::date-(part->>'from')::date+1 then raise exception 'hris: Hari hak melebihi masa berlaku.'; end if;
        adjusted:=adjusted+(part->>'amount')::numeric*n;
        total_days:=total_days+n; idx:=idx+1;
      end loop;
      if total_days>denominator then raise exception 'hris: Hari hak melebihi pembagi.'; end if;
      adjusted:=round(adjusted/denominator,2);
      extra:=jsonb_build_object('method',item->>'method','days',item->'days','divisor',denominator);
    else
      if coalesce(item->>'target','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
        then raise exception 'hris: Periksa nominal hak yang benar.'; end if;
      adjusted:=(item->>'target')::numeric;
    end if;
    if adjusted=original or (mode='arrears' and adjusted<original)
      then raise exception 'hris: Selisih wajib terisi. Rapel harus positif.'; end if;
    details:=details||(jsonb_build_object('origin',origin,'mode',mode,'source',src,
      'baseId',item->>'baseId','original',original,'target',adjusted,'amount',adjusted-original,
      'reason',btrim(item->>'reason'),'evidence',btrim(item->>'evidence'),'formula','adjustment-v1')||extra);
  end loop;
  return details;
end $$;
revoke all on function hris.hris_adjustment_lines(uuid,uuid,date,jsonb,uuid,uuid) from public,anon,authenticated;

create or replace function hris.hris_adjustment_stale(emp uuid, branch uuid, lines jsonb)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select exists(select from jsonb_array_elements(lines) x where not exists(
    select from jsonb_array_elements(hris.hris_adjustment_sources(emp,branch,(x->>'origin')::date))
    where value=x->'source'
  ))
$$;
revoke all on function hris.hris_adjustment_stale(uuid,uuid,jsonb) from public,anon,authenticated;

create or replace function hris.hris_adjustment_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '1950-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous,
      hris.hris_adjustment_stale(a.pegawai_id,a.cabang_id,a.items) as "previousStale"
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_adjustment_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and hris.hris_adjustment_stale(a.pegawai_id,a.cabang_id,a.items),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_adjustment') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_adjustment'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_adjustment_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_adjustment_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_adjustment_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_adjustment_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('approve_self','approve_personal','save','discard','submit','return','approve')
    or p_month is null or p_month not between date '1950-01-01' and date '2100-12-01'
    or extract(day from p_month)<>1 then raise exception 'hris: Periksa cabang, pegawai, bulan dan tindakan.'; end if;
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  select * into prior from hris.hris_adjustment_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_adjustment_plans where pegawai_id=p_employee and cabang_id=p_branch
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_adjustment',p_items,p_reason);
    special_reason:=btrim(p_reason);
    p_action:='approve';
  elsif p_action='approve_self' then
    special:=hris.hris_payroll_self_grant(p_employee,prior.proposed_by,p_branch,p_reason);
    special_reason:=btrim(p_reason);
    p_action:='approve';
  elsif deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
    then raise insufficient_privilege; end if;
  if p_action='return' then
    if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500 then
      raise exception 'hris: Isi alasan pengembalian hingga 500 karakter.'; end if;
    update hris.hris_adjustment_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_adjustment_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_adjustment_plans where id=p_id;
    return hris.hris_adjustment_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  select id into active_id from hris.hris_adjustment_current where pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month;
  if deciding then
    p_items:=prior.items; p_none:=prior.items='[]'::jsonb; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
    then raise exception 'hris: Keputusan bulan ini berubah. Muat ulang daftar.'; end if;
  if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
    then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
  if active_id is null then p_reason:=null; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian penyesuaian.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    then raise exception 'hris: Pilih komponen atau konfirmasi tanpa penyesuaian.'; end if;
  details:=hris.hris_adjustment_lines(p_employee,p_branch,p_month,p_items,p_id,active_id);
  select coalesce(sum((x->>'amount')::numeric),0) into amount from jsonb_array_elements(details) x;
  if abs(amount)>=1e12 then raise exception 'hris: Periksa total nominal penyesuaian.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_adjustment_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_adjustment_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_adjustment_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_adjustment_workspace(p_month);
end $$;
revoke all on function hris.hris_adjustment_workspace(date),
  hris.hris_adjustment_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_adjustment_workspace(date),
  hris.hris_adjustment_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
