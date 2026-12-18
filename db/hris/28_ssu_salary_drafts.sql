-- Setelah 08 dan 23–27. Draf bersama per pegawai/cabang, terpisah dari keputusan.
begin;
create table if not exists hris.hris_ssu_salary_drafts (
  id uuid default gen_random_uuid() constraint hris_ssu_salary_drafts_pkey primary key,
  pegawai_id uuid not null, cabang_id uuid not null,
  amount numeric(14,2) not null constraint hris_ssu_salary_amount check (amount>0 and amount<'Infinity'::numeric),
  effective_on date not null, reason text,
  revision integer not null, updated_by uuid not null, updated_at timestamptz not null default now(),
  decision_id uuid constraint hris_ssu_salary_decision references hris.hris_wage_decisions(id),
  constraint hris_ssu_salary_scope unique (pegawai_id,cabang_id)
);
alter table hris.hris_ssu_salary_drafts enable row level security;
revoke all on hris.hris_ssu_salary_drafts from public,anon,authenticated;
create or replace trigger hris_ssu_salary_audit after insert or update or delete
  on hris.hris_ssu_salary_drafts for each row execute function hris.hris_log_audit_event();

create or replace function hris.hris_ssu_salary(
  p_pegawai_id uuid, p_cabang_id uuid, p_action text default 'load',
  p_revision integer default null, p_effective_on date default null,
  p_amount numeric default null, p_reason text default null, p_expected numeric default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  draft hris.hris_ssu_salary_drafts%rowtype;
  pending hris.hris_wage_decisions%rowtype;
  previous hris.hris_wage_decisions%rowtype;
  calc jsonb;
  decision uuid;
  reason_text text := nullif(btrim(p_reason),'');
  rejection text;
begin
  perform hris.hris_require_wage_permission('wage.draft',p_cabang_id);
  perform hris.hris_require_permission('wage.nominal.read',p_cabang_id);
  if p_cabang_id is null or not exists (
    select from public.kepegawaian k join public.kepegawaian_cabang l on l.kepegawaian_id=k.id
    where k.id=p_pegawai_id and k.status='active' and l.cabang_id=p_cabang_id
  ) then raise exception 'hris: Pegawai aktif tidak ditemukan di cabang ini.'; end if;
  if p_action is null or p_action not in ('load','save','preview','submit') then
    raise exception 'hris: Tindakan tidak dikenal.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('hris:wage:' || p_pegawai_id::text,0));
  select * into draft from hris.hris_ssu_salary_drafts
    where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id;
  select * into pending from hris.hris_wage_decisions
    where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id and component='base_salary'
    and status='proposed' order by created_at desc limit 1;
  if p_action='load' then
    select rejection_reason into rejection from hris.hris_wage_decisions
      where id=draft.decision_id and pegawai_id=p_pegawai_id and cabang_id=p_cabang_id and status='rejected';
    return jsonb_build_object('revision',coalesce(draft.revision,0),
      'rejection',rejection,
      'draft',case when draft.id is not null and (draft.decision_id is null or rejection is not null) then
        jsonb_build_object('amount',draft.amount,'date',draft.effective_on,'reason',draft.reason) end,
      'pending',case when pending.id is not null then
        jsonb_build_object('amount',pending.official_salary,'date',pending.effective_from,'reason',pending.reason_for_difference) end,
      'history',coalesce((select jsonb_agg(jsonb_build_object('amount',official_salary,'from',effective_from,'to',effective_to)
        order by effective_from desc) from hris.hris_wage_decisions where pegawai_id=p_pegawai_id
        and cabang_id=p_cabang_id and component='base_salary' and status='approved'),'[]'::jsonb));
  end if;
  if pending.id is not null then raise exception 'hris: Usulan masih menunggu keputusan Direktur.'; end if;
  if p_revision is distinct from coalesce(draft.revision,0) then
    raise exception 'hris: Draf sudah berubah. Tutup dan buka kembali form gaji.';
  end if;
  if p_effective_on is null or not isfinite(p_effective_on) or length(reason_text)>1000 then
    raise exception 'hris: Periksa tanggal berlaku dan panjang alasan.';
  end if;
  if p_action='preview' then
    calc := hris.hris_wage_inputs(p_pegawai_id,p_cabang_id,p_effective_on);
    return jsonb_build_object('recommended',calc->'recommended','grade',calc->'grade');
  end if;
  if p_amount is null or p_amount<=0 or p_amount>999999999999.99 or round(p_amount,2)<>p_amount then
    raise exception 'hris: Nominal gaji pokok tidak valid.';
  end if;
  if p_action='submit' then
    if exists(select from hris.hris_wage_decisions where pegawai_id=p_pegawai_id and component='base_salary'
      and status='approved' and (effective_from>=p_effective_on or
      (cabang_id is distinct from p_cabang_id and (effective_to is null or effective_to>=p_effective_on)))) then
      raise exception 'hris: Periode bertabrakan dengan penetapan lain. Periksa cabang dan tanggal mulai revisi.';
    end if;
    select * into previous from hris.hris_wage_decisions where pegawai_id=p_pegawai_id
      and cabang_id=p_cabang_id and component='base_salary' and status='approved'
      and effective_from<p_effective_on and (effective_to is null or effective_to>=p_effective_on);
    calc := hris.hris_calculate_wage(p_pegawai_id,p_cabang_id,p_effective_on);
    if p_expected is distinct from (calc->>'recommended_salary')::numeric then
      raise exception 'hris: Rekomendasi berubah. Periksa ulang sebelum mengajukan.';
    end if;
    decision := hris.hris_submit_wage_decision(gen_random_uuid(),(calc->>'calculation_id')::uuid,
      p_amount,reason_text,previous.id);
  end if;
  insert into hris.hris_ssu_salary_drafts(pegawai_id,cabang_id,amount,effective_on,reason,revision,updated_by,decision_id)
    values(p_pegawai_id,p_cabang_id,p_amount,p_effective_on,reason_text,p_revision+1,auth.uid(),decision)
    on conflict (pegawai_id,cabang_id) do update set amount=excluded.amount,effective_on=excluded.effective_on,
      reason=excluded.reason,revision=excluded.revision,updated_by=auth.uid(),updated_at=now(),decision_id=excluded.decision_id;
  return jsonb_build_object('revision',p_revision+1,'submitted',decision is not null);
end $$;
revoke all on function hris.hris_ssu_salary(uuid,uuid,text,integer,date,numeric,text,numeric) from public,anon,authenticated;
grant execute on function hris.hris_ssu_salary(uuid,uuid,text,integer,date,numeric,text,numeric) to authenticated;
notify pgrst,'reload schema';
commit;
