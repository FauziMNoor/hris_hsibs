/**
 * Helper murni parameter kebutuhan perencanaan pegawai:
 * - validasi tanggal layanan per bulan tahun ajaran Juli–Juni;
 * - pembentukan tanggal layanan dari pola hari sepekan / tanggal tetap;
 * - batas tahun ajaran dan bulan sebelumnya untuk salin alokasi.
 */

import {
  ACADEMIC_MONTHS,
  academicMonthLabel,
  academicCalendarYear,
} from './staffing-scenario.js';

export const WEEKDAY_OPTIONS = [
  [1, 'Senin'],
  [2, 'Selasa'],
  [3, 'Rabu'],
  [4, 'Kamis'],
  [5, 'Jumat'],
  [6, 'Sabtu'],
  [7, 'Minggu'],
];

const pad2 = (value) => String(value).padStart(2, '0');

/** Jumlah hari kalender pada bulan 1–12 dalam tahun ajaran tertentu. */
export function monthLastDay(year, month) {
  const calendarYear = academicCalendarYear(year, month);
  return new Date(Date.UTC(calendarYear, month, 0)).getUTCDate();
}

/**
 * Teks tanggal layanan valid untuk bulan tersebut (sama dengan validasi RPC 17):
 * kosong boleh; selain itu daftar angka tanggal 1–akhir bulan dipisah koma.
 */
export function isValidCoverageDays(value, year, month) {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string') return false;
  const text = value.trim();
  if (!text) return true;
  const last = monthLastDay(year, month);
  return text
    .split(',')
    .every((part) => /^\d{1,2}$/.test(part.trim()) && Number(part) >= 1 && Number(part) <= last);
}

/**
 * Daftar bulan (1–12) yang tanggal layanannya tidak valid. Kosong berarti aman.
 * Diurutkan menurut kalender akademik Juli–Juni agar pesan konsisten.
 */
export function invalidCoverageMonths(coverageDaysByMonth, year) {
  if (!coverageDaysByMonth || typeof coverageDaysByMonth !== 'object') return [];
  return ACADEMIC_MONTHS.filter((month) => {
    if (!Object.hasOwn(coverageDaysByMonth, month)) return false;
    const value = coverageDaysByMonth[month];
    if (value === null || value === undefined) return false;
    return !isValidCoverageDays(value, year, month);
  });
}

/** Daftar angka tanggal (1..31) dari teks bebas; null bila format tidak sah. */
export function parseFixedDayNumbers(text) {
  const parts = String(text ?? '')
    .split(',')
    .map((part) => part.trim());
  if (!parts.length || parts.some((part) => !/^\d{1,2}$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (numbers.some((value) => value < 1 || value > 31)) return null;
  return [...new Set(numbers)].sort((a, b) => a - b);
}

/** Angka tanggal dari tanggal layanan tersimpan; null bila tidak valid. */
export function dayNumbersFromCoverage(value, year, month) {
  if (!isValidCoverageDays(value, year, month)) return null;
  const text = String(value ?? '').trim();
  if (!text) return [];
  return [...new Set(text.split(',').map((part) => Number(part.trim())))].sort((a, b) => a - b);
}

/** Tanggal (angka) pada bulan itu yang jatuh pada hari sepekan terpilih (1=Senin..7=Minggu). */
export function serviceDaysForWeekdays(year, month, weekdays) {
  const selected = new Set(
    (weekdays ?? []).filter((day) => Number.isInteger(day) && day >= 1 && day <= 7)
  );
  if (!selected.size) return [];
  const calendarYear = academicCalendarYear(year, month);
  const last = monthLastDay(year, month);
  const days = [];
  for (let day = 1; day <= last; day += 1) {
    const jsDay = new Date(Date.UTC(calendarYear, month - 1, day)).getUTCDay();
    const isoWeekday = ((jsDay + 6) % 7) + 1;
    if (selected.has(isoWeekday)) days.push(day);
  }
  return days;
}

/**
 * Peta `{ [bulan]: "1, 8, 15" }` untuk seluruh bulan tahun ajaran dari pola
 * hari sepekan. Setiap bulan pasti memiliki minimal satu tanggal bila pola dipilih.
 */
export function coverageDaysByWeekday(year, weekdays) {
  const result = {};
  for (const month of ACADEMIC_MONTHS) {
    const days = serviceDaysForWeekdays(year, month, weekdays);
    result[month] = days.join(', ');
  }
  return result;
}

/**
 * Peta `{ [bulan]: "1, 15" }` dari angka tanggal tetap. Bulan yang lebih pendek
 * hanya memuat tanggal yang ada; bulan tanpa tanggal yang cocok diberi string kosong.
 */
export function coverageDaysForFixedDays(year, days) {
  const valid = [
    ...new Set(
      (days ?? []).filter(
        (day) => Number.isInteger(day) && day >= 1 && day <= 31
      )
    ),
  ].sort((a, b) => a - b);
  const result = {};
  for (const month of ACADEMIC_MONTHS) {
    const last = monthLastDay(year, month);
    result[month] = valid.filter((day) => day <= last).join(', ');
  }
  return result;
}

/**
 * Tanggal ISO untuk setiap bulan terpilih pada hari ke-`day` (1–31). Bulan yang
 * tidak memiliki tanggal tersebut dilewati dan dilaporkan lewat `skipped`.
 * Dipakai form Tambah/Ubah alokasi harian yang menerapkan satu tanggal acuan
 * ke beberapa bulan sekaligus.
 */
export function allocationDatesForMonths(year, months, day) {
  const selected = new Set(Array.isArray(months) ? months : []);
  const dates = [];
  const skipped = [];
  for (const month of ACADEMIC_MONTHS) {
    if (!selected.has(month)) continue;
    if (Number.isInteger(day) && day >= 1 && day <= monthLastDay(year, month)) {
      dates.push(`${academicCalendarYear(year, month)}-${pad2(month)}-${pad2(day)}`);
    } else {
      skipped.push(month);
    }
  }
  return { dates, skipped };
}

/** Batas tanggal tahun ajaran: 1 Juli `year` s.d. 30 Juni `year + 1`. */
export function academicYearBounds(year) {
  return {
    startDate: `${year}-07-01`,
    endDate: `${year + 1}-06-30`,
  };
}

/**
 * Bulan sebelumnya untuk alokasi dalam tahun ajaran yang sama.
 * Juli adalah bulan pertama tahun ajaran → tidak ada bulan sebelumnya (null).
 */
export function previousAllocationPeriod(year, month) {
  if (month === 7) return null;
  if (month === 1) {
    const calendarYear = academicCalendarYear(year, month);
    return {
      key: `${calendarYear - 1}-12`,
      calendarYear: calendarYear - 1,
      month: 12,
      label: academicMonthLabel(year, 12),
    };
  }
  const calendarYear = academicCalendarYear(year, month);
  const previousMonth = month - 1;
  return {
    key: `${calendarYear}-${pad2(previousMonth)}`,
    calendarYear,
    month: previousMonth,
    label: academicMonthLabel(year, previousMonth),
  };
}
