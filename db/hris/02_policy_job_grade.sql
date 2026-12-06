-- ============================================================================
-- HRIS HSIBoardingSchool
-- 02 — Kebijakan berversi, evaluasi jabatan, rentang grade
-- ============================================================================
-- Tidak ada angka kebijakan yang di-hardcode di sini. Nominal dan rasio masuk
-- ke `parameters` (jsonb) atau tabel turunan, berlabel contoh/resmi.
-- Parameter contoh WAJIB `is_example = true` dan tidak boleh berstatus active.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Versi kebijakan
-- ---------------------------------------------------------------------------
create table if not exists hris.hris_policy_versions (
  id             uuid primary key default gen_random_uuid(),
  policy_kind    hris.hris_policy_kind not null,
  cabang_id      uuid,
  version        integer not null,
  label          text not null,
  status         hris.hris_policy_status not null default 'draft',
  is_example     boolean not null default false,
  effective_from date not null,
  effective_to   date,
  parameters     jsonb not null default '{}'::jsonb,
  basis_note     text,
  created_by     uuid,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  approved_by    uuid,
  approved_at    timestamptz,
  constraint hris_policy_versions_version_check check (version > 0),
  constraint hris_policy_versions_period_check
    check (effective_to is null or effective_to >= effective_from),
  constraint hris_policy_versions_example_check
    check (not (is_example and status = 'active')),
  constraint hris_policy_versions_approval_check
    check (status <> 'active' or (approved_by is not null and approved_at is not null))
);

create unique index if not exists hris_uq_policy_versions_number
  on hris.hris_policy_versions (policy_kind, cabang_id, version)
  nulls not distinct;

create unique index if not exists hris_uq_policy_versions_one_active
  on hris.hris_policy_versions (policy_kind, cabang_id)
  nulls not distinct
  where (status = 'active');

create index if not exists hris_idx_policy_versions_effective
  on hris.hris_policy_versions (policy_kind, effective_from desc);

comment on table hris.hris_policy_versions is
  'Kebijakan berversi (upah, manpower, kapasitas, anggaran). Revisi = versi baru, bukan menimpa histori.';

comment on column hris.hris_policy_versions.parameters is
  'Parameter bergantung policy_kind. Contoh wage_structure: {umk, grade_gap, range_width, tenure_rate, education_rates:{...}}. capacity: {ft_hours_per_day, pt_hours_per_day, effective_days, availability, buffer}.';

drop trigger if exists hris_trg_policy_versions_touch on hris.hris_policy_versions;
create trigger hris_trg_policy_versions_touch
  before update on hris.hris_policy_versions
  for each row execute function hris.hris_set_updated_at();

-- ---------------------------------------------------------------------------
-- Evaluasi jabatan (lima faktor) dan grade
-- ---------------------------------------------------------------------------
-- Nama lima faktor belum disahkan sebagai kebijakan; simpan sebagai label
-- jsonb agar tidak dipaksakan di skema.
create table if not exists hris.hris_job_evaluations (
  id                 uuid primary key default gen_random_uuid(),
  cabang_id          uuid,
  jabatan_id         uuid not null,
  jabatan_name_snapshot text not null,
  factor_labels      jsonb not null default '{}'::jsonb,
  factor_1           smallint not null,
  factor_2           smallint not null,
  factor_3           smallint not null,
  factor_4           smallint not null,
  factor_5           smallint not null,
  weights            jsonb not null default '{}'::jsonb,
  policy_version_id  uuid,
  score              integer not null,
  grade              text not null,
  is_current         boolean not null default true,
  evaluated_at       timestamptz not null default now(),
  evaluated_by       uuid,
  constraint hris_job_evaluations_factor_check check (
    factor_1 between 1 and 5 and factor_2 between 1 and 5 and
    factor_3 between 1 and 5 and factor_4 between 1 and 5 and
    factor_5 between 1 and 5
  ),
  constraint hris_job_evaluations_score_check check (score between 100 and 500),
  constraint hris_job_evaluations_grade_check check (grade in ('I','II','III','IV','V')),
  constraint hris_job_evaluations_policy_fkey
    foreign key (policy_version_id) references hris.hris_policy_versions(id) on delete restrict
);

create unique index if not exists hris_uq_job_evaluations_current
  on hris.hris_job_evaluations (jabatan_id, cabang_id)
  nulls not distinct
  where (is_current);

create index if not exists hris_idx_job_evaluations_grade
  on hris.hris_job_evaluations (grade);

comment on table hris.hris_job_evaluations is
  'Evaluasi jabatan lima faktor. Grade berarti grade jabatan, bukan kelas santri/capaian OKR. Skor = ROUND(100 x SUM(level x bobot), 0).';

create table if not exists hris.hris_grade_ranges (
  id                uuid primary key default gen_random_uuid(),
  policy_version_id uuid not null,
  grade             text not null,
  min_salary        numeric(14,2) not null,
  midpoint_salary   numeric(14,2) not null,
  max_salary        numeric(14,2) not null,
  currency          char(3) not null default 'IDR',
  constraint hris_grade_ranges_grade_check check (grade in ('I','II','III','IV','V')),
  constraint hris_grade_ranges_amount_check
    check (min_salary > 0 and midpoint_salary >= min_salary and max_salary >= midpoint_salary),
  constraint hris_grade_ranges_policy_fkey
    foreign key (policy_version_id) references hris.hris_policy_versions(id) on delete cascade,
  constraint hris_grade_ranges_unique unique (policy_version_id, grade)
);

comment on table hris.hris_grade_ranges is
  'Struktur upah hasil kebijakan: minimum I = UMK cabang; minimum berikutnya dan maksimum mengikuti jarak/lebar yang ditetapkan.';

alter table hris.hris_policy_versions enable row level security;
alter table hris.hris_job_evaluations enable row level security;
alter table hris.hris_grade_ranges enable row level security;
commit;
