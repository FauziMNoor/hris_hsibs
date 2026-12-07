-- ============================================================================
-- HRIS HSIBoardingSchool
-- 10 — Proyeksi & gap manpower guru (parameter, kapasitas, hasil)
-- ============================================================================
-- Rilis ini menyimpan parameter skenario, kapasitas per guru per bulan, dan
-- hasil kebutuhan/gap ke tabel hris_* melalui RPC transaksional.
--
-- Perhitungan tetap memakai mesin JS yang sudah diuji (gap.js). RPC menyimpan
-- hasil beserta versi formula dan hash input; RPC tidak menerima angka tanpa
-- validasi rentang dan status.
-- ============================================================================

begin;

alter table hris.hris_staffing_results
  add column available_hours numeric(12,2),
  add column gap_hours numeric(12,2),
  add column capacity_per_fte numeric(12,2),
  add column input_parameters jsonb;

comment on column hris.hris_staffing_results.available_hours is
  'Jam tersedia dari alokasi FTE pada bulan itu. Bukan jumlah kepala mentah.';
comment on column hris.hris_staffing_results.gap_hours is
  'Selisih jam kebutuhan - jam tersedia, minimum nol per pool.';
comment on column hris.hris_staffing_results.capacity_per_fte is
  'Kapasitas jam satu FTE pada bulan itu; pembagi gap FTE.';
comment on column hris.hris_staffing_results.input_parameters is
  'Parameter skenario yang dipakai saat menghitung (kapasitas, lead time, sumber kebutuhan).';

create function hris.hris_require_manpower_manage(p_cabang_id uuid)
returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  perform hris.hris_require_permission('manpower.manage', p_cabang_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Parameter skenario (disimpan di hris_planning_scenarios.assumptions.manpower)
-- ---------------------------------------------------------------------------
create function hris.hris_save_manpower_parameters(
  p_cabang_id uuid, p_scenario_id uuid, p_parameters jsonb
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_scenario hris.hris_planning_scenarios%rowtype;
  v_capacity jsonb;
  v_key text;
  v_value jsonb;
  v_demand text;
begin
  perform hris.hris_require_manpower_manage(p_cabang_id);
  if p_parameters is null or jsonb_typeof(p_parameters) is distinct from 'object' then
    raise exception 'hris: parameter manpower harus berupa objek' using errcode = '22023';
  end if;

  select * into v_scenario from hris.hris_planning_scenarios s
  where s.id = p_scenario_id and s.cabang_id = p_cabang_id and s.bidang_id is null
  for update;
  if not found then
    raise exception 'hris: skenario tidak ditemukan untuk cabang' using errcode = '22023';
  end if;
  if v_scenario.status <> 'draft' then
    raise exception 'hris: parameter hanya dapat diubah pada skenario draft' using errcode = '23514';
  end if;

  v_capacity := p_parameters -> 'capacity';
  if v_capacity is null or jsonb_typeof(v_capacity) is distinct from 'object'
     or jsonb_typeof(v_capacity -> 'ft_hours_per_day') is distinct from 'number'
     or jsonb_typeof(v_capacity -> 'pt_hours_per_day') is distinct from 'number'
     or jsonb_typeof(v_capacity -> 'effective_days') is distinct from 'number'
     or jsonb_typeof(v_capacity -> 'availability') is distinct from 'number' then
    raise exception 'hris: parameter kapasitas belum lengkap' using errcode = '22023';
  end if;
  if (v_capacity ->> 'ft_hours_per_day')::numeric <= 0
     or (v_capacity ->> 'pt_hours_per_day')::numeric <= 0
     or (v_capacity ->> 'effective_days')::numeric <= 0
     or (v_capacity ->> 'effective_days')::numeric > 31
     or (v_capacity ->> 'availability')::numeric <= 0
     or (v_capacity ->> 'availability')::numeric > 1 then
    raise exception 'hris: nilai kapasitas di luar rentang yang sah' using errcode = '23514';
  end if;

  v_demand := p_parameters ->> 'demand_source';
  if v_demand is null or v_demand not in ('recorded','manual_hours','manual_jp') then
    raise exception 'hris: sumber kebutuhan tidak dikenal' using errcode = '22023';
  end if;
  if p_parameters ->> 'work_type' is null
     or p_parameters ->> 'work_type' not in ('FT','PT') then
    raise exception 'hris: tipe kapasitas harus FT atau PT' using errcode = '22023';
  end if;
  if jsonb_typeof(p_parameters -> 'lead_time_months') is distinct from 'number' then
    raise exception 'hris: lead time rekrut harus bilangan bulat 0-24 bulan' using errcode = '23514';
  end if;
  if (p_parameters ->> 'lead_time_months')::numeric < 0
     or (p_parameters ->> 'lead_time_months')::numeric > 24
     or (p_parameters ->> 'lead_time_months')::numeric <> trunc((p_parameters ->> 'lead_time_months')::numeric) then
    raise exception 'hris: lead time rekrut harus bilangan bulat 0-24 bulan' using errcode = '23514';
  end if;
  if jsonb_typeof(p_parameters -> 'jp_duration_minutes') is distinct from 'number' then
    raise exception 'hris: durasi JP harus lebih dari 0 menit' using errcode = '23514';
  end if;
  if (p_parameters ->> 'jp_duration_minutes')::numeric <= 0 then
    raise exception 'hris: durasi JP harus lebih dari 0 menit' using errcode = '23514';
  end if;

  if v_demand in ('manual_hours','manual_jp') then
    if jsonb_typeof(p_parameters -> 'manual_values') is distinct from 'object' then
      raise exception 'hris: nilai kebutuhan manual harus berupa objek bulan' using errcode = '22023';
    end if;
    for v_key, v_value in select * from jsonb_each(p_parameters -> 'manual_values') loop
      if v_key !~ '^(1[0-2]|[1-9])$' then
        raise exception 'hris: kunci bulan manual harus 1-12' using errcode = '22023';
      end if;
      if jsonb_typeof(v_value) <> 'number' then
        raise exception 'hris: nilai kebutuhan manual bulan % harus angka >= 0', v_key
          using errcode = '23514';
      elsif (v_value #>> '{}')::numeric < 0 then
        raise exception 'hris: nilai kebutuhan manual bulan % harus angka >= 0', v_key
          using errcode = '23514';
      end if;
    end loop;
  end if;

  update hris.hris_planning_scenarios
    set assumptions = jsonb_set(coalesce(assumptions, '{}'::jsonb), '{manpower}', p_parameters, true)
    where id = p_scenario_id;
  return p_parameters;
end;
$$;

create function hris.hris_get_manpower_parameters(p_cabang_id uuid, p_scenario_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_parameters jsonb;
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  select coalesce(nullif(s.assumptions -> 'manpower', 'null'::jsonb), '{}'::jsonb)
    into v_parameters
  from hris.hris_planning_scenarios s
  where s.id = p_scenario_id and s.cabang_id = p_cabang_id and s.bidang_id is null;
  if not found then
    raise exception 'hris: skenario tidak ditemukan untuk cabang' using errcode = '22023';
  end if;
  return v_parameters;
end;
$$;

-- ---------------------------------------------------------------------------
-- Kapasitas per guru per bulan + alokasi FTE pada skenario
-- ---------------------------------------------------------------------------
create function hris.hris_save_teacher_allocations(
  p_cabang_id uuid, p_scenario_id uuid, p_allocations jsonb
)
returns integer
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_scenario hris.hris_planning_scenarios%rowtype;
  v_parameters jsonb;
  v_item jsonb;
  v_pegawai_id uuid;
  v_work_type text;
  v_fte numeric;
  v_capacity numeric;
  v_hours numeric;
  v_month date;
  v_count integer := 0;
begin
  perform hris.hris_require_manpower_manage(p_cabang_id);
  if p_allocations is null or jsonb_typeof(p_allocations) is distinct from 'array' then
    raise exception 'hris: daftar alokasi harus berupa array' using errcode = '22023';
  end if;

  select * into v_scenario from hris.hris_planning_scenarios s
  where s.id = p_scenario_id and s.cabang_id = p_cabang_id and s.bidang_id is null
  for update;
  if not found then
    raise exception 'hris: skenario tidak ditemukan untuk cabang' using errcode = '22023';
  end if;
  if v_scenario.status <> 'draft' then
    raise exception 'hris: alokasi hanya dapat diubah pada skenario draft' using errcode = '23514';
  end if;

  v_parameters := v_scenario.assumptions -> 'manpower';
  if v_parameters is null or v_parameters -> 'capacity' is null then
    raise exception 'hris: simpan parameter kapasitas terlebih dahulu' using errcode = '23514';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_allocations) item
    group by (item ->> 'pegawai_id')::uuid having count(*) > 1
  ) then
    raise exception 'hris: setiap guru hanya boleh memiliki satu alokasi' using errcode = '22023';
  end if;

  delete from hris.hris_allocations a
  where a.scenario_id = p_scenario_id and a.cabang_id = p_cabang_id
    and a.unit_key = 'guru' and a.service_key = 'guru' and a.competency_key = 'guru'
    and a.shift_id is null;

  for v_item in select * from jsonb_array_elements(p_allocations) item
    order by (item ->> 'pegawai_id')::uuid
  loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'hris: setiap alokasi harus berupa objek' using errcode = '22023';
    end if;
    v_pegawai_id := (v_item ->> 'pegawai_id')::uuid;
    v_work_type := v_item ->> 'work_type';
    if v_pegawai_id is null or v_work_type is distinct from (v_parameters ->> 'work_type')
       or jsonb_typeof(v_item -> 'fte') is distinct from 'number' then
      raise exception 'hris: alokasi guru tidak lengkap' using errcode = '22023';
    end if;
    v_fte := (v_item ->> 'fte')::numeric;
    if v_fte < 0 or v_fte > 1 or v_fte <> round(v_fte, 4) then
      raise exception 'hris: FTE guru harus 0..1 dengan maksimal empat desimal' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.kepegawaian k
      where k.id = v_pegawai_id and k.status = 'active' and exists (
        select 1 from public.kepegawaian_cabang c
        where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
      )
    ) then
      raise exception 'hris: pegawai aktif tidak ditemukan dalam cabang' using errcode = '22023';
    end if;

    v_capacity := (
      case when v_work_type = 'FT'
        then (v_parameters -> 'capacity' ->> 'ft_hours_per_day')::numeric
        else (v_parameters -> 'capacity' ->> 'pt_hours_per_day')::numeric
      end
    ) * (v_parameters -> 'capacity' ->> 'effective_days')::numeric
      * (v_parameters -> 'capacity' ->> 'availability')::numeric;
    if v_capacity < 0.01 then
      raise exception 'hris: kapasitas per FTE terlalu kecil untuk dialokasikan'
        using errcode = '23514';
    end if;
    v_hours := round(v_capacity * v_fte, 2);
    if v_fte > 0 and v_hours <= 0 then
      raise exception 'hris: alokasi jam membulatkan ke nol; periksa FTE dan parameter kapasitas'
        using errcode = '23514';
    end if;

    for v_month in
      select gs::date from generate_series(v_scenario.horizon_start, v_scenario.horizon_end, interval '1 month') gs
    loop
      if v_fte > 0 then
        insert into hris.hris_employee_capacity as c
          (pegawai_id, period_month, cabang_id, work_type, contracted_hours, available_hours, source, note)
        values
          (v_pegawai_id, v_month, p_cabang_id, v_work_type::hris.hris_work_type,
           round(v_capacity, 2), round(v_capacity, 2), 'manual', 'kapasitas guru dari parameter skenario')
        on conflict (pegawai_id, period_month) do update
          set cabang_id = excluded.cabang_id,
              work_type = excluded.work_type,
              contracted_hours = excluded.contracted_hours,
              available_hours = excluded.available_hours,
              source = excluded.source,
               note = excluded.note
           where c.cabang_id = excluded.cabang_id
             and c.source = 'manual' and c.note = excluded.note
             and (
               (c.work_type, c.available_hours) = (excluded.work_type, excluded.available_hours)
               or not exists (
                 select 1 from hris.hris_allocations a
                 where a.pegawai_id = c.pegawai_id and a.period_month = c.period_month
               )
             );
        if not found then
          raise exception 'hris: kapasitas guru bulan % sudah dipakai dengan sumber atau asumsi berbeda', v_month
            using errcode = '23514';
        end if;

        insert into hris.hris_allocations
          (scenario_id, pegawai_id, period_month, cabang_id, unit_key,
           service_key, competency_key, hours, fte, note)
        values
          (p_scenario_id, v_pegawai_id, v_month, p_cabang_id, 'guru',
           'guru', 'guru', v_hours, v_fte,
           'alokasi guru dari parameter skenario');
      end if;
    end loop;
    v_count := v_count + 1;
  end loop;
  update hris.hris_planning_scenarios
    set assumptions = jsonb_set(assumptions, '{teacher_projection_allocations}', p_allocations)
    where id = p_scenario_id;
  return v_count;
end;
$$;

create function hris.hris_get_teacher_capacity(p_cabang_id uuid, p_scenario_id uuid)
returns table (
  pegawai_id uuid, employee_name text, work_type text, fte numeric, available_hours numeric
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_start date;
  v_allocations jsonb;
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  select s.horizon_start, s.assumptions -> 'teacher_projection_allocations'
    into v_start, v_allocations
  from hris.hris_planning_scenarios s
  where s.id = p_scenario_id and s.cabang_id = p_cabang_id and s.bidang_id is null;
  if not found then
    raise exception 'hris: skenario tidak ditemukan untuk cabang' using errcode = '22023';
  end if;

  return query
  with inputs as (
    select (item ->> 'pegawai_id')::uuid as employee_id,
      item ->> 'work_type' as type, (item ->> 'fte')::numeric as fraction
    from jsonb_array_elements(v_allocations) item
  ), teachers as (
    select distinct w.pegawai_id
    from hris.hris_teacher_monthly_workloads w
    where w.scenario_id = p_scenario_id and w.cabang_id = p_cabang_id
    union
    select distinct a.pegawai_id
    from hris.hris_allocations a
    where a.scenario_id = p_scenario_id and a.cabang_id = p_cabang_id and a.service_key = 'guru'
    union
    select i.employee_id from inputs i
  )
  select t.pegawai_id, k.nama_lengkap::text,
    coalesce(i.type, c.work_type::text), coalesce(i.fraction, a.fte), a.hours
  from teachers t
  join public.kepegawaian k on k.id = t.pegawai_id and k.status = 'active'
  left join inputs i on i.employee_id = t.pegawai_id
  left join hris.hris_allocations a
    on a.scenario_id = p_scenario_id and a.pegawai_id = t.pegawai_id
    and a.period_month = v_start and a.cabang_id = p_cabang_id
    and a.unit_key = 'guru' and a.service_key = 'guru' and a.competency_key = 'guru'
    and a.shift_id is null
  left join hris.hris_employee_capacity c
    on c.pegawai_id = t.pegawai_id and c.period_month = v_start
  where exists (
    select 1 from public.kepegawaian_cabang kc
    where kc.kepegawaian_id = t.pegawai_id and kc.cabang_id = p_cabang_id
  )
  order by k.nama_lengkap, t.pegawai_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Simpan hasil perhitungan (mesin JS gap.js) dan baca kembali
-- ---------------------------------------------------------------------------
create function hris.hris_save_staffing_results(
  p_cabang_id uuid, p_scenario_id uuid, p_payload jsonb
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_scenario hris.hris_planning_scenarios%rowtype;
  v_item jsonb;
  v_month date;
  v_status_text text;
  v_status hris.hris_result_status;
  v_reasons jsonb;
  v_hash text;
  v_first_gap date;
  v_recruit_start date;
  v_count integer := 0;
  v_need numeric;
  v_available numeric;
  v_gap numeric;
  v_exact_fte numeric;
  v_gap_fte numeric;
  v_required_headcount integer;
  v_available_headcount integer;
  v_available_fte numeric;
  v_capacity_per_fte numeric;
  v_recorded_hours numeric;
begin
  perform hris.hris_require_manpower_manage(p_cabang_id);
  if p_payload is null or jsonb_typeof(p_payload -> 'months') is distinct from 'array' then
    raise exception 'hris: hasil staffing harus memuat daftar bulan' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload -> 'months') = 0 then
    raise exception 'hris: daftar bulan hasil tidak boleh kosong' using errcode = '22023';
  end if;

  select * into v_scenario from hris.hris_planning_scenarios s
  where s.id = p_scenario_id and s.cabang_id = p_cabang_id and s.bidang_id is null
  for update;
  if not found then
    raise exception 'hris: skenario tidak ditemukan untuk cabang' using errcode = '22023';
  end if;
  if v_scenario.status <> 'draft' then
    raise exception 'hris: hasil hanya dapat dihitung pada skenario draft' using errcode = '23514';
  end if;

  if jsonb_array_length(p_payload -> 'months') <> (
    select count(*) from generate_series(v_scenario.horizon_start, v_scenario.horizon_end, interval '1 month')
  ) then
    raise exception 'hris: hasil wajib mencakup seluruh bulan skenario' using errcode = '22023';
  end if;

  v_first_gap := nullif(p_payload ->> 'first_gap_month', '')::date;
  v_recruit_start := nullif(p_payload ->> 'recruit_start_month', '')::date;
  v_hash := md5(jsonb_build_array(p_payload, v_scenario.assumptions -> 'teacher_projection_allocations')::text);

  update hris.hris_staffing_results r
    set is_stale = true
  where r.scenario_id = p_scenario_id and r.cabang_id = p_cabang_id
    and r.service_key = 'guru' and not r.is_stale;

  for v_item in select * from jsonb_array_elements(p_payload -> 'months') loop
    v_month := (v_item ->> 'month')::date;
    if v_month is null or not isfinite(v_month) or extract(day from v_month) <> 1
       or v_month < v_scenario.horizon_start or v_month > v_scenario.horizon_end then
      raise exception 'hris: bulan hasil di luar horizon skenario' using errcode = '22023';
    end if;

    v_status_text := v_item ->> 'status';
    if v_status_text is null or v_status_text not in ('ok','incomplete','invalid') then
      raise exception 'hris: status hasil tidak dikenal' using errcode = '22023';
    end if;
    v_status := v_status_text::hris.hris_result_status;
    v_reasons := coalesce(nullif(v_item -> 'reasons', 'null'::jsonb), '[]'::jsonb);
    if jsonb_typeof(v_reasons) is distinct from 'array' then
      raise exception 'hris: alasan hasil harus berupa array' using errcode = '22023';
    end if;

    v_need := nullif(v_item ->> 'need_hours', '')::numeric;
    v_available := nullif(v_item ->> 'available_hours', '')::numeric;
    v_gap := nullif(v_item ->> 'gap_hours', '')::numeric;
    v_exact_fte := nullif(v_item ->> 'exact_fte', '')::numeric;
    v_gap_fte := nullif(v_item ->> 'gap_fte', '')::numeric;
    v_required_headcount := nullif(v_item ->> 'required_headcount', '')::integer;
    v_available_headcount := nullif(v_item ->> 'available_headcount', '')::integer;
    v_available_fte := nullif(v_item ->> 'available_fte', '')::numeric;
    v_capacity_per_fte := nullif(v_item ->> 'capacity_per_fte', '')::numeric;

    if v_scenario.assumptions #>> '{manpower,demand_source}' = 'recorded' then
      select sum(w.teaching_hours) into v_recorded_hours
      from hris.hris_teacher_monthly_workloads w
      where w.scenario_id = p_scenario_id and w.cabang_id = p_cabang_id
        and w.period_month = v_month;
      if (v_status = 'ok' and round(v_need, 2) is distinct from v_recorded_hours)
         or (v_recorded_hours is not null and v_item ->> 'recorded_hours' is null)
         or v_recorded_hours is distinct from round((v_item ->> 'recorded_hours')::numeric, 2) then
        raise exception 'hris: jam mengajar berubah; muat ulang proyeksi' using errcode = '23514';
      end if;
    end if;

    if v_status = 'ok' and (
      v_need is null or v_available is null or v_gap is null
      or v_required_headcount is null or v_required_headcount < 0
    ) then
      raise exception 'hris: hasil berstatus ok wajib memiliki angka lengkap' using errcode = '23514';
    end if;
    if coalesce(v_need, 0) < 0 or coalesce(v_available, 0) < 0 or coalesce(v_gap, 0) < 0
       or coalesce(v_exact_fte, 0) < 0 or coalesce(v_gap_fte, 0) < 0
       or coalesce(v_available_fte, 0) < 0 or coalesce(v_capacity_per_fte, 0) < 0 then
      raise exception 'hris: angka hasil tidak boleh negatif' using errcode = '23514';
    end if;

    insert into hris.hris_staffing_results (
      scenario_id, calculated_by, month, cabang_id, service_key, pool_key,
      requirement_kind, exact_fte, required_headcount, required_hours,
      available_headcount, available_fte, available_hours, gap_fte, gap_headcount,
      gap_hours, capacity_per_fte, first_gap_month, recruit_start_month,
      status, reasons, formula_version, input_hash, input_parameters, is_stale
    ) values (
      p_scenario_id, auth.uid(), v_month, p_cabang_id, 'guru', 'guru',
      'workload', v_exact_fte, v_required_headcount, v_need,
      v_available_headcount, v_available_fte, v_available, v_gap_fte,
      nullif(v_item ->> 'gap_headcount', '')::integer, v_gap, v_capacity_per_fte,
      v_first_gap, v_recruit_start, v_status, v_reasons, 'guru-gap-v1', v_hash,
      p_payload -> 'parameters', false
    );
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object(
    'count', v_count,
    'calculated_at', now(),
    'first_gap_month', v_first_gap,
    'recruit_start_month', v_recruit_start
  );
end;
$$;

create function hris.hris_get_staffing_results(p_cabang_id uuid, p_scenario_id uuid)
returns table (
  month date, required_hours numeric, available_hours numeric, gap_hours numeric,
  required_headcount integer, available_headcount integer, available_fte numeric,
  gap_fte numeric, gap_headcount integer, capacity_per_fte numeric, status text,
  reasons jsonb, first_gap_month date, recruit_start_month date, calculated_at timestamptz
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_manpower_read(p_cabang_id);
  return query
    select r.month, r.required_hours, r.available_hours, r.gap_hours,
      r.required_headcount, r.available_headcount, r.available_fte, r.gap_fte,
      r.gap_headcount, r.capacity_per_fte, r.status::text, r.reasons,
      r.first_gap_month, r.recruit_start_month, r.calculated_at
    from hris.hris_staffing_results r
    where r.scenario_id = p_scenario_id and r.cabang_id = p_cabang_id
      and r.service_key = 'guru' and not r.is_stale
    order by r.month;
end;
$$;

create function hris.hris_mark_teacher_projection_stale()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and new.teaching_hours is not distinct from old.teaching_hours then
    return null;
  end if;
  update hris.hris_staffing_results r
  set is_stale = true
  where r.scenario_id = coalesce(new.scenario_id, old.scenario_id)
    and r.cabang_id = coalesce(new.cabang_id, old.cabang_id)
    and r.service_key = 'guru' and not r.is_stale
    and r.input_parameters ->> 'demand_source' = 'recorded';
  return null;
end;
$$;

create trigger hris_trg_workload_projection_stale
  after insert or update or delete on hris.hris_teacher_monthly_workloads
  for each row execute function hris.hris_mark_teacher_projection_stale();

create function hris.hris_save_teacher_projection(
  p_cabang_id uuid, p_scenario_id uuid, p_allocations jsonb, p_payload jsonb
)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_save_manpower_parameters(p_cabang_id, p_scenario_id, p_payload -> 'parameters');
  perform hris.hris_save_teacher_allocations(p_cabang_id, p_scenario_id, p_allocations);
  perform hris.hris_save_staffing_results(p_cabang_id, p_scenario_id, p_payload);
  return (
    select coalesce(jsonb_agg(r order by r.month), '[]'::jsonb)
    from hris.hris_get_staffing_results(p_cabang_id, p_scenario_id) r
  );
end;
$$;

revoke all on function hris.hris_require_manpower_manage(uuid),
  hris.hris_mark_teacher_projection_stale(),
  hris.hris_save_manpower_parameters(uuid, uuid, jsonb),
  hris.hris_get_manpower_parameters(uuid, uuid),
  hris.hris_save_teacher_allocations(uuid, uuid, jsonb),
  hris.hris_get_teacher_capacity(uuid, uuid),
  hris.hris_save_staffing_results(uuid, uuid, jsonb),
  hris.hris_get_staffing_results(uuid, uuid),
  hris.hris_save_teacher_projection(uuid, uuid, jsonb, jsonb)
  from public, anon, authenticated;

grant execute on function
  hris.hris_get_manpower_parameters(uuid, uuid),
  hris.hris_get_teacher_capacity(uuid, uuid),
  hris.hris_get_staffing_results(uuid, uuid),
  hris.hris_save_teacher_projection(uuid, uuid, jsonb, jsonb)
  to authenticated;

commit;
