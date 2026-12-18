-- Katalog lembaga. Sesudah 38, memakai mandat kebijakan dan audit HRIS.
begin;
set local lock_timeout='5s';

create table if not exists hris.hris_payroll_components (
  id uuid constraint hris_payroll_components_pk primary key default gen_random_uuid(),
  code text not null constraint hris_payroll_components_code check (code ~ '^[A-Z][A-Z0-9_-]{1,29}$'),
  revision integer not null constraint hris_payroll_components_revision check (revision > 0),
  definition jsonb not null,
  archived boolean not null,
  recorded_at timestamptz not null default clock_timestamp(),
  constraint hris_payroll_components_version unique(code,revision)
);
alter table hris.hris_payroll_components enable row level security;
revoke all on hris.hris_payroll_components from public,anon,authenticated;
create or replace trigger hris_payroll_components_audit after insert or update or delete
  on hris.hris_payroll_components for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_payroll_catalog()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
begin
  if hris.hris_session_verified() is not true or
    (manage or hris.hris_has_permission('policy.read')) is not true then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object('manage',manage,'items',coalesce((
    select jsonb_agg(to_jsonb(c) order by code,revision desc)
    from hris.hris_payroll_components c
  ),'[]'::jsonb));
end;
$$;

-- Kode permanen. Arsip dan pemulihan mempertahankan definisi sebelumnya.
create or replace function hris.hris_save_payroll_component(
  p_code text, p_revision integer, p_action text, p_definition jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  prev hris.hris_payroll_components%rowtype;
  d jsonb := p_definition;
  fields constant text[] := array['name','kind','frequency','method','eligibility','source',
    'effective','tax','health','employment','thr','overtime','prorate','stack'];
begin
  perform hris.hris_require_wage_permission('policy.manage');
  if p_code is null or p_code !~ '^[A-Z][A-Z0-9_-]{1,29}$' then
    raise exception 'hris: Gunakan 2–30 karakter untuk kode, diawali huruf kapital.';
  end if;
  select * into prev from hris.hris_payroll_components where code=p_code order by revision desc limit 1;
  if coalesce(prev.revision,0) is distinct from p_revision then
    raise exception 'hris: Kode sudah dipakai atau versi berubah. Muat ulang daftar.';
  end if;
  if p_action='save' and prev.archived is not true then
    if jsonb_typeof(d) is distinct from 'object' then raise exception 'hris: Definisi wajib diisi.'; end if;
    if d-fields <> '{}'::jsonb or exists (
      select from unnest(fields) k where jsonb_typeof(d->k) is distinct from 'string'
    ) then raise exception 'hris: Struktur definisi tidak sesuai.'; end if;
    d := jsonb_set(d,'{name}',to_jsonb(regexp_replace(d->>'name','^[[:space:]]+|[[:space:]]+$','','g')));
    if length(d->>'name') not between 2 and 100
       or length(d->>'source')>250 or length(d->>'eligibility')>400
       or d->>'kind' not in ('fixed','variable','honor','overtime','thr','bonus','employee','tax','deduction','employer','benefit','refund')
       or d->>'frequency' not in ('monthly','annual','once')
       or d->>'method' not in ('amount','basePercent','day','hour','jp','shift','activity','rule')
       or exists (select from unnest(array['tax','health','employment','thr','overtime','prorate','stack']) k
                  where d->>k not in ('review','yes','no','na')) then
      raise exception 'hris: Periksa nama, kategori dan aturan komponen.';
    end if;
    if d->>'effective'<>'' then
      if d->>'effective' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception 'hris: Periksa tanggal berlaku kebijakan.';
      end if;
      perform (d->>'effective')::date;
    end if;
    if d->>'kind'='fixed' and (d->>'frequency'<>'monthly' or d->>'method' not in ('amount','basePercent','rule')) then
      raise exception 'hris: Tunjangan tetap harus bulanan dan tidak bergantung pada jumlah kegiatan.';
    end if;
    if d->>'kind'='thr' and d->>'frequency'<>'annual' then
      raise exception 'hris: Gunakan frekuensi tahunan untuk THR.';
    end if;
    if prev.definition=d then raise exception 'hris: Belum ada perubahan.'; end if;
  elsif (p_action='archive' and prev.archived=false) or (p_action='restore' and prev.archived=true) then
    d := prev.definition;
  else
    raise exception 'hris: Tindakan tidak sesuai status komponen.';
  end if;
  insert into hris.hris_payroll_components(code,revision,definition,archived)
    values(p_code,p_revision+1,d,p_action='archive');
  return hris.hris_payroll_catalog();
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'hris: Periksa tanggal berlaku kebijakan.';
when unique_violation then
  raise exception 'hris: Kode atau versi telah dipakai. Muat ulang daftar.';
end;
$$;
revoke all on function hris.hris_payroll_catalog(),hris.hris_save_payroll_component(text,integer,text,jsonb)
  from public,anon,authenticated;
grant execute on function hris.hris_payroll_catalog(),hris.hris_save_payroll_component(text,integer,text,jsonb)
  to authenticated;
notify pgrst, 'reload schema';
commit;
