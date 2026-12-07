/**
 * Uji mesin konversi JP guru (D16/D17). Spesifikasi baru HRIS; konvensi slot
 * inklusif didokumentasikan di jp.js.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  effectiveWeeks,
  jpCountInSlot,
  monthlyTeacherHours,
  projectTeacherHours,
  scheduleMinutes,
  teacherWeeklyLoad,
} from '../../src/lib/hris/calc/jp.js';

const DURASI = 40;

test('slot JP inklusif: JP 1..3 = 3 JP', () => {
  assert.equal(jpCountInSlot({ jpStart: 1, jpEnd: 3 }).value, 3);
  assert.equal(jpCountInSlot({ jpStart: 2, jpEnd: 2 }).value, 1);
  assert.equal(jpCountInSlot({ jpStart: 3, jpEnd: 1 }).reasons[0].code, 'SLOT_JP_TERBALIK');
  assert.equal(jpCountInSlot({ jpStart: 0, jpEnd: 2 }).reasons[0].code, 'SLOT_JP_DI_LUAR_RENTANG');
  assert.equal(jpCountInSlot({ jpStart: 1.5, jpEnd: 2 }).reasons[0].code, 'SLOT_JP_TIDAK_VALID');
});

test('menit mingguan = jumlah JP x durasi; jadwal kosong ditandai, durasi kosong incomplete', () => {
  const duaSlot = scheduleMinutes({
    sessions: [
      { jpStart: 1, jpEnd: 2 },
      { jpStart: 3, jpEnd: 4 },
    ],
    durationMinutes: DURASI,
  });
  assert.equal(duaSlot.status, 'ok');
  assert.equal(duaSlot.value.jpCount, 4);
  assert.equal(duaSlot.value.minutes, 160);
  assert.equal(duaSlot.value.scheduleEmpty, false);

  const kosong = scheduleMinutes({ sessions: [], durationMinutes: DURASI });
  assert.equal(kosong.status, 'ok');
  assert.deepEqual(kosong.value, { jpCount: 0, minutes: 0, scheduleEmpty: true });

  const tanpaDurasi = scheduleMinutes({ sessions: [{ jpStart: 1, jpEnd: 2 }] });
  assert.equal(tanpaDurasi.status, 'incomplete');
  assert.equal(tanpaDurasi.reasons[0].code, 'DURASI_JP_TIDAK_DITETAPKAN');

  const slotSalah = scheduleMinutes({
    sessions: [{ jpStart: 4, jpEnd: 2 }],
    durationMinutes: DURASI,
  });
  assert.equal(slotSalah.status, 'invalid');
  assert.equal(slotSalah.reasons[0].code, 'SLOT_JP_TERBALIK');
});

test('beban mingguan guru dalam jam', () => {
  const result = teacherWeeklyLoad({
    sessions: [
      { jpStart: 1, jpEnd: 2 },
      { jpStart: 3, jpEnd: 4 },
    ],
    durationMinutes: DURASI,
  });
  assert.equal(result.status, 'ok');
  assert.ok(Math.abs(result.value.hours - 160 / 60) < 1e-12);
});

test('minggu efektif = minggu - minggu libur; libur melebihi total invalid', () => {
  assert.equal(effectiveWeeks({ weeks: 4, holidayWeeks: 1 }).value, 3);
  assert.equal(effectiveWeeks({ weeks: 4 }).value, 4);
  assert.equal(effectiveWeeks({ weeks: 4, holidayWeeks: 5 }).reasons[0].code, 'MINGGU_LIBUR_MELEBIHI_MINGGU');
  assert.equal(effectiveWeeks({ holidayWeeks: 1 }).reasons[0].code, 'MINGGU_EFEKTIF_BELUM_DIISI');
});

test('jam bulanan = menit mingguan x minggu efektif / 60', () => {
  const result = monthlyTeacherHours({ weeklyMinutes: 160, weeks: 4, holidayWeeks: 1 });
  assert.equal(result.status, 'ok');
  assert.equal(result.value.effectiveWeeks, 3);
  assert.equal(result.value.minutes, 480);
  assert.equal(result.value.hours, 8);
});

test('proyeksi jam guru per bulan: total, guru tanpa jadwal ditandai', () => {
  const result = projectTeacherHours({
    durationMinutes: DURASI,
    teachers: [
      { id: 'G1', sessions: [{ jpStart: 1, jpEnd: 2 }, { jpStart: 3, jpEnd: 4 }] },
      { id: 'G2', sessions: [{ jpStart: 1, jpEnd: 1 }] },
      { id: 'G3', sessions: [] },
    ],
    months: [
      { month: 1, label: 'Jan', weeks: 4, holidayWeeks: 1 },
      { month: 2, label: 'Feb', weeks: 5, holidayWeeks: 0 },
    ],
  });

  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.teachersWithoutSchedule, ['G3']);

  const jan = result.value.months[0];
  assert.equal(jan.effectiveWeeks, 3);
  assert.ok(Math.abs(jan.hoursByTeacher.G1 - 8) < 1e-12);
  assert.ok(Math.abs(jan.hoursByTeacher.G2 - 2) < 1e-12);
  assert.equal(jan.hoursByTeacher.G3, 0);
  assert.ok(Math.abs(jan.totalHours - 10) < 1e-12);

  const feb = result.value.months[1];
  assert.ok(Math.abs(feb.hoursByTeacher.G1 - (160 * 5) / 60) < 1e-12);
  assert.ok(Math.abs(feb.totalHours - (200 * 5) / 60) < 1e-12);

  assert.ok(Math.abs(result.value.totalHoursAllMonths - (200 * 8) / 60) < 1e-12);
});

test('proyeksi guru: durasi kosong, minggu kosong, id duplikat', () => {
  const tanpaDurasi = projectTeacherHours({ teachers: [], months: [{ weeks: 4 }] });
  assert.equal(tanpaDurasi.status, 'incomplete');
  assert.equal(tanpaDurasi.reasons[0].code, 'DURASI_JP_TIDAK_DITETAPKAN');

  const mingguKosong = projectTeacherHours({
    durationMinutes: DURASI,
    teachers: [{ id: 'G1', sessions: [{ jpStart: 1, jpEnd: 2 }] }],
    months: [{ month: 1, label: 'Jan' }],
  });
  assert.equal(mingguKosong.status, 'incomplete');
  assert.ok(mingguKosong.reasons.some((reason) => reason.code === 'MINGGU_EFEKTIF_BELUM_DIISI'));
  assert.equal(mingguKosong.value.months[0].totalHours, null);
  assert.equal(mingguKosong.value.totalHoursAllMonths, null);

  const duplikat = projectTeacherHours({
    durationMinutes: DURASI,
    teachers: [
      { id: 'G1', sessions: [] },
      { id: 'G1', sessions: [] },
    ],
    months: [{ weeks: 4 }],
  });
  assert.equal(duplikat.status, 'invalid');
  assert.ok(duplikat.reasons.some((reason) => reason.code === 'ID_GURU_DUPLIKAT'));
});
