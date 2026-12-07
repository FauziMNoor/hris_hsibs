-- Audit internal. Semua tabel HRIS tetap tertutup sampai RPC tersedia.
begin;

create table hris.hris_audit_events (
  id bigint generated always as identity constraint hris_audit_events_pkey primary key,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid,
  action hris.hris_audit_action not null,
  object_table text not null,
  object_id uuid not null,
  before_data jsonb,
  after_data jsonb,
  constraint hris_audit_events_table_check check (object_table ~ '^hris_[a-z0-9_]+$')
);
alter table hris.hris_audit_events enable row level security;

create index hris_idx_audit_events_object
  on hris.hris_audit_events (object_table, object_id, occurred_at desc);

create function hris.hris_log_audit_event()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_action hris.hris_audit_action;
begin
  if tg_op <> 'INSERT' then v_before := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_after := to_jsonb(new); end if;

  v_action := case
    when tg_op = 'INSERT' then 'create'
    when tg_op = 'DELETE' then 'delete'
    when v_after->>'status' = 'approved'
      and v_before->>'status' is distinct from 'approved' then 'approve'
    when v_after->>'status' = 'rejected'
      and v_before->>'status' is distinct from 'rejected' then 'reject'
    else 'update'
  end;

  insert into hris.hris_audit_events
    (actor_user_id, action, object_table, object_id, before_data, after_data)
  values (
    auth.uid(), v_action, tg_table_name,
    coalesce(v_after->>'id', v_before->>'id')::uuid, v_before, v_after
  );
  return null; -- AFTER trigger
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'hris_access_grants', 'hris_policy_versions', 'hris_job_evaluations',
    'hris_grade_ranges', 'hris_wage_calculations', 'hris_wage_decisions',
    'hris_planning_scenarios', 'hris_population_snapshots', 'hris_population_forecasts',
    'hris_staffing_rules', 'hris_workload_items', 'hris_teacher_monthly_workloads',
    'hris_shifts', 'hris_shift_assignments',
    'hris_employee_capacity',
    'hris_allocations', 'hris_staffing_results', 'hris_budget_lines'
  ] loop
    execute format(
      'create trigger hris_trg_audit after insert or update or delete on hris.%I
       for each row execute function hris.hris_log_audit_event()', t
    );
  end loop;
end;
$$;

revoke all on schema hris from public, anon, authenticated;
revoke all on all tables in schema hris from public, anon, authenticated;
revoke all on all sequences in schema hris from public, anon, authenticated;
revoke all on all functions in schema hris from public, anon, authenticated;
commit;
