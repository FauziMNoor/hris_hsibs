-- Sesudah 36 (kompatibel dengan 37). Tidak memberi mandat atau memutuskan pengajuan.
begin;
set local lock_timeout='5s';
do $check$
begin
  if to_regprocedure('hris.hris_ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date)') is null then
    raise exception 'Pasang migrasi 36 terlebih dahulu.';
  end if;
end $check$;

-- Satu penunjukan lembaga melalui RPC khusus Pengaturan Mandat.
create unique index if not exists hris_uq_ssu_self_approval_director
  on hris.hris_access_grants(permission)
  where permission='policy.self_approve' and revoked_at is null;

alter table hris.hris_ssu_policy_requests
  add column if not exists self_approval_grant_id uuid
    constraint hris_ssu_request_self_grant_fk references hris.hris_access_grants(id);

alter table hris.hris_ssu_policy_requests drop constraint if exists hris_ssu_request_status;
alter table hris.hris_ssu_policy_requests add constraint hris_ssu_request_status check (
  (status='submitted' and decided_by is null and decided_at is null
    and policy_id is null and self_approval_grant_id is null)
  or (decided_by is not null and decided_at is not null and (
    (status='returned' and decided_by<>submitted_by and nullif(btrim(reason),'') is not null
      and policy_id is null and self_approval_grant_id is null)
    or (status='approved' and policy_id is not null and (
      (decided_by<>submitted_by and self_approval_grant_id is null)
      or (decided_by=submitted_by and self_approval_grant_id is not null
        and reason is not null and reason ~ '[^[:space:]]' and length(reason)<=1000)
    ))
  ))
);

create or replace function hris.hris_ssu_policy_board()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  manage boolean := hris.hris_has_permission('policy.manage');
  decide boolean := hris.hris_has_permission('policy.decide');
begin
  if not hris.hris_session_verified() or not (manage or decide or hris.hris_has_permission('policy.read'))
    then raise insufficient_privilege; end if;
  return jsonb_build_object('canManage',manage,'canDecide',decide,
    'canSelfApprove',manage and decide and hris.hris_has_permission('policy.self_approve'),
    'governance',true,'requests',coalesce((
      select jsonb_agg(jsonb_build_object('id',q.id,'scenario',s.id,'name',s.name,'revision',s.revision,
        'config',r.config,'jobs',q.job_names,'mine',q.submitted_by=auth.uid(),
        'consultation',case when manage or decide then q.consultation end,
        'reviewOn',q.review_on,'reviewNo',q.review_no,'reviewedAt',q.reviewed_at,
        'reviewNote',case when manage or decide then q.review_note end,
        'submitted',q.submitted_at,'decided',q.decided_at,'selfApproved',q.self_approval_grant_id is not null,
        'reason',case when q.self_approval_grant_id is null or manage or decide then q.reason end,
        'status',case when p.id is not null then p.status::text else q.status end,
        'version',p.version,'effective',p.effective_from,'policyId',p.id) order by q.submitted_at desc,q.id)
      from hris.hris_ssu_policy_requests q join hris.hris_ssu_scenarios s on s.id=q.scenario_id
      join hris.hris_ssu_revisions r on r.revision=s.revision
      left join hris.hris_policy_versions p on p.id=q.policy_id
    ),'[]'::jsonb));
end $$;


-- Seperti 36, dengan tindakan tersendiri untuk pengesahan oleh pengaju.
-- RPC lama hris_ssu_policy_action tetap memanggil fungsi ini.
create or replace function hris.hris_ssu_policy_action_checked(p_action text,p_id uuid,p_reason text default null,p_active uuid default null,p_consultation jsonb default null,p_review_on date default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  q hris.hris_ssu_policy_requests%rowtype;
  s hris.hris_ssu_scenarios%rowtype;
  cfg jsonb; names jsonb; current_id uuid; new_id uuid; next_version int;
  special_grant uuid;
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if p_action is null or p_action not in ('submit','approve','return','approve_self') then raise invalid_parameter_value; end if;
  perform hris.hris_require_wage_permission(case when p_action='submit' then 'policy.manage' else 'policy.decide' end);
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  if p_action<>'submit' then
    select * into q from hris.hris_ssu_policy_requests where id=p_id and status='submitted' for update;
    if not found then raise exception 'hris: Pengajuan sudah diproses atau tidak ditemukan. Muat ulang.'; end if;
    if p_action='approve_self' then
      if q.submitted_by<>auth.uid() then
        raise exception 'hris: Gunakan pengesahan biasa untuk usulan orang lain.' using errcode='42501';
      end if;
      -- Pastikan ketiga mandat masih aktif dan tidak dicabut di tengah transaksi.
      with locked_grants as materialized (
        select id, permission from hris.hris_access_grants
        where user_id=auth.uid() and permission in ('policy.manage','policy.decide','policy.self_approve')
          and cabang_id is null and bidang_id is null and revoked_at is null
          and current_date between valid_from and coalesce(valid_to,'infinity')
        order by id for share
      )
      select id into special_grant from locked_grants
        where permission='policy.self_approve' and (select count(distinct permission) from locked_grants)=3;
      if special_grant is null then
        raise exception 'hris: Mandat pengesahan usulan sendiri tidak lengkap atau sudah dicabut.' using errcode='42501';
      end if;
      if p_reason is null or p_reason !~ '[^[:space:]]' or length(p_reason)>1000 then
        raise exception 'hris: Isi alasan pengesahan usulan sendiri (1–1000 karakter).' using errcode='22023';
      end if;
    elsif q.submitted_by=auth.uid() then
      raise exception 'hris: Pengaju tidak dapat memutuskan pengajuan sendiri melalui alur biasa.' using errcode='42501';
    end if;
    if p_action='return' then
      if p_reason is null or p_reason !~ '[^[:space:]]' or length(p_reason)>1000 then raise exception 'hris: Isi alasan pengembalian (1–1000 karakter).'; end if;
      update hris.hris_ssu_policy_requests set status='returned',reason=btrim(p_reason),decided_by=auth.uid(),decided_at=now() where id=q.id;
      return hris.hris_ssu_policy_board();
    end if;
  end if;
  select * into s from hris.hris_ssu_scenarios where id=coalesce(q.scenario_id,p_id) and archived_at is null for update;
  if not found then raise exception 'hris: Skenario tidak tersedia.'; end if;
  select config into strict cfg from hris.hris_ssu_revisions where revision=s.revision;
  perform hris.hris_validate_ssu(cfg);
  select jsonb_object_agg(id::text,jabatan) into names from public.jabatan;
  if names is null or exists(select from jsonb_each(cfg->'evaluations') e where e.value @> '[null]'::jsonb)
    then raise exception 'hris: Lengkapi evaluasi semua jabatan lalu simpan skenario baru.'; end if;
  if p_action='submit' then
    if exists(select from hris.hris_ssu_policy_requests x left join hris.hris_policy_versions v on v.id=x.policy_id
      where x.scenario_id=s.id and (x.status='submitted' or v.status='active'))
      then raise exception 'hris: Skenario sudah diajukan atau aktif.'; end if;
    if p_consultation is null or jsonb_typeof(p_consultation)<>'object'
      or exists(select from unnest(array['date','representative','suggestions','response','reference']) k
        where jsonb_typeof(p_consultation->k) is distinct from 'string'
        or coalesce(p_consultation->>k,'') !~ '[^[:space:]]' or length(p_consultation->>k)>2000)
      or p_consultation->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (p_consultation->>'date')::date > today then
      raise exception 'hris: Lengkapi catatan konsultasi dan periksa tanggal pertemuan.'; end if;
    if p_review_on is null or not isfinite(p_review_on) or p_review_on<=today then
      raise exception 'hris: Pilih tanggal peninjauan mendatang.'; end if;
    insert into hris.hris_ssu_policy_requests(scenario_id,job_names,consultation,review_on)
      values(s.id,names,jsonb_build_object('date',p_consultation->>'date','representative',p_consultation->>'representative',
        'suggestions',p_consultation->>'suggestions','response',p_consultation->>'response',
        'reference',p_consultation->>'reference'),p_review_on);
  else
    if q.consultation is null or q.review_on is null or q.review_on<=today then
      raise exception 'hris: Kembalikan usulan untuk melengkapi konsultasi dan jadwal tinjauan.'; end if;
    if names is distinct from q.job_names then raise exception 'hris: Jabatan berubah. Kembalikan untuk ditinjau ulang.'; end if;
    select id into current_id from hris.hris_policy_versions where policy_kind='wage_structure' and cabang_id is null and status='active' for update;
    if current_id is distinct from p_active then raise exception 'hris: Kebijakan aktif berubah. Muat ulang dan tinjau kembali.'; end if;
    select coalesce(max(version),0)+1 into next_version from hris.hris_policy_versions where policy_kind='wage_structure' and cabang_id is null;
    update hris.hris_policy_versions set status='superseded',effective_to=greatest(effective_from,today-1) where id=current_id;
    insert into hris.hris_policy_versions(policy_kind,version,label,status,effective_from,parameters,basis_note,created_by,approved_by,approved_at)
      values ('wage_structure',next_version,s.name,'active',today,cfg,'SSU · revisi '||s.revision,q.submitted_by,auth.uid(),now()) returning id into new_id;
    update hris.hris_ssu_policy_requests set status='approved',policy_id=new_id,
      decided_by=auth.uid(),decided_at=now(),self_approval_grant_id=special_grant,
      reason=case when special_grant is not null then btrim(p_reason) end where id=q.id;
  end if;
  return hris.hris_ssu_policy_board();
end $$;

revoke all on function hris.hris_ssu_policy_board(),
  hris.hris_ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date) from public,anon,authenticated;
grant execute on function hris.hris_ssu_policy_board(),
  hris.hris_ssu_policy_action_checked(text,uuid,text,uuid,jsonb,date) to authenticated;
-- Tampilkan penunjukan di matriks. RPC tambah/ubah lama tetap tidak menerima
-- policy.self_approve, termasuk melalui perubahan izin pada baris lama.
create or replace function hris.hris_staffing_access_settings()
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform hris.hris_require_access_manager();

  return jsonb_build_object(
    'supportsPolicySelfApprove', true,
    'supportsPolicyDecide', true, 'supportsPolicy', true, 'supportsNominal', true, 'supportsWageDraft', true, 'supportsWageDecide', true,
    'branches', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.cabang) order by c.cabang)
      from public.cabang c
    ), '[]'),
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'userId', g.user_id, 'email', u.email, 'permission', g.permission,
        'branchId', g.cabang_id, 'validFrom', g.valid_from, 'validTo', g.valid_to,
        'active', g.valid_from <= current_date and (g.valid_to is null or g.valid_to >= current_date)
      ) order by u.email, g.permission, g.id)
      from hris.hris_access_grants g
      left join auth.users u on u.id = g.user_id
      where (hris.hris_managed_grant(g.permission,g.cabang_id)
        or (g.permission='policy.self_approve' and g.cabang_id is null))
        and g.bidang_id is null and g.revoked_at is null
    ), '[]')
  );
end;
$$;

-- Bila mandat dasar dicabut atau dialihkan lewat klien lama, pengecualian
-- tidak boleh hidup kembali otomatis saat mandat dasar diberikan lagi.
create or replace function hris.hris_revoke_ssu_director_exception()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if new.revoked_at is not null or new.permission<>old.permission
     or new.user_id<>old.user_id or new.cabang_id is not null or new.bidang_id is not null then
    update hris.hris_access_grants set revoked_at=now()
      where permission='policy.self_approve' and user_id=old.user_id and revoked_at is null;
  end if;
  return null;
end $$;
revoke all on function hris.hris_revoke_ssu_director_exception() from public,anon,authenticated;
create or replace trigger hris_trg_revoke_ssu_director_exception
  after update on hris.hris_access_grants for each row
  when (old.permission in ('policy.manage','policy.decide') and old.revoked_at is null
    and old.cabang_id is null and old.bidang_id is null)
  execute function hris.hris_revoke_ssu_director_exception();

-- Khusus saat centang pengecualian berubah. p_changes berisi perubahan biasa
-- yang disimpan oleh RPC 31 dalam transaksi yang sama. Tidak ada pelimpahan
-- access.manage. Pencabutan memerlukan ID mandat yang dilihat pengelola.
create or replace function hris.hris_save_ssu_director_access(
  p_user_id uuid, p_employee_id uuid, p_revoke_id uuid, p_changes jsonb
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  expires date;
  total integer;
begin
  perform hris.hris_require_access_manager();
  if p_user_id is null or jsonb_typeof(p_changes) is distinct from 'array' then
    raise invalid_parameter_value;
  end if;
  if jsonb_array_length(p_changes)>499 then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended('hris.ssu',0));
  if p_revoke_id is not null then
    update hris.hris_access_grants set revoked_at=now()
      where id=p_revoke_id and user_id=p_user_id and permission='policy.self_approve'
        and cabang_id is null and bidang_id is null and revoked_at is null;
    if not found then
      raise exception 'hris: Pengecualian sudah berubah. Muat ulang Pengaturan Mandat.' using errcode='22023';
    end if;
  end if;
  if jsonb_array_length(p_changes)>0 then
    perform hris.hris_save_staffing_access_bulk(p_changes);
  end if;
  if p_revoke_id is null then
    if not exists (select from hris.hris_staffing_employee_accounts
                   where employee_id=p_employee_id and user_id=p_user_id) then
      raise exception 'hris: Pilih pegawai aktif dengan akun HIBRO yang terhubung.' using errcode='22023';
    end if;
    select count(distinct permission),min(valid_to) into total,expires from (
      select permission,valid_to from hris.hris_access_grants
      where user_id=p_user_id and permission in ('policy.manage','policy.decide')
        and cabang_id is null and bidang_id is null and revoked_at is null
        and current_date between valid_from and coalesce(valid_to,'infinity')
      order by id for share
    ) locked_grants;
    if total<>2 then
      raise exception 'hris: Aktifkan Kelola Struktur & Skala Upah dan Pengesahan kebijakan SSU Direktur untuk akun ini.' using errcode='22023';
    end if;
    insert into hris.hris_access_grants(user_id,permission,valid_to,reason,granted_by)
      values(p_user_id,'policy.self_approve',expires,
        'Penunjukan Direktur untuk pengesahan usulan kebijakan SSU sendiri melalui Pengaturan Mandat',auth.uid());
  end if;
  return hris.hris_staffing_access_settings();
exception when unique_violation then
  raise exception 'hris: Pengecualian Direktur sudah diberikan. Cabut mandat sebelumnya terlebih dahulu.' using errcode='22023';
end $$;
revoke all on function hris.hris_staffing_access_settings(),
  hris.hris_save_ssu_director_access(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function hris.hris_staffing_access_settings(),
  hris.hris_save_ssu_director_access(uuid,uuid,uuid,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
