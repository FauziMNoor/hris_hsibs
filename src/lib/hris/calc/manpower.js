/**
 * Mesin hitung manpower: kapasitas, kebutuhan per aktivitas, proyeksi bulanan,
 * rasio santri/petugas, dan penggabungan kebutuhan.
 *
 * Semua fungsi murni. Kebijakan (kapasitas, produktivitas, buffer, rasio)
 * wajib diberikan pemanggil; `policy-examples.js` hanya contoh.
 */

import { ok, fail, roundUpAwayFromZero } from './result.js';
import { EXAMPLE_MONTH_LABELS, EXAMPLE_MONTHLY_DAYS } from './policy-examples.js';

const WORK_TYPE_ALIASES = Object.freeze({
  FT: 'FT',
  PT: 'PT',
  'Full-time': 'FT',
  'Part-time': 'PT',
});

/**
 * @param {string} value
 * @returns {'FT'|'PT'|null}
 */
export function normalizeWorkType(value) {
  return WORK_TYPE_ALIASES[value] ?? null;
}

/**
 * Kapasitas jam per orang per periode.
 * Excel: jam/hari x hari efektif x availability. Availability 0 pada Excel
 * menghasilkan kebutuhan 0 diam-diam; di sini menjadi `invalid` (M02).
 *
 * @param {'FT'|'PT'|'Full-time'|'Part-time'} workType
 * @param {{hoursPerDayFT: number, hoursPerDayPT: number, availability: number, effectiveDaysPerMonth: number}} policy
 * @param {number} [days] hari efektif pada periode; default policy.effectiveDaysPerMonth
 */
export function capacityForWorkType(workType, policy, days) {
  const type = normalizeWorkType(workType);
  if (!type) {
    return fail(
      'invalid',
      'TIPE_KERJA_TIDAK_DIKENAL',
      `Tipe kerja "${workType}" tidak dikenal (FT/PT).`
    );
  }

  const hoursPerDay = type === 'FT' ? policy?.hoursPerDayFT : policy?.hoursPerDayPT;
  const effectiveDays = days ?? policy?.effectiveDaysPerMonth;

  if (
    !Number.isFinite(hoursPerDay) ||
    !Number.isFinite(effectiveDays) ||
    !Number.isFinite(policy?.availability)
  ) {
    return fail(
      'incomplete',
      'PARAMETER_KAPASITAS_BELUM_DITETAPKAN',
      'Jam kerja harian, hari efektif, atau availability belum ditetapkan.'
    );
  }
  if (policy.availability < 0 || policy.availability > 1) {
    return fail('invalid', 'AVAILABILITY_TIDAK_VALID', 'Availability harus > 0 dan <= 1.');
  }
  if (policy.availability === 0) {
    return fail(
      'invalid',
      'KAPASITAS_NOL',
      'Availability 0 membuat kapasitas nol; kebutuhan tidak dapat dihitung.'
    );
  }
  if (hoursPerDay <= 0 || effectiveDays <= 0) {
    return fail('invalid', 'KAPASITAS_NOL', 'Jam kerja harian dan hari efektif harus > 0.');
  }

  return ok(hoursPerDay * effectiveDays * policy.availability);
}

/**
 * @param {{startMonth?: number, endMonth?: number, interval?: number, academic?: boolean}} activity
 * @returns {{code: string, message: string}|null}
 */
function validatePeriod(activity) {
  const { startMonth, endMonth } = activity;
  const interval = activity.interval ?? 1;

  if (!Number.isInteger(startMonth) || !Number.isInteger(endMonth)) {
    return {
      code: 'PERIODE_BULAN_TIDAK_LENGKAP',
      message: 'Bulan mulai/selesai harus bilangan bulat 1-12.',
    };
  }
  if (startMonth < 1 || startMonth > 12 || endMonth < 1 || endMonth > 12) {
    return { code: 'PERIODE_BULAN_DI_LUAR_RENTANG', message: 'Bulan mulai/selesai harus 1-12.' };
  }
  const position = activity.academic ? academicMonthIndex : Number;
  if (position(startMonth) > position(endMonth)) {
    return {
      code: 'PERIODE_BULAN_TERBALIK',
      message: 'Bulan mulai tidak boleh setelah bulan selesai.',
    };
  }
  if (!Number.isInteger(interval) || interval < 1) {
    return { code: 'INTERVAL_TIDAK_VALID', message: 'Interval harus bilangan bulat >= 1.' };
  }

  return null;
}

export const academicMonthIndex = (month) => (month + 5) % 12;

/**
 * Aktivitas aktif pada bulan m:
 * mulai <= m <= selesai DAN (m - mulai) habis dibagi interval.
 *
 * @param {{startMonth: number, endMonth: number, interval?: number, academic?: boolean}} activity
 * @param {number} month 1..12
 */
export function activityActiveInMonth(activity, month) {
  const interval = activity.interval ?? 1;
  const position = activity.academic ? academicMonthIndex : Number;
  const current = position(month);
  const start = position(activity.startMonth);
  return (
    current >= start &&
    current <= position(activity.endMonth) &&
    (current - start) % interval === 0
  );
}

/**
 * Kebutuhan per aktivitas (formulir):
 * jam dasar = jam/siklus x frekuensi
 * jam disesuaikan = jam dasar / faktor produktivitas
 * jam + cadangan = jam disesuaikan x (1 + buffer) bila memakai cadangan
 * kebutuhan eksak = jam + cadangan / kapasitas
 * headcount = ROUNDUP(kebutuhan eksak), nol tetap nol
 *
 * @param {{
 *   name?: string,
 *   workType: string,
 *   level: string,
 *   useBuffer?: boolean,
 *   hoursPerCycle?: number,
 *   frequencyPerMonth?: number,
 *   poolKey?: string,
 *   startMonth?: number,
 *   endMonth?: number,
 *   interval?: number
 * }} activity
 * @param {object} policy
 * @param {{effectiveDaysPerMonth?: number}} [options]
 */
export function activityRequirement(activity, policy, options = {}) {
  if (typeof activity?.name !== 'string' || activity.name.trim() === '') {
    return fail('invalid', 'AKTIVITAS_TANPA_NAMA', 'Aktivitas wajib punya nama.');
  }

  const { hoursPerCycle, frequencyPerMonth } = activity;
  if (typeof hoursPerCycle !== 'number' || !Number.isFinite(hoursPerCycle) || hoursPerCycle < 0) {
    return fail('invalid', 'JAM_PER_SIKLUS_TIDAK_VALID', 'Jam per siklus harus angka >= 0.');
  }
  if (
    typeof frequencyPerMonth !== 'number' ||
    !Number.isFinite(frequencyPerMonth) ||
    frequencyPerMonth < 0
  ) {
    return fail('invalid', 'FREKUENSI_TIDAK_VALID', 'Frekuensi per bulan harus angka >= 0.');
  }

  const workType = normalizeWorkType(activity.workType);
  if (!workType) {
    return fail(
      'invalid',
      'TIPE_KERJA_TIDAK_DIKENAL',
      `Tipe kerja "${activity.workType}" tidak dikenal.`
    );
  }

  const factor = policy?.productivityFactors?.[activity.level];
  if (typeof factor !== 'number' || !Number.isFinite(factor) || factor <= 0) {
    return fail(
      'invalid',
      'LEVEL_TIDAK_DIKENAL',
      `Level "${activity.level}" belum punya faktor produktivitas.`
    );
  }

  const useBuffer = activity.useBuffer === true;
  if (useBuffer && (!Number.isFinite(policy?.bufferRate) || policy.bufferRate < 0)) {
    return fail(
      'incomplete',
      'BUFFER_TIDAK_DITETAPKAN',
      'Aktivitas memakai cadangan tetapi tarif buffer belum ada.'
    );
  }

  const baseHours = hoursPerCycle * frequencyPerMonth;
  const adjustedHours = baseHours / factor;
  const bufferedHours = useBuffer ? adjustedHours * (1 + policy.bufferRate) : adjustedHours;

  if (bufferedHours === 0 && options.allowZeroWithoutCapacity) {
    return ok({
      name: activity.name,
      workType,
      poolKey: activity.poolKey ?? workType,
      baseHours,
      adjustedHours,
      bufferedHours,
      capacityHours: null,
      exactStaff: 0,
      headcount: 0,
    });
  }

  const capacity = capacityForWorkType(
    workType,
    policy,
    options.effectiveDaysPerMonth ?? policy?.effectiveDaysPerMonth
  );
  if (capacity.status !== 'ok') return capacity;

  const exactStaff = bufferedHours / capacity.value;

  return ok({
    name: activity.name,
    workType,
    poolKey: activity.poolKey ?? workType,
    baseHours,
    adjustedHours,
    bufferedHours,
    capacityHours: capacity.value,
    exactStaff,
    headcount: roundUpAwayFromZero(exactStaff),
  });
}

function normalizeMonths(months) {
  const source = months ?? EXAMPLE_MONTHLY_DAYS.map((days, index) => ({ days, month: index + 1 }));

  return source.map((item, index) => {
    if (typeof item === 'number') {
      return {
        month: index + 1,
        label: EXAMPLE_MONTH_LABELS[index] ?? `B${index + 1}`,
        days: item,
      };
    }
    return {
      month: item.month ?? index + 1,
      label: item.label ?? EXAMPLE_MONTH_LABELS[index] ?? `B${index + 1}`,
      days: item.days,
    };
  });
}

/**
 * Proyeksi bulanan. Jam aktivitas tidak berubah mengikuti hari kerja bulan
 * (M07); hari kerja hanya mengubah kapasitas pembagi. Pooling default per
 * FT/PT seperti Excel; pool kustom dapat diberikan lewat `pools`.
 *
 * @param {{
 *   activities: Array<object>,
 *   policy: object,
 *   months?: Array<number|{month?: number, label?: string, days: number}>,
 *   pools?: Array<{key: string, workType: 'FT'|'PT'}>
 * }} input
 */
export function projectMonthly({ activities, policy, months, pools, allowZeroWithoutCapacity = false }) {
  const monthList = normalizeMonths(months);
  const reasons = [];

  const pushReason = (reason) => {
    const duplicate = reasons.some(
      (item) =>
        item.code === reason.code &&
        item.message === reason.message &&
        item.activity === reason.activity
    );
    if (!duplicate) reasons.push(reason);
  };

  const invalidMonth = monthList.find((month) => !Number.isFinite(month.days) || month.days <= 0);
  if (invalidMonth && !allowZeroWithoutCapacity) {
    pushReason({
      code: 'HARI_KERJA_TIDAK_VALID',
      message: `Hari kerja ${invalidMonth.label} harus > 0.`,
    });
  }

  const poolList = pools ?? [
    { key: 'FT', workType: 'FT' },
    { key: 'PT', workType: 'PT' },
  ];

  const requirements = [];
  for (const activity of activities ?? []) {
    if (typeof activity?.name !== 'string' || activity.name.trim() === '') continue;

    const periodError = validatePeriod(activity);
    if (periodError) {
      pushReason({ ...periodError, activity: activity.name });
      continue;
    }

    const requirement = activityRequirement(activity, policy, {
      effectiveDaysPerMonth: policy?.effectiveDaysPerMonth ??
        (allowZeroWithoutCapacity
          ? monthList.find((month) => activityActiveInMonth(activity, month.month) && month.days > 0)?.days
          : undefined),
      allowZeroWithoutCapacity,
    });
    if (requirement.status !== 'ok') {
      requirement.reasons.forEach((reason) => pushReason({ ...reason, activity: activity.name }));
      continue;
    }

    if (!poolList.some((pool) => pool.key === requirement.value.poolKey)) {
      pushReason({
        code: 'POOL_TIDAK_DIKENAL',
        message: `Pool "${requirement.value.poolKey}" tidak ada di konfigurasi pooling.`,
        activity: activity.name,
      });
      continue;
    }

    requirements.push({
      ...requirement.value,
      startMonth: activity.startMonth,
      endMonth: activity.endMonth,
      interval: activity.interval ?? 1,
      academic: activity.academic,
    });
  }

  const monthly = monthList.map((month) => {
    const hoursByPool = new Map(poolList.map((pool) => [pool.key, 0]));

    for (const requirement of requirements) {
      if (!activityActiveInMonth(requirement, month.month)) continue;
      hoursByPool.set(
        requirement.poolKey,
        hoursByPool.get(requirement.poolKey) + requirement.bufferedHours
      );
    }

    const headcountByPool = {};
    let headcount = 0;

    for (const pool of poolList) {
      const hours = hoursByPool.get(pool.key);
      if (hours === 0 && allowZeroWithoutCapacity) {
        headcountByPool[pool.key] = 0;
        continue;
      }
      const capacity = capacityForWorkType(pool.workType, policy, month.days);

      if (capacity.status !== 'ok') {
        capacity.reasons.forEach((reason) =>
          pushReason({ ...reason, activity: `pool:${pool.key}` })
        );
        headcountByPool[pool.key] = null;
        continue;
      }

      const poolHeadcount = hours > 0 ? roundUpAwayFromZero(hours / capacity.value) : 0;
      headcountByPool[pool.key] = poolHeadcount;
      headcount += poolHeadcount;
    }

    return {
      month: month.month,
      label: month.label,
      days: month.days,
      hours: Object.fromEntries(hoursByPool),
      headcountByPool,
      headcount,
    };
  });

  const complete = monthly.every((month) =>
    Object.values(month.headcountByPool).every((value) => Number.isFinite(value))
  );

  const peak = complete
    ? monthly.reduce(
        (best, month) => (best === null || month.headcount > best.headcount ? month : best),
        null
      )
    : null;

  const value = {
    form: {
      headcount: requirements.reduce((sum, requirement) => sum + requirement.headcount, 0),
      exactStaff: requirements.reduce((sum, requirement) => sum + requirement.exactStaff, 0),
      bufferedHours: requirements.reduce((sum, requirement) => sum + requirement.bufferedHours, 0),
    },
    months: monthly,
    peak: peak ? { month: peak.month, label: peak.label, headcount: peak.headcount } : null,
  };

  if (reasons.length > 0) {
    return { status: 'invalid', value, reasons };
  }

  return ok(value);
}

/**
 * Kebutuhan dari rasio: ceil(populasi / rasio_santri_per_petugas).
 * Rasio kosong/nol -> `incomplete`, bukan kebutuhan nol.
 *
 * @param {{population: number, studentsPerStaff: number}} input
 */
export function requiredByRatio({ population, studentsPerStaff }) {
  if (!Number.isInteger(population) || population < 0) {
    return fail('invalid', 'POPULASI_TIDAK_VALID', 'Populasi harus bilangan bulat >= 0.');
  }
  if (!Number.isFinite(studentsPerStaff) || studentsPerStaff <= 0) {
    return fail(
      'incomplete',
      'RASIO_TIDAK_DITETAPKAN',
      'Rasio santri per petugas belum ditetapkan.'
    );
  }

  return ok(Math.ceil(population / studentsPerStaff));
}

/**
 * Menggabungkan kebutuhan rasio dan beban untuk layanan yang sama/berbeda.
 * Hubungan ini keputusan kebijakan: `max` bila keduanya batas minimum untuk
 * layanan sama, `sum` bila layanan berbeda. Tanpa keputusan -> `incomplete`.
 *
 * @param {{ratioRequirement: number, workloadRequirement: number, relation: 'max'|'sum'}} input
 */
export function combineRequirements({ ratioRequirement, workloadRequirement, relation }) {
  if (!Number.isFinite(ratioRequirement) || ratioRequirement < 0) {
    return fail('invalid', 'KEBUTUHAN_RASIO_TIDAK_VALID', 'Kebutuhan rasio harus angka >= 0.');
  }
  if (!Number.isFinite(workloadRequirement) || workloadRequirement < 0) {
    return fail('invalid', 'KEBUTUHAN_BEBAN_TIDAK_VALID', 'Kebutuhan beban harus angka >= 0.');
  }

  if (relation === 'max') return ok(Math.max(ratioRequirement, workloadRequirement));
  if (relation === 'sum') return ok(ratioRequirement + workloadRequirement);

  return fail(
    'incomplete',
    'HUBUNGAN_LAYANAN_BELUM_DITETAPKAN',
    'Hubungan rasio dan beban (layanan sama: max, layanan berbeda: sum) belum ditetapkan.'
  );
}
