-- 36 | Sesudah 35. Tidak menebak UMK, komponen gaji atau frekuensi tinjauan.
begin;
set local lock_timeout='5s';
alter table hris.hris_ssu_policy_requests
  add column if not exists consultation jsonb,
  add column if not exists review_on date,
  add column if not exists review_no integer not null default 0,
  add column if not exists review_note text,
  add column if not exists reviewed_at timestamptz;

create table if not exists hris.hris_ssu_minimums (
  id uuid default gen_random_uuid() constraint hris_ssu_minimums_pk primary key,
  region text not null constraint hris_ssu_min_region check (region in ('Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi')),
  wage_year integer not null constraint hris_ssu_min_year check(wage_year between 1950 and 2100),
  amount numeric(14,2) not null constraint hris_ssu_min_amount check(amount>0 and amount<'Infinity'::numeric),
  source text not null constraint hris_ssu_min_source check(source ~ '[^[:space:]]' and length(source)<=500),
  revision integer not null,
  recorded_by uuid not null default auth.uid(), recorded_at timestamptz not null default now(),
  constraint hris_ssu_min_version unique(region,wage_year,revision)
);
alter table hris.hris_ssu_minimums enable row level security;
revoke all on hris.hris_ssu_minimums from public,anon,authenticated;
create or replace trigger hris_ssu_min_audit after insert or update or delete on hris.hris_ssu_minimums
  for each row execute function hris.hris_log_audit_event();

-- Acuan resmi tahunan, terpisah dari angka simulasi. Koreksi menambah versi.
create or replace function hris.hris_ssu_minimums_for_year(p_year integer,p_region text default null,
  p_amount numeric default null,p_source text default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare rev integer;
begin
  perform hris.hris_require_wage_permission('policy.manage');
  if p_year is null or p_year not between 1950 and 2100 then raise exception 'hris: Tahun tidak valid.'; end if;
  if p_region is not null then
    if p_amount is null or not(p_amount>0 and p_amount<1e12 and round(p_amount,2)=p_amount)
       or coalesce(p_source,'') !~ '[^[:space:]]' or length(p_source)>500 then
      raise exception 'hris: Periksa nominal dan rujukan keputusan upah.'; end if;
    perform pg_advisory_xact_lock(hashtextextended('hris.ssu.minimum',0));
    select coalesce(max(revision),0) into rev from hris.hris_ssu_minimums where region=p_region and wage_year=p_year;
    if rev is distinct from p_revision then raise exception 'hris: Acuan berubah. Muat ulang sebelum mengoreksi.'; end if;
    insert into hris.hris_ssu_minimums(region,wage_year,amount,source,revision)
      values(p_region,p_year,p_amount,btrim(p_source),rev+1);
  end if;
  return coalesce((select jsonb_agg(to_jsonb(m)) from (
    select distinct on(region) region,amount,source,revision from hris.hris_ssu_minimums
      where wage_year=p_year order by region,revision desc) m),'[]'::jsonb);
end $$;

create or replace function hris.hris_ssu_policy_board()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
  decide boolean := hris.hris_has_permission('policy.decide');
begin
  if not hris.hris_session_verified() or not (manage or decide or hris.hris_has_permission('policy.read'))
    then raise insufficient_privilege; end if;
  return jsonb_build_object('canManage',manage,'canDecide',decide,
    'governance',true,'requests',coalesce((
      select jsonb_agg(jsonb_build_object('id',q.id,'scenario',s.id,'name',s.name,'revision',s.revision,
        'config',r.config,'jobs',q.job_names,'mine',q.submitted_by=auth.uid(),
        'consultation',case when manage or decide then q.consultation end,
        'reviewOn',q.review_on,'reviewNo',q.review_no,'reviewedAt',q.reviewed_at,
        'reviewNote',case when manage or decide then q.review_note end,
        'submitted',q.submitted_at,'decided',q.decided_at,'reason',q.reason,
        'status',case when p.id is not null then p.status::text else q.status end,
        'version',p.version,'effective',p.effective_from,'policyId',p.id) order by q.submitted_at desc,q.id)
      from hris.hris_ssu_policy_requests q join hris.hris_ssu_scenarios s on s.id=q.scenario_id
      join hris.hris_ssu_revisions r on r.revision=s.revision
      left join hris.hris_policy_versions p on p.id=q.policy_id
    ),'[]'::jsonb));
end $$;


-- Pertahankan kunci transaksi, pemisahan pengaju/pemutus dan validasi versi dari 32.
create or replace function hris.hris_ssu_policy_action_checked(p_action text,p_id uuid,p_reason text default null,p_active uuid default null,p_consultation jsonb default null,p_review_on date default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  q hris.hris_ssu_policy_requests%rowtype;
  s hris.hris_ssu_scenarios%rowtype;
  cfg jsonb; names jsonb; current_id uuid; new_id uuid; next_version int;
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if p_action is null or p_action not in ('submit','approve','return') then raise invalid_parameter_value; end if;
  perform hris.hris_require_wage_permission(case when p_action='submit' then 'policy.manage' else 'policy.decide' end);
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  if p_action<>'submit' then
    select * into q from hris.hris_ssu_policy_requests where id=p_id and status='submitted' for update;
    if not found then raise exception 'hris: Pengajuan sudah diproses atau tidak ditemukan. Muat ulang.'; end if;
    if q.submitted_by=auth.uid() then raise exception 'hris: Pengaju tidak dapat memutuskan pengajuan sendiri.' using errcode='42501'; end if;
    if p_action='return' then
      if p_reason is null or p_reason !~ '[^[:space:]]' or length(p_reason)>1000 then raise exception 'hris: Isi alasan pengembalian (1–1000 karakter).'; end if;
      update hris.hris_ssu_policy_requests set status='returned',reason=btrim(p_reason),decided_by=auth.uid(),decided_at=now() where id=q.id;
      return hris.hris_ssu_policy_board();
    end if;
  end if;
  select * into s from hris.hris_ssu_scenarios where id=coalesce(q.scenario_id,p_id) and archived_at is null for update;
  if not found then raise exception 'hris: Skenario tidak tersedia.'; end if;
  select config into strict cfg from hris.hris_ssu_revisions where revision=s.revision;
  perform hris.hris_validate_ssu(cfg);
  select jsonb_object_agg(id::text,jabatan) into names from public.jabatan;
  if names is null or exists(select from jsonb_each(cfg->'evaluations') e where e.value @> '[null]'::jsonb)
    then raise exception 'hris: Lengkapi evaluasi semua jabatan lalu simpan skenario baru.'; end if;
  if p_action='submit' then
    if exists(select from hris.hris_ssu_policy_requests x left join hris.hris_policy_versions v on v.id=x.policy_id
      where x.scenario_id=s.id and (x.status='submitted' or v.status='active'))
      then raise exception 'hris: Skenario sudah diajukan atau aktif.'; end if;
    if p_consultation is null or jsonb_typeof(p_consultation)<>'object'
      or exists(select from unnest(array['date','representative','suggestions','response','reference']) k
        where jsonb_typeof(p_consultation->k) is distinct from 'string'
        or coalesce(p_consultation->>k,'') !~ '[^[:space:]]' or length(p_consultation->>k)>2000)
      or p_consultation->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (p_consultation->>'date')::date > today then
      raise exception 'hris: Lengkapi catatan konsultasi dan periksa tanggal pertemuan.'; end if;
    if p_review_on is null or not isfinite(p_review_on) or p_review_on<=today then
      raise exception 'hris: Pilih tanggal peninjauan mendatang.'; end if;
    insert into hris.hris_ssu_policy_requests(scenario_id,job_names,consultation,review_on)
      values(s.id,names,jsonb_build_object('date',p_consultation->>'date','representative',p_consultation->>'representative',
        'suggestions',p_consultation->>'suggestions','response',p_consultation->>'response',
        'reference',p_consultation->>'reference'),p_review_on);
  else
    if q.consultation is null or q.review_on is null or q.review_on<=today then
      raise exception 'hris: Kembalikan usulan untuk melengkapi konsultasi dan jadwal tinjauan.'; end if;
    if names is distinct from q.job_names then raise exception 'hris: Jabatan berubah. Kembalikan untuk ditinjau ulang.'; end if;
    select id into current_id from hris.hris_policy_versions where policy_kind='wage_structure' and cabang_id is null and status='active' for update;
    if current_id is distinct from p_active then raise exception 'hris: Kebijakan aktif berubah. Muat ulang dan tinjau kembali.'; end if;
    select coalesce(max(version),0)+1 into next_version from hris.hris_policy_versions where policy_kind='wage_structure' and cabang_id is null;
    update hris.hris_policy_versions set status='superseded',effective_to=greatest(effective_from,today-1) where id=current_id;
    insert into hris.hris_policy_versions(policy_kind,version,label,status,effective_from,parameters,basis_note,created_by,approved_by,approved_at)
      values ('wage_structure',next_version,s.name,'active',today,cfg,'SSU · revisi '||s.revision,q.submitted_by,auth.uid(),now()) returning id into new_id;
    update hris.hris_ssu_policy_requests set status='approved',policy_id=new_id,decided_by=auth.uid(),decided_at=now() where id=q.id;
  end if;
  return hris.hris_ssu_policy_board();
end $$;

-- Klien lama tetap bisa mengembalikan usulan. Pengajuan wajib menyertakan bukti.
create or replace function hris.hris_ssu_policy_action(p_action text,p_id uuid,p_reason text default null,p_active uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog,pg_temp as $$
  select hris.hris_ssu_policy_action_checked(p_action,p_id,p_reason,p_active)
$$;

create or replace function hris.hris_ssu_record_review(p_id uuid,p_revision integer,p_next date,p_note text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform hris.hris_require_wage_permission('policy.manage');
  if p_next is null or not isfinite(p_next) or p_next<=(now() at time zone 'Asia/Jakarta')::date
     or coalesce(p_note,'') !~ '[^[:space:]]' or length(p_note)>2000 then
    raise exception 'hris: Isi catatan dan tanggal tinjauan berikutnya.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  update hris.hris_ssu_policy_requests q set review_on=p_next,review_no=review_no+1,
    review_note=btrim(p_note),reviewed_at=now()
    where q.id=p_id and q.review_no=p_revision and exists(select from hris.hris_policy_versions p
      where p.id=q.policy_id and p.status='active');
  if not found then raise exception 'hris: Kebijakan atau jadwal berubah. Muat ulang.'; end if;
  return hris.hris_ssu_policy_board();
end $$;

create or replace function hris.hris_get_ssu_state()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
  current_row hris.hris_ssu_revisions%rowtype;
begin
  if not hris.hris_session_verified() then raise insufficient_privilege; end if;
  if not manage and not hris.hris_has_permission('policy.read') then
    return jsonb_build_object('canManage',false,'canRead',false,'scenarios','[]'::jsonb);
  end if;
  select * into current_row from hris.hris_ssu_revisions order by revision desc limit 1;
  return jsonb_build_object('canManage',manage,'canRead',true,'revision',coalesce(current_row.revision,0),
    'policyWorkflow',true,
    'activePolicy',(select jsonb_build_object('id',p.id,'name',p.label,'version',p.version,'config',p.parameters,'effective',p.effective_from,'reviewOn',q.review_on)
      from hris.hris_policy_versions p join hris.hris_ssu_policy_requests q on q.policy_id=p.id
      where p.status='active' and p.cabang_id is null and p.policy_kind='wage_structure'),
    'config',current_row.config,'scenarios',coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'revision',s.revision,'config',r.config,'policyStatus',(select coalesce(p.status::text,q.status) from hris.hris_ssu_policy_requests q left join hris.hris_policy_versions p on p.id=q.policy_id where q.scenario_id=s.id order by q.submitted_at desc limit 1))
        order by s.created_at desc,s.id)
      from hris.hris_ssu_scenarios s join hris.hris_ssu_revisions r using(revision)
      where s.archived_at is null),'[]'::jsonb));
end $$;




alter table hris.hris_wage_calculations add column if not exists ssu_check jsonb;
alter table hris.hris_ssu_salary_drafts add column if not exists ssu_fixed numeric(14,2),
  add column if not exists ssu_basis text;

-- Semua angka berasal dari HRIS atau deklarasi eksplisit pengusul.
-- Nilai nol berarti tidak ada tunjangan tetap. Tunjangan tidak tetap tidak dihitung.
create or replace function hris.hris_ssu_check_components(emp uuid,branch uuid,starts date,
  base numeric,fixed numeric,basis text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  r text; m hris.hris_ssu_minimums%rowtype; allowance hris.hris_wage_decisions%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||emp::text,0));
  perform pg_advisory_xact_lock_shared(hashtextextended('hris.ssu.minimum',0));
  select region into r from hris.hris_ssu_employee_regions where pegawai_id=emp;
  select * into m from hris.hris_ssu_minimums where region=r and wage_year=extract(year from starts)
    order by revision desc limit 1;
  if not found then raise exception 'hris: Minimum resmi belum tersedia untuk wilayah dan tahun berlaku. Hubungi pengelola Parameter.'; end if;
  select * into allowance from hris.hris_wage_decisions
    where pegawai_id=emp and component='fixed_allowance' and status='approved'
      and starts between effective_from and coalesce(effective_to,'infinity') for share;
  if found and allowance.cabang_id is distinct from branch then
    raise exception 'hris: Cakupan komponen upah perlu direkonsiliasi.'; end if;
  if base is not null then
    if not(base>0 and base<1e12) or fixed is null or not(fixed>=0 and fixed<1e12 and round(fixed,2)=fixed)
      or coalesce(basis,'') !~ '[^[:space:]]' or length(basis)>500 then
      raise exception 'hris: Isi tunjangan tetap dan dasar verifikasi. Isi 0 hanya jika dipastikan tidak ada.'; end if;
    if allowance.id is not null and allowance.official_salary<>fixed then
      raise exception 'hris: Tunjangan tetap berbeda dari penetapan HRIS. Periksa ulang.'; end if;
    if base+fixed<m.amount then raise exception 'hris: Pokok dan tunjangan tetap di bawah minimum resmi.'; end if;
    if 100*base<75*(base+fixed) then raise exception 'hris: Porsi pokok kurang dari 75 persen.'; end if;
  end if;
  return jsonb_build_object('region',r,'year',m.wage_year,'minimum',m.amount,'revision',m.revision,
    'source',m.source,'floorId',m.id,'registered',allowance.official_salary,'allowanceId',allowance.id,
    'fixed',fixed,'basis',basis);
end $$;
revoke all on function hris.hris_ssu_check_components(uuid,uuid,date,numeric,numeric,text) from public,anon,authenticated;

-- Jalur lama tanpa snapshot tidak dapat mengajukan atau mengesahkan nominal.
create or replace function hris.hris_guard_ssu_components()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare snap jsonb;
begin
  if new.component='base_salary' and ((tg_op='INSERT' and new.status='proposed')
      or (tg_op='UPDATE' and old.status='proposed' and new.status='approved')) then
    select ssu_check into snap from hris.hris_wage_calculations where id=new.calculation_id;
    if snap is null then raise exception 'hris: Komponen belum diverifikasi. Kembalikan dan ajukan ulang melalui formulir terbaru.'; end if;
    if snap is distinct from hris.hris_ssu_check_components(new.pegawai_id,new.cabang_id,new.effective_from,
        new.official_salary,(snap->>'fixed')::numeric,snap->>'basis') then
      raise exception 'hris: Acuan atau tunjangan berubah. Periksa dan ajukan ulang.'; end if;
  end if;
  return new;
end $$;
revoke all on function hris.hris_guard_ssu_components() from public,anon,authenticated;
create or replace trigger hris_ssu_components_guard before insert or update of status on hris.hris_wage_decisions
  for each row execute function hris.hris_guard_ssu_components();

create or replace function hris.hris_ssu_salary_checked(
  p_pegawai_id uuid, p_cabang_id uuid, p_action text default 'load',
  p_revision integer default null, p_effective_on date default null,
  p_amount numeric default null, p_reason text default null, p_expected numeric default null,
  p_fixed numeric default null,p_basis text default null,p_floor uuid default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  draft hris.hris_ssu_salary_drafts%rowtype;
  pending hris.hris_wage_decisions%rowtype;
  previous hris.hris_wage_decisions%rowtype;
  calc jsonb;
  decision uuid;
  reason_text text := nullif(btrim(p_reason),'');
  rejection text;
  snap jsonb;
begin
  perform hris.hris_require_wage_permission('wage.draft',p_cabang_id);
  perform hris.hris_require_permission('wage.nominal.read',p_cabang_id);
  if p_cabang_id is null or not exists (
    select from public.kepegawaian k join public.kepegawaian_cabang l on l.kepegawaian_id=k.id
    where k.id=p_pegawai_id and k.status='active' and l.cabang_id=p_cabang_id
  ) then raise exception 'hris: Pegawai aktif tidak ditemukan di cabang ini.'; end if;
  if p_action is null or p_action not in ('load','save','preview','submit') then
    raise exception 'hris: Tindakan tidak dikenal.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || p_pegawai_id::text,0));
  select * into draft from hris.hris_ssu_salary_drafts
    where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id;
  select * into pending from hris.hris_wage_decisions
    where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id and component='base_salary'
    and status='proposed' order by created_at desc limit 1;
  if p_action='load' then
    select rejection_reason into rejection from hris.hris_wage_decisions
      where id=draft.decision_id and pegawai_id=p_pegawai_id and cabang_id=p_cabang_id and status='rejected';
    return jsonb_build_object('revision',coalesce(draft.revision,0),
      'rejection',rejection,'fixed',draft.ssu_fixed,'basis',draft.ssu_basis,
      'draft',case when draft.id is not null and (draft.decision_id is null or rejection is not null) then
        jsonb_build_object('amount',draft.amount,'date',draft.effective_on,'reason',draft.reason) end,
      'pending',case when pending.id is not null then
        jsonb_build_object('amount',pending.official_salary,'date',pending.effective_from,'reason',pending.reason_for_difference) end,
      'history',coalesce((select jsonb_agg(jsonb_build_object('amount',official_salary,'from',effective_from,'to',effective_to)
        order by effective_from desc) from hris.hris_wage_decisions where pegawai_id=p_pegawai_id
        and cabang_id=p_cabang_id and component='base_salary' and status='approved'),'[]'::jsonb));
  end if;
  if pending.id is not null then raise exception 'hris: Usulan masih menunggu keputusan Direktur.'; end if;
  if p_revision is distinct from coalesce(draft.revision,0) then
    raise exception 'hris: Draf sudah berubah. Tutup dan buka kembali form gaji.';
  end if;
  if p_effective_on is null or not isfinite(p_effective_on) or length(reason_text)>1000 then
    raise exception 'hris: Periksa tanggal berlaku dan panjang alasan.';
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('hris.ssu',0));
  perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||p_pegawai_id::text,0));
  if p_action='preview' then
    calc := hris.hris_wage_inputs(p_pegawai_id,p_cabang_id,p_effective_on);
    return jsonb_build_object('recommended',calc->'recommended','grade',calc->'grade',
      'components',hris.hris_ssu_check_components(p_pegawai_id,p_cabang_id,p_effective_on,null,null,null));
  end if;
  if p_amount is null or p_amount<=0 or p_amount>999999999999.99 or round(p_amount,2)<>p_amount then
    raise exception 'hris: Nominal gaji pokok tidak valid.';
  end if;
  if p_fixed is not null and not(p_fixed>=0 and p_fixed<1e12 and round(p_fixed,2)=p_fixed) or length(p_basis)>500 then
    raise exception 'hris: Periksa nilai tunjangan dan dasar verifikasi.'; end if;
  if p_action='submit' then
    snap:=hris.hris_ssu_check_components(p_pegawai_id,p_cabang_id,p_effective_on,p_amount,p_fixed,p_basis);
    if (snap->>'floorId')::uuid is distinct from p_floor then
      raise exception 'hris: Acuan berubah. Periksa rekomendasi kembali.'; end if;
    if exists(select from hris.hris_wage_decisions where pegawai_id=p_pegawai_id and component='base_salary'
      and status='approved' and (effective_from>=p_effective_on or
      (cabang_id is distinct from p_cabang_id and (effective_to is null or effective_to>=p_effective_on)))) then
      raise exception 'hris: Periode bertabrakan dengan penetapan lain. Periksa cabang dan tanggal mulai revisi.';
    end if;
    select * into previous from hris.hris_wage_decisions where pegawai_id=p_pegawai_id
      and cabang_id=p_cabang_id and component='base_salary' and status='approved'
      and effective_from<p_effective_on and (effective_to is null or effective_to>=p_effective_on);
    calc := hris.hris_calculate_wage(p_pegawai_id,p_cabang_id,p_effective_on);
    if p_expected is distinct from (calc->>'recommended_salary')::numeric then
      raise exception 'hris: Rekomendasi berubah. Periksa ulang sebelum mengajukan.';
    end if;
    update hris.hris_wage_calculations set ssu_check=snap where id=(calc->>'calculation_id')::uuid;
    decision := hris.hris_submit_wage_decision(gen_random_uuid(),(calc->>'calculation_id')::uuid,
      p_amount,reason_text,previous.id);
  end if;
  insert into hris.hris_ssu_salary_drafts(pegawai_id,cabang_id,amount,effective_on,reason,revision,updated_by,decision_id,ssu_fixed,ssu_basis)
    values(p_pegawai_id,p_cabang_id,p_amount,p_effective_on,reason_text,p_revision+1,auth.uid(),decision,p_fixed,p_basis)
    on conflict (pegawai_id,cabang_id) do update set amount=excluded.amount,effective_on=excluded.effective_on,
      reason=excluded.reason,revision=excluded.revision,updated_by=auth.uid(),updated_at=now(),decision_id=excluded.decision_id,
      ssu_fixed=p_fixed,ssu_basis=p_basis;
  return jsonb_build_object('revision',p_revision+1,'submitted',decision is not null);
end $$;

create or replace function hris.hris_ssu_review_queue()
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, pg_temp as $$
declare
  result jsonb;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  with allowed as (
    select id, cabang from public.cabang where hris.hris_has_permission('wage.nominal.read',id)
  )
  select jsonb_build_object(
    'branches',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',cabang) order by cabang,id)
      from allowed),'[]'::jsonb),
    'proposals',coalesce((select jsonb_agg(jsonb_build_object(
      'id',d.id,'branchId',b.id,'branch',b.cabang,'employee',d.employee_name_snapshot,
      'job',c.jabatan_name_snapshot,'grade',d.grade,'effective',d.effective_from,
      'recommended',c.recommended_salary,'amount',d.official_salary,'reason',d.reason_for_difference,
      'components',c.ssu_check,'decisionConflict',hris.hris_ssu_decision_conflict(d.pegawai_id,c.calculated_by),
      'policyVersion',case when c.formula_version='ssu-v2' then p.version end,
      'policyStale',coalesce(c.formula_version<>'ssu-v2' or p.status<>'active' or p.id is null,true),
      'revision',d.supersedes_id is not null,'previous',old.official_salary
    ) order by d.created_at,d.id)
    from allowed b join hris.hris_wage_decisions d on d.cabang_id=b.id
    join hris.hris_wage_calculations c on c.id=d.calculation_id and c.cabang_id=b.id and c.pegawai_id=d.pegawai_id
    left join hris.hris_policy_versions p on p.id=c.policy_version_id
    left join hris.hris_wage_decisions old on old.id=d.supersedes_id and old.cabang_id=b.id
      and old.pegawai_id=d.pegawai_id and old.component=d.component and old.status='approved'
    where d.status='proposed' and d.component='base_salary'),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function hris.hris_ssu_review_queue() from public,anon,authenticated;
grant execute on function hris.hris_ssu_review_queue() to authenticated;

-- Surat hanya untuk pegawai aktif di cabang yang diizinkan. Tidak mengirim data pihak lain.
create or replace function hris.hris_ssu_notice(p_employee uuid,p_branch uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare inputs jsonb; today date:=(now() at time zone 'Asia/Jakarta')::date;
begin
  if p_branch is null or not hris.hris_session_verified() or
     hris.hris_has_permission('wage.nominal.read',p_branch) is not true then raise insufficient_privilege; end if;
  inputs:=hris.hris_wage_inputs(p_employee,p_branch,today);
  return (select jsonb_build_object('employee',inputs->>'employee_name','job',inputs->>'job_name',
     'region',inputs->>'region','grade',inputs->>'grade','minimum',inputs->'range_min',
     'midpoint',inputs->'range_midpoint','maximum',inputs->'range_max','date',today,
     'name',label,'version',version,'effective',effective_from)
    from hris.hris_policy_versions where id=(inputs->>'policy_id')::uuid);
end $$;

revoke all on function hris.hris_ssu_salary(uuid,uuid,text,integer,date,numeric,text,numeric) from public,anon,authenticated;
revoke all on function hris.hris_ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date),
  hris.hris_ssu_policy_action(text,uuid,text,uuid),hris.hris_ssu_policy_board(),
  hris.hris_get_ssu_state(),hris.hris_ssu_record_review(uuid,integer,date,text),
  hris.hris_ssu_minimums_for_year(integer,text,numeric,text,integer),
  hris.hris_ssu_salary_checked(uuid,uuid,text,integer,date,numeric,text,numeric,numeric,text,uuid),
  hris.hris_ssu_notice(uuid,uuid) from public,anon,authenticated;
grant execute on function hris.hris_ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date),
  hris.hris_ssu_policy_action(text,uuid,text,uuid),hris.hris_ssu_policy_board(),
  hris.hris_get_ssu_state(),hris.hris_ssu_record_review(uuid,integer,date,text),
  hris.hris_ssu_minimums_for_year(integer,text,numeric,text,integer),
  hris.hris_ssu_salary_checked(uuid,uuid,text,integer,date,numeric,text,numeric,numeric,text,uuid),
  hris.hris_ssu_notice(uuid,uuid) to authenticated;
create or replace function hris.hris_ssu_system_checks()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  if not exists(select from hris.hris_get_access() where permission in
    ('policy.read','policy.manage','policy.decide','access.manage','wage.draft','wage.decide',
     'wage.nominal.read','manpower.read','manpower.manage','manpower.review','manpower.approve'))
  then raise insufficient_privilege; end if;
  return (
    with tables as (
      select name,to_regclass('hris.hris_'||name) rel from unnest(array[
        'ssu_minimums','ssu_revisions','ssu_scenarios','ssu_policy_requests','ssu_employee_regions','ssu_salary_drafts',
        'policy_versions','wage_decisions','wage_calculations','access_grants','audit_events']) as x(name)
    ), api as (
      select to_regprocedure('hris.hris_'||sig) f from unnest(array[
        'ssu_workspace()','get_ssu_state()','save_ssu_state(integer,jsonb,text,uuid)',
        'ssu_policy_board()','ssu_policy_action(text,uuid,text,uuid)','ssu_readiness()',
        'ssu_salary_checked(uuid,uuid,text,integer,date,numeric,text,numeric,numeric,text,uuid)',
        'ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date)','ssu_notice(uuid,uuid)',
        'ssu_minimums_for_year(integer,text,numeric,text,integer)','ssu_record_review(uuid,integer,date,text)','ssu_review_queue()',
        'approve_wage_decision(uuid)','reject_wage_decision(uuid,text)','get_wage_history(uuid,uuid)']) as x(sig)
    )
    select jsonb_build_object(
      'api',(select bool_and(f is not null and has_function_privilege('authenticated',f,'EXECUTE')
        and not has_function_privilege('anon',f,'EXECUTE')) from api),
      'rls',(select bool_and(c.oid is not null and c.relrowsecurity
        and not has_table_privilege('anon',rel,'SELECT,INSERT,UPDATE,DELETE')
        and not has_table_privilege('authenticated',rel,'SELECT,INSERT,UPDATE,DELETE'))
        from tables left join pg_class c on c.oid=rel),
      'audit',(select bool_and(exists(select from pg_trigger where tgrelid=rel
        and tgenabled in ('O','A') and tgfoid=to_regprocedure('hris.hris_log_audit_event()')))
        from tables where name<>'audit_events'),
      'guard',(select bool_and(exists(select from pg_trigger where tgrelid=to_regclass('hris.hris_wage_decisions')
        and tgenabled in ('O','A') and tgfoid=to_regprocedure('hris.hris_'||fn)))
        from unnest(array['guard_ssu_components()','guard_ssu_wage_decision()','wage_decisions_check_overlap()']) x(fn))
    )
  );
end $$;
revoke all on function hris.hris_ssu_system_checks() from public,anon,authenticated;
grant execute on function hris.hris_ssu_system_checks() to authenticated;

notify pgrst,'reload schema';
commit;
