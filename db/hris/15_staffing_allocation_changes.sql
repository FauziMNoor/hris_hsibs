-- Dapat dijalankan ulang untuk memperbarui RPC tanpa mengubah alokasi yang ada.
begin;

alter table hris.hris_staffing_day_allocations
  add column if not exists revision integer not null default 1;

create or replace function hris.hris_bump_staffing_allocation_revision()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;

create or replace trigger hris_trg_staffing_day_allocations_revision
before update on hris.hris_staffing_day_allocations
for each row execute function hris.hris_bump_staffing_allocation_revision();

create or replace function hris.hris_can_allocate_employee(
  p_employee uuid, p_job uuid, p_branch uuid
)
returns boolean
language sql stable
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.kepegawaian k
    join public.jabatan j on j.id = k.jabatan_id
    join public.cabang b on b.id = p_branch
    where k.id = p_employee and k.status = 'active' and j.id = p_job
      and (j.cabang_id is null or j.cabang_id = b.id)
      and exists (
        select 1 from public.kepegawaian_cabang c
        where c.kepegawaian_id = k.id and (j.cabang_id is null or c.cabang_id = b.id)
      )
  );
$$;

revoke all on function hris.hris_can_allocate_employee(uuid, uuid, uuid)
  from public, anon, authenticated;

create or replace function hris.hris_staffing_change_allocation(p_action text, p_id uuid, p_data jsonb)
returns void
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_original hris.hris_staffing_day_allocations%rowtype;
  v_current hris.hris_staffing_day_allocations%rowtype;
  v_revision integer;
  v_employee uuid;
  v_date date;
  v_type hris.hris_work_type;
  v_capacity numeric(5,2);
  v_hours numeric(5,2);
  v_note text;
  v_used numeric;
  v_expected_capacity numeric;
  v_old_lock bigint;
  v_new_lock bigint;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('edit', 'delete') then
    raise exception 'hris: aksi alokasi tidak sah' using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: perubahan alokasi memerlukan isolasi read committed';
  end if;

  select * into v_original from hris.hris_staffing_day_allocations where id = p_id;
  if not found or not coalesce(hris.hris_has_permission('manpower.manage', v_original.cabang_id), false) then
    raise exception 'hris: alokasi tidak ditemukan atau tidak dapat diubah' using errcode = '42501';
  end if;
  v_revision := (p_data->>'revision')::integer;
  if v_revision is distinct from v_original.revision then
    raise exception 'hris: alokasi telah berubah. Muat ulang data sebelum mencoba lagi'
      using errcode = '40001';
  end if;

  v_old_lock := hashtextextended('hris:day:' || v_original.employee_id::text || ':' || v_original.work_date::text, 0);
  v_new_lock := v_old_lock;
  if p_action = 'edit' then
    v_employee := (p_data->>'employeeId')::uuid;
    v_date := (p_data->>'workDate')::date;
    v_type := (p_data->>'workType')::hris.hris_work_type;
    v_capacity := (p_data->>'capacityHours')::numeric;
    v_hours := (p_data->>'allocatedHours')::numeric;
    v_note := btrim(p_data->>'note');
    if not coalesce(isfinite(v_date) and v_employee is not null and v_type is not null
      and v_capacity between 0.01 and 24 and v_hours between 0.01 and v_capacity
      and length(v_note) between 1 and 4000, false)
      or (v_employee <> v_original.employee_id and not hris.hris_can_allocate_employee(
        v_employee, v_original.jabatan_id, v_original.cabang_id
      )) then
      raise exception 'hris: alokasi memerlukan pegawai, penugasan, tanggal, jam, dan sumber yang valid'
        using errcode = '22023';
    end if;
    v_new_lock := hashtextextended('hris:day:' || v_employee::text || ':' || v_date::text, 0);
  end if;

  -- Kunci sama dengan allocation-save. Urutan tetap mencegah deadlock saat pindah tanggal/pegawai.
  perform pg_advisory_xact_lock(least(v_old_lock, v_new_lock));
  if v_new_lock <> v_old_lock then
    perform pg_advisory_xact_lock(greatest(v_old_lock, v_new_lock));
  end if;
  select * into v_current from hris.hris_staffing_day_allocations where id = p_id for update;
  if not found or v_current.revision is distinct from v_revision then
    raise exception 'hris: alokasi telah berubah. Muat ulang data sebelum mencoba lagi'
      using errcode = '40001';
  end if;

  if p_action = 'delete' then
    delete from hris.hris_staffing_day_allocations where id = p_id;
    return;
  end if;

  if exists (
    select 1 from hris.hris_staffing_day_allocations a
    where a.id <> p_id and a.employee_id = v_employee and a.work_date = v_date
      and a.cabang_id = v_original.cabang_id and a.jabatan_id = v_original.jabatan_id
  ) then
    raise exception 'hris: pegawai sudah punya alokasi pada tanggal ini di jabatan dan cabang yang sama'
      using errcode = '23505';
  end if;

  select coalesce(sum(a.allocated_hours), 0), min(a.capacity_hours)
    into v_used, v_expected_capacity
    from hris.hris_staffing_day_allocations a
    where a.id <> p_id and a.employee_id = v_employee and a.work_date = v_date;
  if v_used + v_hours > v_capacity
    or (v_expected_capacity is not null and v_expected_capacity <> v_capacity) then
    raise exception 'hris: konflik alokasi atau kapasitas pegawai pada tanggal yang sama'
      using errcode = '23514';
  end if;

  update hris.hris_staffing_day_allocations
    set employee_id = v_employee, work_date = v_date, work_type = v_type,
        capacity_hours = v_capacity, allocated_hours = v_hours, source_note = v_note
    where id = p_id;
end;
$$;

revoke all on function hris.hris_bump_staffing_allocation_revision() from public, anon, authenticated;
revoke all on function hris.hris_staffing_change_allocation(text, uuid, jsonb) from public, anon;
grant execute on function hris.hris_staffing_change_allocation(text, uuid, jsonb) to authenticated;

commit;
