-- ============================================================================
-- HRIS HSIBoardingSchool
-- 01 — Fondasi: schema, enum, helper, mandat akses
-- ============================================================================
-- Aturan proyek:
--  * Semua objek berada di schema `hris` dan berawalan `hris_`.
--  * Migrasi ini TIDAK mengubah tabel/objek HIBRO di schema `public`.
--    ID HIBRO disimpan tanpa foreign key lintas skema.
--  * Prasyarat: PostgreSQL 15+ (dipakai `NULLS NOT DISTINCT`).
--  * Instalasi baru: gagal bila schema hris sudah ada.
-- ============================================================================

begin;

set local lock_timeout = '5s';
create schema hris;
revoke all on schema hris from public, anon, authenticated;
alter default privileges in schema hris
  revoke all on tables from public, anon, authenticated;

comment on schema hris is
  'Skema HRIS HSIBoardingSchool. Semua objek berawalan hris_ dan tidak mengubah skema public (HIBRO).';

-- ---------------------------------------------------------------------------
-- Enum
-- ---------------------------------------------------------------------------
create type hris.hris_policy_kind as enum (
  'wage_structure', 'wage_scale', 'staffing_rule', 'capacity',
  'education_mapping', 'pooling', 'budget_assumption', 'shift_rule'
);
create type hris.hris_policy_status as enum ('draft', 'active', 'superseded', 'archived');
create type hris.hris_result_status as enum ('ok', 'incomplete', 'invalid');
create type hris.hris_decision_status as enum ('draft', 'proposed', 'approved', 'rejected', 'superseded');
create type hris.hris_workload_unit as enum ('hour', 'jp', 'session', 'unit');
create type hris.hris_requirement_kind as enum ('ratio', 'workload', 'both');
create type hris.hris_requirement_relation as enum ('max', 'sum');
create type hris.hris_coverage_mode as enum ('total_hours', 'min_per_shift');
create type hris.hris_work_type as enum ('FT', 'PT');
create type hris.hris_population_dimension as enum ('cabang', 'kelas', 'rombel', 'asrama');
create type hris.hris_budget_source as enum (
  'official_decision', 'contract_baseline', 'vacancy_assumption', 'policy_example'
);
create type hris.hris_budget_component as enum (
  'base_salary', 'fixed_allowance', 'thr', 'employer_contribution', 'recruitment'
);
create type hris.hris_wage_component as enum ('base_salary', 'fixed_allowance');
create type hris.hris_audit_action as enum (
  'create', 'update', 'delete', 'approve', 'reject', 'supersede', 'calculate'
);

-- ---------------------------------------------------------------------------
-- Mandat akses (kewenangan terpisah dari role aplikasi)
-- ---------------------------------------------------------------------------
-- permission yang dipakai:
--   policy.read, policy.manage
--   manpower.read, manpower.manage
--   wage.draft, wage.nominal.read, wage.decide
--   budget.read, budget.manage
--   audit.read, access.manage
create table hris.hris_access_grants (
  id          uuid constraint hris_access_grants_pkey primary key default gen_random_uuid(),
  user_id     uuid not null,
  permission  text not null,
  cabang_id   uuid,
  bidang_id   uuid,
  valid_from  date not null default current_date,
  valid_to    date,
  granted_by  uuid,
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  reason      text,
  constraint hris_access_grants_permission_check
    check (permission ~ '^[a-z][a-z0-9_.]*$'),
  constraint hris_access_grants_period_check
    check (valid_to is null or valid_to >= valid_from)
);
alter table hris.hris_access_grants enable row level security;

create index hris_idx_access_grants_user
  on hris.hris_access_grants (user_id, permission);

create unique index hris_uq_access_grants_scope
  on hris.hris_access_grants (user_id, permission, cabang_id, bidang_id)
  nulls not distinct
  where (revoked_at is null);

comment on table hris.hris_access_grants is
  'Mandat kewenangan per pengguna. cabang_id/bidang_id NULL berarti lingkup seluruh lembaga. Fail-closed: tanpa grant = ditolak.';

-- ---------------------------------------------------------------------------
-- Helper
-- ---------------------------------------------------------------------------
create function hris.hris_current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select u.kepegawaian_id
  from public.users_hibro u
  where u.id = auth.uid() and u.is_active is true
  limit 1;
$$;

comment on function hris.hris_current_employee_id() is
  'Join otoritatif auth.uid() -> users_hibro.id -> kepegawaian_id. Bukan pencocokan email.';

create function hris.hris_has_permission(
  p_permission text,
  p_cabang_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from hris.hris_access_grants g
    where g.user_id = auth.uid()
      and g.permission = p_permission
      and g.bidang_id is null
      and g.revoked_at is null
      and g.valid_from <= current_date
      and (g.valid_to is null or g.valid_to >= current_date)
      and (g.cabang_id is null or g.cabang_id = p_cabang_id)
      and hris.hris_current_employee_id() is not null
  );
$$;

comment on function hris.hris_has_permission(text, uuid) is
  'Fail-closed: grant global (cabang_id NULL) berlaku untuk semua cabang; grant cabang hanya untuk cabang itu.';

create function hris.hris_require_permission(
  p_permission text,
  p_cabang_id uuid default null
)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not hris.hris_has_permission(p_permission, p_cabang_id) then
    raise exception 'hris: akses ditolak untuk % pada cabang %',
      p_permission, coalesce(p_cabang_id::text, 'semua')
      using errcode = '42501';
  end if;
end;
$$;

create function hris.hris_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on all functions in schema hris from public, anon, authenticated;
revoke all on all tables in schema hris from public, anon, authenticated;

commit;
