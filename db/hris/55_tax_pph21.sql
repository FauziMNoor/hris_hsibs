-- Sesudah 54. Profil pajak tahunan dan rencana PPh 21 pegawai tetap.
begin;
set local lock_timeout='5s';
do $$
begin
  if to_regclass('hris.hris_uq_personal_bpjs') is null
    then raise exception 'hris: Pasang migrasi 54 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_tax
  on hris.hris_access_grants(permission) where permission in ('wage.personal_tax_profile','wage.personal_pph21') and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalTax',true,'supportsPersonalBpjs',true,'supportsPersonalAdjustment', true, 'supportsPersonalBonus', true, 'supportsPersonalOvertimeThr', true, 'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 12 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21') or coalesce(item->>'action','') not in ('grant','revoke')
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor','wage.personal_overtime','wage.personal_thr','wage.personal_bonus','wage.personal_adjustment','wage.personal_health','wage.personal_employment','wage.personal_tax_profile','wage.personal_pph21') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


create table if not exists hris.hris_tax_plans (
  id uuid constraint hris_tax_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_tax_plans_month check(extract(day from period)=1),
  scheme text not null constraint hris_tax_scheme check(scheme in ('tax_profile','pph21')),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_tax_plans_previous references hris.hris_tax_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_tax_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_tax_self_evidence check (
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
  constraint hris_tax_plans_total check(jsonb_typeof(items)='object' and total=(items->>'total')::numeric and (scheme='pph21' or extract(month from period)=1)),
  constraint hris_tax_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_tax_open on hris.hris_tax_plans(period,pegawai_id,scheme)
  where status in ('draft','proposed');
create unique index if not exists hris_tax_replaced on hris.hris_tax_plans(previous_id)
  where status='approved';
create index if not exists hris_tax_month on hris.hris_tax_plans(period,cabang_id);
create index if not exists hris_tax_employee on hris.hris_tax_plans(pegawai_id,period);
alter table hris.hris_tax_plans enable row level security;
revoke all on hris.hris_tax_plans from public,anon,authenticated;
create or replace trigger hris_tax_audit after insert or update or delete on hris.hris_tax_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_tax_current as
  select a.* from hris.hris_tax_plans a where a.status='approved' and not exists(
    select from hris.hris_tax_plans b where b.previous_id=a.id and b.status='approved');
revoke all on hris.hris_tax_current from public,anon,authenticated;



-- Batas atas inklusif dan persentase PP 58/2023 lampiran A–C.
create or replace function hris.hris_tax_ter(category text,gross numeric)
returns numeric language plpgsql immutable strict set search_path=pg_catalog,pg_temp as $$
declare bands numeric[]; band numeric[];
begin
  bands:=case category
    when 'A' then array[[5400000,0],[5650000,0.25],[5950000,0.5],[6300000,0.75],[6750000,1],[7500000,1.25],[8550000,1.5],[9650000,1.75],[10050000,2],[10350000,2.25],[10700000,2.5],[11050000,3],[11600000,3.5],[12500000,4],[13750000,5],[15100000,6],[16950000,7],[19750000,8],[24150000,9],[26450000,10],[28000000,11],[30050000,12],[32400000,13],[35400000,14],[39100000,15],[43850000,16],[47800000,17],[51400000,18],[56300000,19],[62200000,20],[68600000,21],[77500000,22],[89000000,23],[103000000,24],[125000000,25],[157000000,26],[206000000,27],[337000000,28],[454000000,29],[550000000,30],[695000000,31],[910000000,32],[1400000000,33]]::numeric[]
    when 'B' then array[[6200000,0],[6500000,0.25],[6850000,0.5],[7300000,0.75],[9200000,1],[10750000,1.5],[11250000,2],[11600000,2.5],[12600000,3],[13600000,4],[14950000,5],[16400000,6],[18450000,7],[21850000,8],[26000000,9],[27700000,10],[29350000,11],[31450000,12],[33950000,13],[37100000,14],[41100000,15],[45800000,16],[49500000,17],[53800000,18],[58500000,19],[64000000,20],[71000000,21],[80000000,22],[93000000,23],[109000000,24],[129000000,25],[163000000,26],[211000000,27],[374000000,28],[459000000,29],[555000000,30],[704000000,31],[957000000,32],[1405000000,33]]::numeric[]
    when 'C' then array[[6600000,0],[6950000,0.25],[7350000,0.5],[7800000,0.75],[8850000,1],[9800000,1.25],[10950000,1.5],[11200000,1.75],[12050000,2],[12950000,3],[14150000,4],[15550000,5],[17050000,6],[19500000,7],[22700000,8],[26600000,9],[28100000,10],[30100000,11],[32600000,12],[35400000,13],[38900000,14],[43000000,15],[47400000,16],[51200000,17],[55800000,18],[60400000,19],[66700000,20],[74500000,21],[83200000,22],[95600000,23],[110000000,24],[134000000,25],[169000000,26],[221000000,27],[390000000,28],[463000000,29],[561000000,30],[709000000,31],[965000000,32],[1419000000,33]]::numeric[]
  end;
  if bands is null or gross<0 then raise invalid_parameter_value; end if;
  foreach band slice 1 in array bands loop
    if gross<=band[1] then return band[2]; end if;
  end loop;
  return 34;
end $$;

create or replace function hris.hris_tax_annual(pkp numeric)
returns numeric language sql immutable strict set search_path=pg_catalog,pg_temp as $$
  select least(pkp,60000000)*0.05
    +greatest(0,least(pkp,250000000)-60000000)*0.15
    +greatest(0,least(pkp,500000000)-250000000)*0.25
    +greatest(0,least(pkp,5000000000)-500000000)*0.30
    +greatest(0,pkp-5000000000)*0.35
$$;
revoke all on function hris.hris_tax_ter(text,numeric),hris.hris_tax_annual(numeric) from public,anon,authenticated;


-- Pakai keputusan penghasilan bulan ini, tanpa membaca nominal HIBRO.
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
  if gross<0 then raise exception 'hris: Bruto negatif. Periksa penyesuaian.'; end if;
  return jsonb_build_object('lines',lines,'ids',ids,'gross',gross,'pension',pension);
end $$;
revoke all on function hris.hris_tax_income(uuid,uuid,date,date) from public,anon,authenticated;


create or replace function hris.hris_tax_calculate(emp uuid,branch uuid,mon date,kind text,v jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  yr int:=extract(year from mon); mm int:=extract(month from mon); dt date;
  st text; cat text; method text; relief numeric; first_m int; start_m int; end_m int;
  key_name text; c hris.hris_payroll_components%rowtype; masters jsonb:='[]';
  profile hris.hris_tax_current%rowtype; prev hris.hris_tax_current%rowtype;
  src jsonb; prior_ids jsonb:='[]'; prior_g numeric:=0; prior_d numeric:=0; prior_tax numeric:=0;
  last_period boolean; zakat numeric; deduct numeric; gross numeric; benefit numeric:=0;
  pct numeric; tax numeric; annual numeric; job numeric; pkp numeric; steps int:=0;
begin
  if jsonb_typeof(v) is distinct from 'object' or jsonb_typeof(v->'reference') is distinct from 'string'
    or v->>'reference' !~ '[^[:space:]]' or length(v->>'reference')>500 then
    raise exception 'hris: Isi bukti verifikasi pajak.'; end if;
  if kind='tax_profile' then
    if (v-array['status','method','start','first','end','reference','openingGross','openingDeduction','openingTax','verified'])<>'{}'
      or v->'verified' is distinct from 'true'::jsonb then raise exception 'hris: Konfirmasi cakupan pegawai tetap dalam negeri.'; end if;
    st:=coalesce(v->>'status',''); method:=coalesce(v->>'method','');
    if st !~ '^(TK|K)/[0-3]$' or method not in ('gross','fixed','grossup') then
      raise exception 'hris: Pilih status PTKP dan metode pajak.'; end if;
    foreach key_name in array array['start','first','end'] loop
      if coalesce(v->>key_name,'') !~ '^([1-9]|1[0-2])$' then raise exception 'hris: Periksa bulan profil.'; end if;
    end loop;
    start_m:=(v->>'start')::int; first_m:=(v->>'first')::int; end_m:=(v->>'end')::int;
    if first_m not between start_m and end_m then raise exception 'hris: Urutan bulan profil tidak sesuai.'; end if;
    if exists(select from hris.hris_tax_current a where a.pegawai_id=emp and a.scheme='pph21'
      and extract(year from a.period)=yr and (a.cabang_id<>branch or extract(month from a.period) not between first_m and end_m))
      then raise exception 'hris: Profil berbenturan dengan keputusan PPh 21.'; end if;
    foreach key_name in array array['openingGross','openingDeduction','openingTax'] loop
      if first_m>start_m then
        if coalesce(v->>key_name,'') !~ '^[0-9]{1,12}$' then raise exception 'hris: Lengkapi saldo awal hingga bulan sebelum HRIS.'; end if;
      elsif v ? key_name then raise exception 'hris: Saldo awal tidak diperlukan.'; end if;
    end loop;
    if greatest((v->>'openingDeduction')::numeric,(v->>'openingTax')::numeric)>(v->>'openingGross')::numeric
      then raise exception 'hris: Periksa kembali saldo awal.'; end if;
    cat:=case when st in ('TK/0','TK/1','K/0') then 'A' when st='K/3' then 'C' else 'B' end;
    relief:=54000000+4500000*(right(st,1)::int+case when left(st,1)='K' then 1 else 0 end);
    return jsonb_build_object('input',v,'category',cat,'total',relief,'formula','ptkp-2016-v1');
  end if;
  if (v-array['date','zakat','allowance','reference','verified'])<>'{}' or v->'verified' is distinct from 'true'::jsonb
    then raise exception 'hris: Konfirmasi kelengkapan seluruh penghasilan.'; end if;
  if coalesce(v->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'hris: Periksa tanggal acuan.'; end if;
  dt:=(v->>'date')::date;
  if dt<mon or dt>=mon+interval '1 month' then raise exception 'hris: Tanggal di luar bulan pajak.'; end if;
  select * into profile from hris.hris_tax_current where pegawai_id=emp and cabang_id=branch
    and scheme='tax_profile' and period=make_date(yr,1,1);
  if not found then raise exception 'hris: Setujui Profil Pajak tahun ini di cabang yang sama.'; end if;
  st:=profile.items#>>'{input,status}'; cat:=profile.items->>'category'; relief:=profile.total;
  method:=profile.items#>>'{input,method}'; start_m:=(profile.items#>>'{input,start}')::int;
  first_m:=(profile.items#>>'{input,first}')::int; end_m:=(profile.items#>>'{input,end}')::int;
  if mm not between first_m and end_m then raise exception 'hris: Bulan di luar masa profil HRIS.'; end if;
  last_period:=mm=end_m;
  foreach key_name in array array['PPH21','T_PAJAK'] loop
    continue when key_name='T_PAJAK' and method='gross';
    select * into c from hris.hris_payroll_components where code=key_name
      and coalesce(nullif(definition->>'effective','')::date,dt)<=dt order by revision desc limit 1;
    if not found or c.archived or c.definition->>'frequency'<>'monthly' or c.definition->>'method'<>'rule'
      or (key_name='PPH21' and c.definition->>'kind'<>'tax')
      or (key_name='T_PAJAK' and (c.definition->>'kind'<>'variable' or c.definition->>'tax'<>'yes'))
      then raise exception 'hris: Periksa kode % di Master Komponen Payroll.',key_name; end if;
    masters:=masters||jsonb_build_object('code',c.code,'revision',c.revision,'id',c.id);
  end loop;
  if coalesce(v->>'zakat','') !~ '^[0-9]{1,12}$' then raise exception 'hris: Isi zakat wajib melalui lembaga, termasuk bila nol.'; end if;
  zakat:=(v->>'zakat')::numeric;
  if method='fixed' then
    if coalesce(v->>'allowance','') !~ '^[0-9]{1,12}$' then raise exception 'hris: Isi tunjangan pajak.'; end if;
    benefit:=(v->>'allowance')::numeric;
  elsif v ? 'allowance' then raise exception 'hris: Tunjangan manual tidak sesuai metode.'; end if;
  src:=hris.hris_tax_income(emp,branch,mon,dt);
  deduct:=(src->>'pension')::numeric+zakat;
  if deduct>(src->>'gross')::numeric+benefit then raise exception 'hris: Periksa pengurang penghasilan.'; end if;
  if last_period then
    prior_g:=coalesce((profile.items#>>'{input,openingGross}')::numeric,0);
    prior_d:=coalesce((profile.items#>>'{input,openingDeduction}')::numeric,0);
    prior_tax:=coalesce((profile.items#>>'{input,openingTax}')::numeric,0);
    for i in first_m..(mm-1) loop
      select * into prev from hris.hris_tax_current where pegawai_id=emp and cabang_id=branch
        and scheme='pph21' and period=make_date(yr,i,1);
      if not found or prev.items->>'profileId' is distinct from profile.id::text then
        raise exception 'hris: Lengkapi keputusan PPh 21 bulan % sesuai profil aktif.',i; end if;
      if prev.items is distinct from hris.hris_tax_calculate(emp,branch,prev.period,'pph21',prev.items->'input') then
        raise exception 'hris: Sumber bulan % berubah. Revisi terlebih dahulu.',i; end if;
      prior_ids:=prior_ids||to_jsonb(prev.id);
      prior_g:=prior_g+(prev.items->>'gross')::numeric;
      prior_d:=prior_d+(prev.items->>'deduction')::numeric;
      prior_tax:=prior_tax+prev.total;
    end loop;
  end if;
  loop
    gross:=(src->>'gross')::numeric+benefit;
    if last_period then
      job:=least((gross+prior_g)*0.05,500000*(end_m-start_m+1));
      pkp:=floor(greatest(0,gross+prior_g-deduct-prior_d-job-relief)/1000)*1000;
      annual:=hris.hris_tax_annual(pkp);
      tax:=annual-prior_tax;
    else
      pct:=hris.hris_tax_ter(cat,gross);
      tax:=trunc(gross*pct/100);
    end if;
    exit when method<>'grossup' or benefit=greatest(0,tax);
    benefit:=greatest(0,tax); steps:=steps+1;
    if steps>150 then raise exception 'hris: Periksa metode gross-up.'; end if;
  end loop;
  return jsonb_build_object('input',v,'profileId',profile.id,'masters',masters,'status',st,'category',cat,
    'method',method,'ptkp',relief,'source',src,'gross',gross,'deduction',deduct,'allowance',benefit,
    'last',last_period,'priorIds',prior_ids,'priorGross',prior_g,'priorDeduction',prior_d,
    'priorTax',prior_tax,'job',job,'pkp',pkp,'annual',annual,'rate',pct,'total',tax,'formula','pph21-pp58-pmk168-v1');
end $$;
revoke all on function hris.hris_tax_calculate(uuid,uuid,date,text,jsonb) from public,anon,authenticated;

create or replace function hris.hris_tax_stale(emp uuid,branch uuid,mon date,scheme text,details jsonb)
returns boolean language plpgsql stable strict security definer set search_path=pg_catalog,pg_temp as $$
begin
  return details is distinct from hris.hris_tax_calculate(emp,branch,mon,scheme,details->'input');
exception when raise_exception then return true;
end $$;
revoke all on function hris.hris_tax_stale(uuid,uuid,date,text,jsonb) from public,anon,authenticated;

create or replace function hris.hris_tax_workspace(p_month date,p_scheme text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if coalesce(p_scheme,'') not in ('tax_profile','pph21') or p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or (p_scheme='tax_profile' and extract(month from p_month)<>1) or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous,
      case when p_scheme='pph21' then (select jsonb_build_object('method',t.items#>>'{input,method}',
        'status',t.items->>'status','category',t.items->>'category','end',t.items#>>'{input,end}')
        from hris.hris_tax_current t where t.pegawai_id=k.id and t.cabang_id=b.id and t.scheme='tax_profile'
        and t.period=date_trunc('year',p_month)::date) end as profile,
      hris.hris_tax_stale(a.pegawai_id,a.cabang_id,a.period,a.scheme,a.items) as "previousStale"
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_tax_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.scheme=p_scheme and a.period=p_month-case when p_scheme='tax_profile' then interval '1 year' else interval '1 month' end
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and hris.hris_tax_stale(a.pegawai_id,a.cabang_id,a.period,a.scheme,a.items),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_'||p_scheme) end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_'||p_scheme),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_tax_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_tax_current current_row on current_row.id=a.id
    where a.scheme=p_scheme and a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- approve_personal memakai p_items hanya untuk ID mandat. Rincian berasal dari usulan terkunci.
create or replace function hris.hris_tax_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,p_scheme text,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_tax_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or coalesce(p_scheme,'') not in ('tax_profile','pph21') or p_action not in ('preview','approve_self','approve_personal','save','discard','submit','return','approve')
    or p_month is null or p_month not between date '2024-01-01' and date '2100-12-01'
    or (p_scheme='tax_profile' and extract(month from p_month)<>1) or extract(day from p_month)<>1 then raise exception 'hris: Periksa cabang, pegawai, bulan dan tindakan.'; end if;
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  if p_action in ('preview','save','submit','approve','approve_self','approve_personal') then
    perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||p_employee::text,0));
    perform pg_advisory_xact_lock_shared(hashtextextended('hris.ssu.minimum',0));
    lock table hris.hris_payroll_components in share mode;
  end if;
  select * into prior from hris.hris_tax_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and scheme=p_scheme and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_tax_plans where pegawai_id=p_employee and scheme=p_scheme
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_'||p_scheme,p_items,p_reason);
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
    update hris.hris_tax_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_tax_workspace(p_month,p_scheme);
  elsif p_action='discard' then
    delete from hris.hris_tax_plans where id=p_id;
    return hris.hris_tax_workspace(p_month,p_scheme);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if exists(select from hris.hris_tax_current where pegawai_id=p_employee and period=p_month
      and scheme=p_scheme and cabang_id<>p_branch) then
    raise exception 'hris: Rencana ini sudah ditetapkan di cabang lain.'; end if;
  if p_action='preview' then
    return hris.hris_tax_calculate(p_employee,p_branch,p_month,p_scheme,p_items);
  end if;
  select id into active_id from hris.hris_tax_current where pegawai_id=p_employee
    and cabang_id=p_branch and scheme=p_scheme and period=p_month;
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
  details:=hris.hris_tax_calculate(p_employee,p_branch,p_month,p_scheme,p_items);
  if details is distinct from p_expected then
    raise exception 'hris: Data pajak berubah. Hitung ulang sebelum menyimpan atau menyetujui.'; end if;
  amount:=(details->>'total')::numeric;
  if abs(amount)>=1e12 then raise exception 'hris: Periksa total pajak.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_tax_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_tax_plans(pegawai_id,cabang_id,employee_name,period,scheme,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,p_scheme,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_tax_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_tax_workspace(p_month,p_scheme);
end $$;
revoke all on function hris.hris_tax_workspace(date,text),
  hris.hris_tax_action(text,uuid,uuid,date,text,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_tax_workspace(date,text),
  hris.hris_tax_action(text,uuid,uuid,date,text,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
