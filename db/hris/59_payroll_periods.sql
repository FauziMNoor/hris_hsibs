-- Sesudah 58. Kalender per cabang, validasi dan keputusan per pegawai per bulan.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_benefit') is null
    then raise exception 'hris: Pasang migrasi 58 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_period
  on hris.hris_access_grants(permission) where permission='wage.personal_period' and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalPeriod',true,'supportsPersonalBenefit',true,'supportsPersonalRefund',true,'supportsPersonalDeduction',true,'supportsPersonalTax',true,'supportsPersonalBpjs',true,'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 16 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period') or coalesce(item->>'action','') not in ('grant','revoke')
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
        'Persetujuan payroll pribadi Direktur melalui Pengaturan Mandat',auth.uid()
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_period_plans (
  id uuid constraint hris_period_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_period_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total integer not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_period_plans_previous references hris.hris_period_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_period_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_period_self_evidence check (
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
  constraint hris_period_plans_total check(jsonb_typeof(items)='object' and total=(items->>'total')::numeric and total>=0),
  constraint hris_period_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_period_open on hris.hris_period_plans(period,pegawai_id)
  where status in ('draft','proposed');
create unique index if not exists hris_period_replaced on hris.hris_period_plans(previous_id)
  where status='approved';
create index if not exists hris_period_month on hris.hris_period_plans(period,cabang_id);
create index if not exists hris_period_employee on hris.hris_period_plans(pegawai_id,period);
alter table hris.hris_period_plans enable row level security;
revoke all on hris.hris_period_plans from public,anon,authenticated;
create or replace trigger hris_period_audit after insert or update or delete on hris.hris_period_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_period_current as
  select a.* from hris.hris_period_plans a where a.status='approved' and not exists(
    select from hris.hris_period_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_period_current from public,anon,authenticated;




-- Kalender berversi. Setiap revisi membatalkan kesiapan snapshot lama.
create table if not exists hris.hris_payroll_calendars (
  id uuid constraint hris_payroll_calendars_pk primary key default gen_random_uuid(),
  cabang_id uuid not null, period date not null, cutoff date not null, pay_date date not null,
  basis text not null, revision integer not null, created_by uuid not null, created_at timestamptz not null default now(),
  constraint hris_payroll_calendars_dates check(extract(day from period)=1 and cutoff between period and pay_date
    and pay_date<period+interval '1 month'),
  constraint hris_payroll_calendars_version unique(cabang_id,period,revision)
);
alter table hris.hris_payroll_calendars enable row level security;
revoke all on hris.hris_payroll_calendars from public,anon,authenticated;
create or replace trigger hris_payroll_calendars_audit after insert on hris.hris_payroll_calendars
  for each row execute function hris.hris_log_audit_event();

-- Pilih cabang sebelum menerapkan mandat. Jangan duplikasi pegawai multi-cabang.
create or replace function hris.hris_period_roster(mon date)
returns table(id uuid,name text,branch uuid) language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select distinct on(k.id) k.id,k.nama_lengkap::text,l.cabang_id
  from public.kepegawaian k join public.kepegawaian_cabang l on l.kepegawaian_id=k.id
    join public.cabang b on b.id=l.cabang_id
  where k.status='active'
  order by k.id,
    exists(select from hris.hris_period_plans p where p.pegawai_id=k.id and p.period=mon
      and p.cabang_id=l.cabang_id and p.status in ('draft','proposed','approved')) desc,
    exists(select from hris.hris_wage_decisions w where w.pegawai_id=k.id and w.cabang_id=l.cabang_id
      and w.component='base_salary' and w.status='approved' and w.effective_from<mon+interval '1 month'
      and coalesce(w.effective_to,'infinity')>=mon) desc,
    l.is_primary desc nulls last,l.cabang_id
$$;
revoke all on function hris.hris_period_roster(date) from public,anon,authenticated;

-- Satu baris per keputusan aktif atau pekerjaan terbuka. THR mengikuti bulan rencana bayar.
create or replace function hris.hris_period_sources(emp uuid,mon date)
returns table(kind text,branch_id uuid,source_id uuid,state text,amount numeric,detail jsonb)
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select case when component='base_salary' then 'base' else 'fixed' end,cabang_id,id,status::text,
    official_salary,jsonb_build_object('from',effective_from,'to',effective_to,'legacy',component='fixed_allowance')
  from hris.hris_wage_decisions where pegawai_id=emp and component in ('base_salary','fixed_allowance')
    and status in ('approved','proposed','draft') and effective_from<mon+interval '1 month' and coalesce(effective_to,'infinity')>=mon
  union all
  select 'fixed',cabang_id,id,status,total,jsonb_build_object('from',effective_from,'to',effective_to,'items',items)
  from hris.hris_fixed_allowances where pegawai_id=emp and status in ('approved','draft','proposed')
    and effective_from<mon+interval '1 month' and coalesce(effective_to,'infinity')>=mon
  union all
  select 'variable',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_variable_allowances a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_variable_current c where c.id=a.id))
  union all
  select 'honor',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_honoraria a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_honor_current c where c.id=a.id))
  union all
  select 'overtime',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_overtime_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_overtime_current c where c.id=a.id))
  union all
  select 'thr',a.cabang_id,a.id,a.status,a.total,a.details
  from hris.hris_thr_plans a where a.pegawai_id=emp and date_trunc('month',(a.details->>'payDate')::date)::date=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_thr_current c where c.id=a.id))
  union all
  select 'bonus',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_bonus_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_bonus_current c where c.id=a.id))
  union all
  select 'adjustment',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_adjustment_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_adjustment_current c where c.id=a.id))
  union all
  select a.scheme,a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_bpjs_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_bpjs_current c where c.id=a.id))
  union all
  select a.scheme,a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_tax_plans a where a.pegawai_id=emp and a.period=case when a.scheme='tax_profile' then date_trunc('year',mon)::date else mon end
    and (a.status in ('draft','proposed') or exists(select from hris.hris_tax_current c where c.id=a.id))
  union all
  select 'deduction',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_deduction_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_deduction_current c where c.id=a.id))
  union all
  select 'refund',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_refund_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_refund_current c where c.id=a.id))
  union all
  select 'benefit',a.cabang_id,a.id,a.status,a.total,a.items
  from hris.hris_benefit_plans a where a.pegawai_id=emp and a.period=mon
    and (a.status in ('draft','proposed') or exists(select from hris.hris_benefit_current c where c.id=a.id))
$$;
revoke all on function hris.hris_period_sources(uuid,date) from public,anon,authenticated;

create or replace function hris.hris_period_check(emp uuid,branch uuid,mon date,v jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  cal hris.hris_payroll_calendars%rowtype;
  keys text[]:=array['base','fixed','variable','honor','overtime','thr','bonus','adjustment','health','employment','tax_profile','pph21','deduction','refund','benefit'];
  optional text[]:=array['variable','honor','overtime','thr','bonus','adjustment','deduction','refund','benefit'];
  sources jsonb; src jsonb; d jsonb; k text; l jsonb; refs jsonb; info jsonb; rows_out jsonb:='[]';
  anchor_date date; status_key text; complete integer:=0; need boolean; changed boolean; prior_due boolean;
  conflict boolean; waiting boolean; n integer; amount numeric; valid_count integer;
begin
  if jsonb_typeof(v) is distinct from 'object' or (v-array['absent','verified'])<>'{}'
    or jsonb_typeof(v->'verified') is distinct from 'boolean' or jsonb_typeof(v->'absent') is distinct from 'object'
    or ((v->'absent')-optional)<>'{}' or exists(select from jsonb_each(v->'absent') e where
      e.value not in ('"none"'::jsonb,'"na"'::jsonb)) then raise exception 'hris: Periksa pernyataan kelengkapan.'; end if;
  select * into cal from hris.hris_payroll_calendars where cabang_id=branch and period=mon order by revision desc limit 1;
  if not found then raise exception 'hris: Atur jadwal cabang terlebih dahulu.'; end if;
  select coalesce(jsonb_agg(to_jsonb(s) order by s.source_id),'[]') into sources from hris.hris_period_sources(emp,mon) s;
  select (s#>>'{detail,input,date}')::date into anchor_date from jsonb_array_elements(sources) s
    where s->>'kind'='pph21' and s->>'state'='approved' and s->>'branch_id'=branch::text;
  anchor_date:=coalesce(anchor_date,cal.pay_date);
  select items->'next'<>'[]'::jsonb into prior_due from hris.hris_deduction_current
    where pegawai_id=emp and period<mon order by period desc limit 1;
  foreach k in array keys loop
    refs:='[]'; info:='{}'; amount:=0; n:=0; valid_count:=0;
    changed:=false; conflict:=false; waiting:=false;
    need:=not(k=any(optional)) or (k='deduction' and coalesce(prior_due,false));
    for src in select value from jsonb_array_elements(sources) where value->>'kind'=k loop
      if src->>'branch_id'<>branch::text then
        if k<>'refund' then conflict:=true; end if;
        continue;
      end if;
      if src->>'state'<>'approved' then waiting:=true; continue; end if;
      n:=n+1; d:=src->'detail';
      refs:=refs||jsonb_build_object('id',src->'source_id','amount',src->'amount');
      if k in ('base','fixed') then
        if coalesce((d->>'legacy')::boolean,false) then changed:=true; end if;
        if anchor_date not between (d->>'from')::date and coalesce((d->>'to')::date,'infinity') then continue; end if;
        if k='base' and (src->>'amount')::numeric<=0 then changed:=true; end if;
      elsif k in ('health','employment') then
        changed:=hris.hris_bpjs_stale(emp,branch,mon,k,d);
        info:=jsonb_build_object('employee',d->'employee','employer',d->'employer');
      elsif k='tax_profile' then
        changed:=hris.hris_tax_stale(emp,branch,date_trunc('year',mon)::date,k,d)
          or extract(month from mon) not between (d#>>'{input,first}')::int and (d#>>'{input,end}')::int;
        info:=jsonb_build_object('status',d#>'{input,status}','method',d->'method');
      elsif k='pph21' then
        changed:=hris.hris_tax_stale(emp,branch,mon,k,d);
        info:=jsonb_build_object('allowance',d->'allowance','last',d->'last');
      elsif k='adjustment' then changed:=hris.hris_adjustment_stale(emp,branch,d);
      elsif k='deduction' then changed:=hris.hris_deduction_stale(emp,branch,mon,d);
      elsif k='refund' then changed:=hris.hris_refund_stale(mon,d);
      elsif k='benefit' then
        changed:=hris.hris_benefit_stale(mon,d);
        info:=jsonb_build_object('value',d->'value','taxable',d->'taxable');
      elsif k in ('variable','honor','bonus','overtime','thr') then
        for l in select value from jsonb_array_elements(case when k='thr' then jsonb_build_array(d||jsonb_build_object('date',d->'cutoff')) else d end) loop
          if (l->>'baseId' is not null and not exists(select from hris.hris_wage_decisions w
            where id=(l->>'baseId')::uuid and w.status='approved' and (l->>'date')::date between effective_from and coalesce(effective_to,'infinity')))
            or (l->>'fixedId' is not null and not exists(select from hris.hris_fixed_approved
            where id=(l->>'fixedId')::uuid and (l->>'date')::date between effective_from and coalesce(effective_to,'infinity')))
            then changed:=true; end if;
        end loop;
      end if;
      valid_count:=valid_count+1;
      amount:=amount+(src->>'amount')::numeric;
    end loop;
    status_key:=case
      when conflict then 'branch'
      when waiting then 'pending'
      when changed or (n>0 and valid_count=0) then 'stale'
      when valid_count>1 and k<>'thr' then 'duplicate'
      when n>0 then 'approved'
      when need then 'missing'
      else coalesce(v->'absent'->>k,'unknown') end;
    if status_key in ('approved','none','na') then complete:=complete+1; end if;
    rows_out:=rows_out||jsonb_build_object('kind',k,'state',status_key,'sources',refs,'info',info,
      'amount',case when status_key='approved' then amount when status_key='none' then 0 end);
  end loop;
  return jsonb_build_object('input',v,'lines',rows_out,'total',complete,'ready',complete=cardinality(keys) and (v->>'verified')::boolean,
    'calendarId',cal.id,'revision',cal.revision,'cutoff',cal.cutoff,'payDate',cal.pay_date,'anchor',anchor_date,
    'formula','period-v1');
end $$;
revoke all on function hris.hris_period_check(uuid,uuid,date,jsonb) from public,anon,authenticated;

create or replace function hris.hris_period_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select b.id,b.cabang as name,hris.hris_has_permission('wage.draft',b.id) as draft,
      (select jsonb_build_object('id',c.id,'revision',c.revision,'cutoff',c.cutoff,'payDate',c.pay_date,'basis',c.basis)
       from hris.hris_payroll_calendars c where c.cabang_id=b.id and c.period=p_month order by c.revision desc limit 1) as calendar
    from public.cabang b where hris.hris_has_permission('wage.nominal.read',b.id)
  ), employees as (
    select r.*,case when b.calendar is not null then
      hris.hris_period_check(r.id,b.id,p_month,'{"absent":{},"verified":false}') end as checks
    from hris.hris_period_roster(p_month) r join branches b on b.id=r.branch
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and (not exists(select from employees e where e.id=a.pegawai_id and e.branch=a.cabang_id)
          or a.items is distinct from hris.hris_period_check(a.pegawai_id,a.cabang_id,a.period,a.items->'input')),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_period') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_period'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_period_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_period_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_period_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_period_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_action='withdraw' then
    perform hris.hris_require_wage_permission('wage.draft',p_branch);
    if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>470 then raise exception 'hris: Isi alasan penarikan.'; end if;
    update hris.hris_period_plans set status='rejected',rejection='Ditarik pengusul · '||p_reason,
      decided_by=auth.uid(),decided_at=now(),revision=revision+1,updated_at=now()
      where id=p_id and pegawai_id=p_employee and cabang_id=p_branch and period=p_month
        and proposed_by=auth.uid() and status='proposed' and revision=p_revision;
    if not found then raise insufficient_privilege; end if;
    return hris.hris_period_workspace(p_month);
  end if;
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('preview','approve_self','approve_personal','save','discard','submit','return','approve')
    or p_month is null or p_month not between date '2024-01-01' and date '2100-12-01'
    or extract(day from p_month)<>1 then raise exception 'hris: Periksa cabang, pegawai, bulan dan tindakan.'; end if;
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  if p_action in ('preview','save','submit','approve','approve_self','approve_personal') then
    lock table hris.hris_payroll_components in share mode;
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('hris:calendar:'||p_branch::text||p_month::text,0));
  select * into prior from hris.hris_period_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_period_plans where pegawai_id=p_employee
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_period',p_items,p_reason);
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
    update hris.hris_period_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_period_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_period_plans where id=p_id;
    return hris.hris_period_workspace(p_month);
  end if;

  select name into employee_name from hris.hris_period_roster(p_month) where id=p_employee and branch=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if exists(select from hris.hris_period_current where pegawai_id=p_employee and period=p_month and cabang_id<>p_branch)
    then raise exception 'hris: Gunakan satu cabang penggajian per pegawai dan bulan.'; end if;
  select id into active_id from hris.hris_period_current where pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month;
  if deciding then
    p_items:=prior.items->'input'; p_expected:=prior.items; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_action<>'preview' then
    if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
      then raise exception 'hris: Keputusan bulan ini berubah. Muat ulang daftar.'; end if;
    if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
      then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
    if active_id is null then p_reason:=null; end if;
    if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
      then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  end if;
  details:=hris.hris_period_check(p_employee,p_branch,p_month,p_items);
  if p_action='preview' then return details; end if;
  if p_action<>'save' and not (details->>'ready')::boolean then
    raise exception 'hris: Pemeriksaan belum lengkap. Selesaikan seluruh sumber dan konfirmasi TU.'; end if;
  if details is distinct from p_expected then
    raise exception 'hris: Data kelengkapan periode berubah. Hitung ulang sebelum menyimpan atau menyetujui.'; end if;
  amount:=(details->>'total')::numeric;
  if amount not between 0 and 15 then raise exception 'hris: Periksa jumlah kelompok lengkap.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_period_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_period_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_period_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_period_workspace(p_month);
end $$;
revoke all on function hris.hris_period_workspace(date),
  hris.hris_period_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_period_workspace(date),
  hris.hris_period_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;


create or replace function hris.hris_period_schedule(p_branch uuid,p_month date,p_cutoff date,p_pay_date date,p_basis text,p_revision integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ver integer;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  perform hris.hris_require_wage_permission('wage.draft',p_branch);
  if p_branch is null or not exists(select from public.cabang where id=p_branch)
    or p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    or p_cutoff is null or p_pay_date is null or p_cutoff not between p_month and p_pay_date
    or p_pay_date>=p_month+interval '1 month' then raise exception 'hris: Periksa bulan, batas data dan tanggal rencana bayar.'; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500 then raise exception 'hris: Catat dasar jadwal atau alasan revisi.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:calendar:'||p_branch::text||p_month::text,0));
  select coalesce(max(revision),0) into ver from hris.hris_payroll_calendars where cabang_id=p_branch and period=p_month;
  if ver is distinct from p_revision then raise exception 'hris: Jadwal berubah. Muat ulang.'; end if;
  insert into hris.hris_payroll_calendars(cabang_id,period,cutoff,pay_date,basis,revision,created_by)
    values(p_branch,p_month,p_cutoff,p_pay_date,btrim(p_basis),ver+1,auth.uid());
  return hris.hris_period_workspace(p_month);
end $$;
revoke all on function hris.hris_period_schedule(uuid,date,date,date,text,integer) from public,anon,authenticated;
grant execute on function hris.hris_period_schedule(uuid,date,date,date,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
