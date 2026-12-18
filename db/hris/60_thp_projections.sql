-- Sesudah 59. Proyeksi Take Home Pay per pegawai dan bulan.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_period') is null
    then raise exception 'hris: Pasang migrasi 59 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period','wage.personal_thp') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_thp
  on hris.hris_access_grants(permission) where permission='wage.personal_thp' and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalThp',true,'supportsPersonalPeriod',true,'supportsPersonalBenefit',true,'supportsPersonalRefund',true,'supportsPersonalDeduction',true,'supportsPersonalTax',true,'supportsPersonalBpjs',true,'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period','wage.personal_thp') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period','wage.personal_thp') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 17 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period','wage.personal_thp') or coalesce(item->>'action','') not in ('grant','revoke')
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit','wage.personal_period','wage.personal_thp') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_thp_plans (
  id uuid constraint hris_thp_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_thp_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(16,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_thp_plans_previous references hris.hris_thp_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_thp_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_thp_self_evidence check (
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
  constraint hris_thp_plans_total check(jsonb_typeof(items)='object' and total=(items->>'total')::numeric and (status='draft' or total>=0)),
  constraint hris_thp_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_thp_open on hris.hris_thp_plans(period,pegawai_id)
  where status in ('draft','proposed');
create unique index if not exists hris_thp_replaced on hris.hris_thp_plans(previous_id)
  where status='approved';
create index if not exists hris_thp_month on hris.hris_thp_plans(period,cabang_id);
create index if not exists hris_thp_employee on hris.hris_thp_plans(pegawai_id,period);
alter table hris.hris_thp_plans enable row level security;
revoke all on hris.hris_thp_plans from public,anon,authenticated;
create or replace trigger hris_thp_audit after insert or update or delete on hris.hris_thp_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_thp_current as
  select a.* from hris.hris_thp_plans a where a.status='approved' and not exists(
    select from hris.hris_thp_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_thp_current from public,anon,authenticated;





-- Nominal sudah mengikuti versi keputusan, prorata dan rapel hanya sebesar selisih.
-- Bruto tunai tidak sama dengan bruto fiskal. Kelebihan potong dikembalikan sekali.
create or replace function hris.hris_thp_amounts(checks jsonb)
returns jsonb language plpgsql immutable set search_path=pg_catalog,pg_temp as $$
declare
  l jsonb; k text; amount numeric; seen text[]:='{}';
  fixed numeric:=0; extra numeric:=0; delta numeric:=0; allowance numeric:=0;
  staff numeric:=0; school numeric:=0; tax numeric:=0; other numeric:=0;
  refund numeric:=0; noncash numeric:=0; benefit_cost numeric:=0;
  gross numeric; cuts numeric; net numeric;
begin
  if checks->'ready' is distinct from 'true'::jsonb or jsonb_array_length(checks->'lines') is distinct from 15
    then raise exception 'hris: Validasi belum lengkap.'; end if;
  for l in select value from jsonb_array_elements(checks->'lines') loop
    k:=l->>'kind';
    if k is null or k=any(seen) or coalesce(l->>'state','') not in ('approved','na','none')
      or (k in ('base','fixed','health','employment','tax_profile','pph21') and l->>'state'<>'approved')
      then raise exception 'hris: Status komponen belum lengkap atau ganda.'; end if;
    seen:=array_append(seen,k);
    amount:=case when l->>'state'='na' then 0 else (l->>'amount')::numeric end;
    if amount is null or (l->>'state'='none' and amount<>0) then raise exception 'hris: Periksa nominal komponen.'; end if;
    case
      when k in ('base','fixed') then fixed:=fixed+amount;
      when k in ('variable','honor','overtime','thr','bonus') then extra:=extra+amount;
      when k='adjustment' then delta:=amount;
      when k in ('health','employment') then
        if (l#>>'{info,employee}')::numeric+(l#>>'{info,employer}')::numeric is distinct from amount
          then raise exception 'hris: Periksa porsi BPJS.'; end if;
        staff:=staff+(l#>>'{info,employee}')::numeric;
        school:=school+(l#>>'{info,employer}')::numeric;
      when k='tax_profile' then null;
      when k='pph21' then
        tax:=amount; allowance:=(l#>>'{info,allowance}')::numeric;
        if allowance is null then raise exception 'hris: Tunjangan pajak belum diketahui.'; end if;
      when k='deduction' then other:=amount;
      when k='refund' then refund:=amount;
      when k='benefit' then
        benefit_cost:=amount;
        noncash:=case when l->>'state'='approved' then (l#>>'{info,value}')::numeric else 0 end;
      else raise exception 'hris: Jenis komponen tidak dikenali.';
    end case;
  end loop;
  gross:=fixed+extra+allowance+delta;
  cuts:=staff+greatest(tax,0)+other;
  net:=gross-cuts+greatest(-tax,0);
  return jsonb_build_object('fixed',fixed,'extra',extra,'allowance',allowance,'adjustment',delta,
    'gross',gross,'employee',staff,'employer',school,'tax',greatest(tax,0),'taxReturn',greatest(-tax,0),
    'other',other,'cuts',cuts,'total',net,'refund',refund,'cashWithRefund',net+refund,
    'noncash',noncash,'benefitCost',benefit_cost,'ready',net>=0);
end $$;
revoke all on function hris.hris_thp_amounts(jsonb) from public,anon,authenticated;

-- Hasil terblokir tidak diberi THP nol. Salin sumber terpilih tanpa data pribadi dokumen TU.
create or replace function hris.hris_thp_projection(emp uuid,branch uuid,mon date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  v hris.hris_period_current%rowtype; checks jsonb; result jsonb; parts jsonb:='[]';
  src record; d jsonb; l jsonb; lines jsonb; origin date; caption text; amt numeric; anchor_date date;
  issue text; known numeric;
begin
  select * into v from hris.hris_period_current where pegawai_id=emp and cabang_id=branch and period=mon;
  if v.id is null then issue:='Validasi periode belum disetujui.'; end if;
  if exists(select from hris.hris_period_plans where pegawai_id=emp and period=mon and status in ('draft','proposed'))
    then issue:='Selesaikan draf atau usulan validasi periode.'; end if;
  if not exists(select from hris.hris_payroll_calendars where cabang_id=branch and period=mon) then
    return jsonb_build_object('issue',coalesce(issue,'Jadwal belum tersedia.')); end if;
  checks:=hris.hris_period_check(emp,branch,mon,coalesce(v.items->'input','{"verified":false,"absent":{}}'::jsonb));
  if issue is null and (checks is distinct from v.items or checks->'ready' is distinct from 'true'::jsonb)
    then issue:='Jadwal atau komponen berubah. Validasi ulang periode.'; end if;
  if issue is not null then
    select sum((x->>'amount')::numeric) into known from jsonb_array_elements(checks->'lines') x
      where x->>'state'='approved' and x->>'kind' in ('base','fixed','variable','honor','overtime','thr','bonus');
    return jsonb_build_object('issue',issue,'checks',checks,'knownIncome',known);
  end if;
  result:=hris.hris_thp_amounts(checks);
  anchor_date:=(checks->>'anchor')::date;
  for src in select * from hris.hris_period_sources(emp,mon)
      where branch_id=branch and state='approved' order by kind,source_id loop
    d:=src.detail;
    if src.kind in ('base','fixed') and anchor_date not between (d->>'from')::date and coalesce((d->>'to')::date,'infinity')
      then continue; end if;
    lines:=case
      when src.kind='base' then jsonb_build_array(jsonb_build_object('name','Gaji pokok','code','@SSU','amount',src.amount))
      when src.kind='fixed' then d->'items'
      when src.kind='thr' then jsonb_build_array(jsonb_build_object('name',d#>>'{component,name}','code',d#>>'{input,code}',
         'revision',d#>'{input,revision}','date',d->'payDate','amount',src.amount))
      when src.kind in ('health','employment','deduction','refund','benefit') then d->'lines'
      when src.kind in ('tax_profile','pph21') then '[]'::jsonb
      else d end;
    for l in select value from jsonb_array_elements(lines) loop
      origin:=(l->>'origin')::date;
      caption:=coalesce(l->>'name',l#>>'{source,name}',l->>'code');
      amt:=case when src.kind='benefit' then (l->>'cost')::numeric else (l->>'amount')::numeric end;
      parts:=parts||jsonb_strip_nulls(jsonb_build_object('kind',src.kind,'id',src.source_id,'name',caption,
        'code',coalesce(l->>'code',l#>>'{source,code}'),'revision',l->'revision','side',l->'side',
        'date',l->'date','mode',l->'mode','origin',origin,'amount',amt));
    end loop;
  end loop;
  return result||jsonb_build_object('validationId',v.id,'checks',checks,'parts',parts,'formula','thp-v1');
end $$;
revoke all on function hris.hris_thp_projection(uuid,uuid,date) from public,anon,authenticated;

create or replace function hris.hris_thp_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select b.id,b.cabang as name,hris.hris_has_permission('wage.draft',b.id) as draft
    from public.cabang b where hris.hris_has_permission('wage.nominal.read',b.id)
  ), employees as materialized (
    select r.*,hris.hris_thp_projection(r.id,r.branch,p_month) as projection,
      case when prev.id is not null and prev.items-'input'=hris.hris_thp_projection(r.id,r.branch,prev.period)
        then prev.total end as previous
    from hris.hris_period_roster(p_month) r join branches b on b.id=r.branch
      left join hris.hris_thp_current prev on prev.pegawai_id=r.id and prev.cabang_id=r.branch
        and prev.period=(p_month-interval '1 month')::date
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and (a.items-'input') is distinct from (select e.projection from employees e where e.id=a.pegawai_id and e.branch=a.cabang_id),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_thp') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_thp'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_thp_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_thp_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_thp_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_thp_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_action='withdraw' then
    perform hris.hris_require_wage_permission('wage.draft',p_branch);
    if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>470 then raise exception 'hris: Isi alasan penarikan.'; end if;
    update hris.hris_thp_plans set status='rejected',rejection='Ditarik pengusul · '||p_reason,
      decided_by=auth.uid(),decided_at=now(),revision=revision+1,updated_at=now()
      where id=p_id and pegawai_id=p_employee and cabang_id=p_branch and period=p_month
        and proposed_by=auth.uid() and status='proposed' and revision=p_revision;
    if not found then raise insufficient_privilege; end if;
    return hris.hris_thp_workspace(p_month);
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
  select * into prior from hris.hris_thp_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_thp_plans where pegawai_id=p_employee
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_thp',p_items,p_reason);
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
    update hris.hris_thp_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_thp_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_thp_plans where id=p_id;
    return hris.hris_thp_workspace(p_month);
  end if;

  select name into employee_name from hris.hris_period_roster(p_month) where id=p_employee and branch=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if exists(select from hris.hris_thp_current where pegawai_id=p_employee and period=p_month and cabang_id<>p_branch)
    then raise exception 'hris: Gunakan satu cabang penggajian per pegawai dan bulan.'; end if;
  select id into active_id from hris.hris_thp_current where pegawai_id=p_employee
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
  if p_items is distinct from '{"verified":true}'::jsonb then
    raise exception 'hris: Konfirmasi pemeriksaan THP tanpa mengubah nominal sumber.'; end if;
  details:=hris.hris_thp_projection(p_employee,p_branch,p_month);
  if details?'issue' then raise exception 'hris: %',details->>'issue'; end if;
  details:=details||jsonb_build_object('input',p_items);
  if p_action='preview' then return details; end if;
  if p_action<>'save' and not (details->>'ready')::boolean then
    raise exception 'hris: THP negatif. Periksa komponen dan revisi sumber sebelum pengajuan.'; end if;
  if details is distinct from p_expected then
    raise exception 'hris: Proyeksi THP berubah. Hitung ulang sebelum menyimpan atau menyetujui.'; end if;
  amount:=(details->>'total')::numeric;
  if amount is null or abs(amount)>=1e14 then raise exception 'hris: Periksa nilai THP.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_thp_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_thp_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_thp_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_thp_workspace(p_month);
end $$;
revoke all on function hris.hris_thp_workspace(date),
  hris.hris_thp_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_thp_workspace(date),
  hris.hris_thp_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;


notify pgrst,'reload schema';
commit;
