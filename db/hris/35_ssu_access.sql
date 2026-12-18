-- Sesudah 34. Pulihkan batas akses SSU dari migrasi 06 dan 08.
-- Tidak mengubah isi tabel, mandat, HIBRO, OKR atau hak service_role.
begin;
set local lock_timeout = '5s';
do $check$
begin
  if to_regprocedure('hris.hris_ssu_system_checks()') is null then
    raise exception 'Pasang migrasi 34 terlebih dahulu.';
  end if;
end $check$;

revoke all privileges on table
  hris.hris_policy_versions, hris.hris_wage_decisions, hris.hris_wage_calculations,
  hris.hris_access_grants, hris.hris_audit_events,
  hris.hris_grade_ranges, hris.hris_job_evaluations
  from public, anon, authenticated;

-- Pertahankan hak authenticated pada RPC publik yang sudah diberikan di 08.
revoke execute on function
  hris.hris_get_access(), hris.hris_get_wage_branches(),
  hris.hris_get_wage_history(uuid,uuid), hris.hris_get_wage_employees(uuid),
  hris.hris_calculate_wage(uuid,uuid,date),
  hris.hris_submit_wage_decision(uuid,uuid,numeric,text,uuid),
  hris.hris_get_wage_proposals(uuid), hris.hris_get_my_wage_proposals(uuid),
  hris.hris_approve_wage_decision(uuid), hris.hris_reject_wage_decision(uuid,text)
  from public, anon;

revoke execute on function hris.hris_wage_inputs(uuid,uuid,date),
  hris.hris_session_verified(), hris.hris_require_wage_permission(text,uuid)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
