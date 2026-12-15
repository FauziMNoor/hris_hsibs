/**
 * Perhitungan tanggal alokasi berpola dan rekap penggunaan per cabang.
 * Semua fungsi murni; dipakai form "Isi berpola" dan rincian jabatan.
 */

const DAY_MS = 86_400_000;
/** 1 = Senin … 7 = Minggu (konversi dari Date#getUTCDay: 0 = Minggu). */
const isoWeekday = (date) => ((date.getUTCDay() + 6) % 7) + 1;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isCalendarDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * Daftar tanggal ISO (YYYY-MM-DD) dari rentang + hari sepekan yang dipilih,
 * tanpa tanggal pengecualian. Mengembalikan null bila input tidak valid:
 * rentang terbalik/kosong, lintas bulan, tanpa hari terpilih, atau
 * hasil kosong karena semua tanggal terkecualikan.
 *
 * @param {{from?: string, to?: string, weekdays?: Array<number>, excludeDates?: Array<string>}} input
 * @returns {Array<string>|null}
 */
export function expandAllocationDates({ from, to, weekdays, excludeDates = [] }) {
  if (!isCalendarDate(from) || !isCalendarDate(to)) return null;
  if (from > to || from.slice(0, 7) !== to.slice(0, 7)) return null;
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);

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
