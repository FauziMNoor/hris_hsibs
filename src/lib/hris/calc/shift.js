/**
 * Mesin hitung coverage shift asrama: minimum petugas hadir bersamaan per
 * shift (keputusan D14: konsep shift dibangun sejak awal; jumlah shift, jam,
 * dan minimum petugas adalah parameter aplikasi, bukan konstanta di sini).
 *
 * Aturan:
 * - Total jam bulanan tidak membuktikan ada petugas pada setiap shift;
 *   kecukupan diperiksa per shift per hari (kendala simultan).
 * - Satu petugas hanya dapat menutup satu shift per hari; kebutuhan orang per
 *   hari = jumlah seluruh minimum per shift.
 * - Minimum petugas belum diisi -> `incomplete`, bukan petugas nol.
 *
 * Semua fungsi murni.
 */

import { ok, partial } from './result.js';

function validateMinStaff(minStaffPerShift) {
  const invalidReasons = [];
  const incompleteReasons = [];

  if (!Array.isArray(minStaffPerShift) || minStaffPerShift.length === 0) {
    incompleteReasons.push({
      code: 'KONFIGURASI_SHIFT_BELUM_ADA',
      message: 'Daftar shift belum dikonfigurasi.',
    });
    return { invalidReasons, incompleteReasons, values: null };
  }

  const values = minStaffPerShift.map((value, index) => {
    if (value === undefined || value === null) {
      incompleteReasons.push({
        code: 'MINIMUM_PETUGAS_BELUM_DIISI',
        message: `Minimum petugas shift ${index + 1} belum diisi.`,
      });
      return null;
    }
    if (!Number.isInteger(value) || value < 0) {
      invalidReasons.push({
        code: 'MINIMUM_PETUGAS_TIDAK_VALID',
        message: `Minimum petugas shift ${index + 1} harus bilangan bulat >= 0.`,
      });
      return null;
    }
    return value;
  });

  return { invalidReasons, incompleteReasons, values };
}

/**
 * Jumlah petugas minimum per hari (satu petugas satu shift per hari).
 * @param {{minStaffPerShift: Array<number|null>}} input
 */
export function dailyStaffRequired({ minStaffPerShift }) {
  const { invalidReasons, incompleteReasons, values } = validateMinStaff(minStaffPerShift);

  if (values === null || values.some((value) => value === null)) {
    return partial({ dailyStaff: null }, invalidReasons, incompleteReasons);
  }

  return partial(
    { dailyStaff: values.reduce((sum, value) => sum + value, 0) },
    invalidReasons,
    incompleteReasons
  );
}

/**
 * Beban person-shift per bulan = petugas per hari x jumlah hari.
 * @param {{minStaffPerShift: Array<number|null>, days?: number}} input
 */
export function monthlyShiftLoad({ minStaffPerShift, days }) {
  const daily = dailyStaffRequired({ minStaffPerShift });
  if (daily.status !== 'ok') return daily;

  if (!Number.isInteger(days) || days < 1) {
    return {
      status: 'invalid',
      value: null,
      reasons: [
        {
          code: 'HARI_BULAN_TIDAK_VALID',
          message: 'Jumlah hari dalam bulan harus bilangan bulat >= 1.',
        },
      ],
    };
  }

  return ok({
    dailyStaff: daily.value.dailyStaff,
    days,
    personShifts: daily.value.dailyStaff * days,
  });
}

/**
 * Gap petugas per shift = max(0, minimum - tersedia). Nilai bersifat per
 * shift; petugas satu shift tidak otomatis menutup shift lain.
 *
 * @param {{minStaffPerShift: Array<number|null>, availableByShift?: Array<number|null>}} input
 */
export function shiftCoverageGaps({ minStaffPerShift, availableByShift }) {
  const { invalidReasons, incompleteReasons, values } = validateMinStaff(minStaffPerShift);

  if (!Array.isArray(availableByShift) || availableByShift.length !== (values?.length ?? 0)) {
    incompleteReasons.push({
      code: 'KETERSEDIAAN_SHIFT_BELUM_DIISI',
      message: 'Jumlah petugas tersedia per shift belum diisi (harus sejajar dengan daftar shift).',
    });
    return partial({ gaps: null, totalGap: null }, invalidReasons, incompleteReasons);
  }

  const gaps = values.map((minimum, index) => {
    const available = availableByShift[index];
    if (available === undefined || available === null) {
      incompleteReasons.push({
        code: 'KETERSEDIAAN_SHIFT_BELUM_DIISI',
        message: `Jumlah petugas tersedia shift ${index + 1} belum diisi.`,
      });
      return null;
    }
    if (!Number.isInteger(available) || available < 0) {
      invalidReasons.push({
        code: 'KETERSEDIAAN_SHIFT_TIDAK_VALID',
        message: `Petugas tersedia shift ${index + 1} harus bilangan bulat >= 0.`,
      });
      return null;
    }
    return Math.max(0, (minimum ?? 0) - available);
  });

  const totalGap = gaps.every((gap) => gap !== null)
    ? gaps.reduce((sum, gap) => sum + gap, 0)
    : null;

  return partial({ gaps, totalGap }, invalidReasons, incompleteReasons);
}

/**
 * Memeriksa daftar penugasan shift terhadap minimum petugas per shift.
 * Petugas yang ditugaskan dua shift pada hari yang sama -> `invalid`
 * (kapasitas orang yang sama tidak boleh dihitung penuh berulang).
 *
 * @param {{
 *   minStaffPerShift: Array<number|null>,
 *   days?: number,
 *   assignments?: Array<{personId: string, day: number, shift: number}>
 * }} input
 */
export function checkShiftAssignments({ minStaffPerShift, days, assignments = [] }) {
  const { invalidReasons, incompleteReasons, values } = validateMinStaff(minStaffPerShift);

  if (!Number.isInteger(days) || days < 1) {
    invalidReasons.push({
      code: 'HARI_BULAN_TIDAK_VALID',
      message: 'Jumlah hari dalam bulan harus bilangan bulat >= 1.',
    });
  }

  if (!Array.isArray(assignments)) {
    invalidReasons.push({
      code: 'PENUGASAN_TIDAK_VALID',
      message: 'Daftar penugasan harus berupa array.',
    });
  }

  const assignmentList = Array.isArray(assignments) ? assignments : [];
  const shiftCount = values?.length ?? 0;
  const validDays = Number.isInteger(days) && days >= 1 ? days : null;

  const perDayAndShift = new Map();
  const seenPersonDay = new Map();

  for (const assignment of assignmentList) {
    const personId = assignment?.personId;
    if (typeof personId !== 'string' || personId.trim() === '') {
      invalidReasons.push({
        code: 'ID_PETUGAS_TIDAK_VALID',
        message: 'Setiap penugasan wajib punya personId.',
      });
      continue;
    }
    if (
      !Number.isInteger(assignment.day) ||
      validDays === null ||
      assignment.day < 1 ||
      assignment.day > validDays
    ) {
      invalidReasons.push({
        code: 'HARI_PENUGASAN_TIDAK_VALID',
        message: `Hari penugasan petugas "${personId}" harus 1..${validDays ?? '?'}.`,
      });
      continue;
    }
    if (
      !Number.isInteger(assignment.shift) ||
      assignment.shift < 0 ||
      assignment.shift >= shiftCount
    ) {
      invalidReasons.push({
        code: 'SHIFT_PENUGASAN_TIDAK_VALID',
        message: `Shift penugasan petugas "${personId}" harus 0..${Math.max(shiftCount - 1, 0)}.`,
      });
      continue;
    }

    const personDayKey = `${personId}|${assignment.day}`;
    if (seenPersonDay.has(personDayKey)) {
      invalidReasons.push({
        code: 'ORANG_DUA_SHIFT_SEHARI',
        message: `Petugas "${personId}" ditugaskan dua shift pada hari ${assignment.day}.`,
      });
      continue;
    }
    seenPersonDay.set(personDayKey, true);

    const key = `${assignment.day}|${assignment.shift}`;
    perDayAndShift.set(key, (perDayAndShift.get(key) ?? 0) + 1);
  }

  const violations = [];
  if (values && validDays) {
    for (let day = 1; day <= validDays; day += 1) {
      values.forEach((minimum, shiftIndex) => {
        if (minimum === null) return;
        const assigned = perDayAndShift.get(`${day}|${shiftIndex}`) ?? 0;
        if (assigned < minimum) {
          violations.push({
            day,
            shift: shiftIndex + 1,
            required: minimum,
            assigned,
            gap: minimum - assigned,
          });
        }
      });
    }
  }

  const value = {
    violations,
    totalGap: violations.reduce((sum, violation) => sum + violation.gap, 0),
    covered:
      violations.length === 0 && invalidReasons.length === 0 && incompleteReasons.length === 0,
  };

  return partial(value, invalidReasons, incompleteReasons);
}
