/**
 * Bentuk hasil seragam untuk mesin hitung HRIS.
 *
 * status:
 * - `ok`         : input lengkap dan hasil dapat dipakai
 * - `incomplete` : input/parameter belum tersedia, hasil belum dapat dihitung
 * - `invalid`    : input/parameter ada tetapi tidak sah atau di luar aturan
 *
 * Aturan proyek: input kosong, rasio nol, kapasitas nol, atau pemetaan yang
 * belum ditetapkan TIDAK boleh menjadi kebutuhan/upah nol. Kembalikan status
 * bukan-ok beserta sebabnya.
 */

export const OK = 'ok';
export const INCOMPLETE = 'incomplete';
export const INVALID = 'invalid';

/**
 * @param {unknown} value hasil yang sudah dapat dipakai
 * @param {object} [extra] field tambahan yang menempel pada hasil
 */
export function ok(value, extra = {}) {
  return { status: OK, value, reasons: [], ...extra };
}

/**
 * @param {'incomplete'|'invalid'} status
 * @param {string} code kode sebab yang stabil untuk UI/audit
 * @param {string} message penjelasan untuk manusia
 * @param {object} [extra] field tambahan (mis. hasil parsial)
 */
export function fail(status, code, message, extra = {}) {
  return { status, value: null, reasons: [{ code, message }], ...extra };
}

/**
 * Hasil parsial: nilai sudah terhitung sebagian, tetapi ada input yang belum
 * tersedia (`incompleteReasons`) atau tidak sah (`invalidReasons`).
 * Pemanggil hanya boleh memakai `value` sebagai angka final bila status `ok`;
 * selain itu `value` adalah potongan hasil dan alasannya ada di `reasons`.
 *
 * @param {object} value hasil parsial
 * @param {Array<{code: string, message: string}>} [invalidReasons]
 * @param {Array<{code: string, message: string}>} [incompleteReasons]
 */
export function partial(value, invalidReasons = [], incompleteReasons = []) {
  const reasons = [...invalidReasons, ...incompleteReasons];
  if (reasons.length === 0) return ok(value);
  return {
    status: invalidReasons.length > 0 ? INVALID : INCOMPLETE,
    value,
    reasons,
  };
}

/**
 * @param {{status: string}} result
 */
export function isOk(result) {
  return result?.status === OK;
}

/**
 * Menggabungkan beberapa sebab dari hasil yang gagal.
 * @param {Array<{status: string, reasons: Array<{code: string, message: string}>}>} results
 */
export function collectReasons(results) {
  return results.flatMap((result) => result?.reasons ?? []);
}

/**
 * Pembulatan Excel ROUND: setengah menjauhi nol (2,5 -> 3; -2,5 -> -3).
 * @param {number} value
 */
export function roundHalfAwayFromZero(value) {
  if (!Number.isFinite(value)) return Number.NaN;
  return Math.sign(value) * Math.floor(Math.abs(value) + 0.5);
}

/**
 * Pembulatan Excel ROUNDUP: selalu menjauhi nol (0,1 -> 1; 1 -> 1).
 * @param {number} value
 */
export function roundUpAwayFromZero(value) {
  if (!Number.isFinite(value)) return Number.NaN;
  return Math.sign(value) * Math.ceil(Math.abs(value));
}

/**
 * Cek angka berhingga dan >= batasMinimum.
 * @param {unknown} value
 * @param {number} batasMinimum
 */
export function isFiniteAtLeast(value, batasMinimum) {
  return typeof value === 'number' && Number.isFinite(value) && value >= batasMinimum;
}
