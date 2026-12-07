/**
 * Mesin hitung konversi beban JP guru menjadi jam per bulan.
 *
 * Keputusan yang dipakai:
 * - D16: durasi JP dari `akademik_setting_jp.durasi_menit` per tahun
 *   ajaran/cabang; durasi tidak ditetapkan -> `incomplete`, bukan nol.
 * - D17: kalender HIBRO menentukan pertemuan efektif untuk guru (minggu
 *   efektif dikurangi minggu libur); angka efektif diberikan pemanggil.
 *
 * Konvensi slot (asumsi teknis, wajib dikoreksi bila HIBRO berbeda):
 * `jp_mulai..jp_selesai` dihitung INKLUSIF — slot JP 1 s.d. 3 = 3 JP.
 *
 * Guru tanpa baris jadwal bukan bukti beban nol: hasil menandai guru tersebut
 * (`scheduleEmpty`) agar pemanggil menampilkan "belum dapat dihitung" untuk
 * kelas/rombel yang jadwalnya belum terisi.
 *
 * Semua fungsi murni.
 */

import { ok, fail, partial } from './result.js';

/**
 * Jumlah JP dalam satu slot jadwal (inklusif).
 * @param {{jpStart: number, jpEnd: number}} slot
 */
export function jpCountInSlot({ jpStart, jpEnd }) {
  if (!Number.isInteger(jpStart) || !Number.isInteger(jpEnd)) {
    return fail(
      'invalid',
      'SLOT_JP_TIDAK_VALID',
      'Nomor JP mulai/selesai harus bilangan bulat (dari urutan jam sesi).'
    );
  }
  if (jpStart < 1 || jpEnd < 1) {
    return fail('invalid', 'SLOT_JP_DI_LUAR_RENTANG', 'Nomor JP dimulai dari 1.');
  }
  if (jpEnd < jpStart) {
    return fail(
      'invalid',
      'SLOT_JP_TERBALIK',
      `JP selesai (${jpEnd}) tidak boleh sebelum JP mulai (${jpStart}).`
    );
  }

  return ok(jpEnd - jpStart + 1);
}

/**
 * Total menit mengajar per minggu dari daftar slot jadwal.
 * Durasi belum ditetapkan -> `incomplete` (D16), bukan menit nol.
 *
 * @param {{sessions?: Array<{jpStart: number, jpEnd: number}>, durationMinutes?: number}} input
 */
export function scheduleMinutes({ sessions, durationMinutes }) {
  if (
    typeof durationMinutes !== 'number' ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return fail(
      'incomplete',
      'DURASI_JP_TIDAK_DITETAPKAN',
      'Durasi satu JP (menit) belum ditetapkan untuk tahun ajaran/cabang ini.'
    );
  }

  if (!Array.isArray(sessions)) {
    return fail('invalid', 'SESI_JADWAL_TIDAK_VALID', 'Daftar sesi jadwal harus berupa array.');
  }

  const invalidReasons = [];
  let jpCount = 0;

  for (const session of sessions) {
    const count = jpCountInSlot(session);
    if (count.status !== 'ok') {
      invalidReasons.push(count.reasons[0]);
      continue;
    }
    jpCount += count.value;
  }

  const value = {
    jpCount,
    minutes: jpCount * durationMinutes,
    scheduleEmpty: sessions.length === 0,
  };

  return partial(value, invalidReasons);
}

/**
 * Beban mingguan satu guru: jumlah JP, menit, dan jam (60 menit) per minggu.
 * @param {{sessions?: Array<{jpStart: number, jpEnd: number}>, durationMinutes?: number}} input
 */
export function teacherWeeklyLoad({ sessions, durationMinutes }) {
  const result = scheduleMinutes({ sessions, durationMinutes });
  if (result.status !== 'ok') return result;

  return {
    ...result,
    value: { ...result.value, hours: result.value.minutes / 60 },
  };
}

/**
 * Minggu efektif = minggu berjalan - minggu libur (D17, kalender HIBRO).
 * Minggu libur melebihi total minggu -> `invalid` (kesalahan konfigurasi).
 *
 * @param {{weeks?: number, holidayWeeks?: number}} input
 */
export function effectiveWeeks({ weeks, holidayWeeks = 0 }) {
  if (typeof weeks !== 'number' || !Number.isFinite(weeks) || !Number.isInteger(weeks)) {
    return fail(
      'incomplete',
      'MINGGU_EFEKTIF_BELUM_DIISI',
      'Jumlah minggu bulan tersebut belum diisi (dari kalender akademik).'
    );
  }
  if (weeks < 0) {
    return fail('invalid', 'MINGGU_EFEKTIF_TIDAK_VALID', 'Jumlah minggu tidak boleh negatif.');
  }
  if (!Number.isInteger(holidayWeeks) || holidayWeeks < 0) {
    return fail(
      'invalid',
      'MINGGU_LIBUR_TIDAK_VALID',
      'Jumlah minggu libur harus bilangan bulat >= 0.'
    );
  }
  if (holidayWeeks > weeks) {
    return fail(
      'invalid',
      'MINGGU_LIBUR_MELEBIHI_MINGGU',
      `Minggu libur (${holidayWeeks}) melebihi total minggu (${weeks}).`
    );
  }

  return ok(weeks - holidayWeeks);
}

/**
 * Jam mengajar satu guru pada satu bulan:
 * jam = menit mingguan x minggu efektif / 60.
 *
 * @param {{weeklyMinutes: number, weeks?: number, holidayWeeks?: number}} input
 */
export function monthlyTeacherHours({ weeklyMinutes, weeks, holidayWeeks }) {
  if (typeof weeklyMinutes !== 'number' || !Number.isFinite(weeklyMinutes) || weeklyMinutes < 0) {
    return fail('invalid', 'MENIT_MINGGUAN_TIDAK_VALID', 'Menit mingguan harus angka >= 0.');
  }

  const effective = effectiveWeeks({ weeks, holidayWeeks });
  if (effective.status !== 'ok') return effective;

  const minutes = weeklyMinutes * effective.value;

  return ok({
    weeklyMinutes,
    effectiveWeeks: effective.value,
    minutes,
    hours: minutes / 60,
  });
}

/**
 * Proyeksi jam mengajar per guru per bulan.
 *
 * @param {{
 *   durationMinutes?: number,
 *   teachers?: Array<{id: string, name?: string, sessions?: Array<{jpStart: number, jpEnd: number}>}>,
 *   months?: Array<{month?: number, label?: string, weeks?: number, holidayWeeks?: number}>
 * }} input
 */
export function projectTeacherHours({ durationMinutes, teachers, months }) {
  if (
    typeof durationMinutes !== 'number' ||
    !Number.isFinite(durationMinutes) ||
    durationMinutes <= 0
  ) {
    return fail(
      'incomplete',
      'DURASI_JP_TIDAK_DITETAPKAN',
      'Durasi satu JP (menit) belum ditetapkan untuk tahun ajaran/cabang ini.'
    );
  }

  const invalidReasons = [];
  const incompleteReasons = [];

  if (!Array.isArray(months) || months.length === 0) {
    incompleteReasons.push({
      code: 'BULAN_PROYEKSI_BELUM_ADA',
      message: 'Daftar bulan proyeksi belum tersedia.',
    });
  }
  if (!Array.isArray(teachers)) {
    invalidReasons.push({
      code: 'DATA_GURU_TIDAK_VALID',
      message: 'Daftar guru harus berupa array.',
    });
  }

  const teacherList = Array.isArray(teachers) ? teachers : [];
  const monthlyDays = Array.isArray(months) ? months : [];

  const weekly = [];
  const weeklyById = new Map();
  const teachersWithoutSchedule = [];

  for (const teacher of teacherList) {
    const id = teacher?.id;
    if (typeof id !== 'string' || id.trim() === '') {
      invalidReasons.push({
        code: 'ID_GURU_TIDAK_VALID',
        message: 'Setiap guru wajib punya id (kepegawaian).',
      });
      continue;
    }
    if (weeklyById.has(id)) {
      invalidReasons.push({
        code: 'ID_GURU_DUPLIKAT',
        message: `Guru "${id}" terdaftar lebih dari sekali; beban tidak boleh dihitung ganda.`,
      });
      continue;
    }

    const load = teacherWeeklyLoad({ sessions: teacher.sessions ?? [], durationMinutes });
    if (load.status === 'invalid' || load.status === 'incomplete') {
      load.reasons.forEach((reason) =>
        invalidReasons.push({ ...reason, message: `${reason.message} (guru ${id})` })
      );
    }

    const entry = {
      id,
      name: teacher.name ?? null,
      jpCount: load.value ? load.value.jpCount : null,
      minutes: load.value ? load.value.minutes : null,
      hours: load.value && load.value.minutes !== null ? load.value.minutes / 60 : null,
      scheduleEmpty: load.value ? load.value.scheduleEmpty : false,
    };

    if (entry.scheduleEmpty) teachersWithoutSchedule.push(id);

    weekly.push(entry);
    weeklyById.set(id, entry);
  }

  const monthRows = monthlyDays.map((month, index) => {
    const label = month?.label ?? `B${index + 1}`;
    const effective = effectiveWeeks({ weeks: month?.weeks, holidayWeeks: month?.holidayWeeks });
    if (effective.status !== 'ok') {
      (effective.status === 'invalid' ? invalidReasons : incompleteReasons).push({
        ...effective.reasons[0],
        message: `${effective.reasons[0].message} (bulan ${label})`,
      });
    }

    const hoursByTeacher = {};
    let totalHours = 0;
    let computable = effective.status === 'ok';

    for (const entry of weekly) {
      if (!Number.isFinite(entry.minutes)) {
        hoursByTeacher[entry.id] = null;
        computable = false;
        continue;
      }
      const hours = effective.status === 'ok' ? (entry.minutes * effective.value) / 60 : null;
      hoursByTeacher[entry.id] = hours;
      if (hours === null) {
        computable = false;
      } else {
        totalHours += hours;
      }
    }

    return {
      month: month?.month ?? index + 1,
      label,
      effectiveWeeks: effective.status === 'ok' ? effective.value : null,
      hoursByTeacher,
      totalHours: computable ? totalHours : null,
    };
  });

  const totalHoursAllMonths = monthRows.every((row) => row.totalHours !== null)
    ? monthRows.reduce((sum, row) => sum + row.totalHours, 0)
    : null;

  const value = {
    durationMinutes,
    weekly,
    months: monthRows,
    teachersWithoutSchedule,
    totalHoursAllMonths,
  };

  return partial(value, invalidReasons, incompleteReasons);
}
