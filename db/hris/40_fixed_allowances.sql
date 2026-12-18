-- Sesudah 39. Satu paket lengkap per pegawai, termasuk keputusan eksplisit tanpa tunjangan.
begin;
set local lock_timeout='5s';
do $$begin
  if to_regclass('hris.hris_payroll_components') is null or
    to_regprocedure('hris.hris_ssu_check_components(uuid,uuid,date,numeric,numeric,text)') is null
    then raise exception 'Pasang migrasi 36 dan 39 terlebih dahulu.'; end if;
end$$;

create table if not exists hris.hris_fixed_allowances(
  id uuid constraint hris_fixed_allowances_pk primary key default gen_random_uuid(),
  pegawai_id uuid not null,
  cabang_id uuid not null,
  employee_name text not null,
  effective_from date not null,
  effective_to date,
  items jsonb not null,
  total numeric(14,2) not null,
  basis text not null,
  status text not null,
  revision integer not null default 1,
  proposed_by uuid not null,
  decided_by uuid,
  decided_at timestamptz,
  rejection text,
  updated_at timestamptz not null default now(),
  constraint hris_fixed_allowances_dates check(effective_to is null or effective_to>=effective_from),
  constraint hris_fixed_allowances_total check(total>=0 and (total=0)=(items='[]'::jsonb)),
  constraint hris_fixed_allowances_status check(status in ('draft','proposed','approved','rejected')
    and (status in ('approved','rejected'))=(decided_by is not null and decided_at is not null)
    and (status='rejected')=(rejection is not null))
);
create unique index if not exists hris_fixed_allowances_pending on hris.hris_fixed_allowances(pegawai_id)
  where status='proposed';
create unique index if not exists hris_fixed_allowances_draft on hris.hris_fixed_allowances(pegawai_id,cabang_id)
  where status='draft';
create unique index if not exists hris_fixed_allowances_period on hris.hris_fixed_allowances(pegawai_id,effective_from)
  where status='approved';
alter table hris.hris_fixed_allowances enable row level security;
revoke all on hris.hris_fixed_allowances from public,anon,authenticated;
create or replace trigger hris_fixed_allowances_audit after insert or update or delete
 on hris.hris_fixed_allowances for each row execute function hris.hris_log_audit_event();

-- Riwayat lama tetap dibaca. Identitas dan rincian pada paket baru diambil dari snapshot.
create or replace view hris.hris_fixed_approved as
  select id,pegawai_id,cabang_id,effective_from,effective_to,total,items,basis
  from hris.hris_fixed_allowances where status='approved'
  union all
  select id,pegawai_id,cabang_id,effective_from,effective_to,official_salary,null::jsonb,
    'Penetapan HRIS '||id::text
  from hris.hris_wage_decisions where status='approved' and component='fixed_allowance';
revoke all on hris.hris_fixed_approved from public,anon,authenticated;

-- Pertahankan kontrak snapshot 36 untuk usulan tanpa keputusan tunjangan.
create or replace function hris.hris_ssu_check_components(emp uuid,branch uuid,starts date,
  base numeric,fixed numeric,basis text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  r text; m hris.hris_ssu_minimums%rowtype; a hris.hris_fixed_approved%rowtype;
  later hris.hris_fixed_approved%rowtype;
  floor_value numeric;
begin
  perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||emp::text,0));
  perform pg_advisory_xact_lock_shared(hashtextextended('hris.ssu.minimum',0));
  select region into r from hris.hris_ssu_employee_regions where pegawai_id=emp;
  select * into m from hris.hris_ssu_minimums where region=r and wage_year=extract(year from starts)
    order by revision desc limit 1;
  if not found then raise exception 'hris: Minimum resmi belum tersedia untuk wilayah dan tahun berlaku. Hubungi pengelola Parameter.'; end if;
  select * into a from hris.hris_fixed_approved where pegawai_id=emp
    and starts between effective_from and coalesce(effective_to,'infinity');
  if found and a.cabang_id is distinct from branch then
    raise exception 'hris: Cakupan komponen upah perlu direkonsiliasi.'; end if;
  if base is not null then
    if not(base>0 and base<1e12) or fixed is null or not(fixed>=0 and fixed<1e12 and round(fixed,2)=fixed)
      or coalesce(basis,'') !~ '[^[:space:]]' or length(basis)>500 then
      raise exception 'hris: Isi tunjangan tetap dan dasar verifikasi. Isi 0 hanya jika dipastikan tidak ada.'; end if;
    if a.id is not null and (a.total<>fixed or (a.items is not null and a.basis<>basis)) then
      raise exception 'hris: Tunjangan tetap berbeda dari penetapan HRIS. Buka kembali formulir.'; end if;
    if base+fixed<m.amount then raise exception 'hris: Pokok dan tunjangan tetap di bawah minimum resmi.'; end if;
    if base<3*fixed then raise exception 'hris: Porsi pokok kurang dari 75 persen.'; end if;
    -- Penetapan pokok baru terbuka ke depan. Periksa juga setiap perubahan tunjangan terjadwal.
    for later in select * from hris.hris_fixed_approved where pegawai_id=emp and effective_from>starts loop
      select amount into floor_value from hris.hris_ssu_minimums where region=r
        and wage_year=extract(year from later.effective_from) order by revision desc limit 1;
      if later.cabang_id<>branch or floor_value is null or base+later.total<floor_value or base<3*later.total
        then raise exception 'hris: Periksa kesesuaian pokok dengan jadwal tunjangan dan minimum berikutnya.'; end if;
    end loop;
  end if;
  return jsonb_build_object('region',r,'year',m.wage_year,'minimum',m.amount,'revision',m.revision,
    'source',m.source,'floorId',m.id,'registered',a.total,'allowanceId',a.id,
    'fixed',fixed,'basis',basis)
    || case when a.items is not null then jsonb_build_object('items',a.items) else '{}'::jsonb end;
end $$;
revoke all on function hris.hris_ssu_check_components(uuid,uuid,date,numeric,numeric,text) from public,anon,authenticated;

-- RPC 36 memeriksa pegawai aktif, sesi, mandat nominal dan mandat pengusul pada cabang.
create or replace function hris.hris_ssu_salary_form(p_pegawai_id uuid,p_cabang_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  result:=hris.hris_ssu_salary_checked(p_pegawai_id,p_cabang_id,'load');
  return result||jsonb_build_object('allowances',coalesce((
    select jsonb_agg(jsonb_build_object('id',id,'from',effective_from,'to',effective_to,
      'total',total,'basis',basis,'items',items) order by effective_from desc)
    from hris.hris_fixed_approved where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id
  ),'[]'::jsonb));
end $$;

-- Saring versi terbaru sebelum menyaring kategori dan arsip.
create or replace view hris.hris_fixed_catalog as
  select * from (select distinct on(code) id,code,revision,definition,archived
    from hris.hris_payroll_components order by code,revision desc) c
  where not archived and definition->>'kind'='fixed';
revoke all on hris.hris_fixed_catalog from public,anon,authenticated;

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
  deciding boolean:=p_action in ('approve','return');
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  if p_employee is null or p_branch is null or p_action is null or
    p_action not in ('save','submit','approve','return','discard') then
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
  if deciding and hris.hris_ssu_decision_conflict(p_employee,prior.proposed_by)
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

revoke all on function hris.hris_fixed_workspace(),hris.hris_ssu_salary_form(uuid,uuid),
  hris.hris_fixed_action(text,uuid,uuid,uuid,integer,date,text,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function hris.hris_fixed_workspace(),hris.hris_ssu_salary_form(uuid,uuid),
  hris.hris_fixed_action(text,uuid,uuid,uuid,integer,date,text,jsonb,boolean,text) to authenticated;

-- Sumber data SSU memakai paket yang sama untuk proyeksi dan formulir.
create or replace function hris.hris_ssu_workspace()
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with permissions as (
    select c.id, c.cabang,
      hris.hris_has_permission('wage.nominal.read',c.id) as can_read,
      hris.hris_has_permission('wage.draft',c.id) as can_draft,
      (hris.hris_has_permission('manpower.read',c.id)
        or hris.hris_has_permission('manpower.manage',c.id)
        or hris.hris_has_permission('manpower.review',c.id)
        or hris.hris_has_permission('manpower.approve',c.id)) as can_list
    from public.cabang c where hris.hris_session_verified()
  ), branches as (
    select * from permissions where can_read or can_draft or can_list
  ), employees as (
    select distinct b.id as branch_id, k.id, k.nama_lengkap as name, k.jabatan_id,
      case when b.can_read then r.region end as region,
      case when b.can_read then coalesce(r.revision,0) end as region_revision,
      case when b.can_read and b.can_draft then hris.hris_can_map_ssu_region(k.id) else false end as can_map_region,
      case when b.can_read or b.can_draft then k.tanggal_awal_masuk end as start_date,
      case when b.can_read or b.can_draft then (
        select jsonb_agg(distinct e.jenjang) from public.kepegawaian_pendidikan_formal e
        where e.kepegawaian_id=k.id
      ) end as education
    from branches b join public.kepegawaian_cabang l on l.cabang_id=b.id
    join public.kepegawaian k on k.id=l.kepegawaian_id and k.status='active'
    left join hris.hris_ssu_employee_regions r on r.pegawai_id=k.id
  ), jobs as (
    select j.id,j.jabatan as name,j.cabang_id as branch_id
    from public.jabatan j where exists (
      select 1 from branches b where b.id=j.cabang_id
      or (j.cabang_id is null and (b.can_read or b.can_draft
        or (select count(*) from branches)=(select count(*) from public.cabang)))
    )
  ), decisions as (
    select d.pegawai_id,d.cabang_id,d.component,d.official_salary,d.effective_from,d.effective_to
    from hris.hris_wage_decisions d join branches b on b.id=d.cabang_id and b.can_read
    where d.status='approved' and d.component='base_salary'
      and exists (select 1 from employees e where e.id=d.pegawai_id and e.branch_id=b.id)
    union all
    select d.pegawai_id,d.cabang_id,'fixed_allowance'::hris.hris_wage_component,d.total,d.effective_from,d.effective_to
    from hris.hris_fixed_approved d join branches b on b.id=d.cabang_id and b.can_read
    where exists (select 1 from employees e where e.id=d.pegawai_id and e.branch_id=b.id)
  )
  select jsonb_build_object(
    'regions',true,
    'branches',coalesce((select jsonb_agg(b order by b.cabang) from branches b),'[]'),
    'jobs',coalesce((select jsonb_agg(j order by j.name,j.id) from jobs j),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'decisions',coalesce((select jsonb_agg(d) from decisions d),'[]')
  );
$$;
revoke all on function hris.hris_ssu_workspace() from public,anon,authenticated;
grant execute on function hris.hris_ssu_workspace() to authenticated;
notify pgrst, 'reload schema';
commit;
