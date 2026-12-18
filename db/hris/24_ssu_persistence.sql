-- SSU simulasi lembaga. Prasyarat 01–06, 08. Tidak mengubah master atau penetapan.
begin;
create table if not exists hris.hris_ssu_revisions (
  id uuid default gen_random_uuid() constraint hris_ssu_revisions_pkey primary key,
  revision integer not null constraint hris_ssu_revisions_unique unique,
  config jsonb not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create table if not exists hris.hris_ssu_scenarios (
  id uuid default gen_random_uuid() constraint hris_ssu_scenarios_pkey primary key,
  name text not null constraint hris_ssu_scenarios_name check (length(btrim(name)) between 1 and 149),
  revision integer not null constraint hris_ssu_scenarios_revision references hris.hris_ssu_revisions(revision),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  archived_by uuid, archived_at timestamptz
);
alter table hris.hris_ssu_revisions enable row level security;
alter table hris.hris_ssu_scenarios enable row level security;
revoke all on hris.hris_ssu_revisions,hris.hris_ssu_scenarios from public,anon,authenticated;
create or replace trigger hris_ssu_revision_audit after insert or update or delete
  on hris.hris_ssu_revisions for each row execute function hris.hris_log_audit_event();
create or replace trigger hris_ssu_scenario_audit after insert or update or delete
  on hris.hris_ssu_scenarios for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_ssu_number(v jsonb, lo numeric, hi numeric, places integer default 0)
returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when jsonb_typeof(v)='number' then
    v::numeric between lo and hi and round(v::numeric,places)=v::numeric else false end
$$;

create or replace function hris.hris_validate_ssu(c jsonb)
returns void language plpgsql set search_path = pg_catalog, pg_temp as $$
declare
  p jsonb := c->'parameters';
  e jsonb := c->'evaluations';
  keys text[] := array['date','umk','gap','width','step','interval','limit','unit','bonus',
                       'bounds','budget','growth','budgetGrowth','factors'];
  x jsonb; prev integer := 99; total integer := 0;
begin
  if (jsonb_typeof(c)='object' and octet_length(c::text)<=1000000
      and c-array['parameters','evaluations']='{}'::jsonb
      and jsonb_typeof(e)='object' and jsonb_typeof(p)='object'
      and p ?& keys and p-keys='{}'::jsonb
      and p->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      and (p->>'date')::date between date '1950-01-01' and date '2100-12-31'
      and hris.hris_ssu_number(p->'gap',0,30,2)
      and hris.hris_ssu_number(p->'width',1,120,2)
      and hris.hris_ssu_number(p->'step',0,12,2)
      and hris.hris_ssu_number(p->'growth',0,25,2)
      and hris.hris_ssu_number(p->'budgetGrowth',0,25,2)
      and hris.hris_ssu_number(p->'interval',1,10)
      and hris.hris_ssu_number(p->'limit',1,60)
      and hris.hris_ssu_number(p->'budget',0,1000000000000)
      and (p->'unit') in ('1'::jsonb,'100'::jsonb,'1000'::jsonb,'5000'::jsonb,'10000'::jsonb)
      and jsonb_array_length(p->'umk')=4 and jsonb_array_length(p->'bonus')=5
      and jsonb_array_length(p->'bounds') between 2 and 12
      and jsonb_array_length(p->'factors') between 1 and 12) is not true
    or exists(select from jsonb_array_elements(p->'umk') a where not hris.hris_ssu_number(a,100000,30000000))
    or exists(select from jsonb_array_elements(p->'bonus') a where not hris.hris_ssu_number(a,0,100,2))
    then raise exception 'hris: Parameter SSU tidak valid.'; end if;
  for x in select value from jsonb_array_elements(p->'bounds') loop
    if not hris.hris_ssu_number(x,prev+1,500) then raise exception 'hris: Batas grade harus meningkat.'; end if;
    prev := x::integer;
  end loop;
  if prev<>500 then raise exception 'hris: Batas terakhir harus 500.'; end if;
  for x in select value from jsonb_array_elements(p->'factors') loop
    if (jsonb_typeof(x)='object' and x-array['n','w','r']='{}'::jsonb
        and jsonb_typeof(x->'n')='string' and length(btrim(x->>'n')) between 1 and 149
        and hris.hris_ssu_number(x->'w',0,100) and jsonb_array_length(x->'r')=5) is not true
      or exists(select from jsonb_array_elements(x->'r') r where jsonb_typeof(r)<>'string'
        or length(btrim(r#>>'{}')) not between 1 and 149)
      then raise exception 'hris: Faktor atau rubrik tidak valid.'; end if;
    total := total+(x->'w')::integer;
  end loop;
  if total<>100 then raise exception 'hris: Jumlah bobot harus 100%%.'; end if;
  -- Jangan sampai penyimpanan dari daftar parsial menghapus penilaian cabang lain.
  if exists(select from public.jabatan j where not (e ? j.id::text))
     or exists(select from jsonb_object_keys(e) k where not exists(select from public.jabatan j where j.id::text=k))
    then raise exception 'hris: Daftar jabatan berubah atau tidak lengkap. Periksa cakupan semua cabang dan muat ulang.'; end if;
  for x in select value from jsonb_each(e) loop
    if jsonb_array_length(x) is distinct from jsonb_array_length(p->'factors')
      or exists(select from jsonb_array_elements(x) a where a<>'null'::jsonb and not hris.hris_ssu_number(a,1,5))
      then raise exception 'hris: Level evaluasi jabatan tidak valid.'; end if;
  end loop;
end $$;

create or replace function hris.hris_get_ssu_state()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
  current_row hris.hris_ssu_revisions%rowtype;
begin
  if not hris.hris_session_verified() then raise insufficient_privilege; end if;
  if not manage and not hris.hris_has_permission('policy.read') then
    return jsonb_build_object('canManage',false,'canRead',false,'scenarios','[]'::jsonb);
  end if;
  select * into current_row from hris.hris_ssu_revisions order by revision desc limit 1;
  return jsonb_build_object('canManage',manage,'canRead',true,'revision',coalesce(current_row.revision,0),
    'config',current_row.config,'scenarios',coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'revision',s.revision,'config',r.config)
        order by s.created_at desc,s.id)
      from hris.hris_ssu_scenarios s join hris.hris_ssu_revisions r using(revision)
      where s.archived_at is null),'[]'::jsonb));
end $$;

create or replace function hris.hris_save_ssu_state(p_revision integer,p_config jsonb,
  p_name text default null,p_archive uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  last_row hris.hris_ssu_revisions%rowtype;
begin
  if not hris.hris_session_verified() or not hris.hris_has_permission('policy.manage')
    then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  select * into last_row from hris.hris_ssu_revisions order by revision desc limit 1;
  if p_revision is distinct from coalesce(last_row.revision,0)
    then raise exception 'hris: Revisi SSU sudah berubah. Muat ulang halaman sebelum menyimpan kembali.'; end if;
  if p_archive is not null then
    if p_name is not null or p_config is not null then raise exception 'hris: Permintaan arsip tidak valid.'; end if;
    update hris.hris_ssu_scenarios set archived_at=now(),archived_by=auth.uid()
      where id=p_archive and archived_at is null;
    if not found then raise exception 'hris: Skenario tidak ditemukan.'; end if;
    p_config := last_row.config;
  else
    perform hris.hris_validate_ssu(p_config);
  end if;
  insert into hris.hris_ssu_revisions(revision,config) values(p_revision+1,p_config);
  if p_name is not null then
    if length(btrim(p_name)) not between 1 and 149 then raise exception 'hris: Nama skenario harus 1–149 karakter.'; end if;
    insert into hris.hris_ssu_scenarios(name,revision) values(btrim(p_name),p_revision+1);
  end if;
  return hris.hris_get_ssu_state();
end $$;
revoke all on function hris.hris_ssu_number(jsonb,numeric,numeric,integer),hris.hris_validate_ssu(jsonb),
  hris.hris_get_ssu_state(),hris.hris_save_ssu_state(integer,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function hris.hris_get_ssu_state(),hris.hris_save_ssu_state(integer,jsonb,text,uuid) to authenticated;
notify pgrst, 'reload schema';
commit;
