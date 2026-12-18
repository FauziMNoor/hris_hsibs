-- Sesudah 47. Insentif dan bonus berbasis bukti, tanpa tarif atau hak bawaan.
begin;
set local lock_timeout='5s';

do $$
begin
  if to_regprocedure('hris.hris_payroll_self_grant(uuid,uuid,uuid,text)') is null then
    raise exception 'Pasang migrasi 45 dan 46 terlebih dahulu.'; end if;
end $$;

create table if not exists hris.hris_bonus_plans (
  id uuid constraint hris_bonus_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_bonus_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_bonus_plans_previous references hris.hris_bonus_plans(id),
  correction text,
  proposed_by uuid not null,
  self_approval_grant_id uuid constraint hris_bonus_self_grant_fk references hris.hris_access_grants(id),
  self_approval_reason text,
  constraint hris_bonus_self_evidence check (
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
  constraint hris_bonus_plans_total check(total>=0 and (total=0)=(items='[]'::jsonb)),
  constraint hris_bonus_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_bonus_open on hris.hris_bonus_plans(period,pegawai_id,cabang_id)
  where status in ('draft','proposed');
create unique index if not exists hris_bonus_replaced on hris.hris_bonus_plans(previous_id)
  where status='approved';
create index if not exists hris_bonus_month on hris.hris_bonus_plans(period,cabang_id);
create index if not exists hris_bonus_employee on hris.hris_bonus_plans(pegawai_id,period);
alter table hris.hris_bonus_plans enable row level security;
revoke all on hris.hris_bonus_plans from public,anon,authenticated;
create or replace trigger hris_bonus_audit after insert or update or delete on hris.hris_bonus_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_bonus_current as
  select a.* from hris.hris_bonus_plans a where a.status='approved' and not exists(
    select from hris.hris_bonus_plans b where b.previous_id=a.id and b.status='approved');
create or replace view hris.hris_bonus_catalog as
  select * from (select distinct on(code) id,code,revision,definition,archived
    from hris.hris_payroll_components order by code,revision desc) c
  where not archived and definition->>'kind'='bonus';
revoke all on hris.hris_bonus_current,hris.hris_bonus_catalog from public,anon,authenticated;

create or replace function hris.hris_bonus_workspace(p_month date)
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
    left join hris.hris_bonus_current a on a.pegawai_id=k.id and a.cabang_id=b.id
      and a.period=p_month-interval '1 month'
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'catalog',coalesce((select jsonb_agg(jsonb_build_object('code',code,'revision',revision,
      'name',definition->>'name','frequency',definition->>'frequency','method',definition->>'method',
      'effective',definition->>'effective','eligibility',definition->>'eligibility',
      'stack',definition->>'stack','source',definition->>'source') order by code)
      from hris.hris_bonus_catalog where exists(select from branches where draft)
      and coalesce(nullif(definition->>'effective','')::date,p_month)<p_month+interval '1 month'),'[]'),
    'bases',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'employee',d.pegawai_id,
       'branch',d.cabang_id,'from',d.effective_from,'to',d.effective_to,'amount',d.official_salary))
      from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.draft
      join employees e on e.id=d.pegawai_id and e.branch=b.id
      where d.component='base_salary' and d.status='approved'
        and d.effective_from<p_month+interval '1 month' and coalesce(d.effective_to,'infinity')>=p_month
        and exists(select from hris.hris_bonus_catalog where definition->>'method'='basePercent')),'[]'),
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
    from hris.hris_bonus_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_bonus_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- Bangun ulang rincian dari master terkini dan masukan yang diperiksa, tanpa percaya total klien.
create or replace function hris.hris_bonus_lines(
  emp uuid, branch uuid, month_start date, lines jsonb, skip_id uuid, prior_id uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  item jsonb; c hris.hris_bonus_catalog%rowtype;
  award text; period_from date; period_to date; source_type text;
  method text; freq text; event_key text; task_name text; stack_rule text; on_date date; qty numeric; rate numeric; result numeric;
  details jsonb:='[]'; base_id uuid; base_salary numeric;
begin

  lock table hris.hris_payroll_components in share mode;
  for item in select value from jsonb_array_elements(lines) loop
    select * into c from hris.hris_bonus_catalog where code=item->>'code';
    if not found or (item->'revision') is distinct from to_jsonb(c.revision)
      then raise exception 'hris: Komponen berubah atau diarsipkan. Pilih ulang versi terbaru.'; end if;
    method:=c.definition->>'method';
    freq:=c.definition->>'frequency';
    if coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'hris: Tanggal acuan komponen wajib diisi.'; end if;
    on_date:=(item->>'date')::date;
    if on_date<month_start or on_date>=month_start+interval '1 month'
      or on_date<nullif(c.definition->>'effective','')::date then
      raise exception 'hris: Tanggal harus di bulan hak dan sesuai masa berlaku komponen.'; end if;
    award:=coalesce(item->>'award','');
    source_type:=coalesce(item->>'sourceType','');
    if award not in ('incentive','bonus') or
       (award='incentive' and source_type<>'policy') or
       (award='bonus' and source_type not in ('pk','pp','pkb')) then
      raise exception 'hris: Pilih jenis penghasilan dan dasar kebijakan yang sesuai.'; end if;
    if coalesce(item->>'periodFrom','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or coalesce(item->>'periodTo','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then raise exception 'hris: Lengkapi periode penilaian.'; end if;
    period_from:=(item->>'periodFrom')::date;
    period_to:=(item->>'periodTo')::date;
    if period_from<date '1950-01-01' or period_from>period_to or period_to>on_date
      then raise exception 'hris: Periode penilaian harus berurutan dan selesai paling lambat pada tanggal acuan.'; end if;
    if jsonb_typeof(item->'evidence') is distinct from 'string'
      or length(item->>'evidence')>250 or item->>'evidence' !~ '[^[:space:]]'
      then raise exception 'hris: Isi rujukan bukti capaian atau dasar keuntungan.'; end if;
    if jsonb_typeof(item->'event') is distinct from 'string' or length(item->>'event')>100
      or item->>'event' !~ '[^[:space:]]' then raise exception 'hris: Isi nomor atau rujukan kebijakan program.'; end if;
    if jsonb_typeof(item->'task') is distinct from 'string' or length(item->>'task')>250
      or item->>'task' !~ '[^[:space:]]' then raise exception 'hris: Isi kriteria penerima dan hasil verifikasi.'; end if;
    event_key:=upper(btrim(regexp_replace(item->>'event','[[:space:]]+',' ','g')));
    task_name:=btrim(regexp_replace(item->>'task','[[:space:]]+',' ','g'));
    stack_rule:=c.definition->>'stack';

    -- Cek paket ini bersama usulan berjalan dan keputusan aktif lintas cabang.
    -- Satu kode bulanan hanya sekali per bulan hak. Satu periode penilaian
    -- tidak bisa dimasukkan lagi di bulan berbeda untuk kode berulang.
    if exists(
      with existing as (
        select month_start as period,x from jsonb_array_elements(details) x
        union all
        select a.period,x from hris.hris_bonus_plans a cross join lateral jsonb_array_elements(a.items) x
        where a.pegawai_id=emp and a.id is distinct from skip_id and a.id is distinct from prior_id
          and (a.status='proposed' or (a.status='approved' and not exists(
            select from hris.hris_bonus_plans n where n.previous_id=a.id and n.status='approved')))
      )
      select from existing where
        (x->>'code'=c.code and (freq='monthly' or x->>'frequency'='monthly') and period=month_start)
        or (x->>'code'=c.code and (freq<>'once' or x->>'frequency'<>'once')
          and x->>'periodFrom'=period_from::text and x->>'periodTo'=period_to::text)
        or (x->>'code'=c.code and (freq='annual' or x->>'frequency'='annual')
          and extract(year from period)=extract(year from month_start))
        or (x->>'event'=event_key and
          (period=month_start or freq='once' or x->>'frequency'='once'
            or (x->>'periodFrom'=period_from::text and x->>'periodTo'=period_to::text))
          and (x->>'code'=c.code or upper(x->>'task')=upper(task_name)
            or stack_rule is distinct from 'yes' or x->>'stack' is distinct from 'yes'))
    ) then raise exception 'hris: Insentif atau bonus ganda. Periksa kode, periode, referensi dan izin rangkap.'; end if;
    if jsonb_typeof(item->'rate') is distinct from 'number' then raise exception 'hris: Tarif atau nominal belum diisi.'; end if;
    rate:=(item->>'rate')::numeric;
    if rate<=0 or rate>=1e12 or rate<>round(rate,2) then raise exception 'hris: Periksa tarif atau nominal.'; end if;
    if method in ('day','hour','jp','shift','activity') then
      if jsonb_typeof(item->'qty') is distinct from 'number' then raise exception 'hris: Kuantitas belum diisi.'; end if;
      qty:=(item->>'qty')::numeric;
      if qty<=0 or qty<>round(qty,2) or qty>=1e12 then raise exception 'hris: Periksa kuantitas.'; end if;
    else
      qty:=1;
    end if;
    base_id:=null; base_salary:=null;
    if method='basePercent' then
      select id,official_salary into base_id,base_salary from hris.hris_wage_decisions
        where pegawai_id=emp and cabang_id=branch and component='base_salary' and status='approved'
          and on_date between effective_from and coalesce(effective_to,'infinity');
      if not found or item->>'baseId' is distinct from base_id::text then
        raise exception 'hris: Pokok pada tanggal acuan belum disetujui atau berubah. Muat ulang.'; end if;
      result:=round(base_salary*rate/100,2);
    else
      result:=round(qty*rate,2);
    end if;
    if result<=0 or result>=1e12 then raise exception 'hris: Periksa hasil perhitungan komponen.'; end if;
    details:=details||jsonb_build_array(jsonb_build_object('code',c.code,'revision',c.revision,
      'catalogId',c.id,'name',c.definition->>'name','method',method,'frequency',freq,
      'award',award,'periodFrom',period_from,'periodTo',period_to,'sourceType',source_type,
      'evidence',btrim(item->>'evidence'),'component',c.definition,
      'task',task_name,'stack',stack_rule,'baseId',base_id,'base',base_salary,
      'date',on_date,'event',event_key,'qty',qty,'rate',rate,'amount',result));
  end loop;
  return details;
exception when datetime_field_overflow or invalid_datetime_format then raise exception 'hris: Periksa tanggal komponen.';
end $$;
revoke all on function hris.hris_bonus_lines(uuid,uuid,date,jsonb,uuid,uuid) from public,anon,authenticated;

create or replace function hris.hris_bonus_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_bonus_plans%rowtype;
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
  select * into prior from hris.hris_bonus_plans where id=p_id and pegawai_id=p_employee
    and cabang_id=p_branch and period=p_month for update;
  if (p_id is not null and (prior.id is null or prior.revision is distinct from p_revision
      or prior.status<>(case when deciding then 'proposed' else 'draft' end)))
    or (p_id is null and (deciding or p_action='discard' or p_revision is distinct from 0 or exists(
      select from hris.hris_bonus_plans where pegawai_id=p_employee and cabang_id=p_branch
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
    update hris.hris_bonus_plans set status='rejected',rejection=p_reason,decided_by=auth.uid(),
      revision=revision+1,decided_at=now(),updated_at=now() where id=p_id;
    return hris.hris_bonus_workspace(p_month);
  elsif p_action='discard' then
    delete from hris.hris_bonus_plans where id=p_id;
    return hris.hris_bonus_workspace(p_month);
  end if;

  select k.nama_lengkap into employee_name from public.kepegawaian k
    join public.kepegawaian_cabang l on l.kepegawaian_id=k.id join public.cabang b on b.id=l.cabang_id
    where k.id=p_employee and k.status='active' and b.id=p_branch;
  if not found then raise exception 'hris: Pegawai tidak aktif di cabang tersebut.'; end if;
  select id into active_id from hris.hris_bonus_current where pegawai_id=p_employee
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
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'hris: Periksa rincian insentif dan bonus.'; end if;
  if p_none is distinct from (jsonb_array_length(p_items)=0)
    then raise exception 'hris: Pilih komponen atau konfirmasi tanpa insentif dan bonus.'; end if;
  details:=hris.hris_bonus_lines(p_employee,p_branch,p_month,p_items,p_id,active_id);
  select coalesce(sum((x->>'amount')::numeric),0) into amount from jsonb_array_elements(details) x;
  if amount>=1e12 then raise exception 'hris: Periksa total nominal insentif dan bonus.'; end if;
  if deciding then
    if details is distinct from prior.items or prior.total<>amount then
      raise exception 'hris: Data perhitungan berubah. Kembalikan usulan untuk pemeriksaan ulang.'; end if;
    update hris.hris_bonus_plans set status='approved',revision=revision+1,
      self_approval_grant_id=special,self_approval_reason=special_reason,
      decided_by=auth.uid(),decided_at=now(),updated_at=now() where id=p_id;
  elsif p_id is null then
    insert into hris.hris_bonus_plans(pegawai_id,cabang_id,employee_name,period,items,total,
      basis,status,previous_id,correction,proposed_by)
    values(p_employee,p_branch,employee_name,p_month,details,amount,btrim(p_basis),
      case when p_action='submit' then 'proposed' else 'draft' end,active_id,p_reason,auth.uid());
  else
    update hris.hris_bonus_plans set items=details,total=amount,basis=btrim(p_basis),
      status=case when p_action='submit' then 'proposed' else 'draft' end,correction=p_reason,
      revision=revision+1,proposed_by=auth.uid(),updated_at=now() where id=p_id;
  end if;
  return hris.hris_bonus_workspace(p_month);
end $$;
revoke all on function hris.hris_bonus_workspace(date),
  hris.hris_bonus_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_bonus_workspace(date),
  hris.hris_bonus_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
