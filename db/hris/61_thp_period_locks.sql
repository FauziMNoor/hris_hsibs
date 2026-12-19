-- 61 setelah 60. Finalisasi satu cabang/bulan, tanpa pembayaran atau perubahan HIBRO.
begin;

create table if not exists hris.hris_thp_locks (
  id uuid constraint hris_thp_locks_pk primary key default gen_random_uuid(),
  cabang_id uuid not null, branch_name text not null, period date not null,
  locked_by uuid not null, locked_at timestamptz not null default clock_timestamp(),
  basis text not null,
  constraint hris_thp_locks_month unique(cabang_id,period),
  constraint hris_thp_locks_valid check(extract(day from period)=1 and
    basis ~ '[^[:space:]]' and length(basis)<=500)
);
-- Keputusan yang ditunjuk sudah memuat snapshot lengkap. Trigger di bawah
-- membekukan barisnya. Simpan juga pembanding yang tampil saat finalisasi.
create table if not exists hris.hris_thp_locked_items (
  id uuid constraint hris_thp_locked_items_pk primary key default gen_random_uuid(),
  lock_id uuid not null constraint hris_thp_locked_items_parent references hris.hris_thp_locks(id),
  plan_id uuid not null constraint hris_thp_locked_items_plan references hris.hris_thp_plans(id),
  pegawai_id uuid not null, period date not null, previous_total numeric,
  constraint hris_thp_locked_items_month unique(period,pegawai_id)
);
alter table hris.hris_thp_locks enable row level security;
alter table hris.hris_thp_locked_items enable row level security;
revoke all on hris.hris_thp_locks,hris.hris_thp_locked_items from public,anon,authenticated;
create or replace trigger hris_thp_lock_audit after insert on hris.hris_thp_locks
  for each row execute function hris.hris_log_audit_event();
create or replace trigger hris_thp_lock_item_audit after insert on hris.hris_thp_locked_items
  for each row execute function hris.hris_log_audit_event();

-- Berlaku juga untuk RPC lama, termasuk penarikan yang tidak mengambil kunci jadwal.
create or replace function hris.hris_guard_thp_lock()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare b uuid; m date; emp uuid;
begin
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  if tg_op='DELETE' then b:=old.cabang_id; m:=old.period;
  else b:=new.cabang_id; m:=new.period; end if;
  if tg_op='UPDATE' and (old.cabang_id,old.period) is distinct from (b,m)
    then raise exception 'hris: Cabang dan bulan tidak dapat dipindahkan.'; end if;
  if tg_table_name<>'hris_payroll_calendars' then
    emp:=case when tg_op='DELETE' then old.pegawai_id else new.pegawai_id end;
    perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||emp::text,0));
  end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('hris:calendar:'||b::text||m::text,0));
  if exists(select from hris.hris_thp_locks where cabang_id=b and period=m)
     or exists(select from hris.hris_thp_locked_items where pegawai_id=emp and period=m)
    then raise exception 'hris: Periode THP sudah dikunci.'; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function hris.hris_guard_thp_lock() from public,anon,authenticated;
create or replace trigger hris_thp_guard before insert or update or delete on hris.hris_thp_plans
  for each row execute function hris.hris_guard_thp_lock();
create or replace trigger hris_period_guard before insert or update or delete on hris.hris_period_plans
  for each row execute function hris.hris_guard_thp_lock();
create or replace trigger hris_calendar_guard before insert or update or delete on hris.hris_payroll_calendars
  for each row execute function hris.hris_guard_thp_lock();

-- Halaman validasi membaca snapshot yang sama setelah penguncian.
create or replace function hris.hris_period_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select b.id,coalesce(l.branch_name,b.cabang) as name,l.id as "lockId",
      l.id is null and hris.hris_has_permission('wage.draft',b.id) as draft,
      (select jsonb_build_object('id',c.id,'revision',c.revision,'cutoff',c.cutoff,'payDate',c.pay_date,'basis',c.basis)
       from hris.hris_payroll_calendars c where c.cabang_id=b.id and c.period=p_month order by c.revision desc limit 1) as calendar
    from public.cabang b left join hris.hris_thp_locks l on l.cabang_id=b.id and l.period=p_month
    where hris.hris_has_permission('wage.nominal.read',b.id)
  ), employees as (
    select r.*,case when b.calendar is not null then
      hris.hris_period_check(r.id,b.id,p_month,'{"absent":{},"verified":false}') end as checks
    from hris.hris_period_roster(p_month) r join branches b on b.id=r.branch
    where b."lockId" is null and not exists(select from hris.hris_thp_locked_items i
      where i.period=p_month and i.pegawai_id=r.id)
    union all
    select a.pegawai_id,a.employee_name,a.cabang_id,a.items->'checks'
    from branches b join hris.hris_thp_locked_items i on i.lock_id=b."lockId"
      join hris.hris_thp_plans a on a.id=i.plan_id
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',b."lockId" is null and (current_row.id is not null or a.status in ('proposed','draft'))
        and (not exists(select from employees e where e.id=a.pegawai_id and e.branch=a.cabang_id)
          or a.items is distinct from hris.hris_period_check(a.pegawai_id,a.cabang_id,a.period,a.items->'input')),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_period') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_period'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_period_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_period_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;
revoke all on function hris.hris_period_workspace(date) from public,anon,authenticated;
grant execute on function hris.hris_period_workspace(date) to authenticated;

create or replace function hris.hris_thp_workspace(p_month date)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare can_decide boolean:=hris.hris_has_permission('wage.decide');
begin
  if hris.hris_session_verified() is not true or not exists(select from public.cabang b
     where hris.hris_has_permission('wage.nominal.read',b.id)) then raise insufficient_privilege; end if;
  if p_month is null or p_month not between date '2024-01-01' and date '2100-12-01' or extract(day from p_month)<>1
    then raise exception 'hris: Periksa bulan rencana.'; end if;
  return (with branches as (
    select b.id,coalesce(l.branch_name,b.cabang) as name,
      l.id as "lockId",l.locked_at as "lockedAt",can_decide as "canLock",
      l.id is null and hris.hris_has_permission('wage.draft',b.id) as draft
    from public.cabang b left join hris.hris_thp_locks l on l.cabang_id=b.id and l.period=p_month
    where hris.hris_has_permission('wage.nominal.read',b.id)
  ), employees as materialized (
    select r.*,hris.hris_thp_projection(r.id,r.branch,p_month) as projection,
      case when prev.id is not null and (exists(select from hris.hris_thp_locked_items i
        where i.period=prev.period and i.pegawai_id=r.id and i.plan_id=prev.id) or prev.items-'input'=hris.hris_thp_projection(r.id,r.branch,prev.period))
        then prev.total end as previous
    from hris.hris_period_roster(p_month) r join branches b on b.id=r.branch
      left join hris.hris_thp_current prev on prev.pegawai_id=r.id and prev.cabang_id=r.branch
        and prev.period=(p_month-interval '1 month')::date
    where b."lockId" is null and not exists(select from hris.hris_thp_locked_items i
      where i.period=p_month and i.pegawai_id=r.id)
    union all
    select a.pegawai_id,a.employee_name,a.cabang_id,a.items-'input',i.previous_total
    from branches b join hris.hris_thp_locked_items i on i.lock_id=b."lockId"
      join hris.hris_thp_plans a on a.id=i.plan_id
  )
  select jsonb_build_object(
    'month',p_month,'branches',coalesce((select jsonb_agg(b order by b.name,b.id) from branches b),'[]'),
    'employees',coalesce((select jsonb_agg(e order by e.name,e.id) from employees e),'[]'),
    'records',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'employee',a.pegawai_id,'branch',a.cabang_id,'name',a.employee_name,
      'status',case when a.status='approved' and current_row.id is null then 'replaced' else a.status end,
      'stale',(current_row.id is not null or a.status in ('proposed','draft'))
        and (a.items-'input') is distinct from (select e.projection from employees e where e.id=a.pegawai_id and e.branch=a.cabang_id),
      'revision',a.revision,'basis',a.basis,'total',a.total,'items',a.items,
      'previousId',a.previous_id,'correction',a.correction,'rejection',a.rejection,
      'updated',a.updated_at,'ownProposal',a.proposed_by=auth.uid(),
      'canApproveOwn',case when can_decide and a.status='proposed' and a.proposed_by=auth.uid()
        then hris.hris_ssu_salary_exception_allowed(a.pegawai_id,a.proposed_by,a.cabang_id) else false end,
      'recipientConflict',case when can_decide and a.status='proposed'
        then hris.hris_ssu_salary_recipient(a.pegawai_id) else false end,
      'personalGrantId',case when can_decide and a.status='proposed' then
        hris.hris_personal_payroll_grant(a.pegawai_id,a.proposed_by,a.cabang_id,'wage.personal_thp') end,
      'personalApproved',exists(select from hris.hris_access_grants g where g.id=a.self_approval_grant_id
        and g.permission='wage.personal_thp'),
      'selfApproved',a.self_approval_grant_id is not null,
      'selfApprovalReason',case when can_decide or a.decided_by=auth.uid() then a.self_approval_reason end,
      'canDecide',can_decide and a.status='proposed'
        and not hris.hris_ssu_decision_conflict(a.pegawai_id,a.proposed_by)
    ) order by a.updated_at desc,a.id)
    from hris.hris_thp_plans a join branches b on b.id=a.cabang_id
      left join hris.hris_thp_current current_row on current_row.id=a.id
    where a.period=p_month and (a.status<>'draft' or b.draft)),'[]')
  ));
end $$;

create or replace function hris.hris_lock_thp_period(
  p_branch uuid,p_month date,p_expected jsonb,p_basis text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  roster uuid[]; emp uuid; branch_name text; lock_id uuid; workspace jsonb;
  decisions jsonb; n integer;
begin
  perform hris.hris_require_wage_permission('wage.nominal.read',p_branch);
  perform hris.hris_require_permission('wage.decide');
  if current_setting('transaction_isolation')<>'read committed' then
    raise exception 'hris: Gunakan isolasi read committed.'; end if;
  select cabang into branch_name from public.cabang where id=p_branch;
  if branch_name is null or p_month is null or extract(day from p_month)<>1
    or p_month not between date '2024-01-01' and date '2100-12-01'
    then raise exception 'hris: Periksa cabang dan bulan.'; end if;
  if coalesce(p_basis,'') !~ '[^[:space:]]' or length(p_basis)>500 then
    raise exception 'hris: Isi dasar penguncian hingga 500 karakter.'; end if;

  select array_agg(id order by id) into roster from hris.hris_period_roster(p_month) where branch=p_branch;
  if roster is null then raise exception 'hris: Cabang tanpa pegawai tidak dapat dikunci.'; end if;
  foreach emp in array roster loop
    perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||emp::text,0));
  end loop;
  lock table hris.hris_payroll_components in share mode;
  perform pg_advisory_xact_lock(hashtextextended('hris:calendar:'||p_branch::text||p_month::text,0));
  if exists(select from hris.hris_thp_locks where cabang_id=p_branch and period=p_month)
    then raise exception 'hris: Periode THP sudah dikunci.'; end if;
  if exists(select from hris.hris_thp_plans where period=p_month and status in ('draft','proposed')
       and (cabang_id=p_branch or pegawai_id=any(roster)))
    or exists(select from hris.hris_period_plans where period=p_month and status in ('draft','proposed')
       and (cabang_id=p_branch or pegawai_id=any(roster)))
    then raise exception 'hris: Selesaikan draf atau usulan yang masih terbuka.'; end if;

  -- Pakai pemeriksaan 60, termasuk kesesuaian semua sumber dan versi validasi.
  workspace:=hris.hris_thp_workspace(p_month);
  if roster is distinct from (select array_agg((e->>'id')::uuid order by (e->>'id')::uuid)
    from jsonb_array_elements(workspace->'employees') e where e->>'branch'=p_branch::text)
    then raise exception 'hris: Daftar pegawai berubah. Muat ulang.'; end if;
  select jsonb_object_agg(r->>'employee',r->'id'),count(*) into decisions,n
    from jsonb_array_elements(workspace->'records') r
    where r->>'branch'=p_branch::text and r->>'status'='approved' and r->>'stale'='false'
      and r#>>'{items,ready}'='true';
  if n<>cardinality(roster) or n<>(select count(*) from hris.hris_thp_current
      where period=p_month and cabang_id=p_branch)
    then raise exception 'hris: Semua pegawai harus memiliki THP disetujui yang masih sesuai sumber.'; end if;
  if decisions is distinct from p_expected then
    raise exception 'hris: Keputusan THP berubah. Muat ulang dan periksa kembali.'; end if;

  insert into hris.hris_thp_locks(cabang_id,branch_name,period,locked_by,basis)
    values(p_branch,branch_name,p_month,auth.uid(),btrim(p_basis)) returning id into lock_id;
  insert into hris.hris_thp_locked_items(lock_id,plan_id,pegawai_id,period,previous_total)
    select lock_id,(decisions->>(e->>'id'))::uuid,(e->>'id')::uuid,p_month,(e->>'previous')::numeric
    from jsonb_array_elements(workspace->'employees') e where e->>'branch'=p_branch::text;
  return hris.hris_thp_workspace(p_month);
end $$;

-- Baca ulang izin saat mencetak. Tidak mengirim catatan internal, bukti atau pegawai lain.
create or replace function hris.hris_thp_print(p_lock uuid,p_employee uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  if hris.hris_session_verified() is not true then raise insufficient_privilege; end if;
  select jsonb_build_object('branch',l.branch_name,'month',l.period,'lockedAt',l.locked_at,
    'name',a.employee_name,'id',a.id,'items',(a.items-'input'-'checks')||
      jsonb_build_object('checks',jsonb_build_object('anchor',a.items#>'{checks,anchor}',
        'payDate',a.items#>'{checks,payDate}','lines',(select jsonb_agg(jsonb_build_object(
          'kind',x->'kind','amount',x->'amount','info',jsonb_build_object('employee',x#>'{info,employee}')))
          from jsonb_array_elements(a.items#>'{checks,lines}') x))))
    into result
    from hris.hris_thp_locks l join hris.hris_thp_locked_items i on i.lock_id=l.id
      join hris.hris_thp_plans a on a.id=i.plan_id
    where l.id=p_lock and i.pegawai_id=p_employee and hris.hris_has_permission('wage.nominal.read',l.cabang_id);
  if result is null then raise insufficient_privilege; end if;
  return result;
end $$;
revoke all on function hris.hris_thp_workspace(date),hris.hris_lock_thp_period(uuid,date,jsonb,text),
  hris.hris_thp_print(uuid,uuid) from public,anon,authenticated;
grant execute on function hris.hris_thp_workspace(date),hris.hris_lock_thp_period(uuid,date,jsonb,text),
  hris.hris_thp_print(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
