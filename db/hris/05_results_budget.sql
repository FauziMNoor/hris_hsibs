-- ============================================================================
-- HRIS HSIBoardingSchool
-- 05 — Hasil kebutuhan/gap dan anggaran upah
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Hasil kebutuhan tenaga per bulan
-- ---------------------------------------------------------------------------
create table if not exists hris.hris_staffing_results (
  id                 uuid primary key default gen_random_uuid(),
  scenario_id        uuid not null,
  calculated_at      timestamptz not null default now(),
  calculated_by      uuid,
  month              date not null,
  cabang_id          uuid,
  service_key        text not null,
  pool_key           text not null default '-',
  requirement_kind   hris.hris_requirement_kind not null,
  exact_fte          numeric(10,4),
  required_headcount integer,
  required_hours     numeric(12,2),
  available_headcount integer,
  available_fte      numeric(10,4),
  gap_fte            numeric(10,4),
  gap_headcount      integer,
  first_gap_month    date,
  recruit_start_month date,
  status             hris.hris_result_status not null default 'incomplete',
  reasons            jsonb not null default '[]'::jsonb,
  formula_version    text not null,
  input_hash         text not null,
  is_stale           boolean not null default false,
  constraint hris_staffing_results_month_check
    check (extract(day from month) = 1),
  constraint hris_staffing_results_counts_check
    check (
      (required_headcount is null or required_headcount >= 0)
      and (available_headcount is null or available_headcount >= 0)
      and (required_hours is null or required_hours >= 0)
    ),
  constraint hris_staffing_results_status_check
    check (status <> 'ok' or required_headcount is not null),
  constraint hris_staffing_results_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete cascade
);

create unique index if not exists hris_uq_staffing_results_cell
  on hris.hris_staffing_results (scenario_id, month, cabang_id, service_key, pool_key)
  nulls not distinct
  where (not is_stale);

create index if not exists hris_idx_staffing_results_gap
  on hris.hris_staffing_results (scenario_id, month)
  where (gap_headcount > 0);

comment on table hris.hris_staffing_results is
  'Kebutuhan eksak, eksisting teralokasi, gap, bulan kebutuhan pertama, dan tanggal mulai rekrut (kebutuhan - lead time). Input kurang => incomplete, bukan nol.';

comment on column hris.hris_staffing_results.gap_headcount is
  'Tambahan orang yang layak dialokasikan. max(0, kebutuhan - tersedia) hanya sah bila satuan dan kompetensi sama.';

-- ---------------------------------------------------------------------------
-- Anggaran upah per baris per bulan
-- ---------------------------------------------------------------------------
create table if not exists hris.hris_budget_lines (
  id                   uuid primary key default gen_random_uuid(),
  scenario_id          uuid not null,
  month                date not null,
  cabang_id            uuid,
  pegawai_id           uuid,
  vacancy_ref          text,
  grade                text,
  source               hris.hris_budget_source not null,
  base_salary          numeric(14,2),
  fixed_allowance      numeric(14,2),
  thr                  numeric(14,2),
  employer_contribution numeric(14,2),
  recruitment_cost     numeric(14,2),
  total_cost           numeric(14,2) generated always as (
    case when status = 'ok' then
      base_salary + fixed_allowance + thr + employer_contribution + recruitment_cost
    end
  ) stored,
  proration_days       integer,
  status               hris.hris_result_status not null default 'incomplete',
  missing_components   hris.hris_budget_component[] not null default '{}',
  assumption_note      text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint hris_budget_lines_month_check check (extract(day from month) = 1),
  constraint hris_budget_lines_grade_check
    check (grade is null or grade in ('I','II','III','IV','V')),
  constraint hris_budget_lines_amount_check check (
    (base_salary is null or base_salary >= 0)
    and (fixed_allowance is null or fixed_allowance >= 0)
    and (thr is null or thr >= 0)
    and (employer_contribution is null or employer_contribution >= 0)
    and (recruitment_cost is null or recruitment_cost >= 0)
  ),
  constraint hris_budget_lines_proration_check
    check (proration_days is null or proration_days between 0 and 31),
  constraint hris_budget_lines_subject_check
    check ((pegawai_id is null) <> (vacancy_ref is null)),
  constraint hris_budget_lines_complete_check
    check (status <> 'ok' or (
      cardinality(missing_components) = 0 and base_salary is not null
      and fixed_allowance is not null and thr is not null
      and employer_contribution is not null and recruitment_cost is not null
    )),
  constraint hris_budget_lines_official_check
    check (source <> 'official_decision' or pegawai_id is not null),
  constraint hris_budget_lines_scenario_fkey
    foreign key (scenario_id) references hris.hris_planning_scenarios(id) on delete cascade
);

create index if not exists hris_idx_budget_lines_scenario_month
  on hris.hris_budget_lines (scenario_id, month, cabang_id);

create unique index if not exists hris_uq_budget_lines_employee
  on hris.hris_budget_lines (scenario_id, month, pegawai_id)
  nulls not distinct
  where (pegawai_id is not null);

create unique index if not exists hris_uq_budget_lines_vacancy
  on hris.hris_budget_lines (scenario_id, month, vacancy_ref)
  nulls not distinct
  where (vacancy_ref is not null);

comment on table hris.hris_budget_lines is
  'Biaya per pegawai/lowongan per bulan. Orang dibayar sekali walau multi-unit. Komponen belum ditetapkan masuk missing_components dan status incomplete, bukan nol.';

comment on column hris.hris_budget_lines.source is
  'official_decision = keputusan Direktur; contract_baseline = kontrak HIBRO setelah komponen dikonfirmasi; vacancy_assumption = tarif asumsi lowongan (mis. midpoint).';

drop trigger if exists hris_trg_budget_lines_touch on hris.hris_budget_lines;
create trigger hris_trg_budget_lines_touch
  before update on hris.hris_budget_lines
  for each row execute function hris.hris_set_updated_at();

alter table hris.hris_staffing_results enable row level security;
alter table hris.hris_budget_lines enable row level security;
commit;
