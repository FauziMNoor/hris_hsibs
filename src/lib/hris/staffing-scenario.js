/**
 * Skenario pemetaan pegawai untuk halaman Perencanaan & Pemetaan Pegawai.
 *
 * Definisi peran, populasi contoh, dan pola jabatan adalah CONTOH template
 * (bukan angka resmi). Populasi santri dan jumlah pegawai aktual dimuat
 * read-only dari HIBRO dan menggantikan nilai contoh saat tersedia.
 * Semua kebutuhan dihitung mesin `calc/manpower.js` (rasio / beban kerja /
 * posisi struktural), bukan angka statis.
 *
 * Horizon perencanaan Juli–Juni. Nilai bulan tetap nomor bulan kalender.
 */

import { EXAMPLE_MANPOWER_POLICY } from './calc/policy-examples.js';
import { projectMonthly, requiredByRatio, academicMonthIndex } from './calc/manpower.js';

export { academicMonthIndex };

export const ALL_BRANCHES_CAMPUS = 'Tanpa cabang khusus';

export const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTH_COUNT = 12;

export const ACADEMIC_MONTHS = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6];
const CALENDAR_MONTHS = MONTH_LABELS.map((_, index) => index + 1);
export const academicCalendarYear = (year, month) => Number(year) + (month < 7 ? 1 : 0);
export const academicMonthLabel = (year, month, academic = true) =>
  MONTH_LABELS[month - 1]
    ? `${MONTH_LABELS[month - 1]} ${academic ? academicCalendarYear(year, month) : year}`
    : '—';

export function proposalAppliesInMonth({ effectiveMonth, schedule }, month) {
  if (
    !effectiveMonth ||
    !schedule?.startMonth ||
    !schedule.endMonth ||
    !Number.isInteger(schedule.interval) ||
    schedule.interval < 1
  ) {
    return false;
  }
  const position = schedule.academic ? academicMonthIndex : Number;
  const current = position(month);
  const start = position(schedule.startMonth);
  return (
    current >= position(effectiveMonth) &&
    current >= start &&
    current <= position(schedule.endMonth) &&
    (current - start) % schedule.interval === 0
  );
}

export function proposalFirstMonthLabel(year, plan) {
  const academic = Boolean(plan.schedule?.academic);
  const months = academic ? ACADEMIC_MONTHS : CALENDAR_MONTHS;
  return academicMonthLabel(year, months.find((month) => proposalAppliesInMonth(plan, month)), academic);
}

/**
 * Key peran/usulan berbentuk `<branchId>:<jobId>` (prefix `null` = lembaga).
 * Jabatan global HIBRO (`cabang_id NULL`) dapat diusulkan untuk cabang
 * tertentu; key usulan memakai cabang pilihan, sedangkan daftar peran hanya
 * memuat baris lembaga `null:<jobId>`.
 */
export const roleJobId = (key) =>
  typeof key === 'string' && key.includes(':') ? key.slice(key.indexOf(':') + 1) : '';

export const roleBranchId = (key) => {
  if (typeof key !== 'string' || !key.includes(':')) return null;
  const prefix = key.slice(0, key.indexOf(':'));
  return prefix && prefix !== 'null' ? prefix : null;
};

/**
 * Peran untuk key usulan. Bila key menunjuk cabang untuk jabatan global yang
 * hanya tersedia sebagai baris lembaga, turunkan peran cabangnya agar
 * perhitungan memakai populasi dan alokasi cabang tersebut serta otorisasi
 * memakai mandat cabang.
 */
export function scopedRoleForKey(roles = [], branches = [], key) {
  const exact = roles.find((role) => role.key === key);
  if (exact) return exact;
  const branchId = roleBranchId(key);
  const jobId = roleJobId(key);
  if (!branchId || !jobId) return null;
  const global = roles.find((role) => role.branchId == null && role.jobId === jobId);
  const branch = branches.find((item) => item.id === branchId);
  if (!global || !branch) return null;
  const scoped = { ...global };
  // Proyeksi populasi parameter jabatan global adalah agregat lembaga;
  // untuk cabang pilihan gunakan data populasi cabang itu sendiri.
  delete scoped.populationByMonth;
  return {
    ...scoped,
    key,
    branchId,
    campus: branch.name ?? branch.cabang ?? '',
    canManage: Boolean(branch.can_manage),
    canReview: Boolean(branch.can_review),
    canApprove: Boolean(branch.can_approve),
  };
}

export const BASIS_LABELS = {
  ratio: 'Rasio santri',
  workload: 'Beban kerja',
  structural: 'Posisi struktural',
};

export const PLAN_LABELS = {
  draft: 'Draf',
  submitted: 'Diajukan',
  reviewed: 'Ditinjau',
  approved: 'Disetujui',
  returned: 'Dikembalikan',
};

/** Populasi santri CONTOH (template) — diganti data HIBRO saat dimuat. */
export const EXAMPLE_STUDENT_COUNTS = {
  purworejo: { name: 'Purworejo', total: 144, ikhwan: 96, akhwat: 48 },
  bekasi: { name: 'Bekasi', total: 24, ikhwan: 24, akhwat: 0 },
  sukabumi: { name: 'Sukabumi', total: 90, ikhwan: 70, akhwat: 20 },
};

/**
 * Peran CONTOH mengikuti baris template. `studentsPerStaff`, `formation`,
 * dan jam aktivitas adalah parameter yang dapat diubah pengguna.
 */
export const EXAMPLE_STAFFING_ROLES = [
  {
    key: 'pwr-musyrif-ikhwan',
    campus: 'Purworejo',
    division: 'Pengasuhan',
    role: 'Musyrif Ikhwan',
    method: 'ratio',
    studentsPerStaff: 12,
    genderGroup: 'ikhwan',
    staffGender: 'Laki-laki',
    jabatanPatterns: ['musyrif'],
    availableExample: 7,
    methodText: 'Rasio santri aktif ÷ standar rasio pembinaan',
    note: 'Santri ikhwan dalam cakupan pengasuhan kampus.',
  },
  {
    key: 'pwr-musyrifah',
    campus: 'Purworejo',
    division: 'Pengasuhan',
    role: 'Musyrifah Akhwat',
    method: 'ratio',
    studentsPerStaff: 12,
    genderGroup: 'akhwat',
    staffGender: 'Perempuan',
    jabatanPatterns: ['musyrif'],
    availableExample: 4,
    methodText: 'Rasio santri aktif ÷ standar rasio pembinaan',
    note: 'Santri akhwat dalam cakupan pengasuhan kampus.',
  },
  {
    key: 'pwr-wakasis',
    campus: 'Purworejo',
    division: 'Pendidikan',
    role: 'Wakil Kepala Sekolah bidang Kesiswaan',
    method: 'structural',
    formation: 1,
    jabatanPatterns: ['kesiswaan', 'wakasis'],
    availableExample: 1,
    methodText: 'Penetapan struktur dan lingkup tanggung jawab',
    note: 'Jabatan struktural. Usulan mengikuti struktur organisasi yang berlaku.',
  },
  {
    key: 'pwr-wakakur',
    campus: 'Purworejo',
    division: 'Pendidikan',
    role: 'Wakil Kepala Sekolah bidang Kurikulum',
    method: 'structural',
    formation: 1,
    jabatanPatterns: ['kurikulum', 'wakakur'],
    availableExample: 0,
    methodText: 'Penetapan struktur dan lingkup tanggung jawab',
    note: 'Jabatan struktural. Kebutuhan belum terisi pada simulasi ini.',
  },
  {
    key: 'pwr-guru',
    campus: 'Purworejo',
    division: 'Pendidikan',
    role: 'Guru Mata Pelajaran',
    method: 'workload',
    activities: [
      {
        name: 'Mengajar, persiapan, dan penilaian',
        workType: 'FT',
        level: 'Senior/Specialist',
        hoursPerCycle: 2,
        frequencyPerMonth: 750,
        useBuffer: false,
        startMonth: 1,
        endMonth: 12,
      },
    ],
    jabatanPatterns: ['guru'],
    availableExample: 10,
    methodText: 'Total jam mengajar dan tugas ÷ kapasitas jam efektif',
    note: 'Komposisi guru dapat dirinci per mata pelajaran.',
  },
  {
    key: 'bk-musyrif-ikhwan',
    campus: 'Bekasi',
    division: 'Pengasuhan',
    role: 'Musyrif Ikhwan',
    method: 'ratio',
    studentsPerStaff: 12,
    genderGroup: 'ikhwan',
    staffGender: 'Laki-laki',
    jabatanPatterns: ['musyrif'],
    availableExample: 2,
    methodText: 'Rasio santri aktif ÷ standar rasio pembinaan',
    note: 'Santri dalam cakupan pengasuhan kampus.',
  },
  {
    key: 'bk-admin-pkbm',
    campus: 'Bekasi',
    division: 'TU & Kepegawaian',
    role: 'Staf Administrasi PKBM',
    method: 'workload',
    activities: [
      {
        name: 'Layanan administrasi dan PKBM',
        workType: 'PT',
        level: 'Junior/Supporting',
        hoursPerCycle: 3,
        frequencyPerMonth: 25,
        useBuffer: false,
        startMonth: 1,
        endMonth: 12,
      },
    ],
    jabatanPatterns: ['administrasi', 'pkbm'],
    availableExample: 1,
    methodText: 'Total jam layanan dan administrasi ÷ kapasitas efektif',
    note: 'Pemetaan mempertimbangkan jam layanan dan tugas administratif.',
  },
  {
    key: 'sk-musyrif-ikhwan',
    campus: 'Sukabumi',
    division: 'Pengasuhan',
    role: 'Musyrif Ikhwan',
    method: 'ratio',
    studentsPerStaff: 14,
    genderGroup: 'ikhwan',
    staffGender: 'Laki-laki',
    jabatanPatterns: ['musyrif'],
    availableExample: 4,
    methodText: 'Rasio santri aktif ÷ standar rasio pembinaan',
    note: 'Rasio simulasi disesuaikan sementara untuk contoh tampilan.',
  },
  {
    key: 'sk-musyrifah',
    campus: 'Sukabumi',
    division: 'Pengasuhan',
    role: 'Musyrifah Akhwat',
    method: 'ratio',
    studentsPerStaff: 10,
    genderGroup: 'akhwat',
    staffGender: 'Perempuan',
    jabatanPatterns: ['musyrif'],
    availableExample: 2,
    methodText: 'Rasio santri aktif ÷ standar rasio pembinaan',
    note: 'Rasio simulasi disesuaikan sementara untuk contoh tampilan.',
  },
  {
    key: 'sk-wakakur',
    campus: 'Sukabumi',
    division: 'Pendidikan',
    role: 'Wakil Kepala Sekolah bidang Kurikulum',
    method: 'structural',
    formation: 1,
    jabatanPatterns: ['kurikulum', 'wakakur'],
    availableExample: 1,
    methodText: 'Penetapan struktur dan lingkup tanggung jawab',
    note: 'Jabatan struktural mengikuti struktur organisasi kampus.',
  },
  {
    key: 'sk-guru',
    campus: 'Sukabumi',
    division: 'Pendidikan',
    role: 'Guru Mata Pelajaran',
    method: 'workload',
    activities: [
      {
        name: 'Mengajar, persiapan, dan penilaian',
        workType: 'FT',
        level: 'Senior/Specialist',
        hoursPerCycle: 2,
        frequencyPerMonth: 500,
        useBuffer: false,
        startMonth: 1,
        endMonth: 12,
      },
    ],
    jabatanPatterns: ['guru'],
    availableExample: 7,
    methodText: 'Total jam mengajar dan tugas ÷ kapasitas jam efektif',
    note: 'Kebutuhan akhir dapat dirinci per mata pelajaran.',
  },
  {
    key: 'sk-admin-pkbm',
    campus: 'Sukabumi',
    division: 'TU & Kepegawaian',
    role: 'Staf Administrasi PKBM',
    method: 'workload',
    activities: [
      {
        name: 'Layanan administrasi dan PKBM',
        workType: 'PT',
        level: 'Junior/Supporting',
        hoursPerCycle: 3,
        frequencyPerMonth: 25,
        useBuffer: false,
        startMonth: 1,
        endMonth: 12,
      },
    ],
    jabatanPatterns: ['administrasi', 'pkbm'],
    availableExample: 2,
    methodText: 'Total jam layanan dan administrasi ÷ kapasitas efektif',
    note: 'Kapasitas ditentukan dari jam layanan dan tugas.',
  },
];

export const normalizeKey = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase();

/** Santri dalam cakupan peran: total kampus atau kelompok ikhwan/akhwat. */
export function studentsInScope(studentCounts, campus, genderGroup) {
  const entry = studentCounts?.[normalizeKey(campus)];
  if (!entry) return null;
  if (!genderGroup) return entry.total ?? null;
  return entry[genderGroup] ?? null;
}

/**
 * Kebutuhan peran per bulan (12 bulan). Selalu mengembalikan `months`
 * (nilai atau null) supaya UI tetap bisa menampilkan kolom kosong beralasan.
 */
export function roleMonthlyNeed(role, { population, policy } = {}) {
  const activePolicy = policy ?? EXAMPLE_MANPOWER_POLICY;
  const months = new Array(MONTH_COUNT).fill(null);

  if (!role.method) {
    return {
      status: 'incomplete',
      months,
      reasons: [
        {
          code: 'METODE_BELUM_DITETAPKAN',
          message:
            'Metode kebutuhan belum ditetapkan. Jumlah pegawai yang dibutuhkan belum bisa dihitung.',
        },
      ],
    };
  }

  if (role.method === 'ratio') {
    if (population === null || population === undefined) {
      return {
        status: 'incomplete',
        months,
        reasons: [
          {
            code: 'POPULASI_BELUM_TERSEDIA',
            message: 'Jumlah santri dalam cakupan belum tersedia.',
          },
        ],
      };
    }
    const result = requiredByRatio({ population, studentsPerStaff: role.studentsPerStaff });
    if (result.status !== 'ok') {
      return { status: result.status, months, reasons: result.reasons };
    }
    return { status: 'ok', months: months.fill(result.value), reasons: [] };
  }

  if (role.method === 'structural') {
    if (!Number.isInteger(role.formation) || role.formation < 0) {
      return {
        status: 'incomplete',
        months,
        reasons: [
          { code: 'FORMASI_BELUM_DITETAPKAN', message: 'Jumlah formasi posisi belum ditetapkan.' },
        ],
      };
    }
    return { status: 'ok', months: months.fill(role.formation), reasons: [] };
  }

  if (role.method === 'workload') {
    const calendar = role.policy?.teacherCalendar;
    if (calendar && !calendar.days) {
      return { status: 'incomplete', months, reasons: [{ message: calendar.issue ?? 'Kalender guru belum tersedia.' }] };
    }
    const projection = projectMonthly({
      activities: role.activities ?? [],
      policy: calendar ? { ...activePolicy, effectiveDaysPerMonth: null } : activePolicy,
      months: MONTH_LABELS.map((label, index) => ({
        month: index + 1,
        label,
        days: calendar ? calendar.days[index + 1] : (role.daysByMonth?.[index + 1] ?? activePolicy.effectiveDaysPerMonth),
      })),
      allowZeroWithoutCapacity: true,
    });
    const monthly = (projection.value?.months ?? []).map((entry) => {
      const pools = Object.values(entry.headcountByPool ?? {});
      if (pools.length === 0 || pools.some((value) => value === null || value === undefined)) {
        return null;
      }
      return entry.headcount;
    });
    const filled = [];
    for (let index = 0; index < MONTH_COUNT; index += 1) {
      filled.push(monthly[index] ?? null);
    }
    // Bulan tanpa KBM tidak membatalkan hasil bulan lain.
    const localCapacityError = calendar && projection.reasons?.every(
      (r) => r.activity?.startsWith('pool:') && ['KAPASITAS_NOL','PARAMETER_KAPASITAS_BELUM_DITETAPKAN'].includes(r.code)
    );
    if (
      (projection.status === 'ok' || localCapacityError) &&
      role.activities?.length &&
      role.activities.every((activity) => activity.name?.trim())
    ) {
      if (calendar) {
        const values = filled.map((value,i)=>calendar.days[i+1] == null ? null : value);
        return {
          status: values.includes(null) ? 'incomplete' : 'ok',
          months: values,
          workload: projection.value.months.map((entry,i)=>values[i] == null ? null : entry),
          reasons: [],
        };
      }
      return { status: 'ok', months: filled, workload: projection.value.months, reasons: [] };
    }
    return {
      status: 'incomplete',
      months,
      reasons: projection.reasons ?? [{ message: 'Isi minimal satu aktivitas beban kerja.' }],
    };
  }

  return {
    status: 'invalid',
    months,
    reasons: [
      {
        code: 'METODE_TIDAK_DIKENAL',
        message:
          'Metode kebutuhan yang tersimpan tidak didukung. Pilih metode kebutuhan yang sesuai.',
      },
    ],
  };
}

/**
 * Tambahan terencana pada bulan tertentu: rencana disetujui berlaku sejak
 * bulan efektifnya. Kandidat yang sudah dikonversi dikeluarkan dari proyeksi
 * (sudah dihitung sebagai pegawai) agar tidak dihitung dua kali.
 */
export function projectedAdditions(roleKey, month, plans = [], candidates = []) {
  let total = 0;
  const hours = { FT: 0, PT: 0 };

  for (const plan of plans) {
    if (plan.roleKey !== roleKey || plan.status !== 'approved') continue;
    if (!proposalAppliesInMonth(plan, month)) continue;
    const position = plan.schedule.academic ? academicMonthIndex : Number;
    const current = position(month);

    const linked = candidates.filter(
      (candidate) => candidate.planId === plan.id && candidate.roleKey === roleKey
    );
    const converted = linked.filter((candidate) => candidate.employeeId).length;
    const eligible = linked.filter(
      (candidate) =>
        !candidate.employeeId &&
        candidate.stage === 'accepted' &&
        Number.isInteger(candidate.startMonth) &&
        position(candidate.startMonth) <= current
    );
    const covered = eligible.slice(0, Math.max(0, plan.tambahan - converted));
    total += covered.length;
    for (const candidate of covered) {
      if (Object.hasOwn(hours, candidate.workType) && Number(candidate.monthlyHours) > 0) {
        hours[candidate.workType] += Number(candidate.monthlyHours);
      }
    }
  }

  return { total, represented: total, hours };
}

/**
 * Proyeksi untuk baris lembaga juga memasukkan usulan cabang pada jabatan
 * global yang sama, karena usulan ber-cabang memakai key `<cabang>:<jobId>`.
 */
function projectedAdditionsForRole(role, month, plans = [], candidates = []) {
  const base = projectedAdditions(role.key, month, plans, candidates);
  if (role.branchId != null || !role.jobId) return base;
  const suffix = `:${role.jobId}`;
  const extraKeys = new Set(
    plans
      .filter((plan) => plan.roleKey !== role.key && plan.roleKey?.endsWith(suffix))
      .map((plan) => plan.roleKey)
  );
  if (!extraKeys.size) return base;
  const total = { ...base, hours: { ...base.hours } };
  for (const key of extraKeys) {
    const part = projectedAdditions(key, month, plans, candidates);
    total.total += part.total;
    total.represented += part.represented;
    total.hours.FT += part.hours.FT;
    total.hours.PT += part.hours.PT;
  }
  return total;
}

// Parameter aktif mengikuti kalender terkini. Usulan memakai snapshot sendiri.
export function teacherCalendar(role, data) {
  const selected = role.policy?.teacherCalendar;
  if (role.method !== 'workload' || !selected) return null;
  const entry = data?.scopes?.find((s)=>s.scope===selected.scope &&
    (role.branchId == null || role.branchId===s.branch));
  if (!entry || entry.issue || data.year!==role.year) {
    return {scope:selected.scope,issue:data?.issue || entry?.issue || 'Pilih cakupan kalender guru yang tersedia untuk cabang dan tahun ajaran ini.'};
  }
  return {scope:entry.scope, yearId:data.yearId,days:entry.days};
}

export function staffingParameters(role) {
  return {
    studentsPerStaff: role.studentsPerStaff,
    formation: role.formation,
    activities: role.activities,
    policy: role.method !== 'workload' && role.policy?.teacherCalendar
      ? {...role.policy,teacherCalendar:null} : role.policy,
    daysByMonth: role.daysByMonth,
    coverageDaysByMonth: role.coverageDaysByMonth,
    coverageBasis: role.coverageBasis,
    populationByMonth: role.populationByMonth,
    genderGroup: role.genderGroup,
    version: 'staffing-v2',
  };
}

/** Rekonstruksi dasar hitung usulan; alokasi/kandidat tetap dibaca dari workspace. */
export function computeProposalRow(role, plan, month, context) {
  const { year, key, role: title, campus, branchId, jobId } = role;
  const parameters = plan.parameters ?? {};
  const population = parameters.proposalPopulationByMonth;
  return computeRoleRow(
    {
      ...parameters,
      year,
      key,
      role: title,
      campus,
      branchId,
      jobId,
      method: plan.method,
      division: plan.division,
      ...(population ? { populationByMonth: population } : {}),
    },
    month,
    { ...context, calendarSnapshot: true, ...(population ? {studentSnapshot:null} : {}) }
  );
}

/**
 * Baris hasil peran untuk bulan terpilih.
 *
 * @param {object} role definisi peran (CONTOH atau hasil edit pengguna)
 * @param {number} month 1..12
 * @param {{studentCounts?: object, studentSnapshot?: object, policy?: object, hibro?: {loaded?: boolean, allocations?: Array}, plans?: Array, candidates?: Array}} context
 */
export function computeRoleRow(role, month, context = {}) {
  const snapshotRows = context.studentSnapshot?.rows ?? [];
  // Baris lembaga (branchId null, jabatan HIBRO tanpa cabang) menjumlahkan
  // populasi seluruh cabang dalam cakupan; baris cabang membaca cabangnya.
  const snapshot =
    role.branchId == null
      ? snapshotRows.length
        ? snapshotRows.reduce(
            (totals, entry) => ({
              total: (totals.total ?? 0) + (entry.total ?? 0),
              ikhwan: (totals.ikhwan ?? 0) + (entry.ikhwan ?? 0),
              akhwat: (totals.akhwat ?? 0) + (entry.akhwat ?? 0),
            }),
            {}
          )
        : null
      : snapshotRows.find((entry) => entry.branch_id === role.branchId);
  const snapshotStudents = snapshot ? snapshot[role.genderGroup || 'total'] : null;
  const exampleStudents = studentsInScope(context.studentCounts, role.campus, role.genderGroup);
  const populationFor = (period) =>
    role.populationByMonth?.[period] ??
    (context.hibro?.loaded
      ? period === context.studentSnapshot?.month
        ? snapshotStudents
        : null
      : exampleStudents);
  const students = populationFor(month);
  const calculationRole = {
    ...role,
    activities: role.activities?.map((activity) => ({
      ...activity,
      workType: role.workType ?? activity.workType,
    })),
  };
  if (!context.calendarSnapshot && role.policy?.teacherCalendar) {
    calculationRole.policy = {...role.policy,teacherCalendar:teacherCalendar(role,context.hibro?.calendar)};
  }
  const policy = { ...context.policy, ...calculationRole.policy };
  const needResult = roleMonthlyNeed(calculationRole, { population: students, policy });
  if (policy.teacherCalendar?.days && needResult.months[month-1] == null && !needResult.reasons.length) {
    needResult.reasons.push({message:policy.teacherCalendar.days[month] == null
      ? 'Bulan di luar rentang kalender tahun ajaran HIBRO.'
      : 'Kapasitas guru belum dapat dihitung. Periksa hari KBM dan jam kerja efektif.'});
  }
  if (role.method === 'ratio') {
    needResult.months = MONTH_LABELS.map((_, index) => {
      const result = requiredByRatio({
        population: populationFor(index + 1),
        studentsPerStaff: role.studentsPerStaff,
      });
      return result.status === 'ok' ? result.value : null;
    });
  }
  const need = needResult.months[month - 1] ?? null;
  const workload = needResult.workload?.[month - 1];
  const needHours = workload
    ? Object.values(workload.hours).reduce((sum, value) => sum + value, 0)
    : null;

  let available;
  let availableSource;
  let gapsHours = null;
  let projectedGapsHours = null;
  let assignments = [];
  let recordedAssignments = [];
  let availableByMonth = null;
  let uncoveredDays = null;
  let coverageGap = null;
  // Basis ketersediaan bulanan: selisih = kebutuhan - pegawai unik teralokasi
  // bulan itu. Dipakai untuk jabatan tanpa jadwal dinas per tanggal (mis.
  // direktur lintas cabang); tanggal layanan tidak dipakai pada basis ini.
  const monthlyBasis =
    role.coverageBasis === 'monthly' && ['ratio', 'structural'].includes(role.method);
  const projected = projectedAdditionsForRole(
    role,
    month,
    context.plans,
    context.candidates
  );
  if (context.hibro?.loaded) {
    // Alokasi baris lembaga mencakup semua cabang untuk jabatan itu
    // (pegawai dihitung unik di tahap penjumlahan); baris cabang tetap
    // mencocokkan cabangnya sendiri.
    const entries = (context.hibro.allocations ?? []).filter(
      (entry) =>
        entry.jabatan_id === role.jobId &&
        (role.branchId == null || entry.cabang_id === role.branchId)
    );
    availableByMonth = MONTH_LABELS.map((_, index) =>
      entries.filter((entry) => !entry.contractCheck?.blocked && Number(entry.work_date.slice(5, 7)) === index + 1)
    );
    recordedAssignments = entries.filter((entry) => Number(entry.work_date.slice(5, 7)) === month);
    assignments = availableByMonth[month - 1];
    available = assignments.length
      ? new Set(assignments.map((item) => item.employee_id)).size
      : null;
    if (!monthlyBasis && ['ratio', 'structural'].includes(role.method) && need !== null) {
      const lastDay = new Date(
        Date.UTC(academicCalendarYear(role.year, month), month, 0)
      ).getUTCDate();
      const input = role.coverageDaysByMonth?.[month]?.trim();
      const days = input ? [...new Set(input.split(',').map((part) => Number(part.trim())))] : [];
      if (days.length && days.every((day) => Number.isInteger(day) && day >= 1 && day <= lastDay)) {
        const gaps = days.map((day) => {
          const full = assignments.filter(
            (item) =>
              Number(item.work_date.slice(8, 10)) === day &&
              Number(item.allocated_hours) === Number(item.capacity_hours)
          );
          return Math.max(0, need - new Set(full.map((item) => item.employee_id)).size);
        });
        uncoveredDays = gaps.filter((value) => value > 0).length;
        coverageGap = Math.max(...gaps);
      }
    }
    if (assignments.length && workload) {
      const gaps = Object.entries(workload.hours).map(([type, required]) => {
        const allocated = assignments
          .filter((item) => item.work_type === type)
          .reduce((total, item) => total + Number(item.allocated_hours), 0);
        return { type, gap: Math.max(0, required - allocated) };
      });
      gapsHours = gaps.reduce((sum, entry) => sum + entry.gap, 0);
      projectedGapsHours = gaps.reduce(
        (sum, entry) => sum + Math.max(0, entry.gap - projected.hours[entry.type]),
        0
      );
    }
    availableSource = assignments.length ? 'alokasi-hris' : 'belum-terverifikasi';
  } else {
    available = Math.max(0, (role.availableExample ?? 0) + (role.manualAdjust ?? 0));
    availableSource = 'contoh';
  }

  const gap = context.hibro?.loaded
    ? monthlyBasis
      ? need === null || available === null
        ? null
        : Math.max(0, need - available)
      : coverageGap
    : need === null || available === null
      ? null
      : Math.max(0, need - available);
  const projectedGap =
    gap === null || context.hibro?.loaded ? null : Math.max(0, gap - projected.total);
  const missingCoverage =
    context.hibro?.loaded && need !== null && gap === null && gapsHours === null;

  let status = 'ok';
  let statusLabel = 'Terpenuhi';
  if (need === null || (gap === null && gapsHours === null)) {
    status = 'incomplete';
    statusLabel = missingCoverage ? 'Cakupan belum diketahui' : 'Parameter belum lengkap';
  } else if ((gap > 0 && projectedGap === 0) || (gapsHours > 0 && projectedGapsHours === 0)) {
    status = 'covered';
    statusLabel = 'Tertutup proyeksi';
  } else if (gap > 0 || gapsHours > 0) {
    status = 'gap';
    statusLabel = 'Perlu tindak lanjut';
  }

  return {
    key: role.key,
    campus: role.campus,
    division: role.division,
    role: role.role,
    method: role.method,
    parameters: staffingParameters(calculationRole),
    basisLabel: BASIS_LABELS[role.method] ?? 'Belum ditetapkan',
    methodText: role.methodText ?? '',
    note: role.note ?? '',
    students,
    ratio: role.studentsPerStaff ?? null,
    genderGroup: role.genderGroup ?? '',
    formation: role.formation ?? null,
    need,
    needByMonth: needResult.months,
    available,
    availableByMonth,
    recordedAssignments,
    assignments,
    availableSource,
    allocatedHours: assignments.reduce((sum, item) => sum + Number(item.allocated_hours ?? 0), 0),
    coverageBasis: role.coverageBasis ?? null,
    gap,
    uncoveredDays,
    gapsHours,
    projectedGapsHours,
    needHours,
    projected,
    projectedGap,
    status,
    statusLabel,
    reasons: missingCoverage
      ? [
          ...needResult.reasons,
          {
            message:
              role.method === 'workload'
                ? 'Belum ada alokasi jam yang tercatat untuk bulan ini. Selisih belum bisa dihitung.'
                : monthlyBasis
                  ? 'Belum ada alokasi pegawai yang tercatat untuk bulan ini. Selisih belum bisa dihitung.'
                  : 'Tanggal layanan belum diisi atau belum valid. Selisih belum bisa dihitung.',
          },
        ]
      : needResult.reasons,
  };
}

/**
 * Penjumlahan sebagian: total hanya menjumlahkan nilai yang diketahui;
 * baris yang belum bisa dihitung dilaporkan lewat `missing`, bukan
 * dianggap nol.
 */
function partialSum(values) {
  const known = values.filter((value) => value !== null && value !== undefined);
  return {
    total: known.length ? known.reduce((sum, value) => sum + value, 0) : null,
    missing: values.length - known.length,
  };
}

/**
 * Baris beban kerja dengan alokasi HIBRO menghasilkan kekurangan jam;
 * baris lain menghasilkan kekurangan orang. Keduanya tidak dicampur.
 */
function shortageSplit(rows) {
  const hourRows = rows.filter((row) => row.method === 'workload' && row.availableByMonth);
  const peopleRows = rows.filter((row) => !hourRows.includes(row));
  return { hourRows, peopleRows };
}

/** Total pegawai tersedia: unik per pegawai bila alokasi HIBRO tersedia. */
function availableTotal(rows) {
  if (!rows.some((row) => row.availableByMonth)) {
    return partialSum(rows.map((row) => row.available));
  }
  const employeeIds = new Set(
    rows.flatMap((row) => row.assignments ?? []).map((item) => item.employee_id)
  );
  return {
    total: employeeIds.size ? employeeIds.size : null,
    missing: rows.filter((row) => row.available === null).length,
  };
}

/**
 * Label kekurangan gabungan untuk tampilan ringkas. Kekurangan orang dan jam
 * tidak dijumlahkan; keduanya ditampilkan berdampingan bila sama-sama ada.
 */
export function shortageLabel({ gap, gapHours } = {}, { peopleUnit = ' orang' } = {}) {
  const hasPeople = gap !== null && gap !== undefined;
  const hasHours = gapHours !== null && gapHours !== undefined;
  if (!hasPeople && !hasHours) return null;
  if (!hasHours) return `${gap}${peopleUnit}`;
  const hoursText = `${gapHours.toLocaleString('id-ID', { maximumFractionDigits: 2 })} jam`;
  if (!hasPeople) return hoursText;
  return `${gap} orang · ${hoursText}`;
}

/**
 * Total seluruh cabang untuk satu grup jabatan di tabel kebutuhan.
 * Kebutuhan dan kekurangan dijumlahkan per cabang; pegawai tersedia
 * dihitung unik (pegawai yang dialokasikan di lebih dari satu cabang
 * tidak dihitung dua kali).
 */
export function jobGroupTotals(rows) {
  const { hourRows, peopleRows } = shortageSplit(rows);
  return {
    need: partialSum(rows.map((row) => row.need)),
    available: availableTotal(rows),
    gap: partialSum(peopleRows.map((row) => row.gap)),
    gapHours: hourRows.length
      ? partialSum(hourRows.map((row) => row.gapsHours))
      : { total: null, missing: 0 },
  };
}

/** Seri bulanan kebutuhan vs tersedia untuk grafik 12 bulan. */
export function monthlySeries(rows) {
  const need = MONTH_LABELS.map((label, index) =>
    sumKnown(rows.map((row) => row.needByMonth[index]))
  );
  const available = MONTH_LABELS.map((_, index) =>
    rows.some((row) => row.availableByMonth)
      ? uniqueEmployees(rows.flatMap((row) => row.availableByMonth?.[index] ?? []))
      : sumKnown(rows.map((row) => row.available))
  );
  return { labels: MONTH_LABELS, need, available };
}

/**
 * Matriks kebutuhan bulanan per cabang: baris = cabang (urutan mengikuti
 * daftar `campuses`), kolom = bulan tahun ajaran Juli–Juni. Nilai sel
 * mengikuti partialSum — hanya menjumlahkan yang diketahui; cabang tanpa
 * jabatan dan bulan yang belum terhitung tidak dianggap nol. Setiap baris
 * cabang membawa rincian `jobs` (baris jabatan, urut nama) dengan sel
 * bulanannya sendiri untuk tampilan yang dapat diperluas.
 *
 * Jabatan tanpa cabang master mengikuti `campusNames` barisnya — daftar
 * cabang lokasi kerja dan cakupan tugas dari alokasi — sehingga tampil di
 * kedua sisi: cabang tempat pegawai bertugas maupun cabang yang dilayani
 * tanpa penempatan. Baris total menghitung setiap jabatan sekali; jabatan
 * yang belum punya alokasi (`campusNames` kosong) hanya masuk total dan
 * dilaporkan lewat `unattributed`.
 */
export function campusNeedMatrix(rows, campuses = []) {
  const namesOf = (row) =>
    row.campusNames ?? (row.campus === ALL_BRANCHES_CAMPUS ? [] : [row.campus]);
  const byCampus = new Map(campuses.map((campus) => [campus, []]));
  const counted = [];
  let unattributed = 0;
  for (const row of rows) {
    const names = namesOf(row).filter((name) => campuses.includes(name));
    if (names.length) {
      counted.push(row);
      for (const name of names) byCampus.get(name).push(row);
    } else if (namesOf(row).length === 0) {
      // Jabatan belum dialokasikan ke cabang mana pun: tetap dihitung
      // total, tetapi tidak menempel pada baris cabang mana pun.
      counted.push(row);
      unattributed += 1;
    }
  }
  const cellsOf = (group) =>
    ACADEMIC_MONTHS.map((month) => ({
      ...partialSum(group.map((row) => row.needByMonth?.[month - 1] ?? null)),
      roles: group.length,
    }));
  const jobsOf = (group) =>
    [...group]
      .sort((a, b) => a.role.localeCompare(b.role, 'id') || a.key.localeCompare(b.key))
      .map((row) => ({
        key: row.key,
        role: row.role,
        cells: cellsOf([row]),
        locationIds: [...new Set((row.assignments ?? []).map((item) => item.cabang_id))],
        serviceBranchIds: [
          ...new Set((row.assignments ?? []).flatMap((item) => item.serviceBranchIds ?? [])),
        ],
      }));
  return {
    months: ACADEMIC_MONTHS,
    rows: campuses.map((campus) => ({
      campus,
      cells: cellsOf(byCampus.get(campus)),
      jobs: jobsOf(byCampus.get(campus)),
    })),
    total: cellsOf(counted),
    unattributed,
  };
}

function uniqueEmployees(assignments) {
  return assignments.length ? new Set(assignments.map((item) => item.employee_id)).size : null;
}

function sumKnown(values) {
  return values.some((value) => value === null)
    ? null
    : values.reduce((sum, value) => sum + value, 0);
}

/** KPI ringkasan baris dalam cakupan filter. Menjumlahkan baris yang terhitung. */
export function summarizeRows(rows) {
  const { hourRows, peopleRows } = shortageSplit(rows);
  const need = partialSum(rows.map((row) => row.need));
  const available = availableTotal(rows);
  const gap = partialSum(peopleRows.map((row) => row.gap));
  const gapHours = hourRows.length
    ? partialSum(hourRows.map((row) => row.gapsHours))
    : { total: null, missing: 0 };
  const projectedGap = partialSum(rows.map((row) => row.projectedGap));
  const projectedGapHours = hourRows.length
    ? partialSum(hourRows.map((row) => row.projectedGapsHours))
    : { total: null, missing: 0 };
  const followUps = rows.filter((row) => row.status === 'gap').length;
  const incomplete = rows.filter((row) => row.status === 'incomplete').length;

  const ratioRows = rows.filter((row) => row.method === 'ratio');
  const byCampus = new Map();
  for (const row of ratioRows) {
    const groups = byCampus.get(row.campus) ?? new Map();
    const group = row.genderGroup;
    const known = groups.has(group);
    groups.set(group, !known || groups.get(group) === row.students ? row.students : null);
    byCampus.set(row.campus, groups);
  }
  const students = partialSum(
    Array.from(byCampus.values(), (groups) =>
      groups.has('') ? groups.get('') : sumKnown([...groups.values()])
    )
  );
  const careAvailable = ratioRows.some((row) => row.availableByMonth)
    ? null
    : sumKnown(ratioRows.map((row) => row.available));
  const ratioCombined =
    students.total !== null && careAvailable > 0
      ? Math.round(students.total / careAvailable)
      : null;

  return {
    count: rows.length,
    need: need.total,
    needMissing: need.missing,
    available: available.total,
    availableMissing: available.missing,
    gap: gap.total,
    gapMissing: gap.missing,
    gapHours: gapHours.total,
    gapHoursMissing: gapHours.missing,
    projectedGap: projectedGap.total,
    projectedGapMissing: projectedGap.missing,
    projectedGapHours: projectedGapHours.total,
    projectedGapHoursMissing: projectedGapHours.missing,
    followUps,
    incomplete,
    students: students.total,
    studentsMissing: students.missing,
    ratioCombined,
  };
}

/** CSV laporan memakai data terfilter yang sama dengan layar. */
export function buildRowsCsv(rows, meta = {}) {
  const quote = (value) => {
    const text = String(value ?? '');
    const literal =
      typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? `'${text}` : text;
    return `"${literal.replace(/"/g, '""')}"`;
  };
  const ratioText = (row) => {
    if (row.ratio) return `1 : ${row.ratio}`;
    if (row.formation !== null && row.formation !== undefined) return `formasi ${row.formation}`;
    return '';
  };
  const coverageBasisText = (row) =>
    ['ratio', 'structural'].includes(row.method)
      ? row.coverageBasis === 'monthly'
        ? 'Ketersediaan bulanan'
        : 'Per tanggal layanan'
      : '';

  const lines = [
    ['Laporan Pemetaan Pegawai'],
    ['Tahun', meta.year ?? ''],
    ['Bulan acuan', meta.monthLabel ?? ''],
    ['Kampus', meta.campus ?? 'Semua kampus'],
    ['Divisi', meta.division ?? 'Semua divisi'],
    ['Jabatan', meta.job || 'Semua jabatan'],
    ['Versi formula', 'staffing-v2'],
    ['Tanggal ekspor', meta.exportedAt ?? ''],
    [
      'Sumber pegawai tersedia',
      meta.availableSource === 'hibro'
        ? 'kapasitas efektif belum terverifikasi'
        : 'contoh template (pegawai HIBRO belum dimuat)',
    ],
    [],
    [
      'Kampus',
      'Bidang',
      'Peran/Jabatan',
      'Dasar hitung',
      'Basis selisih',
      'Santri',
      'Standar rasio',
      'Butuh',
      'Tersedia',
      'Selisih',
      'Tambahan proyeksi',
      'Kekurangan proyeksi',
      'Kebutuhan (jam)',
      'Kekurangan aktual (jam)',
      'Kekurangan proyeksi (jam)',
      'Status',
      'Catatan',
    ],
    ...rows.map((row) => [
      row.campus,
      row.division,
      row.role,
      row.basisLabel,
      coverageBasisText(row),
      row.students ?? '',
      ratioText(row),
      row.need ?? '',
      row.available ?? '',
      row.gap ?? '',
      row.projected?.total ?? 0,
      row.projectedGap ?? '',
      row.needHours ?? '',
      row.gapsHours ?? '',
      row.projectedGapsHours ?? '',
      row.statusLabel,
      row.note ?? '',
    ]),
  ];

  return `\uFEFF${lines.map((line) => line.map(quote).join(';')).join('\r\n')}`;
}
