-- Cakupan layanan terpisah dari lokasi dan jam alokasi.
begin;

create table if not exists hris.hris_staffing_allocation_services (
  id uuid default gen_random_uuid() constraint hris_staffing_allocation_services_pkey primary key,
  allocation_id uuid not null,
  cabang_id uuid not null,
  constraint hris_staffing_allocation_services_allocation_fk foreign key (allocation_id)
    references hris.hris_staffing_day_allocations (id) on delete cascade,
  constraint hris_staffing_allocation_services_unique unique (allocation_id, cabang_id)
);
alter table hris.hris_staffing_allocation_services enable row level security;
revoke all on hris.hris_staffing_allocation_services from public, anon, authenticated;

create or replace trigger hris_trg_staffing_allocation_services_audit
after insert or delete on hris.hris_staffing_allocation_services
for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_can_view_staffing_branch(p_branch uuid)
returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select hris.hris_has_permission('manpower.read', p_branch)
    or hris.hris_has_permission('manpower.manage', p_branch)
    or hris.hris_has_permission('manpower.review', p_branch)
    or hris.hris_has_permission('manpower.approve', p_branch);
$$;

create or replace function hris.hris_get_staffing_allocation_services(p_year integer)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with branches as materialized (
    select b.id from public.cabang b
    where hris.hris_session_verified() and hris.hris_can_view_staffing_branch(b.id)
  )
  select coalesce(jsonb_object_agg(allocation_id, branch_ids), '{}'::jsonb)
  from (
    select s.allocation_id, jsonb_agg(s.cabang_id order by s.cabang_id) as branch_ids
    from hris.hris_staffing_day_allocations a
    join branches origin on origin.id = a.cabang_id
    join hris.hris_staffing_allocation_services s on s.allocation_id = a.id
    join branches destination on destination.id = s.cabang_id
    where a.work_date >= make_date(p_year, 7, 1)
      and a.work_date < make_date(p_year + 1, 7, 1)
    group by s.allocation_id
  ) services;
$$;

create or replace function hris.hris_staffing_workspace_with_services(p_year integer)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select hris.hris_staffing_workspace(p_year) || jsonb_build_object(
    'allocationServices', hris.hris_get_staffing_allocation_services(p_year)
  );
$$;

create or replace function hris.hris_save_staffing_allocation_services(
  p_action text, p_id uuid, p_data jsonb
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_origin uuid;
  v_job uuid;
  v_current_id uuid;
  v_branches uuid[];
  v_hidden_branches uuid[];
  v_created_ids uuid[];
  v_result jsonb;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;

  if p_action in ('edit', 'edit-range') then
    v_current_id := p_id;
    select cabang_id, jabatan_id into v_origin, v_job
    from hris.hris_staffing_day_allocations where id = v_current_id;
    if not found then
      raise exception 'hris: alokasi tidak ditemukan atau tidak dapat diubah' using errcode = '42501';
    end if;
  else
    v_origin := (p_data->>'branchId')::uuid;
    v_job := (p_data->>'jobId')::uuid;
  end if;
  perform hris.hris_require_permission('manpower.manage', v_origin);

  if jsonb_typeof(p_data->'serviceBranchIds') is distinct from 'array' then
    raise exception 'hris: daftar cabang yang dilayani wajib berupa array' using errcode = '22023';
  end if;
  v_branches := array(
    select distinct value::uuid from jsonb_array_elements_text(p_data->'serviceBranchIds')
  );
  if exists (
    select 1 from unnest(v_branches) as requested(id)
    where requested.id is null or requested.id = v_origin or not exists (
      select 1 from public.cabang b
      where b.id = requested.id and hris.hris_can_view_staffing_branch(b.id)
    )
  ) then
    raise exception 'hris: cabang layanan tidak valid atau di luar cakupan akses'
      using errcode = '22023';
  end if;

  -- RPC lama tetap memeriksa kapasitas, duplikasi, mandat, dan revisi, serta
  -- memegang kunci pegawai/tanggal sampai transaksi relasi layanan selesai.
  case p_action
    when 'allocation-save' then
      perform hris.hris_staffing_action('allocation-save', p_id, p_data);
      v_created_ids := array[p_id];
    when 'edit' then
      perform hris.hris_staffing_change_allocation('edit', p_id, p_data);
    when 'pattern' then
      v_result := hris.hris_staffing_bulk_allocation(p_data);
    when 'range' then
      v_result := hris.hris_staffing_bulk_allocation_range(p_data);
    when 'edit-range' then
      v_result := hris.hris_staffing_apply_allocation_range(
        p_data || jsonb_build_object('branchId', v_origin, 'jobId', v_job, 'currentId', p_id)
      );
    else
      raise exception 'hris: aksi alokasi tidak sah' using errcode = '22023';
  end case;

  if v_result is not null then
    select array_agg(a.id) into v_created_ids
    from hris.hris_staffing_day_allocations a
    where a.cabang_id = v_origin and a.jabatan_id = v_job
      and a.employee_id = (p_data->>'employeeId')::uuid
      and a.id is distinct from v_current_id
      and a.work_date in (select value::date from jsonb_array_elements_text(p_data->'dates'))
      and a.work_date not in (
        select value::date from jsonb_array_elements_text(v_result->'skippedDates')
      );
  end if;

  -- Ubah hanya tujuan yang boleh dilihat pengguna. Tujuan di luar aksesnya
  -- tetap terpelihara pada alokasi lama dan ikut pada salinan lintas bulan.
  if v_current_id is not null then
    select array_agg(s.cabang_id) into v_hidden_branches
    from hris.hris_staffing_allocation_services s
    where s.allocation_id = v_current_id
      and not coalesce(hris.hris_can_view_staffing_branch(s.cabang_id), false);

    delete from hris.hris_staffing_allocation_services s
    where s.allocation_id = v_current_id and s.cabang_id <> all(v_branches)
      and hris.hris_can_view_staffing_branch(s.cabang_id);

    insert into hris.hris_staffing_allocation_services (allocation_id, cabang_id)
    select v_current_id, id from unnest(v_branches) as destination(id)
    on conflict on constraint hris_staffing_allocation_services_unique do nothing;
  end if;

  insert into hris.hris_staffing_allocation_services (allocation_id, cabang_id)
  select allocation.id, destination.id
  from unnest(v_created_ids) as allocation(id)
  cross join unnest(v_branches || v_hidden_branches) as destination(id);

  return v_result;
end;
$$;

create or replace function hris.hris_staffing_copy_month_allocations(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_year integer := (p_data->>'year')::integer;
  v_job uuid := (p_data->>'jobId')::uuid;
  v_branch uuid := (p_data->>'branchId')::uuid;
  v_from_period text := p_data->>'fromPeriod';
  v_to_period text := p_data->>'toPeriod';
  v_from_start date;
  v_to_start date;
  v_to_end date;
  v_sources jsonb;
  v_lock bigint;
  v_row record;
  v_new_id uuid;
  v_used numeric;
  v_expected_capacity numeric;
  v_created integer := 0;
  v_skipped integer := 0;
  v_skipped_dates date[] := '{}';
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('manpower.manage', v_branch);
  if not coalesce(
    v_year between 1900 and 9999
    and v_from_period ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
    and v_to_period ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'
    and exists (
      select 1 from public.jabatan j
      where j.id = v_job and (j.cabang_id is null or j.cabang_id = v_branch)
    ), false
  ) then
    raise exception 'hris: cakupan salin alokasi tidak valid' using errcode = '22023';
  end if;
  v_from_start := (v_from_period || '-01')::date;
  v_to_start := (v_to_period || '-01')::date;
  v_to_end := (v_to_start + interval '1 month')::date;
  if v_to_start <> (v_from_start + interval '1 month')::date
    or v_from_start < make_date(v_year, 7, 1)
    or v_to_start >= make_date(v_year + 1, 7, 1) then
    raise exception 'hris: salin alokasi hanya untuk bulan berikutnya dalam tahun ajaran yang sama'
      using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penyalinan alokasi memerlukan isolasi read committed';
  end if;

  -- Ambil alokasi dan tujuan layanan dari snapshot yang sama. Daftar ini juga
  -- dipakai untuk mengambil kunci agar semua tanggal tujuan yang ditulis terkunci.
  select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object(
    'target_date', v_to_start + (extract(day from a.work_date)::int - 1),
    'service_branches', array(
      select s.cabang_id from hris.hris_staffing_allocation_services s
      join public.cabang b on b.id = s.cabang_id
      where s.allocation_id = a.id
    )
  )), '[]'::jsonb) into v_sources
  from hris.hris_staffing_day_allocations a
  where a.jabatan_id = v_job and (v_branch is null or a.cabang_id = v_branch)
    and a.work_date >= v_from_start and a.work_date < v_to_start;

  for v_lock in
    select distinct hashtextextended(
      'hris:day:' || s.employee_id::text || ':' || s.target_date::text, 0
    ) as lock_key
    from jsonb_to_recordset(v_sources) as s(employee_id uuid, target_date date)
    where s.target_date < v_to_end
    order by lock_key
  loop
    perform pg_advisory_xact_lock(v_lock);
  end loop;

  for v_row in
    select * from jsonb_to_recordset(v_sources) as s(
      employee_id uuid, cabang_id uuid, jabatan_id uuid, target_date date,
      work_type hris.hris_work_type, capacity_hours numeric, allocated_hours numeric,
      source_note text, service_branches uuid[]
    )
    order by target_date, employee_id, cabang_id, jabatan_id
  loop
    if v_row.target_date >= v_to_end
      or not coalesce(hris.hris_has_permission('manpower.manage', v_row.cabang_id), false) then
      v_skipped := v_skipped + 1;
      if v_row.target_date < v_to_end then
        v_skipped_dates := array_append(v_skipped_dates, v_row.target_date);
      end if;
      continue;
    end if;
    if exists (
      select 1 from hris.hris_staffing_day_allocations a
      where a.employee_id = v_row.employee_id and a.work_date = v_row.target_date
        and a.cabang_id = v_row.cabang_id and a.jabatan_id = v_row.jabatan_id
    ) then
      v_skipped := v_skipped + 1;
      v_skipped_dates := array_append(v_skipped_dates, v_row.target_date);
      continue;
    end if;
    select coalesce(sum(a.allocated_hours), 0), min(a.capacity_hours)
      into v_used, v_expected_capacity
      from hris.hris_staffing_day_allocations a
      where a.employee_id = v_row.employee_id and a.work_date = v_row.target_date;
    if v_used + v_row.allocated_hours > v_row.capacity_hours
      or (v_expected_capacity is not null and v_expected_capacity <> v_row.capacity_hours) then
      v_skipped := v_skipped + 1;
      v_skipped_dates := array_append(v_skipped_dates, v_row.target_date);
      continue;
    end if;
    insert into hris.hris_staffing_day_allocations
      (id, employee_id, cabang_id, jabatan_id, work_date, work_type, capacity_hours, allocated_hours, source_note)
    values (
      gen_random_uuid(), v_row.employee_id, v_row.cabang_id, v_row.jabatan_id,
      v_row.target_date, v_row.work_type, v_row.capacity_hours, v_row.allocated_hours,
      v_row.source_note
    ) returning id into v_new_id;
    insert into hris.hris_staffing_allocation_services (allocation_id, cabang_id)
    select v_new_id, id from unnest(v_row.service_branches) as destination(id);
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object('created', v_created, 'skipped', v_skipped, 'skippedDates', v_skipped_dates);
end;
$$;

revoke all on function hris.hris_can_view_staffing_branch(uuid),
  hris.hris_get_staffing_allocation_services(integer)
  from public, anon, authenticated;
revoke all on function hris.hris_staffing_workspace_with_services(integer),
  hris.hris_save_staffing_allocation_services(text, uuid, jsonb) from public, anon;
grant execute on function hris.hris_staffing_workspace_with_services(integer),
  hris.hris_save_staffing_allocation_services(text, uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
