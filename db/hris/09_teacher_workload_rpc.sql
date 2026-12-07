-- D25: input manual jam guru dalam skenario/cabang yang diizinkan.
begin;

-- Sebagian instalasi fondasi sudah punya tabel ini dari migrasi 04.
-- Pertahankan baris yang ada; instalasi fondasi lain membuat tabelnya di sini.
create table if not exists hris.hris_teacher_monthly_workloads (
  id            uuid constraint hris_teacher_monthly_workloads_pkey primary key default gen_random_uuid(),
  scenario_id   uuid not null,
  pegawai_id    uuid not null,
  cabang_id     uuid not null,
  period_month  date not null,
  teaching_hours numeric(10,2) not null,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint hris_teacher_monthly_workloads_month_check
    check (isfinite(period_month) and extract(day from period_month) = 1),
  constraint hris_teacher_monthly_workloads_hours_check
    check (teaching_hours >= 0 and teaching_hours <> 'NaN'::numeric),
  constraint hris_teacher_monthly_workloads_cell_key
    unique (scenario_id, period_month, cabang_id, pegawai_id),
  constraint hris_teacher_monthly_workloads_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete restrict
);

alter table hris.hris_teacher_monthly_workloads enable row level security;
alter table hris.hris_teacher_monthly_workloads add column if not exists employee_name_snapshot text;
revoke all on hris.hris_teacher_monthly_workloads from public, anon, authenticated;

create or replace trigger hris_trg_teacher_monthly_workloads_touch
  before update on hris.hris_teacher_monthly_workloads
  for each row execute function hris.hris_set_updated_at();

create or replace trigger hris_trg_audit
  after insert or update or delete on hris.hris_teacher_monthly_workloads
  for each row execute function hris.hris_log_audit_event();

comment on table hris.hris_teacher_monthly_workloads is
  'D25: jam mengajar efektif dalam jam 60 menit, diinput manual per guru/cabang/bulan/skenario. Baris belum ada berarti belum diisi; nol eksplisit diizinkan.';

create function hris.hris_get_manpower_branches()
returns table (cabang_id uuid, nama_cabang text, can_manage boolean)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id, c.cabang::text, hris.hris_has_permission('manpower.manage', c.id)
  from public.cabang c
  where hris.hris_session_verified() and (
    hris.hris_has_permission('manpower.read', c.id)
    or hris.hris_has_permission('manpower.manage', c.id)
  )
  order by c.cabang, c.id;
$$;

create function hris.hris_require_manpower_read(p_cabang_id uuid)
returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_cabang_id is null or not hris.hris_session_verified() or not (
    hris.hris_has_permission('manpower.read', p_cabang_id)
    or hris.hris_has_permission('manpower.manage', p_cabang_id)
  ) then
    raise exception 'hris: cabang tidak dapat diakses' using errcode = '42501';
  end if;
end;
$$;

create function hris.hris_get_teacher_scenarios(p_cabang_id uuid)
returns table (scenario_id uuid, name text, horizon_start date, horizon_end date, status text)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  return query
    select s.id, s.name, s.horizon_start, s.horizon_end, s.status::text
    from hris.hris_planning_scenarios s
    where s.cabang_id = p_cabang_id and s.bidang_id is null
    order by s.horizon_start desc, s.name, s.id;
end;
$$;

create function hris.hris_create_teacher_scenario(p_cabang_id uuid, p_name text, p_start_month date)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_name text := nullif(btrim(p_name), '');
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  perform hris.hris_require_permission('manpower.manage', p_cabang_id);
  if v_name is null or length(v_name) > 120 or p_start_month is null
     or not isfinite(p_start_month) or extract(day from p_start_month) <> 1
     or not exists (select 1 from public.cabang c where c.id = p_cabang_id) then
    raise exception 'hris: isi nama dan bulan awal skenario yang valid' using errcode = '22023';
  end if;
  insert into hris.hris_planning_scenarios
    (name, cabang_id, horizon_start, horizon_end, created_by)
  values (v_name, p_cabang_id, p_start_month,
    (p_start_month + interval '12 months')::date - 1, auth.uid())
  on conflict (name, cabang_id) do nothing returning id into v_id;
  if v_id is null then
    select s.id into v_id from hris.hris_planning_scenarios s
    where s.name = v_name and s.cabang_id = p_cabang_id and s.bidang_id is null
      and s.horizon_start = p_start_month;
  end if;
  if v_id is null then
    raise exception 'hris: nama skenario sudah dipakai' using errcode = '23505';
  end if;
  return v_id;
end;
$$;

create function hris.hris_get_teacher_workloads(p_cabang_id uuid, p_scenario_id uuid, p_month date)
returns table (pegawai_id uuid, employee_name text, teaching_hours numeric, note text, eligible boolean)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  if p_month is null or not isfinite(p_month) or extract(day from p_month) <> 1
     or not exists (
       select 1 from hris.hris_planning_scenarios s where s.id = p_scenario_id
         and s.cabang_id = p_cabang_id and s.bidang_id is null
         and p_month between s.horizon_start and s.horizon_end
     ) then
    raise exception 'hris: bulan atau skenario tidak tersedia untuk cabang' using errcode = '22023';
  end if;
  return query with eligible_staff as (
    select k.id, k.nama_lengkap::text as name from public.kepegawaian k
    where k.status = 'active' and exists (
      select 1 from public.kepegawaian_cabang c
      where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
    )
  ), month_workloads as (
    select w.* from hris.hris_teacher_monthly_workloads w
    where w.scenario_id = p_scenario_id and w.cabang_id = p_cabang_id and w.period_month = p_month
  )
  select coalesce(e.id, w.pegawai_id), coalesce(e.name, w.employee_name_snapshot),
    w.teaching_hours, w.note, e.id is not null
  from eligible_staff e full join month_workloads w on w.pegawai_id = e.id
  order by 2 nulls last, 1;
end;
$$;

create function hris.hris_save_teacher_workload(
  p_cabang_id uuid, p_scenario_id uuid, p_month date, p_pegawai_id uuid,
  p_teaching_hours numeric, p_note text default null
)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_name text;
  v_note text := nullif(btrim(p_note), '');
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  perform hris.hris_require_permission('manpower.manage', p_cabang_id);
  if p_month is null or not isfinite(p_month) or extract(day from p_month) <> 1
     or p_teaching_hours is null or p_teaching_hours < 0 or p_teaching_hours > 99999999.99
     or p_teaching_hours <> round(p_teaching_hours, 2) or length(v_note) > 1000 then
    raise exception 'hris: bulan, jumlah jam, atau catatan tidak valid' using errcode = '22023';
  end if;

  perform 1 from hris.hris_planning_scenarios s where s.id = p_scenario_id
    and s.cabang_id = p_cabang_id and s.bidang_id is null and s.status = 'draft'
    and p_month between s.horizon_start and s.horizon_end for share;
  if not found then
    raise exception 'hris: hanya skenario draft dalam cakupan bulan dan cabang yang dapat diubah'
      using errcode = '23514';
  end if;
  select k.nama_lengkap into v_name from public.kepegawaian k
  where k.id = p_pegawai_id and k.status = 'active' and exists (
    select 1 from public.kepegawaian_cabang c
    where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
  );
  if not found then
    raise exception 'hris: pegawai aktif tidak ditemukan dalam cabang' using errcode = '22023';
  end if;

  insert into hris.hris_teacher_monthly_workloads as w
    (scenario_id, cabang_id, period_month, pegawai_id, teaching_hours, note, employee_name_snapshot)
  values (p_scenario_id, p_cabang_id, p_month, p_pegawai_id, p_teaching_hours, v_note, v_name)
  on conflict (scenario_id, period_month, cabang_id, pegawai_id) do update
    set teaching_hours = excluded.teaching_hours, note = excluded.note
  where (w.teaching_hours, w.note) is distinct from (excluded.teaching_hours, excluded.note);
end;
$$;

revoke all on function hris.hris_require_manpower_read(uuid),
  hris.hris_get_manpower_branches(), hris.hris_get_teacher_scenarios(uuid),
  hris.hris_create_teacher_scenario(uuid, text, date), hris.hris_get_teacher_workloads(uuid, uuid, date),
  hris.hris_save_teacher_workload(uuid, uuid, date, uuid, numeric, text)
  from public, anon, authenticated;
grant execute on function hris.hris_get_manpower_branches(), hris.hris_get_teacher_scenarios(uuid),
  hris.hris_create_teacher_scenario(uuid, text, date), hris.hris_get_teacher_workloads(uuid, uuid, date),
  hris.hris_save_teacher_workload(uuid, uuid, date, uuid, numeric, text)
  to authenticated;

commit;
