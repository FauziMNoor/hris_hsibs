-- Sesudah 42. Rencana lembur pegawai bulanan pada skema waktu kerja umum.
begin;
set local lock_timeout='5s';

create table if not exists hris.hris_overtime_plans (
  id uuid constraint hris_overtime_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_overtime_plans_month check(extract(day from period)=1),
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_overtime_plans_previous references hris.hris_overtime_plans(id),
  correction text,
  proposed_by uuid not null,
  decided_by uuid,
  decided_at timestamptz,
  rejection text,
  updated_at timestamptz not null default now(),
  constraint hris_overtime_plans_total check(total>=0 and (total=0)=(items='[]'::jsonb)),
  constraint hris_overtime_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_overtime_open on hris.hris_overtime_plans(period,pegawai_id,cabang_id)
  where status in ('draft','proposed');
create unique index if not exists hris_overtime_replaced on hris.hris_overtime_plans(previous_id)
  where status='approved';
create index if not exists hris_overtime_month on hris.hris_overtime_plans(period,cabang_id);
create index if not exists hris_overtime_employee on hris.hris_overtime_plans(pegawai_id,period);
alter table hris.hris_overtime_plans enable row level security;
revoke all on hris.hris_overtime_plans from public,anon,authenticated;
create or replace trigger hris_overtime_audit after insert or update or delete on hris.hris_overtime_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah hasil bulan itu.
create or replace view hris.hris_overtime_current as
  select a.* from hris.hris_overtime_plans a where a.status='approved' and not exists(
    select from hris.hris_overtime_plans b where b.previous_id=a.id and b.status='approved');
create or replace view hris.hris_overtime_catalog as
  select * from (select distinct on(code) id,code,revision,definition,archived
    from hris.hris_payroll_components order by code,revision desc) c
  where not archived and definition->>'kind'='overtime'
    and definition->>'method' in ('hour','rule') and definition->>'frequency' in ('monthly','once');
revoke all on hris.hris_overtime_current,hris.hris_overtime_catalog from public,anon,authenticated;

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
      'updated',a.updated_at,'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_overtime_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_overtime_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- Satu tanggal satu pengali bertingkat, termasuk bila tugas terpisah jeda.
create or replace function hris.hris_overtime_lines(
  emp uuid, branch uuid, month_start date, lines jsonb, skip_id uuid, prior_id uuid, draft boolean
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  item jsonb; c hris.hris_overtime_catalog%rowtype; seg jsonb; spans jsonb;
  day_kind text; d date; wk date; start_min integer; end_min integer; last_end integer;
  mins integer; bound integer; weighted numeric; amount numeric; details jsonb:='[]';
  base_id uuid; fixed_id uuid; base_pay numeric; fixed_pay numeric;
  collision boolean; other_mins integer; planned_mins integer;
begin
  if jsonb_array_length(lines)>31 then raise exception 'hris: Maksimal satu rincian per tanggal.'; end if;
  lock table hris.hris_payroll_components in share mode;
  for item in select value from jsonb_array_elements(lines) loop
    select * into c from hris.hris_overtime_catalog where code=item->>'code';
    if not found or (item->'revision') is distinct from to_jsonb(c.revision)
      then raise exception 'hris: Pilih ulang komponen lembur aktif per jam atau aturan khusus.'; end if;
    if coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then raise exception 'hris: Isi tanggal lembur.'; end if;
    d:=(item->>'date')::date;
    if d<date '2026-10-28' or d<month_start or d>=month_start+interval '1 month'
      or d<nullif(c.definition->>'effective','')::date then
      raise exception 'hris: Periksa bulan, masa berlaku komponen dan tanggal mulai 28 Oktober 2026.'; end if;
    day_kind:=coalesce(item->>'day','');
    if day_kind not in ('work5','work6','rest5','rest6','holiday5','holiday6','short6')
      then raise exception 'hris: Pilih jenis hari dan pola kerja.'; end if;
    if jsonb_typeof(item->'task') is distinct from 'string' or length(item->>'task')>250
      or item->>'task' !~ '[^[:space:]]' or jsonb_typeof(item->'consent') is distinct from 'string'
      or length(item->>'consent')>250 or item->>'consent' !~ '[^[:space:]]'
      then raise exception 'hris: Isi tugas dan bukti persetujuan pegawai (maksimal 250 karakter).'; end if;
    if jsonb_typeof(item->'segments') is distinct from 'array' or jsonb_array_length(item->'segments')=0
      then raise exception 'hris: Isi jam lembur bersih.'; end if;
    mins:=0; last_end:=-1; spans:='[]';
    for seg in select value from jsonb_array_elements(item->'segments') loop
      if coalesce(seg->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or coalesce(seg->>'end','') !~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$'
        then raise exception 'hris: Gunakan jam 00:00 sampai 24:00.'; end if;
      start_min:=extract(epoch from (seg->>'start')::time)/60;
      end_min:=extract(epoch from (seg->>'end')::time)/60;
      if start_min<last_end or end_min<=start_min
        then raise exception 'hris: Urutkan jam tanpa tumpang tindih. Pisahkan lintas tengah malam.'; end if;
      mins:=mins+end_min-start_min; last_end:=end_min;
      spans:=spans||jsonb_build_object('start',seg->>'start','end',seg->>'end');
    end loop;
    if item->'verified' is distinct from 'true'::jsonb or
       (mins>=240 and item->'meal' is distinct from 'true'::jsonb)
      then raise exception 'hris: Periksa syarat tugas, istirahat dan konsumsi lembur.'; end if;
    if exists(select from jsonb_array_elements(details) x where (x->>'date')::date=d)
      then raise exception 'hris: Gabungkan semua jam pada tanggal yang sama.'; end if;

    -- Lintas periode dan cabang. Koreksi menunggu keputusan tidak membebaskan
    -- jam lama. Ambil nilai mingguan terbesar per pasangan keputusan dan koreksi.
    wk:=date_trunc('week',d::timestamp)::date;
    with plans as (
      select id,period,cabang_id,items from hris.hris_overtime_current
        where pegawai_id=emp and id is distinct from prior_id and period between
          date_trunc('month',wk::timestamp)::date and wk+6
      union all
      select id,period,cabang_id,items from hris.hris_overtime_plans
        where pegawai_id=emp and id is distinct from skip_id and status='proposed'
          and period between date_trunc('month',wk::timestamp)::date and wk+6
    ), per_plan as (
      select id,period,cabang_id,sum((x->>'minutes')::int) as duration,
        bool_or((x->>'date')::date=d) as duplicate_day
      from plans cross join lateral jsonb_array_elements(items) x
      where (x->>'date')::date between wk and wk+6 group by id,period,cabang_id
    )
    select coalesce(sum(longest),0),bool_or(duplicate_day) into other_mins,collision
    from (select max(duration) longest,bool_or(duplicate_day) duplicate_day
      from per_plan group by period,cabang_id) w;
    if collision then raise exception 'hris: Tanggal sudah tercatat untuk pegawai ini.'; end if;
    select coalesce(sum((x->>'minutes')::int),0) into planned_mins
      from jsonb_array_elements(details) x where (x->>'date')::date between wk and wk+6;
    if not draft and (mins>240 or other_mins+planned_mins+mins>1080) then
      raise exception 'hris: Melebihi batas umum 4 jam sehari atau 18 jam seminggu termasuk hari libur. Simpan draf dan tinjau.'; end if;

    select id,official_salary into base_id,base_pay from hris.hris_wage_decisions
      where pegawai_id=emp and cabang_id=branch and status='approved' and component='base_salary'
        and d between effective_from and coalesce(effective_to,'infinity');
    select id,total into fixed_id,fixed_pay from hris.hris_fixed_approved
      where pegawai_id=emp and cabang_id=branch and d between effective_from and coalesce(effective_to,'infinity');
    if base_pay is null or fixed_pay is null or base_pay<=0 or fixed_pay<0
      or item->>'baseId' is distinct from base_id::text or item->>'fixedId' is distinct from fixed_id::text
      then raise exception 'hris: Gaji pokok atau tunjangan tetap belum disetujui atau berubah. Periksa tanggal dan cabang.'; end if;
    if day_kind in ('work5','work6') then
      weighted:=least(mins,60)*1.5+greatest(mins-60,0)*2;
    else
      bound:=case when day_kind='short6' then 300 when day_kind in ('rest5','holiday5') then 480 else 420 end;
      if mins>bound+240 then raise exception 'hris: Durasi di luar jenjang tarif libur. Tinjau tersendiri.'; end if;
      weighted:=least(mins,bound)*2+least(greatest(mins-bound,0),60)*3+greatest(mins-bound-60,0)*4;
    end if;
    amount:=round((base_pay+fixed_pay)*weighted/(173*60),2);
    if amount<=0 then raise exception 'hris: Periksa dasar upah lembur.'; end if;
    details:=details||jsonb_build_object('code',c.code,'revision',c.revision,'name',c.definition->>'name',
      'component',c.definition,'date',d,'day',day_kind,'task',item->>'task','consent',item->>'consent',
      'verified',true,'meal',mins>=240,'segments',spans,'minutes',mins,'weighted',weighted,
      'baseId',base_id,'base',base_pay,'fixedId',fixed_id,'fixed',fixed_pay,
      'amount',amount,'formula','uu27-2026-v1');
  end loop;
  return details;
end $$;
revoke all on function hris.hris_overtime_lines(uuid,uuid,date,jsonb,uuid,uuid,boolean)
  from public,anon,authenticated;

create or replace function hris.hris_overtime_action(
  p_action text,p_employee uuid,p_branch uuid,p_month date,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_items jsonb default null,p_none boolean default false,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prior hris.hris_overtime_plans%rowtype;
  deciding boolean:=p_action in ('approve','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('save','discard','submit','return','approve')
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
  if deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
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
revoke all on function hris.hris_overtime_workspace(date),
  hris.hris_overtime_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_overtime_workspace(date),
  hris.hris_overtime_action(text,uuid,uuid,date,uuid,integer,uuid,jsonb,boolean,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
