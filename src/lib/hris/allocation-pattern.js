/**
 * Perhitungan tanggal alokasi berpola dan rekap penggunaan per cabang.
 * Semua fungsi murni; dipakai form "Isi berpola" dan rincian jabatan.
 */

const DAY_MS = 86_400_000;
/** 1 = Senin … 7 = Minggu (konversi dari Date#getUTCDay: 0 = Minggu). */
const isoWeekday = (date) => ((date.getUTCDay() + 6) % 7) + 1;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_NAMES = [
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

/** Batas aman jumlah tanggal yang diisi sekaligus dalam satu tahun ajaran. */
export const MAX_ALLOCATION_RANGE_DATES = 366;

/** Daftar dukungan per bulan, unik per cabang tujuan/lokasi/jabatan/pegawai. */
export function allocationServicesForMonth(allocations, period, destinationId) {
  const services = new Map();
  for (const allocation of allocations) {
    const { cabang_id: locationId, jabatan_id: jobId, employee_id: employeeId } = allocation;
    if (!allocation.work_date.startsWith(`${period}-`)) continue;

    for (const branchId of allocation.serviceBranchIds ?? []) {
      if (branchId === locationId || (destinationId && branchId !== destinationId)) continue;

      const key = `${branchId}:${locationId}:${jobId}:${employeeId}`;
      services.set(key, { key, branchId, locationId, jobId, employeeId, name: allocation.name });
    }
  }
  return [...services.values()];
}

function isCalendarDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Daftar tanggal ISO (YYYY-MM-DD) dari rentang + hari sepekan yang dipilih,
 * tanpa tanggal pengecualian. Rentang boleh lintas bulan (maksimal 366 hari)
 * untuk pengisian alokasi lintas bulan dalam satu tahun ajaran. Mengembalikan
 * null bila input tidak valid: rentang terbalik/kosong, terlalu panjang,
 * tanpa hari terpilih, atau hasil kosong karena semua tanggal terkecualikan.
 *
 * @param {{from?: string, to?: string, weekdays?: Array<number>, excludeDates?: Array<string>}} input
 * @returns {Array<string>|null}
 */
export function expandAllocationDateRange({ from, to, weekdays, excludeDates = [] }) {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return null;
  if (from > to) return null;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (end - start > 366 * DAY_MS) return null;

  const selected = new Set(
    (weekdays ?? []).filter((day) => Number.isInteger(day) && day >= 1 && day <= 7)
  );
  if (selected.size === 0) return null;

  const excludes = new Set(excludeDates);

  const dates = [];
  for (let time = start; time <= end; time += DAY_MS) {
    const date = new Date(time);
    const iso = date.toISOString().slice(0, 10);
    if (selected.has(isoWeekday(date)) && !excludes.has(iso)) dates.push(iso);
  }
  return dates.length ? dates : null;
}

/**
 * Daftar tanggal ISO dalam satu bulan saja (kontrak lama Isi berpola).
 * Mengembalikan null bila rentang melewati batas bulan, memakai
 * `expandAllocationDateRange` untuk memperlakukan kalender yang sama.
 *
 * @param {{from?: string, to?: string, weekdays?: Array<number>, excludeDates?: Array<string>}} input
 * @returns {Array<string>|null}
 */
export function expandAllocationDates({ from, to, weekdays, excludeDates = [] }) {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return null;
  if (from > to || from.slice(0, 7) !== to.slice(0, 7)) return null;
  return expandAllocationDateRange({ from, to, weekdays, excludeDates });
}

const monthLabelOfKey = (key) => {
  const [year, month] = String(key)
    .split('-')
    .map((part) => Number(part));
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return String(key);
  }
  return `${MONTH_NAMES[month - 1]} ${year}`;
};

/** Rekap jumlah tanggal per bulan kalender, urut kronologis. */
export function groupDatesByMonth(dates = []) {
  const counts = new Map();
  for (const value of dates ?? []) {
    const key = String(value ?? '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => ({ key, label: monthLabelOfKey(key), count }));
}

/**
 * Ringkasan hasil simpan alokasi berpola per bulan: jumlah tanggal yang dibuat
 * dan dilewati (berdasarkan `dates` yang dikirim dan `skippedDates` dari RPC).
 */
export function summarizeAllocationMonths(dates = [], skippedDates = []) {
  const skipped = new Set((skippedDates ?? []).map((value) => String(value)));
  const groups = new Map();
  for (const value of dates ?? []) {
    const iso = String(value ?? '');
    const key = iso.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const entry = groups.get(key) ?? { key, label: monthLabelOfKey(key), created: 0, skipped: 0 };
    if (skipped.has(iso)) entry.skipped += 1;
    else entry.created += 1;
    groups.set(key, entry);
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Parsing teks tanggal terpisah koma; null bila ada butir tidak valid. */
export function parseExcludedDates(text) {
  const parts = String(text ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.some((part) => !isCalendarDate(part))) return null;
  return parts;
}

/**
 * Alokasi terbaru untuk satu jabatan (dan cabang bila bukan baris lembaga).
 * Dipakai untuk prakisi form Tambah/Isi berpola dari catatan yang sudah ada.
 *
 * @param {Array<{id?: string, jabatan_id: string, cabang_id?: string|null, work_date?: string}>} assignments
 * @param {{jobId?: string|null, branchId?: string|null}} scope
 */
export function latestAllocation(assignments = [], { jobId, branchId } = {}) {
  let latest = null;
  let latestKey = '';
  for (const item of assignments ?? []) {
    if (item.jabatan_id !== jobId) continue;
    if (branchId != null && item.cabang_id !== branchId) continue;
    const current = `${item.work_date ?? ''}|${item.id ?? ''}`;
    if (current >= latestKey) {
      latestKey = current;
      latest = item;
    }
  }
  return latest;
}

/**
 * Rekap alokasi satu bulan per cabang: total jam, jumlah hari tercatat,
 * dan pegawai unik. Untuk baris "Seluruh lembaga" yang mencatat penugasan
 * lintas cabang.
 *
 * @param {Array<{cabang_id?: string|null, work_date?: string, employee_id: string, allocated_hours?: number|string}>} assignments
 */
export function allocationUsageByBranch(assignments = []) {
  const map = new Map();
  for (const item of assignments) {
    const key = item.cabang_id ?? null;
    const entry = map.get(key) ?? { hours: 0, days: new Set(), employees: new Set() };
    entry.hours += Number(item.allocated_hours ?? 0);
    entry.days.add(String(item.work_date ?? ''));
    entry.employees.add(item.employee_id);
    map.set(key, entry);
  }
  return Array.from(map, ([cabangId, entry]) => ({
    cabangId,
    hours: entry.hours,
    days: entry.days.size,
    employees: entry.employees.size,
  })).sort((a, b) => b.hours - a.hours || String(a.cabangId).localeCompare(String(b.cabangId)));
}
