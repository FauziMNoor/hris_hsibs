-- Sesudah 43. Rencana THR Keagamaan per pegawai, tahun hari raya dan kejadian.
begin;
set local lock_timeout='5s';

create table if not exists hris.hris_thr_plans (
  id uuid constraint hris_thr_plans_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  period date not null constraint hris_thr_plans_month check(extract(doy from period)=1),
  cycle integer not null constraint hris_thr_cycle check(cycle in (1,2)),
  details jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  previous_id uuid constraint hris_thr_plans_previous references hris.hris_thr_plans(id),
  correction text,
  proposed_by uuid not null,
  decided_by uuid,
  decided_at timestamptz,
  rejection text,
  updated_at timestamptz not null default now(),
  constraint hris_thr_plans_total check(total>0),
  constraint hris_thr_plans_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null)
    and (previous_id is null)=(correction is null))
);
create unique index if not exists hris_thr_open on hris.hris_thr_plans(period,pegawai_id,cycle)
  where status in ('draft','proposed');
create unique index if not exists hris_thr_replaced on hris.hris_thr_plans(previous_id)
  where status='approved';
create index if not exists hris_thr_month on hris.hris_thr_plans(period,cabang_id);
create index if not exists hris_thr_employee on hris.hris_thr_plans(pegawai_id,period);
alter table hris.hris_thr_plans enable row level security;
revoke all on hris.hris_thr_plans from public,anon,authenticated;
create or replace trigger hris_thr_audit after insert or update or delete on hris.hris_thr_plans
  for each row execute function hris.hris_log_audit_event();

-- Revisi yang masih diusulkan tidak mengubah keputusan THR sebelumnya.
create or replace view hris.hris_thr_current as
  select a.* from hris.hris_thr_plans a where a.status='approved' and not exists(
    select from hris.hris_thr_plans b where b.previous_id=a.id and b.status='approved');
create or replace view hris.hris_thr_catalog as
  select * from (select distinct on(code) id,code,revision,definition,archived
    from hris.hris_payroll_components order by code,revision desc) c
  where not archived and definition->>'kind'='thr' and definition->>'frequency'='annual';
revoke all on hris.hris_thr_current,hris.hris_thr_catalog from public,anon,authenticated;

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
      'updated',a.updated_at,'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_thr_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_thr_current current_row on current_row.id=a.id
    where a.period=year_start and a.cycle=p_cycle and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

-- Satu mesin untuk pratinjau, simpan, pengajuan, dan pemeriksaan ulang Direktur.
create or replace function hris.hris_thr_calculate(
  emp uuid, branch uuid, yr integer, occurrence integer, v jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  c hris.hris_thr_catalog%rowtype; first_event jsonb; key_name text;
  festival text:=v->>'holiday'; agreement text:=v->>'contract'; scheme text:=v->>'scheme';
  registered date; employed boolean; started date; ended date; holiday date; payday date; cutoff date;
  months integer; anchor_date date; next_date date; extra_days integer; span integer;
  base_id uuid; fixed_id uuid; base_pay numeric; fixed_pay numeric; wage numeric;
  minimum numeric; extra numeric;
begin
  if jsonb_typeof(v) is distinct from 'object' or v->'verified' is distinct from 'true'::jsonb
    then raise exception 'hris: Konfirmasi hubungan kerja, masa kerja berkelanjutan dan hak THR.'; end if;
  if (v-array['code','revision','holiday','date','payDate','start','end','contract','scheme',
       'average','averageSource','extra','reason','serviceNote','repeatSource','verified'])<>'{}'::jsonb
    then raise exception 'hris: Periksa isian THR.'; end if;
  foreach key_name in array array['reason','serviceNote','repeatSource','averageSource'] loop
    if v ? key_name and (jsonb_typeof(v->key_name)<>'string' or length(v->>key_name)>500)
      then raise exception 'hris: Rujukan maksimal 500 karakter.'; end if;
  end loop;
  if coalesce(festival,'') not in ('fitri','natal','nyepi','waisak','imlek')
    or coalesce(agreement,'') not in ('pkwt','pkwtt') or coalesce(scheme,'') not in ('monthly','daily','output')
    then raise exception 'hris: Pilih hari raya, jenis perjanjian dan dasar upah.'; end if;
  foreach key_name in array array['date','payDate','start','end'] loop
    if key_name='end' and coalesce(v->>key_name,'')='' then continue; end if;
    if coalesce(v->>key_name,'') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      then raise exception 'hris: Lengkapi tanggal hari raya, rencana bayar dan awal masa kerja.'; end if;
  end loop;
  holiday:=(v->>'date')::date; payday:=(v->>'payDate')::date;
  started:=(v->>'start')::date; ended:=nullif(v->>'end','')::date;
  if extract(year from holiday)<>yr or holiday<date '2016-03-08' or started>holiday
     or ended<started or payday<started or started<date '1900-01-01'
    then raise exception 'hris: Periksa tahun hari raya, tanggal hubungan kerja dan jadwal bayar.'; end if;
  lock table hris.hris_payroll_components in share mode;
  select * into c from hris.hris_thr_catalog where code=v->>'code';
  if not found or v->'revision' is distinct from to_jsonb(c.revision)
    or holiday<nullif(c.definition->>'effective','')::date
    then raise exception 'hris: Pilih versi THR keagamaan tahunan yang berlaku pada hari raya.'; end if;
  if occurrence=2 then
    select details->'input' into first_event from hris.hris_thr_current
      where pegawai_id=emp and period=make_date(yr,1,1) and cycle=1
        and hris.hris_has_permission('wage.nominal.read',cabang_id);
    if not found or first_event->>'holiday'<>festival or (first_event->>'date')::date>=holiday
      or coalesce(v->>'repeatSource','') !~ '[^[:space:]]'
      then raise exception 'hris: Kejadian kedua memerlukan keputusan pertama dan bukti hari raya yang sama berulang pada tahun ini.'; end if;
  elsif exists(select from hris.hris_thr_current where pegawai_id=emp and period=make_date(yr,1,1)
      and cycle=2 and (details->'input'->>'holiday'<>festival or (details->'input'->>'date')::date<=holiday))
    then raise exception 'hris: Koreksi bertentangan dengan hari raya kedua.'; end if;

  select tanggal_awal_masuk,status='active' into registered,employed from public.kepegawaian where id=emp;
  if (started is distinct from registered or ended is not null or not coalesce(employed,false))
    and coalesce(v->>'serviceNote','') !~ '[^[:space:]]'
    then raise exception 'hris: Cantumkan bukti tanggal masa kerja atau berakhirnya hubungan kerja.'; end if;
  if not coalesce(employed,false) and ended is null
    then raise exception 'hris: Pegawai nonaktif memerlukan tanggal akhir hubungan kerja.'; end if;
  if ended<holiday and (agreement='pkwt' or ended<holiday-30 or extract(year from ended)<>yr)
    then raise exception 'hris: Kontrak berakhir sebelum hari raya atau di luar ketentuan PHK PKWTT. Tinjau hak tersendiri.'; end if;
  cutoff:=least(holiday,ended);
  -- Ulang bulan dari tanggal asli, termasuk akhir bulan pendek. Sisa hari
  -- diprorata terhadap panjang interval berikutnya sebagai asumsi perencanaan.
  months:=(extract(year from cutoff)-extract(year from started))*12
         +extract(month from cutoff)-extract(month from started);
  if (started+make_interval(months=>months))::date>cutoff then months:=months-1; end if;
  if months<1 then raise exception 'hris: Masa kerja terus-menerus belum mencapai satu bulan. Tinjau kebijakan lembaga.'; end if;
  anchor_date:=(started+make_interval(months=>months))::date;
  next_date:=(started+make_interval(months=>months+1))::date;
  extra_days:=cutoff-anchor_date; span:=next_date-anchor_date;
  if scheme='monthly' then
    select id,official_salary into base_id,base_pay from hris.hris_wage_decisions
      where pegawai_id=emp and cabang_id=branch and status='approved' and component='base_salary'
        and cutoff between effective_from and coalesce(effective_to,'infinity');
    select id,total into fixed_id,fixed_pay from hris.hris_fixed_approved
      where pegawai_id=emp and cabang_id=branch and cutoff between effective_from and coalesce(effective_to,'infinity');
    if base_pay is null or fixed_pay is null or base_pay<=0 or fixed_pay<0
      then raise exception 'hris: Periksa keputusan pokok dan tunjangan tetap pada tanggal acuan, termasuk penetapan Rp0.'; end if;
    wage:=base_pay+fixed_pay;
    v:=v-'average'-'averageSource';
  else
    if coalesce(v->>'averageSource','') !~ '[^[:space:]]'
      then raise exception 'hris: Cantumkan dokumen perhitungan upah rata-rata.'; end if;
    if coalesce(v->>'average','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' or (v->>'average')::numeric<=0
      then raise exception 'hris: Isi rata-rata upah positif sesuai dokumen.'; end if;
    if scheme='output' and months<12 then
      raise exception 'hris: Riwayat satuan hasil belum 12 bulan. Tinjau dasar rata-rata tersendiri.'; end if;
    wage:=(v->>'average')::numeric;
  end if;
  if coalesce(nullif(v->>'extra',''),'0') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$'
    then raise exception 'hris: Tambahan THR tidak boleh negatif. Gunakan angka tanpa pemisah ribuan.'; end if;
  extra:=coalesce(nullif(v->>'extra',''),'0')::numeric;
  if extra>0 and coalesce(v->>'reason','') !~ '[^[:space:]]'
    then raise exception 'hris: Cantumkan dasar ketentuan THR yang lebih tinggi.'; end if;
  minimum:=case when months>=12 then wage else round(wage*(months*span+extra_days)/(12*span),2) end;
  if minimum<=0 or minimum+extra>=1e12 then raise exception 'hris: Periksa nominal THR.'; end if;
  return jsonb_build_object('input',v,'component',c.definition,'formula','thr-2016-v1',
    'registered',registered,'cutoff',cutoff,'months',months,'days',extra_days,'span',span,
    'baseId',base_id,'base',base_pay,'fixedId',fixed_id,'fixed',fixed_pay,'wage',wage,
    'minimum',minimum,'extra',extra,'amount',minimum+extra,'payDate',payday,'deadline',holiday-7);
end $$;
revoke all on function hris.hris_thr_calculate(uuid,uuid,integer,integer,jsonb)
  from public,anon,authenticated;

create or replace function hris.hris_thr_action(
  p_action text,p_employee uuid,p_branch uuid,p_year integer,p_cycle integer,
  p_id uuid default null,p_revision integer default 0,p_previous uuid default null,
  p_input jsonb default null,p_expected jsonb default null,p_basis text default null,
  p_reason text default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
<<thr_action>>
declare
  year_start date; prior hris.hris_thr_plans%rowtype;
  deciding boolean:=p_action in ('approve','return');
  active_id uuid; details jsonb; amount numeric; employee_name text;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null
    or p_action not in ('preview','save','discard','submit','return','approve')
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
  if deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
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
revoke all on function hris.hris_thr_workspace(integer,integer),
  hris.hris_thr_action(text,uuid,uuid,integer,integer,uuid,integer,uuid,jsonb,jsonb,text,text)
  from public,anon,authenticated;
grant execute on function hris.hris_thr_workspace(integer,integer),
  hris.hris_thr_action(text,uuid,uuid,integer,integer,uuid,integer,uuid,jsonb,jsonb,text,text)
  to authenticated;
notify pgrst,'reload schema';
commit;
