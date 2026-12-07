-- Rilis upah pokok. Jalankan setelah 06; seed contoh (07) opsional.
begin;

alter table hris.hris_wage_calculations add column effective_on date;
alter table hris.hris_wage_decisions add column rejection_reason text;

create function hris.hris_session_verified()
returns boolean
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and (
    coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    )
  );
$$;

create function hris.hris_require_wage_permission(p_permission text, p_cabang_id uuid default null)
returns void
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not hris.hris_session_verified() then
    raise exception 'hris: sesi verifikasi akun diperlukan' using errcode = '42501';
  end if;
  perform hris.hris_require_permission(p_permission, p_cabang_id);
end;
$$;

create function hris.hris_get_access()
returns table (permission text, cabang_id uuid)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select distinct g.permission, g.cabang_id
  from hris.hris_access_grants g
  where g.user_id = auth.uid()
    and hris.hris_session_verified()
    and g.bidang_id is null and g.revoked_at is null
    and current_date between g.valid_from and coalesce(g.valid_to, 'infinity')
  order by 1, 2;
$$;

create function hris.hris_get_wage_employees(p_cabang_id uuid)
returns table (pegawai_id uuid, nama_lengkap text, jabatan_id uuid, tanggal_awal_masuk date)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_cabang_id is null then
    raise exception 'hris: cabang wajib dipilih' using errcode = '22023';
  end if;
  perform hris.hris_require_wage_permission('wage.draft', p_cabang_id);
  return query
    select k.id, k.nama_lengkap::text, k.jabatan_id, k.tanggal_awal_masuk
    from public.kepegawaian k
    where k.status = 'active' and exists (
      select 1 from public.kepegawaian_cabang c
      where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
    )
    order by k.nama_lengkap, k.id;
end;
$$;

create function hris.hris_get_wage_branches()
returns table (cabang_id uuid, nama_cabang text)
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  select c.id, c.cabang::text from public.cabang c
  where hris.hris_session_verified()
    and (hris.hris_has_permission('wage.draft', c.id)
      or hris.hris_has_permission('wage.nominal.read', c.id))
  order by c.cabang, c.id;
$$;

create function hris.hris_get_wage_history(p_cabang_id uuid, p_pegawai_id uuid default null)
returns table (
  decision_id uuid, pegawai_id uuid, employee_name text,
  official_salary numeric, effective_from date, effective_to date
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_cabang_id is null then
    raise exception 'hris: cabang wajib dipilih' using errcode = '22023';
  end if;
  perform hris.hris_require_wage_permission('wage.nominal.read', p_cabang_id);
  return query
    select d.id, d.pegawai_id, d.employee_name_snapshot, d.official_salary,
      d.effective_from, d.effective_to
    from hris.hris_wage_decisions d
    where d.cabang_id = p_cabang_id and d.status = 'approved' and d.component = 'base_salary'
      and (p_pegawai_id is null or d.pegawai_id = p_pegawai_id)
    order by d.effective_from desc, d.id;
end;
$$;

-- Input dibaca ulang saat penetapan. Fungsi internal, tidak diekspos ke API.
create function hris.hris_wage_inputs(p_pegawai_id uuid, p_cabang_id uuid, p_effective_on date)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_employee record;
  v_policy hris.hris_policy_versions%rowtype;
  v_evaluation hris.hris_job_evaluations%rowtype;
  v_range hris.hris_grade_ranges%rowtype;
  v_education text;
  v_education_parameter jsonb;
  v_unknown_education boolean;
  v_education_rate numeric;
  v_tenure_rate numeric;
  v_years integer;
begin
  if p_pegawai_id is null or p_cabang_id is null or p_effective_on is null
     or not isfinite(p_effective_on) then
    raise exception 'hris: pegawai, cabang, dan tanggal berlaku wajib diisi' using errcode = '22023';
  end if;

  select k.nama_lengkap, k.jabatan_id, j.jabatan, k.tanggal_awal_masuk
    into v_employee
  from public.kepegawaian k
  left join public.jabatan j on j.id = k.jabatan_id
  where k.id = p_pegawai_id and k.status = 'active' and exists (
    select 1 from public.kepegawaian_cabang c
    where c.kepegawaian_id = k.id and c.cabang_id = p_cabang_id
  );
  if not found then
    raise exception 'hris: pegawai aktif tidak ditemukan dalam cabang' using errcode = '22023';
  end if;
  if v_employee.jabatan is null or v_employee.tanggal_awal_masuk is null
     or not isfinite(v_employee.tanggal_awal_masuk) or v_employee.tanggal_awal_masuk > p_effective_on then
    raise exception 'hris: jabatan atau tanggal awal masuk belum valid' using errcode = '23514';
  end if;

  select * into v_policy from hris.hris_policy_versions p
  where p.policy_kind = 'wage_structure' and p.cabang_id = p_cabang_id
    and p.status = 'active' and not p.is_example
    and p_effective_on between p.effective_from and coalesce(p.effective_to, 'infinity');
  if not found then
    raise exception 'hris: kebijakan upah resmi cabang belum berlaku' using errcode = '23514';
  end if;

  select * into v_evaluation from hris.hris_job_evaluations e
  where e.jabatan_id = v_employee.jabatan_id and e.cabang_id = p_cabang_id
    and e.policy_version_id = v_policy.id and e.is_current;
  select * into v_range from hris.hris_grade_ranges r
  where r.policy_version_id = v_policy.id and r.grade = v_evaluation.grade and r.currency = 'IDR';
  if not found or 'NaN'::numeric in (v_range.min_salary, v_range.midpoint_salary, v_range.max_salary) then
    raise exception 'hris: evaluasi jabatan atau rentang grade belum valid' using errcode = '23514';
  end if;

  -- Urutan sesuai jenjang yang dikenali; data di luar daftar perlu ditinjau.
  with education as (
    select upper(btrim(e.jenjang)) as level, e.tahun_lulus,
           array_position(array['SD','SMP','SMA','D1','D2','D3','D4','S1','S2','S3'],
             case upper(btrim(e.jenjang)) when 'SMK' then 'SMA' else upper(btrim(e.jenjang)) end) as rank
    from public.kepegawaian_pendidikan_formal e where e.kepegawaian_id = p_pegawai_id
  )
  select (select level from education order by rank desc nulls last, tahun_lulus desc, level limit 1),
         exists (select 1 from education where rank is null)
  into v_education, v_unknown_education;

  if v_education is null or v_unknown_education then
    raise exception 'hris: riwayat pendidikan belum lengkap atau belum dikenali' using errcode = '23514';
  end if;
  v_education_parameter := v_policy.parameters -> 'education_rates' -> v_education;
  if v_education = 'SMK' and v_education_parameter is null then
    v_education_parameter := v_policy.parameters -> 'education_rates' -> 'SMA';
  end if;
  if jsonb_typeof(v_education_parameter) is distinct from 'number'
     or jsonb_typeof(v_policy.parameters -> 'tenure_rate') is distinct from 'number' then
    raise exception 'hris: tarif pendidikan atau masa kerja belum ditetapkan' using errcode = '23514';
  end if;
  v_education_rate := v_education_parameter::numeric;
  v_tenure_rate := (v_policy.parameters ->> 'tenure_rate')::numeric;
  v_years := extract(year from age(p_effective_on, v_employee.tanggal_awal_masuk));
  if v_education_rate < 0 or v_tenure_rate < 0 then
    raise exception 'hris: tarif pendidikan dan masa kerja tidak boleh negatif' using errcode = '23514';
  end if;

  return jsonb_build_object(
    'employee_name', v_employee.nama_lengkap, 'job_name', v_employee.jabatan,
    'job_id', v_employee.jabatan_id, 'service_basis_date', v_employee.tanggal_awal_masuk,
    'policy_id', v_policy.id, 'evaluation_id', v_evaluation.id, 'grade', v_evaluation.grade,
    'range_min', v_range.min_salary, 'range_midpoint', v_range.midpoint_salary, 'range_max', v_range.max_salary,
    'education', v_education, 'education_rate', v_education_rate, 'tenure_rate', v_tenure_rate,
    'years', v_years, 'effective_on', p_effective_on,
    'recommended', least(v_range.max_salary,
      round(v_range.min_salary * (1 + v_years * v_tenure_rate + v_education_rate)))
  );
end;
$$;

create function hris.hris_calculate_wage(p_pegawai_id uuid, p_cabang_id uuid, p_effective_on date)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_inputs jsonb;
  v_hash text;
  v_calculation hris.hris_wage_calculations%rowtype;
begin
  perform hris.hris_require_wage_permission('wage.draft', p_cabang_id);
  perform hris.hris_require_permission('wage.nominal.read', p_cabang_id);
  v_inputs := hris.hris_wage_inputs(p_pegawai_id, p_cabang_id, p_effective_on);
  v_hash := encode(sha256(convert_to(v_inputs::text, 'UTF8')), 'hex');

  insert into hris.hris_wage_calculations (
    pegawai_id, cabang_id, effective_on, calculated_by, employee_name_snapshot,
    jabatan_id, jabatan_name_snapshot, job_evaluation_id, policy_version_id,
    education_level, education_rate, years_of_service, service_basis_date, grade,
    range_min, range_midpoint, range_max, recommended_salary, result_status, formula_version, input_hash
  ) values (
    p_pegawai_id, p_cabang_id, p_effective_on, auth.uid(), v_inputs ->> 'employee_name',
    (v_inputs ->> 'job_id')::uuid, v_inputs ->> 'job_name',
    (v_inputs ->> 'evaluation_id')::uuid, (v_inputs ->> 'policy_id')::uuid,
    v_inputs ->> 'education', (v_inputs ->> 'education_rate')::numeric,
    (v_inputs ->> 'years')::integer, (v_inputs ->> 'service_basis_date')::date,
    v_inputs ->> 'grade', (v_inputs ->> 'range_min')::numeric,
    (v_inputs ->> 'range_midpoint')::numeric, (v_inputs ->> 'range_max')::numeric,
    (v_inputs ->> 'recommended')::numeric, 'ok', 'wage-scale-v1', v_hash
  ) returning * into v_calculation;
  return jsonb_build_object('calculation_id', v_calculation.id, 'grade', v_calculation.grade,
    'recommended_salary', v_calculation.recommended_salary, 'effective_on', p_effective_on);
end;
$$;

create function hris.hris_submit_wage_decision(
  p_decision_id uuid, p_calculation_id uuid, p_official_salary numeric,
  p_reason text default null, p_supersedes_id uuid default null
)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_calculation hris.hris_wage_calculations%rowtype;
  v_existing hris.hris_wage_decisions%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
begin
  select * into v_calculation from hris.hris_wage_calculations where id = p_calculation_id;
  if not found or v_calculation.cabang_id is null or not hris.hris_session_verified()
     or v_calculation.calculated_by is distinct from auth.uid()
     or not hris.hris_has_permission('wage.draft', v_calculation.cabang_id)
     or not hris.hris_has_permission('wage.nominal.read', v_calculation.cabang_id) then
    raise exception 'hris: kalkulasi tidak dapat diakses' using errcode = '42501';
  end if;
  if p_decision_id is null or p_official_salary is null or p_official_salary <= 0
     or p_official_salary > 999999999999.99 or p_official_salary <> round(p_official_salary, 2)
     or v_calculation.effective_on is null or v_calculation.result_status <> 'ok'
     or v_calculation.is_stale or v_calculation.recommended_salary is null
     or (p_official_salary <> v_calculation.recommended_salary and v_reason is null) then
    raise exception 'hris: usulan upah tidak valid atau alasan selisih belum diisi' using errcode = '23514';
  end if;
  if p_supersedes_id is not null and not exists (
    select 1 from hris.hris_wage_decisions d
    where d.id = p_supersedes_id and d.pegawai_id = v_calculation.pegawai_id
      and d.component = 'base_salary' and d.status = 'approved'
  ) then
    raise exception 'hris: referensi keputusan lama tidak valid' using errcode = '23514';
  end if;

  insert into hris.hris_wage_decisions (
    id, pegawai_id, employee_name_snapshot, cabang_id, official_salary, calculation_id,
    grade, effective_from, status, reason_for_difference, supersedes_id
  ) values (
    p_decision_id, v_calculation.pegawai_id, v_calculation.employee_name_snapshot,
    v_calculation.cabang_id, p_official_salary, p_calculation_id, v_calculation.grade,
    v_calculation.effective_on, 'proposed', v_reason, p_supersedes_id
  ) on conflict (id) do nothing;
  select * into v_existing from hris.hris_wage_decisions where id = p_decision_id;
  if not found or v_existing.calculation_id is distinct from p_calculation_id
     or v_existing.official_salary is distinct from p_official_salary
     or v_existing.reason_for_difference is distinct from v_reason
     or v_existing.supersedes_id is distinct from p_supersedes_id then
    raise exception 'hris: ID usulan tidak tersedia untuk input ini' using errcode = '23505';
  end if;
  return p_decision_id;
end;
$$;

create function hris.hris_get_wage_proposals(p_cabang_id uuid)
returns table (
  decision_id uuid, pegawai_id uuid, employee_name text, grade text, effective_from date,
  recommended_salary numeric, proposed_salary numeric, reason text, supersedes_id uuid
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_cabang_id is null then
    raise exception 'hris: cabang wajib dipilih' using errcode = '22023';
  end if;
  perform hris.hris_require_wage_permission('wage.decide');
  perform hris.hris_require_permission('wage.nominal.read', p_cabang_id);
  return query
    select d.id, d.pegawai_id, d.employee_name_snapshot, d.grade, d.effective_from,
      c.recommended_salary, d.official_salary, d.reason_for_difference, d.supersedes_id
    from hris.hris_wage_decisions d
    join hris.hris_wage_calculations c on c.id = d.calculation_id
    where d.cabang_id = p_cabang_id and d.status = 'proposed' and d.component = 'base_salary'
    order by d.created_at, d.id;
end;
$$;

create function hris.hris_get_my_wage_proposals(p_cabang_id uuid)
returns table (
  decision_id uuid, employee_name text, effective_from date, status text, rejection_reason text
)
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_cabang_id is null then
    raise exception 'hris: cabang wajib dipilih' using errcode = '22023';
  end if;
  perform hris.hris_require_wage_permission('wage.draft', p_cabang_id);
  return query
    select d.id, d.employee_name_snapshot, d.effective_from, d.status::text, d.rejection_reason
    from hris.hris_wage_decisions d
    join hris.hris_wage_calculations c on c.id = d.calculation_id
    where d.cabang_id = p_cabang_id and c.calculated_by = auth.uid()
      and d.component = 'base_salary' and d.status in ('proposed','approved','rejected')
    order by d.created_at desc, d.id;
end;
$$;

create function hris.hris_approve_wage_decision(p_decision_id uuid)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_decision hris.hris_wage_decisions%rowtype;
  v_calculation hris.hris_wage_calculations%rowtype;
  v_inputs jsonb;
begin
  perform hris.hris_require_wage_permission('wage.decide');
  select * into v_decision from hris.hris_wage_decisions where id = p_decision_id;
  if not found or not hris.hris_has_permission('wage.nominal.read', v_decision.cabang_id) then
    raise exception 'hris: usulan tidak dapat diakses' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || v_decision.pegawai_id::text, 0));
  select * into strict v_decision from hris.hris_wage_decisions where id = p_decision_id for update;
  if v_decision.status = 'approved' then
    return p_decision_id;
  end if;
  if v_decision.status <> 'proposed' or v_decision.component <> 'base_salary' then
    raise exception 'hris: hanya usulan upah pokok yang dapat ditetapkan' using errcode = '23514';
  end if;

  select * into v_calculation from hris.hris_wage_calculations
    where id = v_decision.calculation_id for share;
  perform 1 from hris.hris_policy_versions where id = v_calculation.policy_version_id for share;
  perform 1 from hris.hris_job_evaluations where id = v_calculation.job_evaluation_id for share;
  perform 1 from hris.hris_grade_ranges
    where policy_version_id = v_calculation.policy_version_id and grade = v_calculation.grade for share;
  v_inputs := hris.hris_wage_inputs(v_decision.pegawai_id, v_decision.cabang_id, v_decision.effective_from);
  if v_calculation.effective_on is distinct from v_decision.effective_from
     or v_calculation.formula_version is distinct from 'wage-scale-v1'
     or v_calculation.input_hash is distinct from encode(sha256(convert_to(v_inputs::text, 'UTF8')), 'hex') then
    raise exception 'hris: input berubah; hitung ulang sebelum menetapkan' using errcode = '23514';
  end if;

  if v_decision.supersedes_id is not null then
    update hris.hris_wage_decisions d set effective_to = v_decision.effective_from - 1
    where d.id = v_decision.supersedes_id and d.pegawai_id = v_decision.pegawai_id
      and d.component = v_decision.component and d.status = 'approved'
      and d.effective_from < v_decision.effective_from
      and (d.effective_to is null or d.effective_to >= v_decision.effective_from);
    if not found then
      raise exception 'hris: keputusan lama tidak dapat digantikan pada tanggal itu' using errcode = '23514';
    end if;
  end if;
  update hris.hris_wage_decisions set status = 'approved', decided_by = auth.uid(), decided_at = now()
    where id = p_decision_id;
  return p_decision_id;
end;
$$;

create function hris.hris_reject_wage_decision(p_decision_id uuid, p_reason text)
returns uuid
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_decision hris.hris_wage_decisions%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
begin
  perform hris.hris_require_wage_permission('wage.decide');
  select * into v_decision from hris.hris_wage_decisions where id = p_decision_id for update;
  if not found or not hris.hris_has_permission('wage.nominal.read', v_decision.cabang_id) then
    raise exception 'hris: usulan tidak dapat diakses' using errcode = '42501';
  end if;
  if v_reason is null then
    raise exception 'hris: alasan pengembalian wajib diisi' using errcode = '23514';
  end if;
  if v_decision.status = 'rejected' and v_decision.rejection_reason = v_reason then
    return p_decision_id;
  end if;
  if v_decision.status <> 'proposed' then
    raise exception 'hris: hanya usulan yang menunggu penetapan dapat dikembalikan' using errcode = '23514';
  end if;
  update hris.hris_wage_decisions
    set status = 'rejected', rejection_reason = v_reason, decided_by = auth.uid(), decided_at = now()
    where id = p_decision_id;
  return p_decision_id;
end;
$$;

revoke all on function hris.hris_wage_inputs(uuid, uuid, date),
  hris.hris_session_verified(), hris.hris_require_wage_permission(text, uuid)
  from public, anon, authenticated;
revoke all on function hris.hris_get_access(),
  hris.hris_get_wage_branches(), hris.hris_get_wage_history(uuid, uuid),
  hris.hris_get_wage_employees(uuid),
  hris.hris_calculate_wage(uuid, uuid, date),
  hris.hris_submit_wage_decision(uuid, uuid, numeric, text, uuid),
  hris.hris_get_wage_proposals(uuid), hris.hris_get_my_wage_proposals(uuid),
  hris.hris_approve_wage_decision(uuid), hris.hris_reject_wage_decision(uuid, text)
  from public, anon, authenticated;

grant usage on schema hris to authenticated;
grant execute on function hris.hris_get_access(),
  hris.hris_get_wage_branches(), hris.hris_get_wage_history(uuid, uuid),
  hris.hris_get_wage_employees(uuid),
  hris.hris_calculate_wage(uuid, uuid, date),
  hris.hris_submit_wage_decision(uuid, uuid, numeric, text, uuid),
  hris.hris_get_wage_proposals(uuid), hris.hris_get_my_wage_proposals(uuid),
  hris.hris_approve_wage_decision(uuid), hris.hris_reject_wage_decision(uuid, text)
  to authenticated;

commit;
