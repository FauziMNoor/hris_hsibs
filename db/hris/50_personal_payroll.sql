-- Sesudah 46 dan 49. Tidak memberi mandat secara otomatis.
begin;
set local lock_timeout='5s';
alter table hris.hris_access_grants drop constraint if exists hris_personal_salary_scope;
alter table hris.hris_access_grants add constraint hris_personal_salary_scope check (
  case when permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor') then
    personal_employee_id is not null and cabang_id is null and bidang_id is null
  else personal_employee_id is null end
);

create unique index if not exists hris_uq_personal_payroll_approver
  on hris.hris_access_grants(permission) where permission in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor') and revoked_at is null;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPersonalPayroll', true, 'supportsPersonalSalary', true, 'supportsPolicySelfApprove', true,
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
        or (g.permission in ('policy.self_approve','wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor') and g.cabang_id is null))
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
      where permission in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor') and user_id=old.user_id and revoked_at is null;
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
  if jsonb_array_length(p_personal) not between 1 and 4 or jsonb_array_length(p_changes)>499
    or (select count(distinct x->>'permission') from jsonb_array_elements(p_personal) x)<>jsonb_array_length(p_personal)
    then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  for item in select value from jsonb_array_elements(p_personal) loop
    if item->>'permission' not in ('wage.personal_approve','wage.personal_fixed','wage.personal_variable','wage.personal_honor') or coalesce(item->>'action','') not in ('grant','revoke')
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
    and g.permission=mandate and mandate in ('wage.personal_fixed','wage.personal_variable','wage.personal_honor') and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to,'infinity')
    and exists(select from hris.hris_staffing_employee_accounts where employee_id=emp and user_id=g.user_id)
    and hris.hris_has_permission('policy.self_approve')
    and hris.hris_has_permission('policy.manage') and hris.hris_has_permission('policy.decide')
    and hris.hris_has_permission('wage.decide')
    and hris.hris_has_permission('wage.draft',branch)
    and hris.hris_has_permission('wage.nominal.read',branch)
$$;
revoke all on function hris.hris_personal_payroll_grant(uuid,uuid,uuid,text) from public,anon,authenticated;


-- Saat approve_personal, p_items hanya membawa ID mandat. Rincian selalu dari usulan terkunci.
create or replace function hris.hris_require_personal_payroll(
  emp uuid,proposer uuid,branch uuid,mandate text,evidence jsonb,reason text
) returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare special uuid;
begin
  perform id from hris.hris_access_grants where user_id=auth.uid() and revoked_at is null
    and (permission=mandate or permission in ('policy.manage','policy.decide','policy.self_approve','wage.decide','wage.nominal.read','wage.draft'))
    order by id for share;
  special:=hris.hris_personal_payroll_grant(emp,proposer,branch,mandate);
  if special is null or evidence is distinct from jsonb_build_object('grantId',special)
    then raise insufficient_privilege; end if;
  if coalesce(reason,'') !~ '[^[:space:]]' or length(reason)>1000
    then raise exception 'hris: Isi alasan persetujuan pribadi (maksimal 1000 karakter).'; end if;
  return special;
end $$;
revoke all on function hris.hris_require_personal_payroll(uuid,uuid,uuid,text,jsonb,text) from public,anon,authenticated;

create or replace function hris.hris_fixed_workspace()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean := hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
    where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch from branches b
      join public.kepegawaian_cabang l on l.cabang_id=b.id
      join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
  )
  select jsonb_build_object(
    'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','method',definition->>'method','effective',definition->>'effective',
      'eligibility',definition->>'eligibility','source',definition->>'source') order by code)
      from hris.hris_fixed_catalog where exists(select from branches where draft)),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',a.status,'revision',a.revision,'from',a.effective_from,'to',a.effective_to,
      'basis',a.basis,'total',a.total,'items',a.items,'rejection',a.rejection,
      'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_fixed') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_fixed'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed' and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id) from hris.hris_fixed_allowances a join branches b on b.id=a.cabang_id
    where a.status<>'draft' or b.draft),'[]')
  ));
end $$;

create or replace function hris.hris_fixed_action(
  p_action text, p_employee uuid,p_branch uuid,p_id uuid default null,p_revision integer default 0,
  p_from date default null,p_basis text default null,p_items jsonb default null,
  p_none boolean default false,p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_fixed_allowances%rowtype;
  catalog_row hris.hris_fixed_catalog%rowtype;
  line jsonb; details jsonb:='[]'; amount numeric:=0; value numeric;
  employee_name text; previous uuid; base_row record; minimum numeric;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','approve_personal','return');
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null or
    p_action not in ('approve_self','approve_personal','save','submit','approve','return','discard') then
    raise exception 'hris: Periksa pegawai, cabang dan tindakan.'; end if;
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  select * into prior from hris.hris_fixed_allowances
    where id=p_id and pegawai_id=p_employee and cabang_id=p_branch for update;
  if p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end))
    or p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_fixed_allowances where pegawai_id=p_employee and cabang_id=p_branch and status='draft'))
    then raise exception 'hris: Data berubah. Muat ulang daftar tunjangan.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_fixed',p_items,p_reason);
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
      raise exception 'hris: Alasan pengembalian wajib diisi (maksimal 500 karakter).'; end if;
    update hris.hris_fixed_allowances set status='rejected',revision=revision+1,rejection=p_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_fixed_workspace();
  elsif p_action='discard' then
    delete from hris.hris_fixed_allowances where id=p_id;
    return hris.hris_fixed_workspace();
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  if deciding then
    p_from:=prior.effective_from; p_basis:=prior.basis; p_none:=prior.total=0;
    p_items:=prior.items;
  end if;
  if p_from is null or p_from not between date '1950-01-01' and date '2100-12-31'
     or coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500 then
    raise exception 'hris: Tanggal dan dasar penetapan wajib diisi.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    or (select count(distinct x->>'code') from jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items)
    then raise exception 'hris: Pilih komponen unik atau konfirmasi tanpa tunjangan.'; end if;
  if exists(select from hris.hris_fixed_allowances where pegawai_id=p_employee
      and status='proposed' and id is distinct from p_id)
    then raise exception 'hris: Masih ada usulan tunjangan untuk pegawai ini.'; end if;
  if exists(select from hris.hris_fixed_approved where pegawai_id=p_employee and
      (effective_from>=p_from or (coalesce(effective_to,'infinity')>=p_from and cabang_id is distinct from p_branch)))
    then raise exception 'hris: Tanggal harus setelah penetapan terakhir dan cabang harus sesuai.'; end if;

  -- Serialisasi dengan penambahan versi/arsip katalog, hanya selama transaksi singkat ini.
  lock table hris.hris_payroll_components in share mode;
  for line in select x.value from jsonb_array_elements(p_items) x loop
    select * into catalog_row from hris.hris_fixed_catalog where code=line->>'code';
    if not found or (line->'revision') is distinct from to_jsonb(catalog_row.revision)
      or nullif(catalog_row.definition->>'effective','')::date>p_from then
      raise exception 'hris: Komponen berubah, diarsipkan, atau belum berlaku. Pilih ulang versi terbaru.'; end if;
    if jsonb_typeof(line->'amount') is distinct from 'number' then
      raise exception 'hris: Nominal wajib berupa angka.'; end if;
    value:=(line->>'amount')::numeric;
    if value<=0 or round(value,2)<>value or amount+value>=1e12 then
      raise exception 'hris: Periksa nominal positif dan total tunjangan.'; end if;
    amount:=amount+value;
    details:=details||jsonb_build_array(jsonb_build_object('code',catalog_row.code,
      'revision',catalog_row.revision,'name',catalog_row.definition->>'name','method',catalog_row.definition->>'method',
      'amount',value,'catalogId',catalog_row.id));
  end loop;

  -- Cek setiap periode pokok yang akan bersinggungan, termasuk pokok masa depan.
  -- Bila pokok belum ditetapkan, alur SSU memeriksa pasangan ini saat pengajuan pokok.
  for base_row in select * from hris.hris_wage_decisions where pegawai_id=p_employee
    and component='base_salary' and status='approved' and coalesce(effective_to,'infinity')>=p_from loop
    if base_row.cabang_id is distinct from p_branch then
      raise exception 'hris: Cabang harus sama dengan penetapan pokok.'; end if;
    if p_action in ('submit','approve') then
      minimum:=(hris.hris_ssu_check_components(p_employee,p_branch,
        greatest(p_from,base_row.effective_from),null,null,null)->>'minimum')::numeric;
      if base_row.official_salary+amount<minimum then
        raise exception 'hris: Pokok dan tunjangan tetap di bawah minimum resmi.'; end if;
      if base_row.official_salary<3*amount then
        raise exception 'hris: Porsi pokok kurang dari 75 persen.'; end if;
    end if;
  end loop;

  if deciding then
    if details is distinct from prior.items or amount<>prior.total then
      raise exception 'hris: Rincian berubah. Kembalikan usulan untuk diperiksa.'; end if;
    select id into previous from hris.hris_fixed_approved where pegawai_id=p_employee
      and p_from between effective_from and coalesce(effective_to,'infinity');
    update hris.hris_fixed_allowances set effective_to=p_from-1 where id=previous and status='approved';
    update hris.hris_wage_decisions set effective_to=p_from-1 where id=previous and component='fixed_allowance'
      and pegawai_id=p_employee and status='approved';
    update hris.hris_fixed_allowances set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;

  else
    if p_id is null then
      insert into hris.hris_fixed_allowances(pegawai_id,cabang_id,employee_name,effective_from,items,total,basis,status,proposed_by)
        values(p_employee,p_branch,employee_name,p_from,details,amount,btrim(p_basis),
          case when p_action='submit' then 'proposed' else 'draft' end,auth.uid());
    else
      update hris.hris_fixed_allowances set effective_from=p_from,items=details,total=amount,basis=btrim(p_basis),
        status=case when p_action='submit' then 'proposed' else 'draft' end,
        revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
    end if;
  end if;
  return hris.hris_fixed_workspace();
end $$;

create or replace function hris.hris_variable_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '1950-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan hak.'; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_variable_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','frequency',definition->>'frequency','method',definition->>'method',
      'effective',definition->>'effective','eligibility',definition->>'eligibility',
      'source',definition->>'source') order by code)
      from hris.hris_variable_catalog where exists(select from branches where draft)
      and coalesce(nullif(definition->>'effective','')::date,p_month)<p_month+interval '1 month'),'[]'),
    'bases',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'employee',d.pegawai_id,
       'branch',d.cabang_id,'from',d.effective_from,'to',d.effective_to,'amount',d.official_salary))
      from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.draft
      join employees e on e.id=d.pegawai_id and e.branch=b.id
      where d.component='base_salary' and d.status='approved'
        and d.effective_from<p_month+interval '1 month' and coalesce(d.effective_to,'infinity')>=p_month
        and exists(select from hris.hris_variable_catalog where definition->>'method'='basePercent')),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_variable') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_variable'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_variable_allowances a join branches b on b.id=a.cabang_id
      left join hris.hris_variable_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

create or replace function hris.hris_variable_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_variable_allowances%rowtype;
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
  select * into prior from hris.hris_variable_allowances where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_variable_allowances where pegawai_id=p_employee and cabang_id=p_branch
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_variable',p_items,p_reason);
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
    update hris.hris_variable_allowances set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_variable_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_variable_allowances where id=p_id;
    return hris.hris_variable_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  select id into active_id from hris.hris_variable_current where pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month;
  if deciding then
    p_items:=prior.items; p_none:=prior.total=0; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
    then raise exception 'hris: Keputusan bulan ini berubah. Muat ulang daftar.'; end if;
  if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
    then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
  if active_id is null then p_reason:=null; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian tunjangan.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    then raise exception 'hris: Pilih komponen atau konfirmasi tanpa tunjangan.'; end if;
  details:=hris.hris_variable_lines(p_employee,p_branch,p_month,p_items,p_id,active_id);
  select coalesce(sum((x->>'amount')::numeric),0) into amount from jsonb_array_elements(details) x;
  if amount>=1e12 then raise exception 'hris: Periksa total nominal tunjangan.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_variable_allowances set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_variable_allowances(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_variable_allowances set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_variable_workspace(p_month);
end $$;

create or replace function hris.hris_honor_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '1950-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan hak.'; end if;
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_honor_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','frequency',definition->>'frequency','method',definition->>'method',
      'effective',definition->>'effective','eligibility',definition->>'eligibility',
      'stack',definition->>'stack','source',definition->>'source') order by code)
      from hris.hris_honor_catalog where exists(select from branches where draft)
      and coalesce(nullif(definition->>'effective','')::date,p_month)<p_month+interval '1 month'),'[]'),
    'bases',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'employee',d.pegawai_id,
       'branch',d.cabang_id,'from',d.effective_from,'to',d.effective_to,'amount',d.official_salary))
      from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.draft
      join employees e on e.id=d.pegawai_id and e.branch=b.id
      where d.component='base_salary' and d.status='approved'
        and d.effective_from<p_month+interval '1 month' and coalesce(d.effective_to,'infinity')>=p_month
        and exists(select from hris.hris_honor_catalog where definition->>'method'='basePercent')),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_honor') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_honor'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_honoraria a join branches b on b.id=a.cabang_id
      left join hris.hris_honor_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

create or replace function hris.hris_honor_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_honoraria%rowtype;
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
  select * into prior from hris.hris_honoraria where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_honoraria where pegawai_id=p_employee and cabang_id=p_branch
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_personal' then
    special:=hris.hris_require_personal_payroll(p_employee,prior.proposed_by,p_branch,
      'wage.personal_honor',p_items,p_reason);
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
    update hris.hris_honoraria set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_honor_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_honoraria where id=p_id;
    return hris.hris_honor_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  select id into active_id from hris.hris_honor_current where pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month;
  if deciding then
    p_items:=prior.items; p_none:=prior.total=0; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
    then raise exception 'hris: Keputusan bulan ini berubah. Muat ulang daftar.'; end if;
  if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
    then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
  if active_id is null then p_reason:=null; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian honorarium.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    then raise exception 'hris: Pilih komponen atau konfirmasi tanpa honorarium.'; end if;
  details:=hris.hris_honor_lines(p_employee,p_branch,p_month,p_items,p_id,active_id);
  select coalesce(sum((x->>'amount')::numeric),0) into amount from jsonb_array_elements(details) x;
  if amount>=1e12 then raise exception 'hris: Periksa total nominal honorarium.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_honoraria set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_honoraria(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_honoraria set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_honor_workspace(p_month);
end $$;

notify pgrst,'reload schema';
commit;
