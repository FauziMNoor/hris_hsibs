-- Setelah 66. Form 40 tetap membaca riwayat dengan mandat pemohon.
begin;

-- RPC 36 tetap dipakai internal untuk revisi, minimum, rekomendasi dan audit.
revoke all on function hris.hris_ssu_salary_checked(uuid,uuid,text,integer,date,numeric,text,numeric,numeric,text,uuid)
  from public,anon,authenticated;

create or replace function hris.hris_ssu_salary_from_payroll(
  p_pegawai_id uuid, p_cabang_id uuid, p_action text,
  p_revision integer default null, p_effective_on date default null,
  p_amount numeric default null, p_reason text default null, p_expected numeric default null,
  p_allowance_id uuid default null, p_floor uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare a hris.hris_fixed_approved%rowtype;
begin
  if p_action='submit' then
    perform hris.hris_require_wage_permission('wage.draft',p_cabang_id);
    perform hris.hris_require_permission('wage.nominal.read',p_cabang_id);
    perform pg_advisory_xact_lock(hashtextextended('hris:wage:'||p_pegawai_id::text,0));
    select * into a from hris.hris_fixed_approved
      where pegawai_id=p_pegawai_id and cabang_id=p_cabang_id
      and p_effective_on between effective_from and coalesce(effective_to,'infinity');
    if not found then
      raise exception 'hris: Tetapkan tunjangan tetap di Payroll untuk tanggal dan cabang ini sebelum mengajukan gaji pokok.';
    end if;
    if a.id is distinct from p_allowance_id then
      raise exception 'hris: Penetapan tunjangan berubah. Buka kembali formulir.';
    end if;
  end if;
  return hris.hris_ssu_salary_checked(p_pegawai_id,p_cabang_id,p_action,p_revision,p_effective_on,
    p_amount,p_reason,p_expected,a.total,a.basis,p_floor);
end $$;

revoke all on function hris.hris_ssu_salary_from_payroll(uuid,uuid,text,integer,date,numeric,text,numeric,uuid,uuid)
  from public,anon,authenticated;
grant execute on function hris.hris_ssu_salary_from_payroll(uuid,uuid,text,integer,date,numeric,text,numeric,uuid,uuid)
  to authenticated;

-- Termasuk usulan lama yang masih menunggu dan jalur persetujuan khusus.
create or replace function hris.hris_guard_ssu_components()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare snap jsonb;
begin
  if new.component='base_salary' and ((tg_op='INSERT' and new.status='proposed')
      or (tg_op='UPDATE' and old.status='proposed' and new.status='approved')) then
    select ssu_check into snap from hris.hris_wage_calculations where id=new.calculation_id;
    if snap->>'allowanceId' is null then
      raise exception 'hris: Usulan tanpa penetapan tunjangan Payroll. Kembalikan dan ajukan ulang setelah tunjangan ditetapkan.';
    end if;
    if snap is distinct from hris.hris_ssu_check_components(new.pegawai_id,new.cabang_id,new.effective_from,
        new.official_salary,(snap->>'fixed')::numeric,snap->>'basis') then
      raise exception 'hris: Acuan atau tunjangan berubah. Periksa dan ajukan ulang.';
    end if;
  end if;
  return new;
end $$;
revoke all on function hris.hris_guard_ssu_components() from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
