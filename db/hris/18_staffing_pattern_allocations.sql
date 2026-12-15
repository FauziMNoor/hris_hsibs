-- Dua perubahan pada pencatatan alokasi harian:
-- 1. Perbaikan bug: aksi `allocation-save` tidak lagi menimpa alokasi lama.
--    Sebelumnya INSERT memakai ON CONFLICT DO UPDATE tanpa cek revisi, sehingga
--    jalur "Tambah" bisa mengubah diam-diam baris yang sudah ada
--    (temuan audit docs/AUDIT-PERENCANAAN-PEGAWAI.md). Sekarang duplikat
--    ditolak dengan pesan agar pengguna memakai tombol Ubah.
-- 2. RPC baru `hris_staffing_bulk_allocation`: mengisi banyak tanggal
--    sekaligus (alokasi berpola) untuk satu pegawai/jabatan/cabang.
--    Tanggal yang sudah tercatat, atau yang membuat total jam pegawai pada
--    hari itu melebihi kapasitas/kapasitasnya berbeda, dilewati dan
--    dilaporkan lewat hitungan created/skipped.
-- Dapat dijalankan ulang (create or replace); tidak mengubah data tersimpan.
-- Prasyarat: migrasi 11, 14, dan 16.
begin;

create or replace function hris.hris_staffing_action(p_action text, p_id uuid, p_data jsonb)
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
  v_academic boolean;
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
    if not coalesce(isfinite(v_date) and v_type is not null and v_capacity between 0.01 and 24
      and v_hours between 0.01 and v_capacity and length(btrim(p_data->>'note')) between 1 and 4000, false)
      or not hris.hris_can_allocate_employee(v_employee, v_job, v_branch) then
      raise exception 'hris: alokasi memerlukan pegawai, penugasan, tanggal, jam, dan sumber yang valid'
        using errcode = '22023';
    end if;
    if current_setting('transaction_isolation') <> 'read committed' then
      raise exception 'hris: penyimpanan alokasi memerlukan isolasi read committed';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('hris:day:' || v_employee::text || ':' || v_date::text, 0));
    -- Tambah tidak boleh menimpa: baris yang sudah ada harus diubah lewat
    -- hris_staffing_change_allocation dengan cek revisi.
    if exists (
      select 1 from hris.hris_staffing_day_allocations a
      where a.employee_id = v_employee and a.work_date = v_date
        and a.cabang_id = v_branch and a.jabatan_id = v_job
    ) then
      raise exception 'hris: pegawai sudah punya alokasi pada tanggal ini untuk cabang dan jabatan yang sama. Gunakan tombol Ubah pada baris yang ada'
        using errcode = '23505';
    end if;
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
    values (p_id, v_employee, v_branch, v_job, v_date, v_type, v_capacity, v_hours, btrim(p_data->>'note'));
    return;
  end if;

  if p_action in ('create', 'edit') then
    v_branch := (p_data->>'branchId')::uuid;
    v_job := (p_data->>'jobId')::uuid;
    v_year := (p_data->>'year')::integer;
    -- cabang NULL = usulan lembaga; hanya mandat lembaga yang lolos.
    perform hris.hris_require_permission('manpower.manage', v_branch);
    if v_branch is null then
      select j.jabatan into v_role
      from public.jabatan j
      where j.id = v_job and j.cabang_id is null;
      v_campus := 'Seluruh lembaga';
    else
      select j.jabatan, b.cabang into v_role, v_campus
      from public.cabang b join public.jabatan j on j.cabang_id is null or j.cabang_id = b.id
      where b.id = v_branch and j.id = v_job;
    end if;
    v_start := (p_data#>>'{schedule,startMonth}')::integer;
    v_end := (p_data#>>'{schedule,endMonth}')::integer;
    v_interval := (p_data#>>'{schedule,interval}')::integer;
    v_effective := (p_data->>'effectiveMonth')::integer;
    v_count := (p_data->>'tambahan')::integer;
    v_academic := coalesce((p_data#>>'{schedule,academic}')::boolean, false);
    if v_role is null or not coalesce(
      v_year between 1900 and 9999 and v_start between 1 and 12
      and v_end between 1 and 12 and v_effective between 1 and 12
      and v_interval > 0 and v_count > 0
      and case when v_academic then
        mod(v_effective + 5, 12) between mod(v_start + 5, 12) and mod(v_end + 5, 12)
      else v_effective between v_start and v_end end
      and p_data->>'method' in ('ratio', 'structural', 'workload')
      and length(btrim(p_data->>'owner')) between 1 and 200, false)
    then
      raise exception 'hris: cakupan, jadwal, dan penanggung jawab usulan wajib valid'
        using errcode = '22023';
    end if;
    p_data := jsonb_build_object(
      'roleKey', coalesce(v_branch::text, 'null') || ':' || v_job::text,
      'role', v_role, 'campus', v_campus,
      'method', p_data->>'method', 'division', left(p_data->>'division', 200),
      'schedule', jsonb_build_object('startMonth', v_start, 'endMonth', v_end,
        'interval', v_interval, 'academic', v_academic),
      'effectiveMonth', v_effective, 'tambahan', v_count, 'owner', btrim(p_data->>'owner'),
      'note', left(p_data->>'note', 4000), 'parameters', p_data->'parameters'
    );
    if p_action = 'create' then
      insert into hris.hris_staffing_proposals (id, cabang_id, jabatan_id, year, payload, created_by)
      values (p_id, v_branch, v_job, v_year, p_data, auth.uid())
      on conflict (id) do nothing;
    else
      update hris.hris_staffing_proposals set payload = p_data
      where id = p_id and cabang_id is not distinct from v_branch and jabatan_id = v_job
        and year = v_year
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
                and (v_activity->>'endMonth')::integer between 1 and 12
                and case when coalesce((v_activity->>'academic')::boolean, false) then
                  mod((v_activity->>'startMonth')::integer + 5, 12)
                    <= mod((v_activity->>'endMonth')::integer + 5, 12)
                else (v_activity->>'startMonth')::integer <= (v_activity->>'endMonth')::integer end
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
          -- Rencana lembaga (cabang NULL) menerima pegawai yang tertaut ke
          -- cabang mana pun; rencana cabang tetap mencocokkan cabangnya.
          select 1 from public.kepegawaian k
          join public.kepegawaian_cabang l on l.kepegawaian_id = k.id
          where k.id = v_employee and k.status = 'active' and k.jabatan_id = v_plan.jabatan_id
            and (v_plan.cabang_id is null or l.cabang_id = v_plan.cabang_id)
        ) then
        update hris.hris_candidates set employee_id = v_employee where id = p_id;
        return;
      end if;
    else null;
  end case;
  raise exception 'hris: tindakan tidak sah untuk status atau cakupan saat ini' using errcode = '22023';
end;
$$;

create or replace function hris.hris_staffing_bulk_allocation(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_branch uuid;
  v_job uuid;
  v_employee uuid;
  v_type hris.hris_work_type;
  v_capacity numeric(5,2);
  v_hours numeric(5,2);
  v_note text;
  v_period text := p_data->>'period';
  v_dates jsonb;
  v_work_dates date[];
  v_date date;
  v_lock bigint;
  v_used numeric;
  v_expected_capacity numeric;
  v_created integer := 0;
  v_skipped date[] := '{}';
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;

  v_branch := (p_data->>'branchId')::uuid;
  v_job := (p_data->>'jobId')::uuid;
  v_employee := (p_data->>'employeeId')::uuid;
  v_type := (p_data->>'workType')::hris.hris_work_type;
  v_capacity := (p_data->>'capacityHours')::numeric;
  v_hours := (p_data->>'allocatedHours')::numeric;
  v_note := btrim(p_data->>'note');
  v_dates := p_data->'dates';

  perform hris.hris_require_permission('manpower.manage', v_branch);
  if jsonb_typeof(v_dates) is distinct from 'array' then
    raise exception 'hris: daftar tanggal berpola wajib berupa array' using errcode = '22023';
  end if;
  if v_period is null or v_period !~ '^[0-9]{4}-[0-9]{2}$'
    or jsonb_array_length(v_dates) not between 1 and 31 then
    raise exception 'hris: pilih 1–31 tanggal dalam satu bulan' using errcode = '22023';
  end if;
  if not coalesce(v_type is not null and v_capacity between 0.01 and 24
    and v_hours between 0.01 and v_capacity
    and length(v_note) between 1 and 4000, false)
    or not hris.hris_can_allocate_employee(v_employee, v_job, v_branch) then
    raise exception 'hris: alokasi memerlukan pegawai, penugasan, jam, dan sumber yang valid'
      using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penyimpanan alokasi memerlukan isolasi read committed';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_dates) d(value)
    where jsonb_typeof(d.value) <> 'string'
      or (d.value #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or left(d.value #>> '{}', 7) <> v_period
  ) then
    raise exception 'hris: seluruh tanggal harus sesuai dengan bulan yang dipilih'
      using errcode = '22023';
  end if;
  begin
    select array_agg(distinct (d.value #>> '{}')::date) into v_work_dates
    from jsonb_array_elements(v_dates) d(value);
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'hris: format tanggal tidak valid (YYYY-MM-DD)' using errcode = '22023';
  end;

  -- Urutkan menurut nilai kunci seperti RPC Ubah (bukan urutan tanggal).
  for v_lock in
    select distinct hashtextextended('hris:day:' || v_employee::text || ':' || d::text, 0) as lock_key
    from unnest(v_work_dates) as dates(d)
    order by lock_key
  loop
    perform pg_advisory_xact_lock(v_lock);
  end loop;

  for v_date in select d from unnest(v_work_dates) as dates(d) order by d loop
    if exists (
      select 1 from hris.hris_staffing_day_allocations a
      where a.employee_id = v_employee and a.work_date = v_date
        and a.cabang_id = v_branch and a.jabatan_id = v_job
    ) then
      v_skipped := array_append(v_skipped, v_date);
      continue;
    end if;
    select coalesce(sum(a.allocated_hours), 0), min(a.capacity_hours)
      into v_used, v_expected_capacity
      from hris.hris_staffing_day_allocations a
      where a.employee_id = v_employee and a.work_date = v_date
        and (a.cabang_id, a.jabatan_id) <> (v_branch, v_job);
    if v_used + v_hours > v_capacity
      or (v_expected_capacity is not null and v_expected_capacity <> v_capacity) then
      v_skipped := array_append(v_skipped, v_date);
      continue;
    end if;
    insert into hris.hris_staffing_day_allocations
      (id, employee_id, cabang_id, jabatan_id, work_date, work_type, capacity_hours, allocated_hours, source_note)
    values (gen_random_uuid(), v_employee, v_branch, v_job, v_date, v_type, v_capacity, v_hours, v_note);
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object('created', v_created, 'skipped', cardinality(v_skipped), 'skippedDates', v_skipped);
end;
$$;

revoke all on function hris.hris_staffing_bulk_allocation(jsonb) from public, anon;
grant execute on function hris.hris_staffing_bulk_allocation(jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
