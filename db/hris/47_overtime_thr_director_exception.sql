-- Setelah 43 (Lembur), 44 (THR), 45 dan 46. Tidak menambah mandat.
begin;
set local lock_timeout='5s';

do $$
begin
  if to_regclass('hris.hris_overtime_plans') is null or to_regclass('hris.hris_thr_plans') is null
    then raise exception 'Pasang migrasi 43 dan 44 terlebih dahulu.'; end if;
  if to_regprocedure('hris.hris_payroll_self_grant(uuid,uuid,uuid,text)') is null
    then raise exception 'Pasang migrasi 45 dan 46 terlebih dahulu.'; end if;
end $$;

alter table hris.hris_overtime_plans
  add column if not exists self_approval_grant_id uuid
    constraint hris_overtime_self_grant_fk references hris.hris_access_grants(id),
  add column if not exists self_approval_reason text;
alter table hris.hris_overtime_plans drop constraint if exists hris_overtime_self_evidence;
alter table hris.hris_overtime_plans add constraint hris_overtime_self_evidence check (
  (self_approval_grant_id is null and self_approval_reason is null and
    (status<>'approved' or decided_by<>proposed_by))
  or (status='approved' and decided_by=proposed_by and self_approval_grant_id is not null
    and self_approval_reason is not null and self_approval_reason ~ '[^[:space:]]'
    and length(self_approval_reason)<=1000)
);

create or replace function hris.hris_overtime_workspace(p_month date)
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
    left join hris.hris_overtime_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','frequency',definition->>'frequency','method',definition->>'method',
      'effective',definition->>'effective','eligibility',definition->>'eligibility',
      'stack',definition->>'stack','source',definition->>'source') order by code)
      from hris.hris_overtime_catalog where exists(select from branches where draft)
      and coalesce(nullif(definition->>'effective','')::date,p_month)<p_month+interval '1 month'),'[]'),
    'bases',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'employee',d.pegawai_id,
       'branch',d.cabang_id,'from',d.effective_from,'to',d.effective_to,'amount',d.official_salary))
      from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.draft
      join employees e on e.id=d.pegawai_id and e.branch=b.id
      where d.component='base_salary' and d.status='approved'
        and d.effective_from<p_month+interval '1 month' and coalesce(d.effective_to,'infinity') >=p_month),'[]'),
    'fixed',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'employee',d.pegawai_id,
       'branch',d.cabang_id,'from',d.effective_from,'to',d.effective_to,'amount',d.total))
      from hris.hris_fixed_approved d join branches b on b.id=d.cabang_id and b.draft
      join employees e on e.id=d.pegawai_id and e.branch=b.id
      where d.effective_from<p_month+interval '1 month' and coalesce(d.effective_to,'infinity')>=p_month),'[]'),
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
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_overtime_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_overtime_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

create or replace function hris.hris_overtime_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_overtime_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('approve_self','save','discard','submit','return','approve')
    or p_month is null or p_month not between date '1950-01-01' and date '2100-12-01'
    or extract(day from p_month)<>1 then raise exception 'hris: Periksa cabang, pegawai, bulan dan tindakan.'; end if;
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  select * into prior from hris.hris_overtime_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_overtime_plans where pegawai_id=p_employee and cabang_id=p_branch
        and period=p_month and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_self' then
    special:=hris.hris_payroll_self_grant(p_employee,prior.proposed_by,p_branch,p_reason);
    special_reason:=btrim(p_reason);
    p_action:='approve';
  elsif deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
    then raise insufficient_privilege; end if;
  if p_action='return' then
    if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500 then
      raise exception 'hris: Isi alasan pengembalian hingga 500 karakter.'; end if;
    update hris.hris_overtime_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_overtime_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_overtime_plans where id=p_id;
    return hris.hris_overtime_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  select id into active_id from hris.hris_overtime_current where pegawai_id=p_employee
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
  if p_month<date '2026-10-01' then raise exception 'hris: Rencana lembur mulai 28 Oktober 2026.'; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian lembur.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    then raise exception 'hris: Pilih komponen atau konfirmasi tanpa lembur.'; end if;
  details:=hris.hris_overtime_lines(p_employee,p_branch,p_month,p_items,p_id,active_id,p_action='save');
  select coalesce(sum((x->>'amount')::numeric),0) into amount from jsonb_array_elements(details) x;
  if amount>=1e12 then raise exception 'hris: Periksa total nominal lembur.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_overtime_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_overtime_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_overtime_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_overtime_workspace(p_month);
end $$;

alter table hris.hris_thr_plans
  add column if not exists self_approval_grant_id uuid
    constraint hris_thr_self_grant_fk references hris.hris_access_grants(id),
  add column if not exists self_approval_reason text;
alter table hris.hris_thr_plans drop constraint if exists hris_thr_self_evidence;
alter table hris.hris_thr_plans add constraint hris_thr_self_evidence check (
  (self_approval_grant_id is null and self_approval_reason is null and
    (status<>'approved' or decided_by<>proposed_by))
  or (status='approved' and decided_by=proposed_by and self_approval_grant_id is not null
    and self_approval_reason is not null and self_approval_reason ~ '[^[:space:]]'
    and length(self_approval_reason)<=1000)
);

create or replace function hris.hris_thr_workspace(p_year integer,p_cycle integer default 1)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare year_start date; can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_year is null or p_year not between 2016 and 2100 or p_cycle is null or p_cycle not in (1,2)
    then raise exception 'hris: Periksa tahun dan urutan hari raya.'; end if;
  year_start:=make_date(p_year,1,1);
  return (with branches as (
    select id,cabang as name,hris.hris_has_permission('wage.draft',id) as draft
    from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  ), employees as (
    select distinct k.id,k.nama_lengkap as name,l.cabang_id as branch,a.total as previous,
      k.tanggal_awal_masuk as start,k.status='active' as active
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id
    left join hris.hris_thr_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=year_start-interval '1 year' and a.cycle=p_cycle
    where (k.status='active' or exists(
      select from hris.hris_wage_decisions d where d.pegawai_id=k.id and d.cabang_id=b.id
      and d.component='base_salary' and d.status='approved' and d.effective_from<year_start+interval '1 year'
      and coalesce(d.effective_to,'infinity')>=year_start-30))
      and (p_cycle=1 or exists(select from hris.hris_thr_current t
        where t.pegawai_id=k.id and t.period=year_start and t.cycle=1
          and hris.hris_has_permission('wage.nominal.read',t.cabang_id)))
  )
  select jsonb_build_object(
    'year',p_year,'cycle',p_cycle,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','frequency',definition->>'frequency','method',definition->>'method',
      'effective',definition->>'effective','eligibility',definition->>'eligibility',
      'stack',definition->>'stack','source',definition->>'source') order by code)
      from hris.hris_thr_catalog where exists(select from branches where draft)
      and coalesce(nullif(definition->>'effective','')::date,year_start)<year_start+interval '1 year'),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'revision',a.revision,'basis',a.basis,'total',a.total,'details',a.details,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_thr_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_thr_current current_row on current_row.id=a.id
    where a.period=year_start and a.cycle=p_cycle and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

create or replace function hris.hris_thr_action(
  p_action text,p_employee uuid,p_branch uuid,p_year integer,p_cycle integer,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_input jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
<<thr_action>>
declare
  year_start date; prior hris.hris_thr_plans%rowtype;
  special uuid; special_reason text;
  deciding boolean:=p_action in ('approve','approve_self','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('approve_self','preview','save','discard','submit','return','approve')
    or p_year is null or p_year not between 2016 and 2100 or p_cycle is null or p_cycle not in (1,2)
    then raise exception 'hris: Periksa cabang, pegawai, tahun dan urutan hari raya.'; end if;
  year_start:=make_date(p_year,1,1);
  if deciding then perform hris.hris_require_permission('wage.decide');
  else perform hris.hris_require_permission('wage.draft',p_branch); end if;
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_employee::text,0));
  select * into prior from hris.hris_thr_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=year_start and cycle=p_cycle for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_thr_plans where pegawai_id=p_employee and cabang_id=p_branch
        and period=year_start and cycle=p_cycle and status in ('draft','proposed'))))
    then raise exception 'hris: Data usulan berubah. Muat ulang daftar.'; end if;
  if p_action='approve_self' then
    special:=hris.hris_payroll_self_grant(p_employee,prior.proposed_by,p_branch,p_reason);
    special_reason:=btrim(p_reason);
    p_action:='approve';
  elsif deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
    then raise insufficient_privilege; end if;
  if p_action='return' then
    if coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500 then
      raise exception 'hris: Isi alasan pengembalian hingga 500 karakter.'; end if;
    update hris.hris_thr_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_thr_workspace(p_year,p_cycle);
  elsif p_action='discard' then
    delete from hris.hris_thr_plans where id=p_id;
    return hris.hris_thr_workspace(p_year,p_cycle);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and b.id=p_branch and (k.status='active' or exists(
      select from hris.hris_wage_decisions d where d.pegawai_id=k.id and d.cabang_id=b.id
      and d.component='base_salary' and d.status='approved' and d.effective_from<year_start+interval '1 year'
      and coalesce(d.effective_to,'infinity')>=year_start-30));
  if not found then raise exception 'hris: Pegawai tidak ditemukan di cabang tersebut.'; end if;
  if exists(select from hris.hris_thr_plans where pegawai_id=p_employee and period=year_start
      and cycle=p_cycle and cabang_id<>p_branch and status in ('draft','proposed','approved'))
    then raise exception 'hris: THR pegawai ini sudah tercatat. Koordinasikan dengan pengelola upah.'; end if;
  select id into active_id from hris.hris_thr_current where pegawai_id=p_employee
    and cabang_id=p_branch and period=year_start and cycle=p_cycle;
  if deciding then
    p_input:=prior.details->'input'; p_expected:=prior.details; p_basis:=prior.basis;
    p_reason:=prior.correction; p_previous:=prior.previous_id;
  end if;
  if p_previous is distinct from active_id or (p_id is not null and prior.previous_id is distinct from active_id)
    then raise exception 'hris: Keputusan THR berubah. Muat ulang daftar.'; end if;
  details:=hris.hris_thr_calculate(p_employee,p_branch,p_year,p_cycle,p_input);
  if p_action='preview' then return details; end if;
  if details is distinct from p_expected then
    raise exception 'hris: Perhitungan THR berubah. Hitung ulang atau kembalikan usulan.'; end if;
  if p_action<>'save' and (details->>'payDate')::date>(details->>'deadline')::date
    then raise exception 'hris: Jadwal melewati H-7. Simpan draf dan tinjau kewajiban segera.'; end if;
  if active_id is not null and (coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>500)
    then raise exception 'hris: Alasan koreksi wajib diisi hingga 500 karakter.'; end if;
  if active_id is null then p_reason:=null; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500
    then raise exception 'hris: Dasar usulan wajib diisi hingga 500 karakter.'; end if;
  amount:=(details->>'amount')::numeric;
  if deciding then
    if prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_thr_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_thr_plans(pegawai_id,cabang_id,employee_name,period,cycle,details,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,year_start,p_cycle,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_thr_plans set details=thr_action.details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_thr_workspace(p_year,p_cycle);
end $$;

-- CREATE OR REPLACE mempertahankan izin eksekusi RPC yang telah dibatasi.
notify pgrst,'reload schema';
commit;
