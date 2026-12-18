-- Sesudah 36. Satu transaksi untuk draf dan wilayah yang dicentang di Edit parameter.
begin;
set local lock_timeout='5s';
do $check$
begin
  if to_regprocedure('hris.hris_ssu_minimums_for_year(integer,text,numeric,text,integer)') is null then
    raise exception 'Pasang migrasi 36 terlebih dahulu.';
  end if;
end $check$;

create or replace function hris.hris_save_ssu_parameters(p_revision integer,p_config jsonb,p_minimums jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  regions constant text[] := array['Kab. Purworejo','Kab. Sukabumi','Kab. Bekasi','Kota Bekasi'];
  i integer;
  entry jsonb;
  result jsonb;
  yr integer;
begin
  perform hris.hris_require_wage_permission('policy.manage');
  if jsonb_typeof(p_minimums) is distinct from 'array' or jsonb_array_length(p_minimums) not between 1 and 4
      or (select count(distinct x->>'region') from jsonb_array_elements(p_minimums) x)<>jsonb_array_length(p_minimums) then
    raise exception 'hris: Pilih wilayah resmi tanpa duplikasi.';
  end if;
  -- RPC 24 memeriksa revisi, hak akses dan konfigurasi serta mengunci draf.
  result := hris.hris_save_ssu_state(p_revision,p_config,null,null);
  yr := extract(year from (p_config->'parameters'->>'date')::date);
  for entry in select value from jsonb_array_elements(p_minimums) loop
    i := array_position(regions,entry->>'region')-1;
    if i is null or not hris.hris_ssu_number(entry->'amount',100000,30000000,2)
      or not hris.hris_ssu_number(entry->'revision',0,2147483646)
      or jsonb_typeof(entry->'source') is distinct from 'string'
      or ceil((entry->>'amount')::numeric) is distinct from (p_config->'parameters'->'umk'->>i)::numeric then
      raise exception 'hris: UMK resmi dan acuan wilayah tidak cocok.';
    end if;
    -- RPC 36 memeriksa sumber, revisi per wilayah dan menyimpan riwayat.
    perform hris.hris_ssu_minimums_for_year(yr,entry->>'region',(entry->>'amount')::numeric,
      entry->>'source',(entry->>'revision')::integer);
  end loop;
  return result;
end $$;
revoke all on function hris.hris_save_ssu_parameters(integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function hris.hris_save_ssu_parameters(integer,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
