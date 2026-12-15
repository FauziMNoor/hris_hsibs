-- Parameter perencanaan dapat disimpan tanpa membuat usulan rekrutmen.
-- Skrip aman dijalankan ulang: tabel hanya dibuat bila belum ada, kolom
-- revision ditambahkan bila kurang, dan fungsi/trigger ditimpa dengan
-- definisi terbaru (idempotent). Mengulang tidak mengubah data tersimpan.
begin;

create table if not exists hris.hris_staffing_parameters (
  id uuid default gen_random_uuid() constraint hris_staffing_parameters_pkey primary key,
  cabang_id uuid,
  jabatan_id uuid not null,
  year integer not null constraint hris_staffing_parameters_year_check check (year between 1900 and 9999),
  method text not null constraint hris_staffing_parameters_method_check
    check (method in ('ratio', 'structural', 'workload')),
  division text not null,
  parameters jsonb not null,
  revision integer not null default 1,
  constraint hris_staffing_parameters_scope_key unique nulls not distinct (year, jabatan_id, cabang_id)
);

-- Pengaman untuk tabel dari draf lama yang belum punya kolom revision.
alter table hris.hris_staffing_parameters
  add column if not exists revision integer not null default 1;

alter table hris.hris_staffing_parameters enable row level security;
revoke all on hris.hris_staffing_parameters from public, anon, authenticated;

create or replace trigger hris_trg_staffing_parameters_audit
after insert or update on hris.hris_staffing_parameters
for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_get_staffing_parameters(p_year integer)
returns jsonb
language sql stable security definer
set search_path = pg_catalog, pg_temp
as $$
  with branches as (
    select c.id from public.cabang c
    where hris.hris_has_permission('manpower.read', c.id)
      or hris.hris_has_permission('manpower.manage', c.id)
      or hris.hris_has_permission('manpower.review', c.id)
      or hris.hris_has_permission('manpower.approve', c.id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'roleKey', coalesce(p.cabang_id::text, 'null') || ':' || p.jabatan_id::text,
    'method', p.method, 'division', p.division, 'parameters', p.parameters, 'revision', p.revision
  )), '[]')
  from hris.hris_staffing_parameters p
  join public.jabatan j on j.id = p.jabatan_id and j.cabang_id is not distinct from p.cabang_id
  where hris.hris_session_verified() and p.year = p_year
    and (p.cabang_id in (select id from branches)
      or (p.cabang_id is null and (select count(*) from branches) = (select count(*) from public.cabang)));
$$;

create or replace function hris.hris_save_staffing_parameters(
  p_year integer, p_job uuid, p_branch uuid, p_revision integer,
  p_method text, p_division text, p_parameters jsonb
)
returns integer
language plpgsql security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_revision integer;
  v_month record;
  v_last_day integer;
begin
  if not coalesce(hris.hris_session_verified(), false) then
    raise exception 'hris: sesi belum terverifikasi' using errcode = '42501';
  end if;
  perform hris.hris_require_permission('manpower.manage', p_branch);
  if not coalesce(
    p_year between 1900 and 9999 and p_revision >= 0
    and p_method in ('ratio', 'structural', 'workload')
    and length(btrim(p_division)) between 1 and 200
    and jsonb_typeof(p_parameters) = 'object' and pg_column_size(p_parameters) <= 262144
    and exists (
      select 1 from public.jabatan j where j.id = p_job and j.cabang_id is not distinct from p_branch
    )
    and (p_branch is null or exists (select 1 from public.cabang c where c.id = p_branch)),
    false
  ) then
    raise exception 'hris: cakupan atau parameter kebutuhan tidak valid' using errcode = '22023';
  end if;

  -- Parameter yang belum lengkap boleh disimpan. Nilai yang diisi harus
  -- berbentuk sesuai kontrak form, termasuk tanggal tiap bulan tahun ajaran.
  if exists (
    select 1 from jsonb_each(p_parameters) as pairs(key, value)
    where jsonb_typeof(value) <> 'null' and jsonb_typeof(value) is distinct from case
      when key in ('studentsPerStaff', 'formation') then 'number'
      when key in ('genderGroup', 'version', 'coverageBasis') then 'string'
      when key = 'activities' then 'array'
      when key in ('policy', 'daysByMonth', 'coverageDaysByMonth', 'populationByMonth') then 'object'
    end
  ) then
    raise exception 'hris: format parameter kebutuhan tidak valid' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(
      coalesce(nullif(p_parameters->'activities', 'null'), '[]')
    ) activity
    where jsonb_typeof(activity) <> 'object'
      or jsonb_typeof(activity->'name') not in ('string', 'null')
  ) or exists (
    select 1
    from unnest(array['daysByMonth', 'populationByMonth']) as field(name)
    cross join lateral jsonb_each(coalesce(nullif(p_parameters->field.name, 'null'), '{}')) entry
    where entry.key !~ '^([1-9]|1[0-2])$' or jsonb_typeof(entry.value) not in ('number', 'null')
  ) then
    raise exception 'hris: format parameter kebutuhan tidak valid' using errcode = '22023';
  end if;

  for v_month in
    select key, value from jsonb_each(coalesce(nullif(p_parameters->'coverageDaysByMonth', 'null'), '{}'))
  loop
    if v_month.key !~ '^([1-9]|1[0-2])$' or jsonb_typeof(v_month.value) not in ('string', 'null') then
      raise exception 'hris: format tanggal layanan tidak valid' using errcode = '22023';
    end if;
    v_last_day := extract(day from make_date(
      p_year + case when v_month.key::integer < 7 then 1 else 0 end, v_month.key::integer, 1
    ) + interval '1 month - 1 day');
    if coalesce(btrim(v_month.value #>> '{}'), '') <> '' and exists (
      select 1 from regexp_split_to_table(v_month.value #>> '{}', ',') as dates(day)
      where case when btrim(day) ~ '^[0-9]{1,2}$'
        then btrim(day)::integer not between 1 and v_last_day else true end
    ) then
      raise exception 'hris: tanggal layanan harus sesuai dengan bulan yang dipilih' using errcode = '22023';
    end if;
  end loop;

  if p_revision = 0 then
    insert into hris.hris_staffing_parameters (year, jabatan_id, cabang_id, method, division, parameters)
    values (p_year, p_job, p_branch, p_method, btrim(p_division), p_parameters)
    on conflict on constraint hris_staffing_parameters_scope_key do nothing
    returning revision into v_revision;
  else
    update hris.hris_staffing_parameters
    set method = p_method, division = btrim(p_division), parameters = p_parameters, revision = revision + 1
    where year = p_year and jabatan_id = p_job and cabang_id is not distinct from p_branch
      and revision = p_revision
    returning revision into v_revision;
  end if;

  if v_revision is null then
    raise exception 'hris: parameter sudah berubah. Muat ulang halaman sebelum mengubahnya lagi'
      using errcode = '40001';
  end if;
  return v_revision;
end;
$$;

revoke all on function hris.hris_get_staffing_parameters(integer),
  hris.hris_save_staffing_parameters(integer, uuid, uuid, integer, text, text, jsonb)
  from public, anon;
grant execute on function hris.hris_get_staffing_parameters(integer),
  hris.hris_save_staffing_parameters(integer, uuid, uuid, integer, text, text, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
commit;
