-- ============================================================================
-- HRIS HSIBoardingSchool
-- 04 — Skenario manpower, populasi, aturan, beban kerja, shift, kapasitas
-- ============================================================================
-- Prinsip: input kosong / rasio nol / kapasitas nol => `incomplete`/`invalid`,
-- bukan nol. Semua proyeksi membawa scenario_id; populasi aktual tidak ditimpa.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Skenario
-- ---------------------------------------------------------------------------
create table hris.hris_planning_scenarios (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  scenario_type     text not null default 'baseline',
  cabang_id         uuid,
  bidang_id         uuid,
  horizon_start     date not null,
  horizon_end       date not null,
  policy_version_id uuid,
  status            hris.hris_policy_status not null default 'draft',
  assumptions       jsonb not null default '{}'::jsonb,
  note              text,
  created_by        uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint hris_planning_scenarios_type_check
    check (scenario_type in ('baseline','alternative')),
  constraint hris_planning_scenarios_horizon_check
    check (horizon_end >= horizon_start),
  constraint hris_planning_scenarios_policy_fkey
    foreign key (policy_version_id) references hris.hris_policy_versions(id) on delete restrict
);

create unique index hris_uq_planning_scenarios_name
  on hris.hris_planning_scenarios (name, cabang_id) nulls not distinct;

create trigger hris_trg_planning_scenarios_touch
  before update on hris.hris_planning_scenarios
  for each row execute function hris.hris_set_updated_at();

-- ---------------------------------------------------------------------------
-- Snapshot populasi aktual
-- ---------------------------------------------------------------------------
create table hris.hris_population_snapshots (
  id                 uuid primary key default gen_random_uuid(),
  period_month       date not null,
  taken_at           timestamptz not null default now(),
  cabang_id          uuid,
  scope              jsonb not null default '{}'::jsonb,
  source             text not null default 'hibro_snapshot',
  unique_students    integer not null default 0,
  unmapped_students  integer not null default 0,
  quality_status     hris.hris_result_status not null default 'incomplete',
  detail             jsonb not null default '{}'::jsonb,
  taken_by           uuid,
  constraint hris_population_snapshots_month_check
    check (extract(day from period_month) = 1),
  constraint hris_population_snapshots_count_check
    check (unique_students >= 0 and unmapped_students >= 0),
  constraint hris_population_snapshots_source_check
    check (source in ('hibro_snapshot','manual'))
);

create index hris_idx_population_snapshots_period
  on hris.hris_population_snapshots (period_month desc, cabang_id);

comment on table hris.hris_population_snapshots is
  'Bukti populasi pada satu waktu. Santri tanpa relasi dilaporkan di unmapped_students, bukan dibuang.';

-- ---------------------------------------------------------------------------
-- Proyeksi populasi per bulan (asumsi berlabel)
-- ---------------------------------------------------------------------------
create table hris.hris_population_forecasts (
  id              uuid primary key default gen_random_uuid(),
  scenario_id     uuid not null,
  month           date not null,
  cabang_id       uuid,
  dimension       hris.hris_population_dimension not null default 'cabang',
  dimension_id    uuid,
  projected_count integer not null,
  basis           text not null default 'assumption',
  assumption_note text,
  created_at      timestamptz not null default now(),
  constraint hris_population_forecasts_month_check
    check (extract(day from month) = 1),
  constraint hris_population_forecasts_count_check check (projected_count >= 0),
  constraint hris_population_forecasts_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete restrict
);

create unique index hris_uq_population_forecasts_cell
  on hris.hris_population_forecasts (scenario_id, month, cabang_id, dimension, dimension_id)
  nulls not distinct;

-- ---------------------------------------------------------------------------
-- Aturan kebutuhan tenaga
-- ---------------------------------------------------------------------------
create table hris.hris_staffing_rules (
  id                 uuid primary key default gen_random_uuid(),
  policy_version_id  uuid not null,
  service_key        text not null,
  requirement_kind   hris.hris_requirement_kind not null,
  relation           hris.hris_requirement_relation,
  students_per_staff numeric(10,2),
  coverage_mode      hris.hris_coverage_mode not null default 'total_hours',
  volume_unit        hris.hris_workload_unit not null default 'hour',
  pool_keys          text[] not null default array['work_type','cabang','competency']::text[],
  cabang_id          uuid,
  effective_from     date not null default current_date,
  effective_to       date,
  note               text,
  constraint hris_staffing_rules_service_check
    check (service_key ~ '^[a-z][a-z0-9_]*$'),
  constraint hris_staffing_rules_ratio_check
    check (requirement_kind = 'workload' or (students_per_staff is not null and students_per_staff > 0)),
  constraint hris_staffing_rules_relation_check
    check ((requirement_kind = 'both') = (relation is not null)),
  constraint hris_staffing_rules_period_check
    check (effective_to is null or effective_to >= effective_from),
  constraint hris_staffing_rules_policy_fkey
    foreign key (policy_version_id) references hris.hris_policy_versions(id) on delete restrict
);

create unique index hris_uq_staffing_rules_scope
  on hris.hris_staffing_rules (policy_version_id, service_key, cabang_id)
  nulls not distinct;

comment on table hris.hris_staffing_rules is
  'Rasio, minimum per shift, satuan beban, dan kunci pooling. Rasio nol ditolak, bukan dianggap nol orang.';

-- ---------------------------------------------------------------------------
-- Beban kerja
-- ---------------------------------------------------------------------------
create table hris.hris_workload_items (
  id                uuid primary key default gen_random_uuid(),
  scenario_id       uuid not null,
  cabang_id         uuid,
  service_key       text not null,
  activity_key      text not null,
  label             text not null,
  volume            numeric(14,3) not null,
  duration_minutes  numeric(10,2) not null,
  frequency         numeric(10,3) not null default 1,
  unit              hris.hris_workload_unit not null default 'hour',
  active_months     smallint[],
  start_month       smallint,
  end_month         smallint,
  interval_months   smallint,
  productivity_level smallint not null default 1,
  buffer_percent    numeric(6,4) not null default 0,
  competency_key    text,
  pool_key          text,
  note              text,
  constraint hris_workload_items_service_check
    check (service_key ~ '^[a-z][a-z0-9_]*$'),
  constraint hris_workload_items_volume_check check (volume >= 0),
  constraint hris_workload_items_duration_check check (duration_minutes > 0),
  constraint hris_workload_items_frequency_check check (frequency >= 0),
  constraint hris_workload_items_productivity_check
    check (productivity_level in (1,2,3)),
  constraint hris_workload_items_months_check check (
    (active_months is null or active_months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[])
    and (start_month is null or start_month between 1 and 12)
    and (end_month is null or end_month between 1 and 12)
    and (interval_months is null or interval_months > 0)
  ),
  constraint hris_workload_items_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete restrict
);

create index hris_idx_workload_items_scenario
  on hris.hris_workload_items (scenario_id, service_key);

comment on table hris.hris_workload_items is
  'Beban aktivitas: volume x durasi x frekuensi dalam satuan konsisten. Jam per guru dari input manual disimpan di hris_teacher_monthly_workloads.';

-- D25: TU mencatat total jam mengajar per guru, cabang, dan bulan.
create table hris.hris_teacher_monthly_workloads (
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

create trigger hris_trg_teacher_monthly_workloads_touch
  before update on hris.hris_teacher_monthly_workloads
  for each row execute function hris.hris_set_updated_at();

comment on table hris.hris_teacher_monthly_workloads is
  'D25: jam mengajar efektif dalam jam 60 menit, diinput manual per guru/cabang/bulan/skenario. Baris belum ada berarti belum diisi; nol eksplisit diizinkan. Jadwal rombel HIBRO hanya pembanding.';

-- ---------------------------------------------------------------------------
-- Shift (khususnya asrama)
-- ---------------------------------------------------------------------------
create table hris.hris_shifts (
  id               uuid primary key default gen_random_uuid(),
  cabang_id        uuid not null,
  service_key      text not null default 'asrama',
  name             text not null,
  start_time       time not null,
  end_time         time not null,
  is_overnight     boolean not null default false,
  min_staff        integer not null,
  asrama_id        uuid,
  tahun_ajaran_id  uuid,
  effective_from   date not null default current_date,
  effective_to     date,
  is_active        boolean not null default true,
  note             text,
  constraint hris_shifts_service_check
    check (service_key ~ '^[a-z][a-z0-9_]*$'),
  constraint hris_shifts_time_check
    check ((is_overnight and end_time < start_time) or (not is_overnight and end_time > start_time)),
  constraint hris_shifts_min_staff_check check (min_staff >= 1),
  constraint hris_shifts_period_check
    check (effective_to is null or effective_to >= effective_from)
);

create unique index hris_uq_shifts_name
  on hris.hris_shifts (cabang_id, asrama_id, service_key, name, effective_from)
  nulls not distinct;

comment on table hris.hris_shifts is
  'Definisi shift dan minimum petugas hadir bersamaan. Angka shift/jam/minimum adalah parameter yang diisi di aplikasi, bukan hardcode.';

create table hris.hris_shift_assignments (
  id uuid constraint hris_shift_assignments_pkey primary key default gen_random_uuid(),
  scenario_id uuid not null,
  shift_id uuid not null,
  shift_date date not null,
  pegawai_id uuid not null,
  constraint hris_shift_assignments_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete restrict,
  constraint hris_shift_assignments_shift_fkey
    foreign key (shift_id) references hris.hris_shifts(id) on delete restrict,
  constraint hris_shift_assignments_unique unique (scenario_id, shift_id, shift_date, pegawai_id)
);
alter table hris.hris_shift_assignments enable row level security;

comment on column hris.hris_shift_assignments.shift_date is
  'Tanggal mulai kejadian shift, termasuk shift lintas tengah malam. Ini penugasan rencana, bukan bukti hadir.';

-- ---------------------------------------------------------------------------
-- Kapasitas pegawai per bulan
-- ---------------------------------------------------------------------------
create table hris.hris_employee_capacity (
  id               uuid primary key default gen_random_uuid(),
  pegawai_id       uuid not null,
  period_month     date not null,
  cabang_id        uuid,
  work_type        hris.hris_work_type not null,
  contracted_hours numeric(10,2),
  available_hours  numeric(10,2) not null,
  unavailable_hours numeric(10,2) not null default 0,
  source           text not null default 'manual',
  note             text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint hris_employee_capacity_month_check
    check (extract(day from period_month) = 1),
  constraint hris_employee_capacity_hours_check
    check (available_hours >= 0 and unavailable_hours >= 0),
  constraint hris_employee_capacity_source_check
    check (source in ('manual','contract','import')),
  constraint hris_uq_employee_capacity unique (pegawai_id, period_month)
);

create trigger hris_trg_employee_capacity_touch
  before update on hris.hris_employee_capacity
  for each row execute function hris.hris_set_updated_at();

-- ---------------------------------------------------------------------------
-- Alokasi pegawai ke unit/tugas/shift
-- ---------------------------------------------------------------------------
create table hris.hris_allocations (
  id           uuid primary key default gen_random_uuid(),
  scenario_id  uuid not null,
  pegawai_id   uuid not null,
  period_month date not null,
  cabang_id    uuid,
  unit_key     text,
  service_key  text,
  competency_key text,
  shift_id     uuid,
  hours        numeric(10,2) not null,
  fte          numeric(6,4) not null,
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint hris_allocations_month_check check (extract(day from period_month) = 1),
  constraint hris_allocations_hours_check check (hours > 0),
  constraint hris_allocations_fte_check check (fte > 0 and fte <= 1),
  constraint hris_allocations_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete restrict,
  constraint hris_allocations_capacity_fkey
    foreign key (pegawai_id, period_month)
    references hris.hris_employee_capacity (pegawai_id, period_month) on delete restrict,
  constraint hris_allocations_shift_fkey
    foreign key (shift_id) references hris.hris_shifts(id) on delete restrict
);

create index hris_idx_allocations_employee_month
  on hris.hris_allocations (pegawai_id, period_month);

create index hris_idx_allocations_scenario
  on hris.hris_allocations (scenario_id, period_month, service_key);

-- Kapasitas tidak boleh terlampaui; kapasitas belum diisi = tidak boleh dialokasikan.
create function hris.hris_allocations_check_capacity()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_capacity numeric(10,2);
  v_used numeric(10,2);
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: perubahan alokasi memerlukan isolasi read committed';
  end if;

  select c.available_hours
    into v_capacity
  from hris.hris_employee_capacity c
  where c.pegawai_id = new.pegawai_id
    and c.period_month = new.period_month
  for no key update;

  if v_capacity is null then
    raise exception
      'hris: kapasitas pegawai % bulan % cabang % belum diisi; alokasi tidak dapat divalidasi',
      new.pegawai_id, new.period_month, coalesce(new.cabang_id::text, 'semua')
      using errcode = '23514';
  end if;

  select coalesce(sum(a.hours), 0)
    into v_used
  from hris.hris_allocations a
  where a.pegawai_id = new.pegawai_id
    and a.period_month = new.period_month
    and a.scenario_id = new.scenario_id
    and a.id <> new.id;

  if v_used + new.hours > v_capacity then
    raise exception
      'hris: alokasi % jam melebihi kapasitas % jam untuk pegawai % bulan %',
      v_used + new.hours, v_capacity, new.pegawai_id, new.period_month
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger hris_trg_allocations_capacity
  before insert or update on hris.hris_allocations
  for each row execute function hris.hris_allocations_check_capacity();

create trigger hris_trg_allocations_touch
  before update on hris.hris_allocations
  for each row execute function hris.hris_set_updated_at();

create function hris.hris_capacity_check_allocations()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: perubahan kapasitas memerlukan isolasi read committed';
  end if;
  if exists (
    select 1 from hris.hris_allocations a
    where a.pegawai_id = old.pegawai_id and a.period_month = old.period_month
    group by a.scenario_id
    having sum(a.hours) > new.available_hours
  ) then
    raise exception 'hris: kapasitas baru lebih kecil dari alokasi dalam skenario'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger hris_trg_capacity_allocations
  before update of available_hours on hris.hris_employee_capacity
  for each row execute function hris.hris_capacity_check_allocations();

alter table hris.hris_planning_scenarios enable row level security;
alter table hris.hris_population_snapshots enable row level security;
alter table hris.hris_population_forecasts enable row level security;
alter table hris.hris_staffing_rules enable row level security;
alter table hris.hris_workload_items enable row level security;
alter table hris.hris_shifts enable row level security;
alter table hris.hris_employee_capacity enable row level security;
alter table hris.hris_allocations enable row level security;
commit;
