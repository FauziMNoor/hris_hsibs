-- Sesudah 57. Fasilitas dan manfaat nonkas per pegawai dan bulan rencana.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_refund') is null
    then raise exception 'hris: Pasang migrasi 57 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_benefit
  on hris.hris_access_grants(permission) where permission='wage.personal_benefit' and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalBenefit',true,'supportsPersonalRefund',true,'supportsPersonalDeduction',true,'supportsPersonalTax',true,'supportsPersonalBpjs',true,'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 15 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit') or coalesce(item->>'action','') not in ('grant','revoke')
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction','wage.personal_refund','wage.personal_benefit') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_benefit_plans (
  id uuid constraint hris_benefit_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_benefit_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_benefit_plans_previous references hris.hris_benefit_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_benefit_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_benefit_self_evidence check (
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
  constraint hris_benefit_plans_total check(jsonb_typeof(items)='object' and total=(items->>'total')::numeric and total>=0),
  constraint hris_benefit_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_benefit_open on hris.hris_benefit_plans(period,pegawai_id)
  where status in ('draft','proposed');
create unique index if not exists hris_benefit_replaced on hris.hris_benefit_plans(previous_id)
  where status='approved';
create index if not exists hris_benefit_month on hris.hris_benefit_plans(period,cabang_id);
create index if not exists hris_benefit_employee on hris.hris_benefit_plans(pegawai_id,period);
alter table hris.hris_benefit_plans enable row level security;
revoke all on hris.hris_benefit_plans from public,anon,authenticated;
create or replace trigger hris_benefit_audit after insert or update or delete on hris.hris_benefit_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_benefit_current as
  select a.* from hris.hris_benefit_plans a where a.status='approved' and not exists(
    select from hris.hris_benefit_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_benefit_current from public,anon,authenticated;



-- Versi master yang berlaku pada bulan rencana. Periksa tanggal awal hak.
create or replace function hris.hris_benefit_catalog(mon date)
returns setof hris.hris_payroll_components language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select c.* from (select distinct on(code) * from hris.hris_payroll_components
    where coalesce(nullif(definition->>'effective','')::date,mon)<mon+interval '1 month'
    order by code,revision desc) c where not archived and definition->>'kind'='benefit'
    and definition->>'frequency' in ('once','monthly') and definition->>'method' in ('amount','activity','day','rule')
$$;
revoke all on function hris.hris_benefit_catalog(date) from public,anon,authenticated;

create or replace function hris.hris_benefit_calculate(mon date,v jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  x jsonb; c hris.hris_payroll_components%rowtype; result jsonb:='[]';
  refs text[]:='{}'; codes text[]:='{}'; ref text; dt date; finish date; k text; mode_key text;
  units numeric; capacity numeric; cost numeric; share numeric; val numeric; taxable numeric;
  expenses numeric:=0; valued numeric:=0; included numeric:=0;
begin
  if jsonb_typeof(v) is distinct from 'object' or (v-array['lines','verified','none'])<>'{}'
    or jsonb_typeof(v->'lines') is distinct from 'array' or v->'verified' is distinct from 'true'::jsonb
    then raise exception 'hris: Periksa dan konfirmasi manfaat serta dasar pajak.'; end if;
  if v->'none' is distinct from to_jsonb(jsonb_array_length(v->'lines')=0) then
    raise exception 'hris: Tambahkan fasilitas atau konfirmasi nihil.'; end if;
  for x in select value from jsonb_array_elements(v->'lines') loop
    if jsonb_typeof(x) is distinct from 'object' or
      (x-array['code','start','end','ref','mode','proof','description','cost','value','units','capacity','unit','taxable','taxProof'])<>'{}'
      or exists(select from jsonb_each(x) e where jsonb_typeof(e.value)<>'string' or length(x->>e.key)>250)
      then raise exception 'hris: Periksa kolom manfaat (maksimal 250 karakter).'; end if;
    ref:=upper(regexp_replace(coalesce(x->>'ref',''),'[[:space:]]+','','g'));
    if ref !~ '^[A-Z0-9][A-Z0-9./_-]{0,79}$' or ref=any(refs)
      then raise exception 'hris: Gunakan ID fasilitas atau pemberian unik, maksimal 80 karakter.'; end if;
    refs:=array_append(refs,ref);
    foreach k in array array['description','proof','taxProof'] loop
      if coalesce(x->>k,'') !~ '[^[:space:]]' then raise exception 'hris: Lengkapi uraian, bukti hak dan dasar perlakuan pajak.'; end if;
    end loop;
    foreach k in array array['start','end'] loop
      if coalesce(x->>k,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'hris: Periksa tanggal manfaat.'; end if;
    end loop;
    dt:=(x->>'start')::date; finish:=(x->>'end')::date;
    if dt<mon or finish<dt or finish>=mon+interval '1 month' then raise exception 'hris: Periksa rentang manfaat dalam bulan rencana.'; end if;
    select * into c from hris.hris_benefit_catalog(mon) where code=x->>'code';
    if c.id is null or dt<nullif(c.definition->>'effective','')::date then
      raise exception 'hris: Periksa master fasilitas nonkas dan tanggal berlaku.'; end if;
    if c.code=any(codes) and c.definition->>'stack'<>'yes' then
      raise exception 'hris: Master belum mengizinkan rangkap komponen ini.'; end if;
    codes:=array_append(codes,c.code);
    mode_key:=coalesce(x->>'mode','');
    if mode_key not in ('goods','individual','shared') then raise exception 'hris: Tentukan bentuk manfaat.'; end if;
    foreach k in array array['cost','taxable'] loop
      if coalesce(x->>k,'') !~ '^(0|[1-9][0-9]{0,11})$' then raise exception 'hris: Isi biaya dan bagian kena pajak dalam rupiah utuh.'; end if;
    end loop;
    cost:=(x->>'cost')::numeric; taxable:=(x->>'taxable')::numeric;
    units:=1; capacity:=1;
    if mode_key='shared' then
      if coalesce(x->>'units','') !~ '^[1-9][0-9]{0,8}$' or coalesce(x->>'capacity','') !~ '^[1-9][0-9]{0,8}$'
        or coalesce(x->>'unit','') !~ '[^[:space:]]' then raise exception 'hris: Isi satuan dan pemakaian positif berdasarkan bukti.'; end if;
      units:=(x->>'units')::numeric; capacity:=(x->>'capacity')::numeric;
      if units>capacity then raise exception 'hris: Pemakaian melampaui total.'; end if;
    elsif x ?| array['units','capacity','unit'] then raise exception 'hris: Periksa rincian fasilitas bersama.'; end if;
    share:=div(cost*units,capacity);
    if mode_key='goods' then
      if coalesce(x->>'value','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'hris: Isi nilai natura sesuai bukti.'; end if;
      val:=(x->>'value')::numeric;
    else
      if x?'value' or share<=0 then raise exception 'hris: Nilai kenikmatan mengikuti alokasi biaya positif.'; end if;
      val:=share;
    end if;
    if taxable>val or (c.definition->>'tax' in ('no','na') and taxable<>0)
      or (c.definition->>'tax'='yes' and taxable=0) then
      raise exception 'hris: Bagian kena pajak harus sesuai nilai manfaat dan status pajak master.'; end if;
    expenses:=expenses+share; valued:=valued+val; included:=included+taxable;
    result:=result||jsonb_build_object('ref',ref,'code',c.code,'name',c.definition->>'name',
      'revision',c.revision,'masterId',c.id,'cost',share,'value',val,'taxable',taxable,
      'units',units,'pool',jsonb_build_object('mode',mode_key,'capacity',capacity,'cost',cost,
        'unit',lower(btrim(x->>'unit')),'code',c.code),
      'source',c.definition->>'source','eligibility',c.definition->>'eligibility','tax',c.definition->>'tax');
  end loop;
  if greatest(expenses,valued)>=1e12 then raise exception 'hris: Periksa total manfaat.'; end if;
  return jsonb_build_object('input',v,'lines',result,'value',valued,'taxable',included,
    'total',expenses,'formula','benefit-v1');
exception when datetime_field_overflow or invalid_datetime_format then raise exception 'hris: Periksa tanggal manfaat.';
end $$;
revoke all on function hris.hris_benefit_calculate(date,jsonb) from public,anon,authenticated;

create or replace function hris.hris_benefit_stale(mon date,details jsonb)
returns boolean language plpgsql stable strict security definer set search_path=pg_catalog,pg_temp as $$
begin
  return details is distinct from hris.hris_benefit_calculate(mon,details->'input');
exception when raise_exception then return true;
end $$;
revoke all on function hris.hris_benefit_stale(date,jsonb) from public,anon,authenticated;

create or replace function hris.hris_benefit_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous,
      hris.hris_benefit_stale(a.period,a.items) as "previousStale"
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_benefit_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',definition->>'name',
      'revision',revision,'tax',definition->>'tax','frequency',definition->>'frequency','source',definition->>'source',
      'eligibility',definition->>'eligibility','effective',definition->>'effective') order by code)
      from hris.hris_benefit_catalog(p_month) where exists(select from branches where draft)),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and hris.hris_benefit_stale(a.period,a.items),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_benefit') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_benefit'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_benefit_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_benefit_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_benefit_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_benefit_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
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
  select * into prior from hris.hris_benefit_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_benefit_plans where pegawai_id=p_employee
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_benefit',p_items,p_reason);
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
    update hris.hris_benefit_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_benefit_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_benefit_plans where id=p_id;
    return hris.hris_benefit_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if exists(select from hris.hris_benefit_current where pegawai_id=p_employee and period=p_month and cabang_id<>p_branch)
    then raise exception 'hris: Gunakan satu cabang penggajian per pegawai dan bulan.'; end if;
  select id into active_id from hris.hris_benefit_current where pegawai_id=p_employee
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
  details:=hris.hris_benefit_calculate(p_month,p_items);
  -- Cegah dua pengajuan serentak memakai sisa pemakaian yang sama.
  -- Untuk koreksi, cadangkan porsi terbesar dari keputusan dan usulan pegawai lain.
  perform pg_advisory_xact_lock(hashtextextended('hris:benefit:'||p_month::text,0));
  if exists(
    with other as (
      select a.pegawai_id,l->>'ref' as ref,l->'pool' as pool,max((l->>'units')::numeric) as used
      from hris.hris_benefit_plans a cross join lateral jsonb_array_elements(a.items->'lines') l
      where a.period=p_month and a.pegawai_id<>p_employee
        and (a.status='proposed' or exists(select from hris.hris_benefit_current cur where cur.id=a.id))
      group by 1,2,3
    )
    select from jsonb_array_elements(details->'lines') n join other o on o.ref=n->>'ref'
    group by n
    having bool_or(o.pool<>n->'pool') or sum(o.used)+(n->>'units')::numeric>(n->'pool'->>'capacity')::numeric
  ) then raise exception 'hris: ID sudah dipakai atau dasar dan total pemakaian bersama tidak sesuai.'; end if;
  if p_action='preview' then return details; end if;
  if details is distinct from p_expected then
    raise exception 'hris: Data manfaat nonkas berubah. Hitung ulang sebelum menyimpan atau menyetujui.'; end if;
  amount:=(details->>'total')::numeric;
  if abs(amount)>=1e12 then raise exception 'hris: Periksa total manfaat nonkas.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_benefit_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_benefit_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_benefit_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_benefit_workspace(p_month);
end $$;
revoke all on function hris.hris_benefit_workspace(date),
  hris.hris_benefit_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_benefit_workspace(date),
  hris.hris_benefit_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;

-- Perluas sumber PPh 21 migrasi 55. Perhitungan lama tanpa manfaat tetap identik.
create or replace function hris.hris_tax_income(emp uuid,branch uuid,mon date,dt date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  s jsonb; part jsonb; line jsonb; bp record; adj record; f record;
  flag text; flags text[]; included boolean; amount numeric;
  gross numeric:=0; pension numeric:=0; lines jsonb:='[]'; ids jsonb:='[]';
begin
  -- Jangan membuka data cabang lain atau menerbitkan dua hasil parsial.
  if exists(select from (
    select pegawai_id,cabang_id,period from hris.hris_variable_current
    union all select pegawai_id,cabang_id,period from hris.hris_benefit_current where items->'lines'<>'[]'::jsonb
    union all select pegawai_id,cabang_id,period from hris.hris_honor_current
    union all select pegawai_id,cabang_id,period from hris.hris_overtime_current
    union all select pegawai_id,cabang_id,period from hris.hris_bonus_current
    union all select pegawai_id,cabang_id,period from hris.hris_bpjs_current
    union all select pegawai_id,cabang_id,period from hris.hris_adjustment_current
    union all select pegawai_id,cabang_id,date_trunc('month',(details->>'payDate')::date)::date from hris.hris_thr_current
  ) x where x.pegawai_id=emp and x.period=mon and x.cabang_id<>branch) then
    raise exception 'hris: Ada keputusan lintas cabang. Rekonsiliasi cakupan terlebih dahulu.'; end if;
  if not exists(select from hris.hris_wage_decisions where pegawai_id=emp and cabang_id=branch
    and component='base_salary' and status='approved' and official_salary>0
    and dt between effective_from and coalesce(effective_to,'infinity')) then
    raise exception 'hris: Periksa keputusan gaji pokok pada tanggal acuan.'; end if;
  select * into f from hris.hris_fixed_approved where pegawai_id=emp and cabang_id=branch
    and dt between effective_from and coalesce(effective_to,'infinity');
  if f.items is null then raise exception 'hris: Tetapkan tunjangan tetap termasuk jika nihil.'; end if;
  ids:=ids||to_jsonb(f.id);
  for s in select value from jsonb_array_elements(hris.hris_adjustment_sources(emp,branch,mon)) loop
    for part in select value from jsonb_array_elements(s->'parts') loop
      continue when dt not between (part->>'from')::date and (part->>'to')::date;
      if s->>'code'='T_PAJAK' then raise exception 'hris: T_PAJAK sudah masuk penghasilan lain. Cegah hitung ganda.'; end if;
      if s->>'code'='@SSU' then flag:='yes';
      else
        select definition->>'tax' into flag from hris.hris_payroll_components where code=s->>'code'
          and revision=(part->>'revision')::int;
      end if;
      if coalesce(flag,'') not in ('yes','no') then
        raise exception 'hris: Periksa Objek PPh 21 pada versi asal %.',s->>'code'; end if;
      amount:=(part->>'amount')::numeric;
      if flag='yes' then gross:=gross+amount; end if;
      lines:=lines||jsonb_build_object('code',s->>'code','name',s->>'name','part',part,'amount',amount,'taxable',flag='yes');
    end loop;
  end loop;
  for adj in select * from hris.hris_adjustment_current where pegawai_id=emp and cabang_id=branch and period=mon loop
    if hris.hris_adjustment_stale(emp,branch,adj.items) then raise exception 'hris: Periksa keputusan penyesuaian yang berubah.'; end if;
    ids:=ids||to_jsonb(adj.id);
    for line in select value from jsonb_array_elements(adj.items) loop
      s:=line->'source';
      if (line->>'origin')::date=mon and not exists(
        select from jsonb_array_elements(s->'parts') z where z->>'id'=line->>'baseId'
          and dt between (z->>'from')::date and (z->>'to')::date
      ) then raise exception 'hris: Tanggal acuan harus sesuai pembanding penyesuaian %.',s->>'code'; end if;
      if s->>'code'='@SSU' then included:=true;
      else
        select array_agg(distinct coalesce(c.definition->>'tax','review')) into flags
          from jsonb_array_elements(s->'parts') z left join hris.hris_payroll_components c
          on c.code=s->>'code' and c.revision=(z->>'revision')::integer;
        if cardinality(flags)<>1 or flags[1] not in ('yes','no') then
          raise exception 'hris: Periksa perlakuan pajak penyesuaian %.',s->>'code'; end if;
        included:=flags[1]='yes';
      end if;
      amount:=(line->>'amount')::numeric;
      if included then gross:=gross+amount; end if;
      lines:=lines||jsonb_build_object('code',s->>'code','name','Selisih '||(s->>'name'),
        'origin',line->>'origin','amount',amount,'taxable',included);
    end loop;
  end loop;
  foreach flag in array array['health','employment'] loop
    select * into bp from hris.hris_bpjs_current where pegawai_id=emp and cabang_id=branch and period=mon and scheme=flag;
    if not found or hris.hris_bpjs_stale(emp,branch,mon,flag,bp.items) then
      raise exception 'hris: Kedua keputusan BPJS harus lengkap dan mutakhir, termasuk jika tidak ikut.'; end if;
    ids:=ids||to_jsonb(bp.id);
    for line in select value from jsonb_array_elements(bp.items->'lines') loop
      included:=line->>'code' in ('JKN_HSIBS','JKK_HSIBS','JKM_HSIBS');
      amount:=(line->>'amount')::numeric;
      if included then gross:=gross+amount;
      elsif line->>'code' in ('JP_PEG','JHT_PEG') then pension:=pension+amount;
      else continue; end if;
      lines:=lines||jsonb_build_object('code',line->>'code','name',line->>'name','amount',amount,'taxable',included,'pension',not included);
    end loop;
  end loop;
  -- Hanya bagian objek PPh 21 yang menambah bruto. Nol tidak menambah kas.
  for adj in select * from hris.hris_benefit_current where pegawai_id=emp and cabang_id=branch
    and period=mon and items->'lines'<>'[]'::jsonb loop
    if hris.hris_benefit_stale(mon,adj.items) then raise exception 'hris: Periksa keputusan fasilitas nonkas yang berubah.'; end if;
    ids:=ids||to_jsonb(adj.id);
    for line in select value from jsonb_array_elements(adj.items->'lines') loop
      amount:=(line->>'taxable')::numeric;
      gross:=gross+amount;
      lines:=lines||jsonb_build_object('code',line->>'code','name','Nonkas · '||(line->>'name'),
        'amount',amount,'taxable',amount>0,'benefitValue',line->'value');
    end loop;
  end loop;
  if gross<0 then raise exception 'hris: Bruto negatif. Periksa penyesuaian.'; end if;
  return jsonb_build_object('lines',lines,'ids',ids,'gross',gross,'pension',pension);
end $$;
revoke all on function hris.hris_tax_income(uuid,uuid,date,date) from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
