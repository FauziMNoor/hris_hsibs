import test from 'node:test';
import assert from 'node:assert/strict';

import {
  academicYearBounds,
  allocationDatesForMonths,
  coverageDaysByWeekday,
  coverageDaysForFixedDays,
  dayNumbersFromCoverage,
  invalidCoverageMonths,
  isValidCoverageDays,
  monthLastDay,
  parseFixedDayNumbers,
  previousAllocationPeriod,
  serviceDaysForWeekdays,
} from '../../src/lib/hris/staffing-parameters.js';

test('akhir bulan mengikuti tahun kalender tahun ajaran Juli–Juni', () => {
  assert.equal(monthLastDay(2026, 7), 31);
  assert.equal(monthLastDay(2026, 1), 31);
  assert.equal(monthLastDay(2026, 2), 28);
  assert.equal(monthLastDay(2027, 2), 29);
  assert.equal(monthLastDay(2026, 4), 30);
});

test('tanggal layanan divalidasi terhadap akhir bulan masing-masing', () => {
  assert.equal(isValidCoverageDays('1, 31', 2026, 7), true);
  assert.equal(isValidCoverageDays(' 1, 8, 15 ', 2026, 7), true);
  assert.equal(isValidCoverageDays('', 2026, 7), true);
  assert.equal(isValidCoverageDays(null, 2026, 7), true);
  assert.equal(isValidCoverageDays('32', 2026, 7), false);
  assert.equal(isValidCoverageDays('1,,2', 2026, 7), false);
  assert.equal(isValidCoverageDays('29', 2026, 2), false);
  assert.equal(isValidCoverageDays('29', 2027, 2), true);
  assert.equal(isValidCoverageDays(15, 2026, 7), false);
});

test('bulan yang tanggal layanannya tidak valid dilaporkan menurut urutan tahun ajaran', () => {
  assert.deepEqual(invalidCoverageMonths({ 8: '31', 2: '29', 7: '32' }, 2026), [7, 2]);
  assert.deepEqual(invalidCoverageMonths({ 7: '', 8: null }, 2026), []);
  assert.deepEqual(invalidCoverageMonths(null, 2026), []);
});

test('angka tanggal tetap diparse, diurutkan, dan dideduplikasi', () => {
  assert.deepEqual(parseFixedDayNumbers('15, 1, 15'), [1, 15]);
  assert.deepEqual(parseFixedDayNumbers(' 1,8 '), [1, 8]);
  assert.equal(parseFixedDayNumbers(''), null);
  assert.equal(parseFixedDayNumbers('0'), null);
  assert.equal(parseFixedDayNumbers('32'), null);
  assert.equal(parseFixedDayNumbers('1, x'), null);
});

test('angka tanggal dari isian tersimpan mengabaikan spasi dan duplikat', () => {
  assert.deepEqual(dayNumbersFromCoverage('1, 08, 15', 2026, 7), [1, 8, 15]);
  assert.deepEqual(dayNumbersFromCoverage('', 2026, 7), []);
  assert.equal(dayNumbersFromCoverage('31', 2026, 2), null);
});

test('pola hari sepekan menghasilkan tanggal yang benar dan semua bulan terisi', () => {
  const mondays = serviceDaysForWeekdays(2026, 7, [1]);
  assert.deepEqual(mondays, [6, 13, 20, 27]);
  assert.deepEqual(serviceDaysForWeekdays(2026, 7, []), []);
  assert.deepEqual(serviceDaysForWeekdays(2026, 7, [8]), []);

  const months = coverageDaysByWeekday(2026, [1]);
  assert.deepEqual(
    Object.keys(months).map(Number).sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  );
  for (const value of Object.values(months)) {
    assert.ok(value.length > 0);
  }
});

test('tanggal tetap hanya diterapkan pada bulan yang memiliki tanggal tersebut', () => {
  const months = coverageDaysForFixedDays(2026, [31, 1, 31]);
  assert.equal(months[7], '1, 31');
  assert.equal(months[2], '1');
  assert.equal(months[4], '1');
  assert.equal(months[6], '1');
  assert.equal(coverageDaysForFixedDays(2026, [])[7], '');
});

test('rentetan bulan untuk alokasi memakai hari yang sama dan melewati bulan pendek', () => {
  const all = allocationDatesForMonths(2026, [7, 8, 1, 2], 31);
  assert.deepEqual(all.dates, ['2026-07-31', '2026-08-31', '2027-01-31']);
  assert.deepEqual(all.skipped, [2]);

  const five = allocationDatesForMonths(2026, [6, 7, 8, 1], 5);
  assert.deepEqual(five.dates, ['2026-07-05', '2026-08-05', '2027-01-05', '2027-06-05']);
  assert.deepEqual(five.skipped, []);

  assert.deepEqual(allocationDatesForMonths(2026, [7], 0), { dates: [], skipped: [7] });
  assert.deepEqual(allocationDatesForMonths(2026, [], 5), { dates: [], skipped: [] });
});

test('batas tahun ajaran dan bulan sebelumnya konsisten di pergantian tahun', () => {
  assert.deepEqual(academicYearBounds(2026), {
    startDate: '2026-07-01',
    endDate: '2027-06-30',
  });
  assert.equal(previousAllocationPeriod(2026, 7), null);
  assert.deepEqual(previousAllocationPeriod(2026, 8), {
    key: '2026-07',
    calendarYear: 2026,
    month: 7,
    label: 'Jul 2026',
  });
  assert.deepEqual(previousAllocationPeriod(2026, 1), {
    key: '2026-12',
    calendarYear: 2026,
    month: 12,
    label: 'Des 2026',
  });
});
