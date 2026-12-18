-- Sesudah 55. Potongan lain, saldo angsuran dan penerusan kuasa per bulan.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_tax') is null
    then raise exception 'hris: Pasang migrasi 55 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_deduction
  on hris.hris_access_grants(permission) where permission='wage.personal_deduction' and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalDeduction',true,'supportsPersonalTax',true,'supportsPersonalBpjs',true,'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 13 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction') or coalesce(item->>'action','') not in ('grant','revoke')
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21','wage.personal_deduction') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_deduction_plans (
  id uuid constraint hris_deduction_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_deduction_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_deduction_plans_previous references hris.hris_deduction_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_deduction_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_deduction_self_evidence check (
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
  constraint hris_deduction_plans_total check(jsonb_typeof(items)='object' and total=(items->>'total')::numeric and total>=0),
  constraint hris_deduction_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_deduction_open on hris.hris_deduction_plans(period,pegawai_id)
  where status in ('draft','proposed');
create unique index if not exists hris_deduction_replaced on hris.hris_deduction_plans(previous_id)
  where status='approved';
create index if not exists hris_deduction_month on hris.hris_deduction_plans(period,cabang_id);
create index if not exists hris_deduction_employee on hris.hris_deduction_plans(pegawai_id,period);
alter table hris.hris_deduction_plans enable row level security;
revoke all on hris.hris_deduction_plans from public,anon,authenticated;
create or replace trigger hris_deduction_audit after insert or update or delete on hris.hris_deduction_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_deduction_current as
  select a.* from hris.hris_deduction_plans a where a.status='approved' and not exists(
    select from hris.hris_deduction_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_deduction_current from public,anon,authenticated;



-- Master kategori potongan. Periode sekali bayar tidak boleh diteruskan.
create or replace function hris.hris_deduction_catalog(mon date)
returns setof hris.hris_payroll_components language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select c.* from (select distinct on(code) * from hris.hris_payroll_components
    where coalesce(nullif(definition->>'effective','')::date,mon)<mon+interval '1 month'
    order by code,revision desc) c where not archived and definition->>'kind'='deduction'
    and definition->>'frequency' in ('once','monthly') and definition->>'method' in ('amount','rule')
$$;
revoke all on function hris.hris_deduction_catalog(date) from public,anon,authenticated;

-- Satu pembayaran bulanan. Saldo bersifat proyeksi dan hanya bergulir dari
-- keputusan aktif. Perubahan lama memutus kaitan sampai bulan berikutnya direvisi.
create or replace function hris.hris_deduction_calculate(emp uuid,branch uuid,mon date,v jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  prev hris.hris_deduction_current%rowtype; c hris.hris_payroll_components%rowtype;
  carry jsonb:='[]'; result jsonb:='[]'; pending jsonb:='[]'; source jsonb:='{}';
  x jsonb; old_line jsonb; terms jsonb; key_name text; ref text; typ text; op text;
  dt date; stop_at date; owed boolean; external_party boolean; remaining numeric; opening numeric;
  rate numeric; due numeric; last_amount numeric; future_count int; final_month date;
  limited numeric:=0; third numeric:=0; wage numeric; available numeric; wage_max numeric;
  base_row record; fixed_row record; variable_row record; ref_list text[]:='{}';
begin
  if jsonb_typeof(v) is distinct from 'object' or (v-array['date','wage','available','lines','verified','none'])<>'{}'
    or (v?'wage' and jsonb_typeof(v->'wage')<>'string') or (v?'available' and jsonb_typeof(v->'available')<>'string')
    or jsonb_typeof(v->'lines') is distinct from 'array' or v->'verified' is distinct from 'true'::jsonb
    then raise exception 'hris: Periksa rincian dan konfirmasi dasar potongan.'; end if;
  if v->'none' is distinct from to_jsonb(jsonb_array_length(v->'lines')=0) then
    raise exception 'hris: Tambahkan potongan atau konfirmasi nihil.'; end if;
  if coalesce(v->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'hris: Periksa tanggal potong.'; end if;
  dt:=(v->>'date')::date;
  if dt<mon or dt>=mon+interval '1 month' then raise exception 'hris: Tanggal potong di luar bulan rencana.'; end if;
  select * into prev from hris.hris_deduction_current where pegawai_id=emp and period<mon order by period desc limit 1;
  if prev.id is not null and prev.items->'next'<>'[]'::jsonb then
    if prev.cabang_id<>branch or prev.period<>mon-interval '1 month' then
      raise exception 'hris: Ada potongan lanjutan. Selesaikan bulan sebelumnya di cabang asal.'; end if;
    carry:=prev.items->'next';
  end if;
  for x in select value from jsonb_array_elements(v->'lines') loop
    if jsonb_typeof(x) is distinct from 'object' or
      (x-array['code','ref','type','rate','balance','end','recipient','proof','authority','action','note','start'])<>'{}'
      or exists(select from jsonb_each(x) e where jsonb_typeof(e.value)<>'string' or length(x->>e.key)>250)
      then raise exception 'hris: Periksa kolom potongan (maksimal 250 karakter).'; end if;
    ref:=upper(regexp_replace(coalesce(x->>'ref',''),'[[:space:]]+','','g'));
    if ref !~ '^[A-Z0-9][A-Z0-9./_-]{0,79}$' or ref=any(ref_list)
      then raise exception 'hris: Gunakan referensi unik per kewajiban, maksimal 80 karakter.'; end if;
    ref_list:=array_append(ref_list,ref);
    typ:=coalesce(x->>'type',''); op:=coalesce(x->>'action','');
    owed:=typ in ('kasbon','installment','coopLoan');
    external_party:=typ in ('coopLoan','coop','deposit');
    if typ not in ('kasbon','installment','coopLoan','coop','deposit','advance','fine','damage','rent','overpaid')
      or op not in ('run','pause','stop') then raise exception 'hris: Periksa jenis dan tindakan.'; end if;
    select value into old_line from jsonb_array_elements(carry) where value->>'ref'=ref;
    terms:=(x-array['action','note'])||jsonb_build_object('ref',ref);
    if old_line is not null then
      if terms is distinct from old_line-array['action','note'] then
        raise exception 'hris: Saldo atau ketentuan lanjutan berubah. Muat ulang dari keputusan sebelumnya.'; end if;
    else
      if op<>'run' or x->>'start' is distinct from mon::text then raise exception 'hris: Periksa bulan awal dan status potongan baru.'; end if;
      if exists(select from hris.hris_deduction_current a cross join lateral jsonb_array_elements(a.items->'lines') l
        where a.pegawai_id=emp and a.period<mon and l->>'ref'=ref)
        then raise exception 'hris: Referensi sudah dipakai. Gunakan referensi perjanjian baru.'; end if;
    end if;
    if op<>'run' and coalesce(x->>'note','') !~ '[^[:space:]]' then
      raise exception 'hris: Catat alasan dan bukti penundaan, penghentian atau pencabutan kuasa.'; end if;
    if coalesce(x->>'recipient','') !~ '[^[:space:]]' or coalesce(x->>'proof','') !~ '[^[:space:]]' then
      raise exception 'hris: Isi penerima dan rujukan dokumen yang sesuai.'; end if;
    if external_party and coalesce(x->>'authority','') !~ '[^[:space:]]' then
      raise exception 'hris: Surat kuasa aktif wajib untuk pihak ketiga.'; end if;
    if coalesce(x->>'rate','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'hris: Periksa nominal potongan.'; end if;
    rate:=(x->>'rate')::numeric;
    opening:=null; remaining:=null; final_month:=null; future_count:=null; last_amount:=null; stop_at:=null;
    if owed then
      if coalesce(x->>'balance','') !~ '^[1-9][0-9]{0,11}$' then raise exception 'hris: Isi saldo awal positif.'; end if;
      opening:=(x->>'balance')::numeric;
    elsif typ in ('coop','deposit') then
      if coalesce(x->>'end','') !~ '^[0-9]{4}-[0-9]{2}-01$' then raise exception 'hris: Tentukan bulan akhir kuasa.'; end if;
      stop_at:=(x->>'end')::date;
      if stop_at not between mon and date '2100-12-01' then raise exception 'hris: Periksa masa kuasa.'; end if;
    end if;
    select * into c from hris.hris_deduction_catalog(mon) where code=x->>'code';
    if op='run' and (c.id is null or dt<nullif(c.definition->>'effective','')::date
      or (c.definition->>'frequency'='once' and (opening>rate or stop_at>mon))
      or (c.code='UANG_MUKA' and typ<>'advance') or (c.code='LEBIH_BAYAR' and typ<>'overpaid')
      or (c.code='KASBON' and typ<>'kasbon') or (c.code='ANGSURAN' and typ<>'installment')
      or (c.code='KOPERASI' and typ not in ('coop','coopLoan')) or (c.code='TITIPAN' and typ<>'deposit'))
      then raise exception 'hris: Periksa kategori, jenis, frekuensi dan masa berlaku master potongan.'; end if;
    due:=case when op='run' then least(rate,opening) else 0 end;
    if external_party then third:=third+due; else limited:=limited+due; end if;
    if owed then
      remaining:=opening-due;
      if op<>'stop' then
        if ceil(remaining/rate)>((2100-extract(year from mon))*12+12-extract(month from mon)) then
          raise exception 'hris: Jadwal angsuran melewati 2100.'; end if;
        future_count:=ceil(remaining/rate)::int;
        final_month:=(mon+make_interval(months=>future_count))::date;
        last_amount:=case when remaining=0 then due else remaining-rate*(future_count-1) end;
      end if;
    end if;
    if op<>'stop' and (remaining>0 or stop_at>mon) then
      pending:=pending|| (terms||jsonb_build_object('action','run','note','')||
        case when owed then jsonb_build_object('balance',remaining::text) else '{}'::jsonb end);
    end if;
    result:=result|| (terms||jsonb_build_object('action',op,'note',x->>'note','name',coalesce(c.definition->>'name',x->>'code'),
      'revision',c.revision,'third',external_party,'amount',due,'remaining',remaining,
      'finalMonth',coalesce(final_month,stop_at),'lastAmount',last_amount,'futureCount',future_count));
  end loop;
  if exists(select from jsonb_array_elements(carry) z where not (z->>'ref'=any(ref_list))) then
    raise exception 'hris: Potongan lanjutan tidak boleh dihapus. Tunda atau hentikan dengan bukti.'; end if;
  if limited+third>0 then
    foreach key_name in array array['wage','available'] loop
      if coalesce(v->>key_name,'') !~ '^[1-9][0-9]{0,11}$' then raise exception 'hris: Isi upah pembayaran dan dana tersedia sesuai bukti.'; end if;
    end loop;
    wage:=(v->>'wage')::numeric; available:=(v->>'available')::numeric;
    select id,official_salary as amount into base_row from hris.hris_wage_decisions where pegawai_id=emp
      and cabang_id=branch and status='approved' and component='base_salary' and dt between effective_from and coalesce(effective_to,'infinity');
    select id,total into fixed_row from hris.hris_fixed_approved where pegawai_id=emp and cabang_id=branch
      and dt between effective_from and coalesce(effective_to,'infinity');
    select id,total into variable_row from hris.hris_variable_current where pegawai_id=emp and cabang_id=branch and period=mon;
    if base_row.amount is null or fixed_row.total is null then raise exception 'hris: Periksa keputusan pokok dan tunjangan tetap di tanggal potong.'; end if;
    wage_max:=base_row.amount+fixed_row.total+coalesce(variable_row.total,0);
    if wage>wage_max then raise exception 'hris: Upah pembayaran melampaui komponen upah yang disetujui di cabang ini.'; end if;
    if limited*2>wage then raise exception 'hris: Gabungan potongan Pasal 63 melebihi 50 persen upah pembayaran.'; end if;
    if limited+third>available then raise exception 'hris: Jumlah potongan melampaui dana tersedia.'; end if;
    source:=jsonb_build_object('base',base_row,'fixed',fixed_row,'variable',variable_row,'max',wage_max);
  end if;
  return jsonb_build_object('input',v,'lines',result,'next',pending,'source',source,
    'parent',case when carry<>'[]'::jsonb then prev.id end,'limited',limited,'third',third,
    'limit',wage/2,'availableAfter',available-limited-third,'total',limited+third,'formula','deduction-v1');
end $$;
revoke all on function hris.hris_deduction_calculate(uuid,uuid,date,jsonb) from public,anon,authenticated;

-- Periksa rantai keputusan tanpa rekursi. Satu revisi lama dapat mengubah saldo berikutnya.
create or replace function hris.hris_deduction_stale(emp uuid,branch uuid,mon date,details jsonb)
returns boolean language plpgsql stable strict security definer set search_path=pg_catalog,pg_temp as $$
declare parent_id uuid;
begin
  loop
    if details is distinct from hris.hris_deduction_calculate(emp,branch,mon,details->'input') then return true; end if;
    parent_id:=(details->>'parent')::uuid;
    if parent_id is null then return false; end if;
    mon:=(mon-interval '1 month')::date;
    select items into details from hris.hris_deduction_current where id=parent_id and period=mon
      and pegawai_id=emp and cabang_id=branch;
    if not found then return true; end if;
  end loop;
exception when raise_exception then return true;
end $$;
revoke all on function hris.hris_deduction_stale(uuid,uuid,date,jsonb) from public,anon,authenticated;

create or replace function hris.hris_deduction_workspace(p_month date)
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
      case when b.draft then a.items->'next' end as carry,
      hris.hris_deduction_stale(a.pegawai_id,a.cabang_id,a.period,a.items) as "previousStale"
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_deduction_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'name',definition->>'name',
      'revision',revision,'frequency',definition->>'frequency') order by code)
      from hris.hris_deduction_catalog(p_month) where exists(select from branches where draft)),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and hris.hris_deduction_stale(a.pegawai_id,a.cabang_id,a.period,a.items),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_deduction') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_deduction'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_deduction_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_deduction_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_deduction_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_deduction_plans%rowtype;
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
  select * into prior from hris.hris_deduction_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_deduction_plans where pegawai_id=p_employee
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_deduction',p_items,p_reason);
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
    update hris.hris_deduction_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_deduction_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_deduction_plans where id=p_id;
    return hris.hris_deduction_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if exists(select from hris.hris_deduction_current where pegawai_id=p_employee and period=p_month
       and cabang_id<>p_branch) then
    raise exception 'hris: Rencana ini sudah ditetapkan di cabang lain.'; end if;
  if exists(select from hris.hris_deduction_current a where a.pegawai_id=p_employee
    and a.cabang_id=p_branch and a.period=p_month-interval '1 month' and a.items->'next'<>'[]'::jsonb
    and hris.hris_deduction_stale(a.pegawai_id,a.cabang_id,a.period,a.items)) then
    raise exception 'hris: Periksa ulang sumber dan saldo bulan sebelumnya.'; end if;
  if p_action='preview' then
    return hris.hris_deduction_calculate(p_employee,p_branch,p_month,p_items);
  end if;
  select id into active_id from hris.hris_deduction_current where pegawai_id=p_employee
    and cabang_id=p_branch  and period=p_month;
  if deciding then
    p_items:=prior.items->'input'; p_expected:=prior.items; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
    then raise exception 'hris: Keputusan bulan ini berubah. Muat ulang daftar.'; end if;
  if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
    then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
  if active_id is null then p_reason:=null; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  details:=hris.hris_deduction_calculate(p_employee,p_branch,p_month,p_items);
  if details is distinct from p_expected then
    raise exception 'hris: Data potongan berubah. Hitung ulang sebelum menyimpan atau menyetujui.'; end if;
  amount:=(details->>'total')::numeric;
  if abs(amount)>=1e12 then raise exception 'hris: Periksa total potongan.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_deduction_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_deduction_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_deduction_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_deduction_workspace(p_month);
end $$;
revoke all on function hris.hris_deduction_workspace(date),
  hris.hris_deduction_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_deduction_workspace(date),
  hris.hris_deduction_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
