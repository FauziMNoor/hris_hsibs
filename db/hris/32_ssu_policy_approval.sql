-- 32 — Persetujuan kebijakan SSU. Jalankan sesudah 31. Tidak mengaktifkan skenario lama.
begin;
do $preflight$
begin
  if to_regprocedure('hris.hris_save_staffing_access_bulk(jsonb)') is null or
     to_regclass('hris.hris_ssu_employee_regions') is null then
    raise exception 'Pasang migrasi 30 dan 31 terlebih dahulu.';
  end if;
end $preflight$;
create or replace function hris.hris_managed_grant(p_permission text, p_branch_id uuid)
returns boolean language sql immutable set search_path = pg_catalog, pg_temp
as $$
  select coalesce(p_permission in ('manpower.read','manpower.manage','manpower.review','manpower.approve','wage.nominal.read','wage.draft')
    or (p_permission in ('policy.read','policy.manage','wage.decide','policy.decide') and p_branch_id is null), false);
$$;

create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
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
      where hris.hris_managed_grant(g.permission,g.cabang_id)
        and g.bidang_id is null and g.revoked_at is null
    ), '[]')
  );
end;
$$;

create or replace function hris.hris_save_staffing_access(
  p_id uuid, p_email text, p_permission text, p_branch_id uuid, p_revoke boolean
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user_id uuid;
  v_grant hris.hris_access_grants%rowtype;
begin
  perform hris.hris_require_access_manager();

  if p_id is not null then
    select * into v_grant
    from hris.hris_access_grants g
    where g.id = p_id and g.revoked_at is null and g.bidang_id is null
      and hris.hris_managed_grant(g.permission,g.cabang_id)
    for update;

    if not found then
      raise exception 'hris: mandat tidak tersedia atau sudah dicabut' using errcode = '22023';
    end if;
  end if;

  if p_revoke then
    if p_id is null then
      raise exception 'hris: pilih mandat yang akan dicabut' using errcode = '22023';
    end if;
    update hris.hris_access_grants set revoked_at = now() where id = v_grant.id;
    return hris.hris_staffing_access_settings();
  end if;

  if not hris.hris_managed_grant(p_permission,p_branch_id) then
    raise exception 'hris: Izin tidak tersedia atau cakupan salah. Kebijakan dan penetapan berlaku untuk seluruh lembaga.' using errcode = '22023';
  end if;
  if p_branch_id is not null and not exists (select 1 from public.cabang where id = p_branch_id) then
    raise exception 'hris: cabang tidak ditemukan' using errcode = '22023';
  end if;

  if p_permission in ('policy.read','policy.manage','wage.nominal.read','wage.draft','wage.decide','policy.decide') and (p_id is null or not exists (
    select from hris.hris_staffing_employee_accounts e where e.user_id=v_grant.user_id
  )) then
    raise exception 'hris: Pilih pegawai aktif dengan akun HIBRO yang terhubung.' using errcode = '22023';
  end if;
  if p_id is null then
    select u.id into strict v_user_id
    from auth.users u
    where lower(u.email) = lower(btrim(p_email));

    insert into hris.hris_access_grants (user_id, permission, cabang_id, granted_by)
    values (v_user_id, p_permission, p_branch_id, auth.uid());
  else
    update hris.hris_access_grants
    set permission = p_permission, cabang_id = p_branch_id
    where id = v_grant.id;
  end if;

  return hris.hris_staffing_access_settings();
exception
  when no_data_found then
    raise exception 'hris: akun login dengan email tersebut tidak ditemukan' using errcode = '22023';
  when too_many_rows then
    raise exception 'hris: email tersebut cocok dengan lebih dari satu akun' using errcode = '22023';
  when unique_violation then
    raise exception 'hris: akun sudah memiliki mandat ini untuk cakupan tersebut' using errcode = '22023';
end;
$$;


create table if not exists hris.hris_ssu_policy_requests (
  id uuid default gen_random_uuid() constraint hris_ssu_policy_requests_pk primary key,
  scenario_id uuid not null constraint hris_ssu_request_scenario references hris.hris_ssu_scenarios(id),
  submitted_by uuid not null default auth.uid(), submitted_at timestamptz not null default now(),
  job_names jsonb not null,
  status text not null default 'submitted',
  reason text, decided_by uuid, decided_at timestamptz,
  policy_id uuid constraint hris_ssu_request_version references hris.hris_policy_versions(id),
  constraint hris_ssu_request_status check (
    (status='submitted' and decided_by is null and decided_at is null and policy_id is null)
    or (decided_by is not null and decided_at is not null and decided_by<>submitted_by
      and ((status='returned' and nullif(btrim(reason),'') is not null and policy_id is null)
        or (status='approved' and policy_id is not null))))
);
create unique index if not exists hris_ssu_request_pending on hris.hris_ssu_policy_requests(scenario_id)
  where status='submitted';
alter table hris.hris_ssu_policy_requests enable row level security;
revoke all on hris.hris_ssu_policy_requests from public,anon,authenticated;
create or replace trigger hris_ssu_request_audit after insert or update or delete on hris.hris_ssu_policy_requests
  for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_ssu_can_archive() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if new.archived_at is not null and exists (
    select from hris.hris_ssu_policy_requests q left join hris.hris_policy_versions p on p.id=q.policy_id
    where q.scenario_id=new.id and (q.status='submitted' or p.status='active')
  ) then raise exception 'hris: Skenario yang diajukan atau aktif tidak dapat diarsipkan.'; end if;
  return new;
end $$;
create or replace trigger hris_ssu_archive_guard before update of archived_at on hris.hris_ssu_scenarios
  for each row execute function hris.hris_ssu_can_archive();

create or replace function hris.hris_ssu_policy_board()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
  decide boolean := hris.hris_has_permission('policy.decide');
begin
  if not hris.hris_session_verified() or not (manage or decide or hris.hris_has_permission('policy.read'))
    then raise insufficient_privilege; end if;
  return jsonb_build_object('canManage',manage,'canDecide',decide,
    'requests',coalesce((
      select jsonb_agg(jsonb_build_object('id',q.id,'scenario',s.id,'name',s.name,'revision',s.revision,
        'config',r.config,'jobs',q.job_names,'mine',q.submitted_by=auth.uid(),
        'submitted',q.submitted_at,'decided',q.decided_at,'reason',q.reason,
        'status',case when p.id is not null then p.status::text else q.status end,
        'version',p.version,'effective',p.effective_from,'policyId',p.id) order by q.submitted_at desc,q.id)
      from hris.hris_ssu_policy_requests q join hris.hris_ssu_scenarios s on s.id=q.scenario_id
      join hris.hris_ssu_revisions r on r.revision=s.revision
      left join hris.hris_policy_versions p on p.id=q.policy_id
    ),'[]'::jsonb));
end $$;

create or replace function hris.hris_ssu_policy_action(p_action text,p_id uuid,p_reason text default null,p_active uuid default null)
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
    insert into hris.hris_ssu_policy_requests(scenario_id,job_names) values(s.id,names);
  else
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
revoke all on function hris.hris_ssu_can_archive(),hris.hris_ssu_policy_board(),hris.hris_ssu_policy_action(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function hris.hris_ssu_policy_board(),hris.hris_ssu_policy_action(text,uuid,text,uuid) to authenticated;

-- Draf kerja terpisah dari versi yang disahkan.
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
    'activePolicy',(select jsonb_build_object('id',p.id,'name',p.label,'version',p.version,'config',p.parameters,'effective',p.effective_from)
      from hris.hris_policy_versions p join hris.hris_ssu_policy_requests q on q.policy_id=p.id
      where p.status='active' and p.cabang_id is null and p.policy_kind='wage_structure'),
    'config',current_row.config,'scenarios',coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'revision',s.revision,'config',r.config,'policyStatus',(select coalesce(p.status::text,q.status) from hris.hris_ssu_policy_requests q left join hris.hris_policy_versions p on p.id=q.policy_id where q.scenario_id=s.id order by q.submitted_at desc limit 1))
        order by s.created_at desc,s.id)
      from hris.hris_ssu_scenarios s join hris.hris_ssu_revisions r using(revision)
      where s.archived_at is null),'[]'::jsonb));
end $$;


alter table hris.hris_wage_calculations drop constraint if exists hris_wage_calculations_grade_check;
alter table hris.hris_wage_calculations add constraint hris_wage_calculations_grade_check
  check (grade is null or grade in ('I','II','III','IV','V') or grade ~ '^G([1-9]|1[0-2])$');
alter table hris.hris_wage_decisions drop constraint if exists hris_wage_decisions_grade_check;
alter table hris.hris_wage_decisions add constraint hris_wage_decisions_grade_check
  check (grade is null or grade in ('I','II','III','IV','V') or grade ~ '^G([1-9]|1[0-2])$');

-- Rekomendasi regional memakai level yang dibekukan pada kebijakan.
create or replace function hris.hris_wage_inputs(p_pegawai_id uuid, p_cabang_id uuid, p_effective_on date)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_employee record;
  v_policy hris.hris_policy_versions%rowtype;
  v_years integer; p jsonb; levels jsonb; region_name text; area_idx int;
  education text; edu_idx int; points int; g int; unit numeric;
  lo numeric; hi numeric; rate numeric; steps int; target numeric;
begin
  if p_pegawai_id is null or p_cabang_id is null or p_effective_on is null
     or not isfinite(p_effective_on) then
    raise exception 'hris: pegawai, cabang, dan tanggal berlaku wajib diisi' using errcode = '22023';
  end if;

  select k.nama_lengkap, k.jabatan_id, j.jabatan, k.tanggal_awal_masuk
    into v_employee
  from public.kepegawaian k
  left join public.jabatan j on j.id = k.jabatan_id
  where k.id = p_pegawai_id and k.status = 'active' and exists (
    select 1 from public.kepegawaian_cabang c
    where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
  );
  if not found then
    raise exception 'hris: pegawai aktif tidak ditemukan dalam cabang' using errcode = '22023';
  end if;
  if v_employee.jabatan is null or v_employee.tanggal_awal_masuk is null
     or not isfinite(v_employee.tanggal_awal_masuk) or v_employee.tanggal_awal_masuk > p_effective_on then
    raise exception 'hris: jabatan atau tanggal awal masuk belum valid' using errcode = '23514';
  end if;


  select v.* into v_policy from hris.hris_policy_versions v join hris.hris_ssu_policy_requests q on q.policy_id=v.id
    where v.policy_kind='wage_structure' and v.cabang_id is null and v.status='active' and not v.is_example
      and p_effective_on between v.effective_from and coalesce(v.effective_to,'infinity');
  if not found then raise exception 'hris: Belum ada kebijakan SSU yang disahkan dan berlaku pada tanggal usulan.'; end if;
  p:=v_policy.parameters->'parameters';
  levels:=v_policy.parameters->'evaluations'->(v_employee.jabatan_id::text);
  select sum(x.level::int*(p->'factors'->(x.i::int-1)->>'w')::int) into points
    from jsonb_array_elements(levels) with ordinality x(level,i);
  select min(i)::int into g from jsonb_array_elements(p->'bounds') with ordinality b(bound,i) where b.bound::int>=points;
  if g is null then raise exception 'hris: Jabatan belum dinilai dalam kebijakan aktif.'; end if;
  select region into region_name from hris.hris_ssu_employee_regions where pegawai_id=p_pegawai_id;
  area_idx:=array_position(array['Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi'],region_name)-1;
  if area_idx is null then raise exception 'hris: Tetapkan wilayah acuan pegawai terlebih dahulu.'; end if;
  with ed as (
    select upper(btrim(jenjang)) as level from public.kepegawaian_pendidikan_formal where kepegawaian_id=p_pegawai_id
  ), ranks as (
    select level,array_position(array['SD','SMP','SMA','SMK','D3','D4','S1','S2','S3'],level) as rank from ed
  )
  select (array_agg(level order by rank desc))[1],
    case when bool_and(rank is not null) then (array[0,0,0,0,1,2,2,3,4])[max(rank)] end
    into education,edu_idx from ranks;
  if edu_idx is null then raise exception 'hris: Pendidikan belum lengkap atau belum dikenali.'; end if;
  v_years:=extract(year from age(p_effective_on,v_employee.tanggal_awal_masuk));
  steps:=least((p->>'limit')::int-1,v_years/(p->>'interval')::int);
  unit:=(p->>'unit')::numeric;
  lo:=ceil((p->'umk'->>area_idx)::numeric/unit)*unit;
  for i in 2..g loop lo:=round(lo*(100+(p->>'gap')::numeric)/(100*unit))*unit; end loop;
  hi:=round(lo*(100+(p->>'width')::numeric)/(100*unit))*unit;
  rate:=(p->'bonus'->>edu_idx)::numeric/100;
  target:=least(hi,round(lo*(1+steps*(p->>'step')::numeric/100+rate)/unit)*unit);
  return jsonb_build_object('employee_name',v_employee.nama_lengkap,'job_name',v_employee.jabatan,
    'job_id',v_employee.jabatan_id,'service_basis_date',v_employee.tanggal_awal_masuk,
    'policy_id',v_policy.id,'grade','G'||g,'region',region_name,'steps',steps,
    'range_min',lo,'range_midpoint',round((lo+hi)/2),'range_max',hi,
    'education',education,'education_rate',rate,'years',v_years,'effective_on',p_effective_on,
    'recommended',target);
end $$;
revoke all on function hris.hris_wage_inputs(uuid,uuid,date) from public,anon,authenticated;

create or replace function hris.hris_calculate_wage(p_pegawai_id uuid, p_cabang_id uuid, p_effective_on date)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_inputs jsonb;
  v_hash text;
  v_calculation hris.hris_wage_calculations%rowtype;
begin
  perform hris.hris_require_wage_permission('wage.draft', p_cabang_id);
  perform hris.hris_require_permission('wage.nominal.read', p_cabang_id);
  v_inputs := hris.hris_wage_inputs(p_pegawai_id, p_cabang_id, p_effective_on);
  v_hash := encode(sha256(convert_to(v_inputs::text, 'UTF8')), 'hex');

  insert into hris.hris_wage_calculations (
    pegawai_id, cabang_id, effective_on, calculated_by, employee_name_snapshot,
    jabatan_id, jabatan_name_snapshot, job_evaluation_id, policy_version_id,
    education_level, education_rate, years_of_service, service_basis_date, grade,
    range_min, range_midpoint, range_max, recommended_salary, result_status, formula_version, input_hash
  ) values (
    p_pegawai_id, p_cabang_id, p_effective_on, auth.uid(), v_inputs ->> 'employee_name',
    (v_inputs ->> 'job_id')::uuid, v_inputs ->> 'job_name',
    (v_inputs ->> 'evaluation_id')::uuid, (v_inputs ->> 'policy_id')::uuid,
    v_inputs ->> 'education', (v_inputs ->> 'education_rate')::numeric,
    (v_inputs ->> 'years')::integer, (v_inputs ->> 'service_basis_date')::date,
    v_inputs ->> 'grade', (v_inputs ->> 'range_min')::numeric,
    (v_inputs ->> 'range_midpoint')::numeric, (v_inputs ->> 'range_max')::numeric,
    (v_inputs ->> 'recommended')::numeric, 'ok', 'ssu-v2', v_hash
  ) returning * into v_calculation;
  return jsonb_build_object('calculation_id', v_calculation.id, 'grade', v_calculation.grade,
    'recommended_salary', v_calculation.recommended_salary, 'effective_on', p_effective_on);
end;
$$;


create or replace function hris.hris_approve_wage_decision(p_decision_id uuid)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_decision hris.hris_wage_decisions%rowtype;
  v_calculation hris.hris_wage_calculations%rowtype;
  v_inputs jsonb;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  select * into v_decision from hris.hris_wage_decisions where id = p_decision_id;
  if not found or not hris.hris_has_permission('wage.nominal.read', v_decision.cabang_id) then
    raise exception 'hris: usulan tidak dapat diakses' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || v_decision.pegawai_id::text, 0));
  select * into strict v_decision from hris.hris_wage_decisions where id = p_decision_id for update;
  if v_decision.status = 'approved' then
    return p_decision_id;
  end if;
  if v_decision.status <> 'proposed' or v_decision.component <> 'base_salary' then
    raise exception 'hris: hanya usulan upah pokok yang dapat ditetapkan' using errcode = '23514';
  end if;

  select * into v_calculation from hris.hris_wage_calculations
    where id = v_decision.calculation_id for share;
  perform pg_advisory_xact_lock_shared(hashtextextended('hris.ssu',0));
  perform pg_advisory_xact_lock(hashtextextended('hris:ssu:region:'||v_decision.pegawai_id::text,0));
  perform 1 from hris.hris_policy_versions where id = v_calculation.policy_version_id for share;
  v_inputs := hris.hris_wage_inputs(v_decision.pegawai_id, v_decision.cabang_id, v_decision.effective_from);
  if v_calculation.effective_on is distinct from v_decision.effective_from
     or v_calculation.formula_version is distinct from 'ssu-v2'
     or v_calculation.input_hash is distinct from encode(sha256(convert_to(v_inputs::text, 'UTF8')), 'hex') then
    raise exception 'hris: input berubah; hitung ulang sebelum menetapkan' using errcode = '23514';
  end if;

  if v_decision.supersedes_id is not null then
    update hris.hris_wage_decisions d set effective_to = v_decision.effective_from - 1
    where d.id = v_decision.supersedes_id and d.pegawai_id = v_decision.pegawai_id
      and d.component = v_decision.component and d.status = 'approved'
      and d.effective_from < v_decision.effective_from
      and (d.effective_to is null or d.effective_to >= v_decision.effective_from);
    if not found then
      raise exception 'hris: keputusan lama tidak dapat digantikan pada tanggal itu' using errcode = '23514';
    end if;
  end if;
  update hris.hris_wage_decisions set status = 'approved', decided_by = auth.uid(), decided_at = now()
    where id = p_decision_id;
  return p_decision_id;
end;
$$;


create or replace function hris.hris_wage_decisions_check_overlap()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_calculation hris.hris_wage_calculations%rowtype;
begin
  if tg_op = 'DELETE' then
    if old.status = 'approved' then
      raise exception 'hris: riwayat penetapan tidak dapat dihapus' using errcode = '23514';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status = 'approved' then
    if (to_jsonb(old) - 'effective_to' - 'updated_at')
         is distinct from (to_jsonb(new) - 'effective_to' - 'updated_at')
       or new.effective_to is null
       or new.effective_to >= coalesce(old.effective_to, 'infinity') then
      raise exception 'hris: penetapan lama hanya dapat diakhiri lebih awal'
        using errcode = '23514';
    end if;
  elsif new.status <> 'approved' then
    return new;
  end if;

  -- The owner can apply drafts in Read Committed. Future RPCs must follow
  -- the same lock discipline when closing an existing decision.
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penetapan upah memerlukan isolasi read committed';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || new.pegawai_id::text, 0));
  if tg_op = 'UPDATE' and old.status = 'approved' then
    return new;
  end if;

  select c.* into v_calculation
  from hris.hris_wage_calculations c
  join hris.hris_policy_versions p on p.id = c.policy_version_id
  where c.id = new.calculation_id and c.pegawai_id = new.pegawai_id
    and c.cabang_id is not distinct from new.cabang_id
    and c.result_status = 'ok' and not c.is_stale
    and p.policy_kind = 'wage_structure' and p.status = 'active' and not p.is_example
    and p.cabang_id is null and c.formula_version='ssu-v2'
    and exists (select from hris.hris_ssu_policy_requests q where q.policy_id=p.id)
    and new.effective_from between p.effective_from and coalesce(p.effective_to, 'infinity')
  for share of c, p;
  if not found or v_calculation.recommended_salary is null then
    raise exception 'hris: kalkulasi resmi yang masih berlaku diperlukan'
      using errcode = '23514';
  end if;
  if new.official_salary <> v_calculation.recommended_salary
     and nullif(btrim(new.reason_for_difference), '') is null then
    raise exception 'hris: alasan selisih upah wajib diisi' using errcode = '23514';
  end if;

  if exists (
    select 1
    from hris.hris_wage_decisions d
    where d.pegawai_id = new.pegawai_id
      and d.component = new.component
      and d.status = 'approved'
      and d.id <> new.id
      and daterange(d.effective_from, coalesce(d.effective_to, 'infinity'::date), '[]')
          && daterange(new.effective_from, coalesce(new.effective_to, 'infinity'::date), '[]')
  ) then
    raise exception
      'hris: periode keputusan upah tumpang tindih untuk pegawai % komponen %',
      new.pegawai_id, new.component
      using errcode = '23P01';
  end if;

  return new;
end;
$$;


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
notify pgrst,'reload schema';
commit;
