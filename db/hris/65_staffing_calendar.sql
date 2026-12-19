-- 65 setelah 64. D17, kalender KBM HIBRO hanya dibaca.
begin;
do $$
begin
  if to_regprocedure('hris.hris_staffing_budget(integer)') is null then
    raise exception 'hris: Pasang SQL 64 sebelum 65.'; end if;
end $$;

create or replace function hris.hris_staffing_calendar(p_year integer)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare ta record; first_day date; last_day date; weekdays int[]; result jsonb;
begin
  if hris.hris_session_verified() is not true or not exists(
    select from public.cabang b where hris.hris_can_view_staffing_branch(b.id))
    then raise insufficient_privilege; end if;
  if p_year is null or p_year not between 1900 and 9998 then
    raise exception 'hris: Periksa tahun ajaran.'; end if;
  first_day:=make_date(p_year,7,1);
  last_day:=make_date(p_year+1,6,30);
  select t.id,t.tanggal_mulai,t.tanggal_selesai,count(*) over() as matches into ta
    from public.tahun_ajaran t
    where regexp_replace(t.tahun_ajaran,'[[:space:]]','','g') ~
      ('^'||p_year||'[/–-]'||(p_year+1)||'$') limit 1;
  if ta.matches is distinct from 1 or ta.tanggal_mulai>last_day or ta.tanggal_selesai<first_day then
    return jsonb_build_object('issue','Tahun ajaran HIBRO tidak ditemukan, ganda atau di luar periode.'); end if;
  select array_agg(distinct h.hari_ke::int order by h.hari_ke::int) into weekdays
    from public.akademik_setting_hari h where h.tahun_ajaran_id=ta.id and h.is_active
      and h.hari_ke between 1 and 7 and coalesce(nullif(to_jsonb(h)->>'kategori',''),'kbm')='kbm';
  if weekdays is null then
    return jsonb_build_object('issue','Hari KBM aktif belum tersedia di HIBRO untuk tahun ajaran ini.'); end if;

  with branches as materialized (
    select id,cabang from public.cabang where hris.hris_can_view_staffing_branch(id)
  ), classes as materialized (
    select k.id,k.cabang_id,k.nama_kelas::text as name from public.kelas k join branches b on b.id=k.cabang_id
    where k.status='aktif'
  ), scopes as materialized (
    select id as branch,'branch:'||id as scope,'Umum cabang' as label,
      null::text as class_id,null::text as class_name,null::text as group_id,null::text as group_name
    from branches
    union all
    select cabang_id,'class:'||id,'Kelas '||name,id::text,name,null,null from classes
    union all
    select r.cabang_id,'rombel:'||r.id,'Rombel '||r.rombel||' · kelas '||r.kelas,
      k.id::text,k.name,r.id::text,r.rombel::text
    from public.rombel r join classes k on k.cabang_id=r.cabang_id and k.name=r.kelas::text
    where r.status='aktif' and (select count(*) from classes c where c.cabang_id=k.cabang_id and c.name=k.name)=1
  ), events as materialized (
    select k.cabang_id,k.tanggal_mulai as starts,coalesce(k.tanggal_selesai,k.tanggal_mulai) as ends,
      coalesce(to_jsonb(k.kelas_ids),'[]') as ids,coalesce(to_jsonb(k.target_kelas),'[]') as classes,
      coalesce(to_jsonb(k.target_rombel),'[]') as groups,
      (k.is_libur is true or k.is_libur_nasional is true or lower(btrim(k.tipe))='libur'
       or (not k.is_hari_efektif and lower(coalesce(k.warna,''))<>'#22c55e')) as excluded
    from public.akademik_kalender k where k.tahun_ajaran_id=ta.id and k.is_active is true
      and (k.cabang_id is null or k.cabang_id in (select id from branches))
      and k.tanggal_mulai<=last_day and coalesce(k.tanggal_selesai,k.tanggal_mulai)>=first_day
  ), applicable as materialized (
    select s.scope,e.starts,e.ends,e.excluded from scopes s join events e
      on (e.cabang_id is null or e.cabang_id=s.branch)
      and (case when e.ids<>'[]' then e.ids ? s.class_id else e.classes='[]'
        or e.classes ? s.class_id or e.classes ? s.class_name end)
      and (e.groups='[]' or e.groups ? s.group_id or e.groups ? s.group_name)
  ), dates as (
    select first_day+n as day from generate_series(0,last_day-first_day) n
  ), daily as (
    select s.scope,d.day,extract(month from d.day)::int as m,
      d.day between ta.tanggal_mulai and ta.tanggal_selesai as inside,
      extract(isodow from d.day)::int=any(weekdays) as kbm,
      coalesce(bool_or(e.excluded),false) as blocked
    from scopes s cross join dates d left join applicable e on e.scope=s.scope and d.day between e.starts and e.ends
    group by s.scope,d.day
  ), monthly as (
    select scope,m,case when bool_or(inside) then count(*) filter(where inside and kbm and not blocked) end as days,
      coalesce(jsonb_agg(extract(day from day)::int order by day) filter(where inside and kbm and blocked),'[]') as excluded
    from daily group by scope,m
  ), rolls as (
    select scope,jsonb_object_agg(m,days) as days,jsonb_object_agg(m,excluded) as excluded
    from monthly group by scope
  )
  select jsonb_build_object('yearId',ta.id,'year',p_year,'weekdays',weekdays,
    'start',ta.tanggal_mulai,'end',ta.tanggal_selesai,'scopes',jsonb_agg(jsonb_build_object(
      'scope',s.scope,'branch',s.branch,'campus',b.cabang,'label',s.label,
      'issue',case when not exists(select from applicable e where e.scope=s.scope)
        then 'Tidak ada entri kalender aktif untuk cakupan ini.'
        when exists(select from applicable e where e.scope=s.scope and e.ends<e.starts)
        then 'Rentang tanggal kalender tidak valid.' end,
      'days',r.days,'excluded',r.excluded) order by b.cabang,s.scope))
  into result from scopes s join rolls r using(scope) join branches b on b.id=s.branch;
  return result;
end $$;
revoke all on function hris.hris_staffing_calendar(integer) from public,anon,authenticated;
grant execute on function hris.hris_staffing_calendar(integer) to authenticated;

-- SQL 17 dan 18 menyimpan policy di JSON parameter. Cek juga jalur RPC lama.
-- Usulan tersimpan tetap memakai snapshot pada saat pengambilan parameter.
create or replace function hris.hris_check_teacher_calendar()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare selected jsonb; data jsonb; entry jsonb; method_name text;
begin
  if tg_table_name='hris_staffing_parameters' then
    selected:=new.parameters#>'{policy,teacherCalendar}';
    method_name:=new.method;
  else
    selected:=new.payload#>'{parameters,policy,teacherCalendar}';
    method_name:=new.payload->>'method';
    if tg_op='UPDATE' and old.payload#>'{parameters,policy,teacherCalendar}'=selected
      and old.year=new.year and old.cabang_id is not distinct from new.cabang_id
      and old.jabatan_id=new.jabatan_id and old.payload->>'method'=method_name then return new; end if;
  end if;
  if selected is null or selected='null' then return new; end if;
  data:=hris.hris_staffing_calendar(new.year);
  select x into entry from jsonb_array_elements(data->'scopes') x
    where x->>'scope'=selected->>'scope' and (new.cabang_id is null or x->>'branch'=new.cabang_id::text);
  if method_name is distinct from 'workload' or entry is null or entry->>'issue' is not null
    or selected is distinct from jsonb_build_object('scope',entry->'scope','yearId',data->'yearId','days',entry->'days')
    then raise exception 'hris: Kalender guru tidak tersedia atau berubah. Muat ulang dan periksa cakupan.'; end if;
  return new;
end $$;
revoke all on function hris.hris_check_teacher_calendar() from public,anon,authenticated;
create or replace trigger hris_calendar_parameters_check before insert or update of parameters,year,cabang_id,jabatan_id,method
  on hris.hris_staffing_parameters for each row execute function hris.hris_check_teacher_calendar();
create or replace trigger hris_calendar_proposal_check before insert or update of payload,year,cabang_id,jabatan_id
  on hris.hris_staffing_proposals for each row execute function hris.hris_check_teacher_calendar();
notify pgrst,'reload schema';
commit;
