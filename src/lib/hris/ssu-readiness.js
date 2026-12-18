import { hydrateSsu } from './ssu-persistence.js';
import { todayJakarta, fromWorkspace } from './ssu-source.js';
import { check, grade, calculate, validDate } from './calc/ssu.js';

export async function loadReadiness(rpc) {
  try {
    return readiness(await rpc('hris_ssu_readiness'));
  } catch (error) {
    if (error.cause?.code !== 'PGRST202') throw error;
  }
  // Hanya fungsi yang belum terpasang boleh memakai jalur baca sebelumnya.
  const [workspace, state, grants] = await Promise.all([
    rpc('hris_ssu_workspace'),
    rpc('hris_get_ssu_state'),
    rpc('hris_get_access'),
  ]);
  const global = grants.filter((g) => g.cabang_id === null).map((g) => g.permission);
  let controls, stale;
  if (global.includes('access.manage') && state.policyWorkflow) {
    const settings = await rpc('hris_staffing_access_settings');
    const users = (key, branch = null) =>
      new Set(
        settings.grants
          .filter((g) => g.active && g.permission === key && (!g.branchId || g.branchId === branch))
          .map((g) => g.userId)
      );
    const reviewers = users('wage.decide');
    controls = {
      managers: users('policy.manage').size,
      deciders: users('policy.decide').size,
      separatePolicy: [...users('policy.manage')].some((a) =>
        [...users('policy.decide')].some((b) => a !== b)
      ),
      bothWageRoles: new Set(
        settings.grants
          .filter((g) => g.active && g.permission === 'wage.draft' && reviewers.has(g.userId))
          .map((g) => g.userId)
      ).size,
      noReviewer: settings.branches.filter(
        (b) => ![...reviewers].some((id) => users('wage.nominal.read', b.id).has(id))
      ).length,
    };
  }
  if (
    global.includes('wage.decide') &&
    global.includes('wage.nominal.read') &&
    state.policyWorkflow
  ) {
    const { proposals } = await rpc('hris_ssu_review_queue');
    if (proposals.every((p) => typeof p.policyStale === 'boolean'))
      stale = proposals.filter((p) => p.policyStale).length;
  }
  return readiness({
    workspace,
    state,
    controls,
    stale,
    date: todayJakarta(),
    checked: new Date().toISOString(),
    limited: true,
    whole: global.some((g) =>
      [
        'manpower.read',
        'manpower.manage',
        'manpower.review',
        'manpower.approve',
        'wage.draft',
        'wage.nominal.read',
      ].includes(g)
    ),
    nominal: global.includes('wage.nominal.read'),
  });
}

export function readiness(input) {
  const { workspace, state, date, checked, whole, nominal, controls, limited } = input;
  check(
    validDate(date) &&
      state &&
      Array.isArray(workspace?.employees) &&
      Array.isArray(workspace?.decisions),
    'Data audit HRIS tidak lengkap.'
  );
  const master = fromWorkspace(workspace, date);
  const { staff, jobs } = master;
  const draft = state.canRead && state.config ? hydrateSsu(master, state.config) : null;
  const active =
    state.canRead && state.activePolicy
      ? { ...hydrateSsu(master, state.activePolicy.config), date }
      : null;
  const checks = [];
  function add(label, status, detail, tab, items = []) {
    checks.push({ label, status, detail, tab, items });
  }
  const flag = (label, ok, detail, tab) =>
    add(label, ok == null ? 'unknown' : ok ? 'ok' : 'block', detail, tab);
  const count = (label, n, hint, tab, severity = 'block') =>
    add(
      label,
      n == null ? 'unknown' : n ? severity : 'ok',
      n == null ? hint : String(n) + ' · ' + hint,
      tab
    );
  const jobName = (j) => [j.n, j.branch].filter(Boolean).join(' · ');
  const employee = (p) => [p.name, p.branches.join(', ')].join(' · ');
  function list(label, source, test, tab, how, options = {}) {
    const { show = employee, allowed = () => true, warn = false } = options;
    const visible = source.filter(allowed);
    const issues = visible.filter(test);
    const missing = source.length - visible.length;
    add(
      label,
      issues.length ? (warn ? 'review' : 'block') : missing || !source.length ? 'unknown' : 'ok',
      (visible.length
        ? issues.length + ' dari ' + visible.length + ' perlu diperiksa'
        : 'Belum dapat diperiksa') +
        (missing ? ' · ' + missing + ' belum dapat diuji' : '') +
        ' · ' +
        how,
      tab,
      issues.map(show)
    );
  }
  flag(
    'Pegawai aktif dalam cakupan',
    staff.length > 0,
    staff.length + ' pegawai unik dari ' + master.source.branches.length + ' cabang.',
    'roster'
  );
  flag(
    'Parameter draf',
    state.canRead ? !!draft : null,
    !state.canRead
      ? 'Perlu policy.read atau policy.manage.'
      : draft
        ? 'Revisi ' + state.revision
        : 'Isi parameter awal.',
    'parameters'
  );
  flag(
    'Kebijakan SSU berlaku',
    state.canRead && state.policyWorkflow ? !!active && state.activePolicy.effective <= date : null,
    active
      ? 'Versi ' +
          state.activePolicy.version +
          ' · ' +
          state.activePolicy.name +
          ' · sejak ' +
          state.activePolicy.effective
      : !state.canRead
        ? 'Kebijakan di luar akses.'
        : !state.policyWorkflow
          ? 'Periksa migrasi 32.'
          : 'Ajukan skenario dan tunggu pengesahan Direktur.',
    'policy'
  );
  for (const [model, kind, tab] of [
    [draft, 'draf', 'evaluation'],
    [active, 'kebijakan', 'policy'],
  ]) {
    if (model) {
      list(
        'Evaluasi jabatan ' + kind,
        model.jobs,
        (j) => grade(j, model) == null,
        tab,
        'Periksa level setiap faktor.',
        { show: jobName, warn: kind === 'draf' && !!active }
      );
      const year = model.date;
      const ref = kind === 'draf' ? year : state.activePolicy.config.parameters.date;
      add(
        'Tahun acuan ' + kind,
        'review',
        'Tanggal acuan ' +
          ref +
          (ref.slice(0, 4) !== date.slice(0, 4) ? ' berbeda tahun dari tanggal audit. ' : ' · ') +
          'Verifikasi UMK dan acuan sektoral untuk setiap wilayah.',
        tab
      );
    }
  }
  count(
    'Pegawai tanpa cabang',
    input.unlinked,
    'Periksa relasi cabang di HIBRO. Memerlukan cakupan lembaga.',
    'roster'
  );
  list(
    'Jabatan utama',
    staff,
    (p) => p.j == null,
    'roster',
    'Cek jabatan dan cakupan master HIBRO.'
  );
  const personnel = new Set(
    workspace.branches.filter((b) => b.can_read || b.can_draft).map((b) => b.id)
  );
  const known = new Set(
    workspace.employees.filter((x) => personnel.has(x.branch_id)).map((x) => x.id)
  );
  const profile = { allowed: (p) => known.has(p.employeeId) };
  list(
    'Tanggal masuk',
    staff,
    (p) => !validDate(p.start) || p.start > date,
    'roster',
    'Periksa tanggal kosong, tidak valid atau di masa depan.',
    profile
  );
  const withEducation = new Set(
    workspace.employees
      .filter((x) => personnel.has(x.branch_id) && x.education?.length)
      .map((x) => x.id)
  );
  const missingEducation = staff.filter(
    (p) => profile.allowed(p) && !withEducation.has(p.employeeId)
  ).length;
  const unknownEducation = staff.filter(
    (p) => profile.allowed(p) && withEducation.has(p.employeeId) && p.e == null
  ).length;
  list(
    'Pendidikan',
    staff,
    (p) => p.e == null,
    'roster',
    known.size
      ? missingEducation + ' kosong, ' + unknownEducation + ' jenjang perlu dipetakan.'
      : 'Periksa akses pendidikan.',
    {
      ...profile,
      show: (p) =>
        employee(p) +
        (withEducation.has(p.employeeId) ? ' · Jenjang tidak dikenali' : ' · Belum ada riwayat'),
    }
  );
  const readable = { allowed: (p) => p.canRead };
  if (workspace.regions)
    list(
      'Wilayah acuan',
      staff,
      (p) => p.a == null,
      'roster',
      'Pilih wilayah melalui Rincian pegawai.',
      readable
    );
  else add('Wilayah acuan', 'unknown', 'Periksa migrasi 30.', 'roster');
  const rows = calculate(active ?? master);
  list(
    'Gaji pokok berlaku',
    rows,
    (p) => p.pay == null,
    'roster',
    'Periksa penetapan yang terlihat hari ini, termasuk pegawai baru dan mutasi.',
    readable
  );
  list(
    'Tunjangan tetap',
    rows,
    (p) => p.fixed == null,
    'roster',
    'Konfirmasi komponen. Data kosong tidak dianggap nol.',
    { ...readable, warn: true }
  );
  const duplicate = (p) =>
    ['base_salary', 'fixed_allowance'].some(
      (k) =>
        p.decisions.filter((x) => x.component === k && x.from <= date && (!x.to || x.to >= date))
          .length > 1
    );
  list(
    'Penetapan ganda yang terlihat',
    staff,
    duplicate,
    'roster',
    'Periksa periode yang bertumpang tindih.',
    readable
  );
  count(
    'Duplikasi seluruh lembaga',
    input.duplicates,
    'Pasangan pegawai dan komponen dengan lebih dari satu nominal berlaku.',
    'roster'
  );
  count(
    'Cabang penetapan tidak sesuai',
    input.mismatches,
    'Periksa keputusan pada cabang di luar penugasan aktif.',
    'roster'
  );
  count(
    'Usulan dengan acuan lama',
    input.stale,
    'Tinjau ulang usulan sebelum penetapan.',
    'roster'
  );
  if (active) {
    list(
      'Target kebijakan',
      rows,
      (p) => p.target == null,
      'roster',
      'Periksa kelengkapan input rekomendasi.',
      readable
    );
    list(
      'Di bawah acuan wilayah',
      rows,
      (p) => p.under,
      'roster',
      'Bandingkan pokok dan tunjangan tetap dengan acuan.',
      { allowed: (p) => p.under != null }
    );
    list(
      'Porsi pokok',
      rows,
      (p) => p.ratio,
      'roster',
      active.minBaseShare == null
        ? 'Ambang belum ditetapkan.'
        : 'Ambang kebijakan ' + active.minBaseShare + '%.',
      { allowed: (p) => p.ratio != null }
    );
    for (const [label, direction] of [
      ['Pokok di bawah target', -1],
      ['Pokok di atas target', 1],
    ]) {
      list(
        label,
        rows,
        (p) => Math.sign(p.pay - p.target) === direction,
        'roster',
        'Tinjau transisi dan alasan selisih per pegawai.',
        { allowed: (p) => p.target != null && p.pay != null, warn: true }
      );
    }
    const complete =
      nominal &&
      whole &&
      input.unlinked === 0 &&
      input.mismatches === 0 &&
      input.duplicates === 0 &&
      rows.length &&
      rows.every((p) => p.newpay != null);
    const total = complete ? rows.reduce((s, p) => s + p.newpay, 0) : null;
    const cost = (n) => 'Rp' + n.toLocaleString('id-ID');
    add(
      'Plafon pokok bulanan',
      !active.budget
        ? 'review'
        : total == null
          ? 'unknown'
          : total > active.budget
            ? 'block'
            : 'ok',
      !active.budget
        ? 'Kebijakan tanpa plafon. Tinjau kemampuan lembaga.'
        : total == null
          ? 'Perlu seluruh data nominal lembaga yang lengkap.'
          : 'Proyeksi dengan perlindungan pokok lama ' +
            cost(total) +
            ' · plafon ' +
            cost(active.budget),
      'policy'
    );
  }
  flag(
    'Pemisahan pengaju kebijakan dan Direktur',
    controls?.separatePolicy,
    controls
      ? controls.managers +
          ' akun policy.manage · ' +
          controls.deciders +
          ' akun policy.decide · Pengesahan oleh pengaju memerlukan mandat khusus Direktur.'
      : 'Memerlukan akses pengaturan mandat.'
  );
  count(
    'Perangkapan mandat gaji',
    controls?.bothWageRoles,
    'Akun memegang wage.draft dan wage.decide. Tinjau Pengaturan Mandat.',
    null,
    'review'
  );
  count(
    'Cabang tanpa peninjau gaji',
    controls?.noReviewer,
    'Periksa wage.decide dan akses nominal cabang.'
  );
  const totals = Object.fromEntries(
    ['block', 'review', 'unknown', 'ok'].map((k) => [
      k,
      checks.filter((c) => c.status === k).length,
    ])
  );
  return {
    checks,
    totals,
    checked,
    date,
    limited,
    whole,
    nominal,
    branches: master.source.branches,
    employees: staff.length,
    jobs: jobs.length,
    rated: draft ? draft.jobs.filter((j) => grade(j, draft) != null).length : null,
    version: active ? state.activePolicy.version : null,
    outcome: totals.block
      ? 'Belum siap'
      : totals.unknown || !whole || !nominal || limited
        ? 'Audit belum lengkap'
        : 'Perlu verifikasi akhir',
  };
}
