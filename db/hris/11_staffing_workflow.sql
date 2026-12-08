-- Requires the foundations and the verified-session helper from 08.
begin;

create table hris.hris_staffing_proposals (
  id uuid constraint hris_staffing_proposals_pkey primary key,
  cabang_id uuid not null,
  jabatan_id uuid not null,
  year integer not null,
  status text not null default 'draft',
  payload jsonb not null,
  reason text,
  approved_at timestamptz,
  created_by uuid not null,
  constraint hris_staffing_proposals_year_check check (year between 1900 and 9999),
  constraint hris_staffing_proposals_status_check
    check (status in ('draft', 'submitted', 'reviewed', 'approved', 'returned'))
);

create table hris.hris_candidates (
  id uuid constraint hris_candidates_pkey primary key,
  proposal_id uuid not null,
  name text not null,
  stage text not null,
  start_month integer,
  monthly_hours numeric(8,2),
  work_type hris.hris_work_type,
  employee_id uuid,
  note text,
  constraint hris_candidates_proposal_fkey
    foreign key (proposal_id) references hris.hris_staffing_proposals(id),
  constraint hris_candidates_stage_check
    check (stage in ('sourcing','screening','interview','offer','accepted')),
  constraint hris_candidates_start_check check (start_month between 1 and 12),
  constraint hris_candidates_hours_check check (
    (monthly_hours is null and work_type is null)
    or (monthly_hours is not null and monthly_hours > 0 and monthly_hours <= 744 and work_type is not null)
  ),
  constraint hris_candidates_employee_key unique (employee_id)
);

create table hris.hris_staffing_day_allocations (
  id uuid constraint hris_staffing_day_allocations_pkey primary key,
  employee_id uuid not null,
  cabang_id uuid not null,
  jabatan_id uuid not null,
  work_date date not null,
  work_type hris.hris_work_type not null,
  capacity_hours numeric(5,2) not null,
  allocated_hours numeric(5,2) not null,
  source_note text not null,
  constraint hris_staffing_day_allocations_hours_check
    check (capacity_hours between 0.01 and 24 and allocated_hours between 0.01 and capacity_hours),
  constraint hris_staffing_day_allocations_employee_day_scope_key
    unique (employee_id, work_date, cabang_id, jabatan_id)
);

alter table hris.hris_staffing_proposals enable row level security;
alter table hris.hris_candidates enable row level security;
alter table hris.hris_staffing_day_allocations enable row level security;
revoke all on hris.hris_staffing_proposals, hris.hris_candidates, hris.hris_staffing_day_allocations
  from public, anon, authenticated;

create trigger hris_trg_staffing_proposals_audit
after insert or update or delete on hris.hris_staffing_proposals
for each row execute function hris.hris_log_audit_event();

create trigger hris_trg_candidates_audit
after insert or update or delete on hris.hris_candidates
for each row execute function hris.hris_log_audit_event();

create trigger hris_trg_staffing_day_allocations_audit
after insert or update or delete on hris.hris_staffing_day_allocations
for each row execute function hris.hris_log_audit_event();

create function hris.hris_staffing_workspace(p_year integer)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with branches as (
    select c.id, c.cabang,
      hris.hris_has_permission('manpower.manage', c.id) as can_manage,
      hris.hris_has_permission('manpower.review', c.id) as can_review,
      hris.hris_has_permission('manpower.approve', c.id) as can_approve
    from public.cabang c
    where hris.hris_session_verified() and (
      hris.hris_has_permission('manpower.read', c.id)
      or hris.hris_has_permission('manpower.manage', c.id)
      or hris.hris_has_permission('manpower.review', c.id)
      or hris.hris_has_permission('manpower.approve', c.id)
    )
  ),
  tahun_ajaran_list as (
    select id, tahun_ajaran, status, tanggal_mulai, tanggal_selesai
    from public.tahun_ajaran
    order by tahun_ajaran desc
  ),
  proposals as (
    select p.* from hris.hris_staffing_proposals p
    join branches b on b.id = p.cabang_id
    where p.year = p_year
  )
  select jsonb_build_object(
    'branches', coalesce((select jsonb_agg(b order by b.cabang) from branches b), '[]'),
    'tahunAjaran', coalesce((select jsonb_agg(to_jsonb(t)) from tahun_ajaran_list t), '[]'),
    'divisions', coalesce((select jsonb_agg(d.bidang order by d.bidang) from public.bidang d
      where exists (select 1 from branches)), '[]'),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'name', j.jabatan, 'branchId', b.id)
        order by j.jabatan, b.cabang)
      from branches b join public.jabatan j on j.cabang_id is null or j.cabang_id = b.id
    ), '[]'),
    'students', coalesce((
      select jsonb_agg(to_jsonb(t)) from (
        select b.id as branch_id, count(k.id) as total,
          count(k.id) filter (where lower(k.jenis_kelamin::text) = 'laki-laki') as ikhwan,
          count(k.id) filter (where lower(k.jenis_kelamin::text) = 'perempuan') as akhwat
        from branches b left join public.kesiswaan k on k.cabang_id = b.id and k.status = 'aktif'
        group by b.id
      ) t
    ), '[]'),
    'employees', coalesce((
      select jsonb_agg(to_jsonb(e)) from (
        select distinct b.id as branch_id, k.id, k.nama_lengkap as name, k.jabatan_id
        from branches b join public.kepegawaian_cabang l on l.cabang_id = b.id
        join public.kepegawaian k on k.id = l.kepegawaian_id and k.status = 'active'
      ) e
    ), '[]'),
    'plans', coalesce((
      select jsonb_agg(p.payload || jsonb_build_object(
        'id', p.id, 'status', p.status, 'reason', p.reason, 'year', p.year,
        'branchId', p.cabang_id, 'jobId', p.jabatan_id, 'createdByMe', p.created_by = auth.uid()
      ) order by p.approved_at nulls first, p.id) from proposals p
    ), '[]'),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'planId', p.id, 'roleKey', p.payload->>'roleKey', 'role', p.payload->>'role',
        'campus', p.payload->>'campus', 'name', c.name, 'stage', c.stage, 'note', c.note,
        'startMonth', c.start_month, 'employeeId', c.employee_id,
        'monthlyHours', c.monthly_hours, 'workType', c.work_type
      ) order by c.start_month, c.id) from hris.hris_candidates c join proposals p on p.id = c.proposal_id
    ), '[]'),
    'allocations', coalesce((
      select jsonb_agg(to_jsonb(a) || jsonb_build_object('name', k.nama_lengkap))
      from hris.hris_staffing_day_allocations a join branches b on b.id = a.cabang_id
      left join public.kepegawaian k on k.id = a.employee_id
      where a.work_date >= make_date(p_year, 1, 1)
        and a.work_date < make_date(p_year + 1, 1, 1)
    ), '[]')
  );
$$;

create function hris.hris_staffing_action(p_action text, p_id uuid, p_data jsonb)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_plan hris.hris_staffing_proposals%rowtype;
  v_candidate hris.hris_candidates%rowtype;
  v_branch uuid;
  v_job uuid;
  v_employee uuid;
  v_year integer;
  v_start integer;
  v_end integer;
  v_interval integer;
  v_effective integer;
  v_count integer;
  v_role text;
  v_campus text;
  v_date date;
  v_capacity numeric(5,2);
  v_hours numeric(5,2);
  v_used numeric;
  v_expected_capacity numeric;
  v_type hris.hris_work_type;
  v_parameters jsonb;
  v_activity jsonb;
  v_reason text := nullif(btrim(p_data->>'reason'), '');
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;

  if p_action = 'allocation-save' then
    v_branch := (p_data->>'branchId')::uuid;
    v_job := (p_data->>'jobId')::uuid;
    v_employee := (p_data->>'employeeId')::uuid;
    v_date := (p_data->>'workDate')::date;
    v_type := (p_data->>'workType')::hris.hris_work_type;
    v_capacity := (p_data->>'capacityHours')::numeric;
    v_hours := (p_data->>'allocatedHours')::numeric;
    perform hris.hris_require_permission('manpower.manage', v_branch);
    if not coalesce(isfinite(v_date) and v_capacity between 0.01 and 24
      and v_hours between 0.01 and v_capacity and length(btrim(p_data->>'note')) between 1 and 4000, false)
      or not exists (
        select 1 from public.kepegawaian k join public.kepegawaian_cabang c on c.kepegawaian_id = k.id
        where k.id = v_employee and c.cabang_id = v_branch and k.jabatan_id = v_job
      ) then
      raise exception 'hris: alokasi memerlukan pegawai, penugasan, tanggal, jam, dan sumber yang valid'
        using errcode = '22023';
    end if;
    if current_setting('transaction_isolation') <> 'read committed' then
      raise exception 'hris: penyimpanan alokasi memerlukan isolasi read committed';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('hris:day:' || v_employee::text || ':' || v_date::text, 0));
    select coalesce(sum(a.allocated_hours), 0), min(a.capacity_hours)
      into v_used, v_expected_capacity
      from hris.hris_staffing_day_allocations a
      where a.employee_id = v_employee and a.work_date = v_date
        and (a.cabang_id, a.jabatan_id) <> (v_branch, v_job);
    if v_used + v_hours > v_capacity
      or (v_expected_capacity is not null and v_expected_capacity <> v_capacity) then
      raise exception 'hris: konflik alokasi atau kapasitas pegawai pada tanggal yang sama'
        using errcode = '23514';
    end if;
    insert into hris.hris_staffing_day_allocations
      (id, employee_id, cabang_id, jabatan_id, work_date, work_type, capacity_hours, allocated_hours, source_note)
    values (p_id, v_employee, v_branch, v_job, v_date, v_type, v_capacity, v_hours, btrim(p_data->>'note'))
    on conflict on constraint hris_staffing_day_allocations_employee_day_scope_key do update
      set work_type = excluded.work_type, capacity_hours = excluded.capacity_hours,
          allocated_hours = excluded.allocated_hours, source_note = excluded.source_note;
    return;
  end if;

  if p_action in ('create', 'edit') then
    v_branch := (p_data->>'branchId')::uuid;
    v_job := (p_data->>'jobId')::uuid;
    v_year := (p_data->>'year')::integer;
    perform hris.hris_require_permission('manpower.manage', v_branch);
    select j.jabatan, b.cabang into v_role, v_campus
    from public.cabang b join public.jabatan j on j.cabang_id is null or j.cabang_id = b.id
    where b.id = v_branch and j.id = v_job;
    v_start := (p_data#>>'{schedule,startMonth}')::integer;
    v_end := (p_data#>>'{schedule,endMonth}')::integer;
    v_interval := (p_data#>>'{schedule,interval}')::integer;
    v_effective := (p_data->>'effectiveMonth')::integer;
    v_count := (p_data->>'tambahan')::integer;
    if v_role is null or not coalesce(
      v_year between 1900 and 9999 and v_start between 1 and 12
      and v_end between v_start and 12 and v_interval > 0
      and v_effective between v_start and v_end and v_count > 0
      and p_data->>'method' in ('ratio', 'structural', 'workload')
      and length(btrim(p_data->>'owner')) between 1 and 200, false
    ) then
      raise exception 'hris: cakupan, jadwal, dan penanggung jawab usulan wajib valid'
        using errcode = '22023';
    end if;
    p_data := jsonb_build_object(
      'roleKey', v_branch::text || ':' || v_job::text, 'role', v_role, 'campus', v_campus,
      'method', p_data->>'method', 'division', left(p_data->>'division', 200),
      'schedule', jsonb_build_object('startMonth', v_start, 'endMonth', v_end, 'interval', v_interval),
      'effectiveMonth', v_effective, 'tambahan', v_count, 'owner', btrim(p_data->>'owner'),
      'note', left(p_data->>'note', 4000), 'parameters', p_data->'parameters'
    );
    if p_action = 'create' then
      insert into hris.hris_staffing_proposals (id, cabang_id, jabatan_id, year, payload, created_by)
      values (p_id, v_branch, v_job, v_year, p_data, auth.uid())
      on conflict (id) do nothing;
    else
      update hris.hris_staffing_proposals set payload = p_data
      where id = p_id and cabang_id = v_branch and jabatan_id = v_job and year = v_year
        and created_by = auth.uid() and status in ('draft', 'returned');
      if not found then
        raise exception 'hris: usulan tidak dapat diedit' using errcode = '42501';
      end if;
    end if;
    return;
  end if;

  if p_action in ('candidate-stage', 'candidate-link') then
    select * into v_candidate from hris.hris_candidates where id = p_id for update;
    select * into v_plan from hris.hris_staffing_proposals where id = v_candidate.proposal_id for update;
  else
    select * into v_plan from hris.hris_staffing_proposals where id = p_id for update;
  end if;
  if not found then
    raise exception 'hris: usulan tidak tersedia' using errcode = '42501';
  end if;

  case p_action
    when 'submit' then
      perform hris.hris_require_permission('manpower.manage', v_plan.cabang_id);
      if v_plan.created_by = auth.uid() and v_plan.status in ('draft', 'returned') then
        v_parameters := v_plan.payload->'parameters';
        case v_plan.payload->>'method'
          when 'ratio' then
            if not coalesce(jsonb_typeof(v_parameters->'studentsPerStaff') = 'number'
              and (v_parameters->>'studentsPerStaff')::numeric > 0, false) then
              raise exception 'hris: rasio santri belum lengkap' using errcode = '22023';
            end if;
          when 'structural' then
            if not coalesce(jsonb_typeof(v_parameters->'formation') = 'number'
              and (v_parameters->>'formation')::numeric >= 0
              and mod((v_parameters->>'formation')::numeric, 1) = 0, false) then
              raise exception 'hris: formasi harus bilangan bulat nonnegatif' using errcode = '22023';
            end if;
          when 'workload' then
            if jsonb_typeof(v_parameters->'activities') is distinct from 'array'
              or jsonb_array_length(v_parameters->'activities') = 0 then
              raise exception 'hris: isi aktivitas beban kerja' using errcode = '22023';
            end if;
            for v_activity in select value from jsonb_array_elements(v_parameters->'activities') loop
              if not coalesce(length(btrim(v_activity->>'name')) > 0
                and v_activity->>'workType' in ('FT', 'PT')
                and (v_activity->>'hoursPerCycle')::numeric >= 0
                and (v_activity->>'frequencyPerMonth')::numeric >= 0
                and (v_activity->>'startMonth')::integer between 1 and 12
                and (v_activity->>'endMonth')::integer between (v_activity->>'startMonth')::integer and 12
                and (v_activity->>'interval')::integer >= 1
                and (v_parameters#>>array['policy','productivityFactors',v_activity->>'level'])::numeric > 0
                and (not coalesce((v_activity->>'useBuffer')::boolean, false)
                  or (v_parameters#>>'{policy,bufferRate}')::numeric >= 0), false) then
                raise exception 'hris: parameter aktivitas beban kerja belum lengkap' using errcode = '22023';
              end if;
            end loop;
          else
            raise exception 'hris: metode kebutuhan tidak sah' using errcode = '22023';
        end case;
        update hris.hris_staffing_proposals set status = 'submitted' where id = p_id;
        return;
      end if;
    when 'review', 'return' then
      perform hris.hris_require_permission('manpower.review', v_plan.cabang_id);
      if v_plan.status = 'submitted' and v_plan.created_by <> auth.uid()
        and (p_action = 'review' or v_reason is not null) then
        update hris.hris_staffing_proposals
        set status = case when p_action = 'review' then 'reviewed' else 'returned' end,
            reason = left(v_reason, 4000)
        where id = p_id;
        return;
      end if;
    when 'approve' then
      perform hris.hris_require_permission('manpower.approve', v_plan.cabang_id);
      if v_plan.status = 'reviewed' and v_plan.created_by <> auth.uid() then
        update hris.hris_staffing_proposals set status = 'approved', approved_at = now() where id = p_id;
        return;
      end if;
    when 'candidate-create' then
      perform hris.hris_require_permission('manpower.manage', v_plan.cabang_id);
      if length(btrim(p_data->>'name')) between 1 and 200 then
        insert into hris.hris_candidates (id, proposal_id, name, stage, start_month, note, monthly_hours, work_type)
        values ((p_data->>'id')::uuid, p_id, btrim(p_data->>'name'), p_data->>'stage',
          (p_data->>'startMonth')::integer, left(p_data->>'note', 4000),
          (p_data->>'monthlyHours')::numeric, (p_data->>'workType')::hris.hris_work_type)
        on conflict (id) do nothing;
        return;
      end if;
    when 'candidate-stage' then
      perform hris.hris_require_permission('manpower.manage', v_plan.cabang_id);
      if v_candidate.employee_id is null then
        update hris.hris_candidates set stage = p_data->>'stage',
          start_month = (p_data->>'startMonth')::integer where id = p_id;
        return;
      end if;
    when 'candidate-link' then
      perform hris.hris_require_permission('manpower.manage', v_plan.cabang_id);
      v_employee := (p_data->>'employeeId')::uuid;
      if v_candidate.employee_id = v_employee then return; end if;
      if v_candidate.employee_id is null and v_candidate.stage = 'accepted'
        and v_plan.status = 'approved' and exists (
          select 1 from public.kepegawaian k
          join public.kepegawaian_cabang l on l.kepegawaian_id = k.id
          where k.id = v_employee and k.status = 'active' and k.jabatan_id = v_plan.jabatan_id
            and l.cabang_id = v_plan.cabang_id
        ) then
        update hris.hris_candidates set employee_id = v_employee where id = p_id;
        return;
      end if;
    else null;
  end case;
  raise exception 'hris: tindakan tidak sah untuk status atau cakupan saat ini' using errcode = '22023';
end;
$$;

revoke all on function hris.hris_staffing_workspace(integer),
  hris.hris_staffing_action(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function hris.hris_staffing_workspace(integer),
  hris.hris_staffing_action(text, uuid, jsonb) to authenticated;

commit;
