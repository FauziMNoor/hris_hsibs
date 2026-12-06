-- ============================================================================
-- HRIS HSIBoardingSchool
-- 03 — Perhitungan upah dan penetapan resmi
-- ============================================================================
-- Dua hal berbeda dan tidak boleh dicampur:
--   * hris_wage_calculations = rekomendasi mesin (bukan gaji resmi)
--   * hris_wage_decisions    = penetapan Direktur (gaji resmi, beralasan)
-- Revisi membuat keputusan baru bertanggal berlaku; histori tidak ditimpa.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- Rekomendasi upah (draft)
-- ---------------------------------------------------------------------------
create table if not exists hris.hris_wage_calculations (
  id                    uuid primary key default gen_random_uuid(),
  pegawai_id            uuid,
  employee_name_snapshot text not null,
  cabang_id             uuid,
  jabatan_id            uuid,
  jabatan_name_snapshot text,
  job_evaluation_id     uuid,
  policy_version_id     uuid,
  calculated_at         timestamptz not null default now(),
  calculated_by         uuid,
  education_level       text,
  education_rate        numeric(6,4),
  years_of_service      numeric(5,2),
  service_basis_date    date,
  grade                 text,
  range_min             numeric(14,2),
  range_midpoint        numeric(14,2),
  range_max             numeric(14,2),
  recommended_salary    numeric(14,2),
  current_salary        numeric(14,2),
  salary_status         text,
  result_status         hris.hris_result_status not null default 'incomplete',
  reasons               jsonb not null default '[]'::jsonb,
  formula_version       text not null,
  input_hash            text not null,
  is_stale              boolean not null default false,
  constraint hris_wage_calculations_grade_check
    check (grade is null or grade in ('I','II','III','IV','V')),
  constraint hris_wage_calculations_status_check
    check (salary_status is null or salary_status in ('SESUAI','DI BAWAH SKALA','DI ATAS RENTANG')),
  constraint hris_wage_calculations_years_check
    check (years_of_service is null or years_of_service >= 0),
  constraint hris_wage_calculations_amount_check
    check (recommended_salary is null or recommended_salary > 0),
  constraint hris_wage_calculations_evaluation_fkey
    foreign key (job_evaluation_id) references hris.hris_job_evaluations(id) on delete set null,
  constraint hris_wage_calculations_policy_fkey
    foreign key (policy_version_id) references hris.hris_policy_versions(id) on delete restrict
);

create index if not exists hris_idx_wage_calculations_employee
  on hris.hris_wage_calculations (pegawai_id, calculated_at desc);

create index if not exists hris_idx_wage_calculations_current
  on hris.hris_wage_calculations (pegawai_id, cabang_id)
  where (not is_stale);

comment on table hris.hris_wage_calculations is
  'Rekomendasi mesin upah. Menyimpan snapshot pendidikan, masa kerja, jabatan, grade, rentang, versi formula, dan hash input. Bukan penetapan resmi.';

comment on column hris.hris_wage_calculations.input_hash is
  'Hash input perhitungan. Penetapan wajib menolak draft basi bila input berubah tanpa hitung ulang.';

-- ---------------------------------------------------------------------------
-- Penetapan resmi (keputusan Direktur)
-- ---------------------------------------------------------------------------
create table if not exists hris.hris_wage_decisions (
  id                    uuid primary key default gen_random_uuid(),
  pegawai_id            uuid not null,
  employee_name_snapshot text not null,
  cabang_id             uuid,
  component             hris.hris_wage_component not null default 'base_salary',
  official_salary       numeric(14,2) not null,
  calculation_id        uuid,
  grade                 text,
  effective_from        date not null,
  effective_to          date,
  status                hris.hris_decision_status not null default 'draft',
  reason_for_difference text,
  decided_by            uuid,
  decided_at            timestamptz,
  supersedes_id         uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint hris_wage_decisions_amount_check check (official_salary > 0),
  constraint hris_wage_decisions_period_check
    check (effective_to is null or effective_to >= effective_from),
  constraint hris_wage_decisions_grade_check
    check (grade is null or grade in ('I','II','III','IV','V')),
  constraint hris_wage_decisions_approved_check check (
    status <> 'approved'
    or (decided_by is not null and decided_at is not null and calculation_id is not null)
  ),
  constraint hris_wage_decisions_calculation_fkey
    foreign key (calculation_id) references hris.hris_wage_calculations(id) on delete restrict,
  constraint hris_wage_decisions_supersedes_fkey
    foreign key (supersedes_id) references hris.hris_wage_decisions(id) on delete set null
);

create index if not exists hris_idx_wage_decisions_employee
  on hris.hris_wage_decisions (pegawai_id, component, effective_from desc);

create index if not exists hris_idx_wage_decisions_effective
  on hris.hris_wage_decisions (cabang_id, effective_from desc)
  where (status = 'approved');

comment on table hris.hris_wage_decisions is
  'Penetapan upah resmi oleh Direktur. Boleh berbeda dari rekomendasi mesin, tetapi alasan selisih wajib disimpan.';

-- Larangan periode tumpang tindih untuk keputusan yang sudah approved.
-- Sengaja memakai trigger (bukan exclusion constraint) agar tidak bergantung
-- pada ekstensi btree_gist di proyek bersama HIBRO.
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
    and p.cabang_id is not distinct from new.cabang_id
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

drop trigger if exists hris_trg_wage_decisions_overlap on hris.hris_wage_decisions;
create trigger hris_trg_wage_decisions_overlap
  before insert or update or delete on hris.hris_wage_decisions
  for each row execute function hris.hris_wage_decisions_check_overlap();

drop trigger if exists hris_trg_wage_decisions_touch on hris.hris_wage_decisions;
create trigger hris_trg_wage_decisions_touch
  before update on hris.hris_wage_decisions
  for each row execute function hris.hris_set_updated_at();

alter table hris.hris_wage_calculations enable row level security;
alter table hris.hris_wage_decisions enable row level security;
revoke all on function hris.hris_wage_decisions_check_overlap() from public, anon, authenticated;
commit;
