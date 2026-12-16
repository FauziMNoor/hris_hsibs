-- Empat RPC baru untuk pengisian dan penghapusan alokasi lintas bulan dalam
-- satu tahun ajaran:
-- 1. `hris_staffing_bulk_allocation_range` — alokasi berpola (satu pegawai,
--    cabang, dan jabatan) untuk 1–366 tanggal dalam tahun ajaran yang dipilih.
--    Tanggal yang sudah tercatat atau berkonflik kapasitas harian dilewati.
-- 2. `hris_staffing_apply_allocation_range` — dipakai form Ubah alokasi saat
--    satu nilai diterapkan ke beberapa bulan: baris yang diedit diubah dengan
--    cek revisi, bulan lain hanya dibuatkan alokasi baru bila belum ada.
-- 3. `hris_staffing_bulk_delete_allocation_range` — hapus alokasi terpilih
--    lintas bulan untuk satu pegawai/jabatan/cabang dengan cek revisi.
-- 4. `hris_staffing_copy_month_allocations` — salin alokasi jabatan/cabang dari
--    satu bulan ke bulan berikutnya dalam tahun ajaran yang sama dengan angka
--    tanggal yang sama. Tanggal yang tidak ada di bulan tujuan, sudah tercatat,
--    atau berkonflik kapasitas dilewati.
-- Keempatnya memeriksa mandat `manpower.manage` per cabang, memakai kunci
-- advisory berurutan seperti RPC Ubah/Isi berpola, dan mengandalkan trigger
-- audit tabel alokasi. Dapat dijalankan ulang (create or replace) tanpa
-- mengubah data tersimpan. Prasyarat: migrasi 18 dan 19.
begin;

create or replace function hris.hris_staffing_bulk_allocation_range(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_year integer := (p_data->>'year')::integer;
  v_branch uuid := (p_data->>'branchId')::uuid;
  v_job uuid := (p_data->>'jobId')::uuid;
  v_employee uuid := (p_data->>'employeeId')::uuid;
  v_type hris.hris_work_type := (p_data->>'workType')::hris.hris_work_type;
  v_capacity numeric(5,2) := (p_data->>'capacityHours')::numeric;
  v_hours numeric(5,2) := (p_data->>'allocatedHours')::numeric;
  v_note text := btrim(p_data->>'note');
  v_dates jsonb := p_data->'dates';
  v_year_start date;
  v_year_end date;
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
  perform hris.hris_require_permission('manpower.manage', v_branch);

  if jsonb_typeof(v_dates) is distinct from 'array' then
    raise exception 'hris: daftar tanggal berpola wajib berupa array' using errcode = '22023';
  end if;
  if not coalesce(v_year between 1900 and 9999, false)
    or jsonb_array_length(v_dates) not between 1 and 366 then
    raise exception 'hris: pilih 1–366 tanggal dalam satu tahun ajaran' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.jabatan j
    where j.id = v_job and (j.cabang_id is null or j.cabang_id = v_branch)
  ) is not true then
    raise exception 'hris: jabatan tidak sesuai dengan cakupan cabang' using errcode = '22023';
  end if;
  if not coalesce(
    v_type is not null and v_capacity between 0.01 and 24
    and v_hours between 0.01 and v_capacity
    and length(v_note) between 1 and 4000,
    false
  ) or not hris.hris_can_allocate_employee(v_employee, v_job, v_branch) then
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
  ) then
    raise exception 'hris: format tanggal tidak valid (YYYY-MM-DD)' using errcode = '22023';
  end if;
  begin
    select array_agg(distinct (d.value #>> '{}')::date) into v_work_dates
    from jsonb_array_elements(v_dates) d(value);
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'hris: format tanggal tidak valid (YYYY-MM-DD)' using errcode = '22023';
  end;

  v_year_start := make_date(v_year, 7, 1);
  v_year_end := make_date(v_year + 1, 7, 1);
  if exists (
    select 1 from unnest(v_work_dates) as dates(d)
    where d < v_year_start or d >= v_year_end
  ) then
    raise exception 'hris: seluruh tanggal harus berada dalam tahun ajaran yang dipilih'
      using errcode = '22023';
  end if;

  -- Urutkan menurut nilai kunci seperti RPC Ubah (bukan urutan tanggal).
  for v_lock in
    select distinct hashtextextended('hris:day:' || v_employee::text || ':' || d::text, 0)
      as lock_key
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

  return jsonb_build_object(
    'created', v_created,
    'skipped', cardinality(v_skipped),
    'skippedDates', v_skipped
  );
end;
$$;

-- Dipakai form Ubah alokasi harian saat nilai yang sama diterapkan ke beberapa
-- bulan: baris yang diedit diubah dengan cek revisi, sedangkan bulan lain
-- hanya dibuatkan alokasi baru bila belum ada (baris lama tidak ditimpa).
create or replace function hris.hris_staffing_apply_allocation_range(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_year integer := (p_data->>'year')::integer;
  v_branch uuid := (p_data->>'branchId')::uuid;
  v_job uuid := (p_data->>'jobId')::uuid;
  v_employee uuid := (p_data->>'employeeId')::uuid;
  v_type hris.hris_work_type := (p_data->>'workType')::hris.hris_work_type;
  v_capacity numeric(5,2) := (p_data->>'capacityHours')::numeric;
  v_hours numeric(5,2) := (p_data->>'allocatedHours')::numeric;
  v_note text := btrim(p_data->>'note');
  v_current_id uuid := nullif(p_data->>'currentId', '')::uuid;
  v_revision integer := (p_data->>'revision')::integer;
  v_work_date date := (p_data->>'workDate')::date;
  v_dates jsonb := coalesce(p_data->'dates', '[]'::jsonb);
  v_year_start date;
  v_year_end date;
  v_original hris.hris_staffing_day_allocations%rowtype;
  v_current hris.hris_staffing_day_allocations%rowtype;
  v_work_dates date[];
  v_date date;
  v_lock bigint;
  v_used numeric;
  v_expected_capacity numeric;
  v_created integer := 0;
  v_updated integer := 0;
  v_skipped date[] := '{}';
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('manpower.manage', v_branch);

  if not coalesce(v_year between 1900 and 9999, false)
    or jsonb_typeof(v_dates) is distinct from 'array'
    or jsonb_array_length(v_dates) > 366 then
    raise exception 'hris: pilih maksimal 366 tanggal dalam satu tahun ajaran'
      using errcode = '22023';
  end if;
  if exists (
    select 1 from public.jabatan j
    where j.id = v_job and (j.cabang_id is null or j.cabang_id = v_branch)
  ) is not true then
    raise exception 'hris: jabatan tidak sesuai dengan cakupan cabang' using errcode = '22023';
  end if;
  if not coalesce(
    v_type is not null and v_capacity between 0.01 and 24
    and v_hours between 0.01 and v_capacity
    and length(v_note) between 1 and 4000,
    false
  ) or not hris.hris_can_allocate_employee(v_employee, v_job, v_branch) then
    raise exception 'hris: alokasi memerlukan pegawai, penugasan, jam, dan sumber yang valid'
      using errcode = '22023';
  end if;
  if v_work_date is null or not isfinite(v_work_date) then
    raise exception 'hris: tanggal alokasi wajib valid' using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penyimpanan alokasi memerlukan isolasi read committed';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_dates) d(value)
    where jsonb_typeof(d.value) <> 'string'
      or (d.value #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ) then
    raise exception 'hris: format tanggal tidak valid (YYYY-MM-DD)' using errcode = '22023';
  end if;
  begin
    select array_agg(distinct (d.value #>> '{}')::date) into v_work_dates
    from jsonb_array_elements(v_dates) d(value);
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'hris: format tanggal tidak valid (YYYY-MM-DD)' using errcode = '22023';
  end;
  v_work_dates := coalesce(v_work_dates, '{}'::date[]);

  v_year_start := make_date(v_year, 7, 1);
  v_year_end := make_date(v_year + 1, 7, 1);
  if v_work_date < v_year_start or v_work_date >= v_year_end
    or exists (
      select 1 from unnest(v_work_dates) as dates(d)
      where d < v_year_start or d >= v_year_end
    ) then
    raise exception 'hris: seluruh tanggal harus berada dalam tahun ajaran yang dipilih'
      using errcode = '22023';
  end if;

  if v_current_id is null then
    -- Mode tambah: tanggal form ikut menjadi salah satu tanggal tujuan.
    v_work_dates := array(
      select distinct d
      from unnest(v_work_dates || v_work_date) as dates(d)
      order by d
    );
  else
    select * into v_original
    from hris.hris_staffing_day_allocations
    where id = v_current_id;
    if not found
      or not coalesce(hris.hris_has_permission('manpower.manage', v_original.cabang_id), false) then
      raise exception 'hris: alokasi tidak ditemukan atau tidak dapat diubah'
        using errcode = '42501';
    end if;
    if v_original.jabatan_id <> v_job or v_original.cabang_id <> v_branch then
      raise exception 'hris: alokasi tidak sesuai dengan jabatan atau cabang yang dipilih'
        using errcode = '22023';
    end if;
    if v_revision is distinct from v_original.revision then
      raise exception 'hris: alokasi telah berubah. Muat ulang data sebelum mencoba lagi'
        using errcode = '40001';
    end if;
  end if;

  -- Kunci seluruh tanggal yang mungkin disentuh, urut nilai kunci.
  for v_lock in
    select distinct hashtextextended(
      'hris:day:' || v_employee::text || ':' || d::text, 0
    ) as lock_key
    from unnest(
      case
        when v_current_id is null then v_work_dates
        else v_work_dates || v_original.work_date || v_work_date
      end
    ) as dates(d)
    order by lock_key
  loop
    perform pg_advisory_xact_lock(v_lock);
  end loop;

  if v_current_id is not null then
    select * into v_current
    from hris.hris_staffing_day_allocations
    where id = v_current_id
    for update;
    if not found or v_current.revision is distinct from v_revision then
      raise exception 'hris: alokasi telah berubah. Muat ulang data sebelum mencoba lagi'
        using errcode = '40001';
    end if;
    if exists (
      select 1 from hris.hris_staffing_day_allocations a
      where a.id <> v_current_id and a.employee_id = v_employee
        and a.work_date = v_work_date and a.cabang_id = v_branch and a.jabatan_id = v_job
    ) then
      raise exception 'hris: pegawai sudah punya alokasi pada tanggal ini di jabatan dan cabang yang sama'
        using errcode = '23505';
    end if;
    select coalesce(sum(a.allocated_hours), 0), min(a.capacity_hours)
      into v_used, v_expected_capacity
      from hris.hris_staffing_day_allocations a
      where a.id <> v_current_id and a.employee_id = v_employee and a.work_date = v_work_date;
    if v_used + v_hours > v_capacity
      or (v_expected_capacity is not null and v_expected_capacity <> v_capacity) then
      raise exception 'hris: konflik alokasi atau kapasitas pegawai pada tanggal yang sama'
        using errcode = '23514';
    end if;
    update hris.hris_staffing_day_allocations
      set employee_id = v_employee, work_date = v_work_date, work_type = v_type,
          capacity_hours = v_capacity, allocated_hours = v_hours, source_note = v_note
      where id = v_current_id;
    v_updated := 1;
  end if;

  for v_date in select d from unnest(v_work_dates) as dates(d) order by d loop
    if v_current_id is not null and v_date = v_work_date then
      continue; -- baris yang diubah sudah menempati tanggal ini
    end if;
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

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'skipped', cardinality(v_skipped),
    'skippedDates', v_skipped
  );
end;
$$;

-- Hapus alokasi terpilih lintas bulan dalam satu tahun ajaran. Daftar item
-- berasal dari dialog "Bulan bertugas" (per pegawai/jabatan/cabang).
create or replace function hris.hris_staffing_bulk_delete_allocation_range(p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_year integer := (p_data->>'year')::integer;
  v_job uuid := (p_data->>'jobId')::uuid;
  v_branch uuid := (p_data->>'branchId')::uuid;
  v_items jsonb := p_data->'items';
  v_year_start date;
  v_year_end date;
  v_deleted integer := 0;
  v_row record;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('manpower.manage', v_branch);
  if not coalesce(v_year between 1900 and 9999, false) then
    raise exception 'hris: tahun ajaran penghapusan tidak valid' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.jabatan j
    where j.id = v_job and (j.cabang_id is null or j.cabang_id = v_branch)
  ) then
    raise exception 'hris: jabatan atau cakupan penghapusan tidak valid' using errcode = '22023';
  end if;
  if jsonb_typeof(v_items) is distinct from 'array' then
    raise exception 'hris: daftar alokasi yang dihapus harus berupa array' using errcode = '22023';
  end if;
  if jsonb_array_length(v_items) not between 1 and 500 or exists (
    select 1 from jsonb_array_elements(v_items) as items(item)
    where jsonb_typeof(item) <> 'object'
      or not coalesce((item->>'id') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$', false)
      or not coalesce((item->>'revision') ~ '^[1-9][0-9]{0,9}$', false)
  ) then
    raise exception 'hris: pilih 1–500 catatan dengan ID dan revisi yang valid'
      using errcode = '22023';
  end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'hris: penghapusan alokasi memerlukan isolasi read committed';
  end if;

  v_year_start := make_date(v_year, 7, 1);
  v_year_end := make_date(v_year + 1, 7, 1);
  -- Urutan kunci sama dengan RPC Ubah/Isi berpola. Revisi dicek lagi lewat
  -- DELETE setelah mendapatkan kunci, untuk melewati catatan basi.
  for v_row in
    select a.id, (item->>'revision')::bigint as revision,
      hashtextextended('hris:day:' || a.employee_id::text || ':' || a.work_date::text, 0)
        as lock_key
    from jsonb_array_elements(v_items) as items(item)
    join hris.hris_staffing_day_allocations a on a.id = (item->>'id')::uuid
    where a.jabatan_id = v_job
      and (v_branch is null or a.cabang_id = v_branch)
      and a.work_date >= v_year_start and a.work_date < v_year_end
    order by lock_key, a.id
  loop
    perform pg_advisory_xact_lock(v_row.lock_key);
    delete from hris.hris_staffing_day_allocations a
    where a.id = v_row.id and a.revision = v_row.revision
      and hris.hris_has_permission('manpower.manage', a.cabang_id);
    if found then v_deleted := v_deleted + 1; end if;
  end loop;

  return jsonb_build_object(
    'deleted', v_deleted,
    'skipped', jsonb_array_length(v_items) - v_deleted
  );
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
  v_lock bigint;
  v_row record;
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
    v_year between 1900 and 9999,
    v_from_period ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$',
    v_to_period ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$',
    exists (
      select 1 from public.jabatan j
      where j.id = v_job and (j.cabang_id is null or j.cabang_id = v_branch)
    )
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

  -- Kunci seluruh tanggal tujuan yang akan disentuh, urut nilai kunci.
  for v_lock in
    select distinct hashtextextended(
      'hris:day:' || a.employee_id::text || ':' ||
      (v_to_start + (extract(day from a.work_date)::int - 1))::date::text,
      0
    ) as lock_key
    from hris.hris_staffing_day_allocations a
    where a.jabatan_id = v_job
      and (v_branch is null or a.cabang_id = v_branch)
      and a.work_date >= v_from_start and a.work_date < v_to_start
      and v_to_start + (extract(day from a.work_date)::int - 1) < v_to_end
    order by lock_key
  loop
    perform pg_advisory_xact_lock(v_lock);
  end loop;

  for v_row in
    select a.*,
      (v_to_start + (extract(day from a.work_date)::int - 1))::date as target_date
    from hris.hris_staffing_day_allocations a
    where a.jabatan_id = v_job
      and (v_branch is null or a.cabang_id = v_branch)
      and a.work_date >= v_from_start and a.work_date < v_to_start
    order by target_date, a.employee_id, a.cabang_id, a.jabatan_id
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
      select 1 from hris.hris_staffing_day_allocations x
      where x.employee_id = v_row.employee_id and x.work_date = v_row.target_date
        and x.cabang_id = v_row.cabang_id and x.jabatan_id = v_row.jabatan_id
    ) then
      v_skipped := v_skipped + 1;
      v_skipped_dates := array_append(v_skipped_dates, v_row.target_date);
      continue;
    end if;
    select coalesce(sum(x.allocated_hours), 0), min(x.capacity_hours)
      into v_used, v_expected_capacity
      from hris.hris_staffing_day_allocations x
      where x.employee_id = v_row.employee_id and x.work_date = v_row.target_date
        and (x.cabang_id, x.jabatan_id) <> (v_row.cabang_id, v_row.jabatan_id);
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
    );
    v_created := v_created + 1;
  end loop;

  return jsonb_build_object(
    'created', v_created,
    'skipped', v_skipped,
    'skippedDates', (
      select coalesce(jsonb_agg(distinct d order by d), '[]'::jsonb)
      from unnest(v_skipped_dates) as dates(d)
    )
  );
end;
$$;

revoke all on function hris.hris_staffing_bulk_allocation_range(jsonb),
  hris.hris_staffing_apply_allocation_range(jsonb),
  hris.hris_staffing_bulk_delete_allocation_range(jsonb),
  hris.hris_staffing_copy_month_allocations(jsonb)
  from public, anon;
grant execute on function hris.hris_staffing_bulk_allocation_range(jsonb),
  hris.hris_staffing_apply_allocation_range(jsonb),
  hris.hris_staffing_bulk_delete_allocation_range(jsonb),
  hris.hris_staffing_copy_month_allocations(jsonb)
  to authenticated;

notify pgrst, 'reload schema';
commit;
