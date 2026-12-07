/**
 * Mesin hitung proyeksi populasi bulanan (santri).
 *
 * Rumus (blueprint §6, keputusan D20):
 * saldo bulan = saldo sebelumnya + penerimaan + transfer masuk
 *               - kelulusan - keluar - transfer keluar.
 *
 * Aturan:
 * - Sumber proyeksi = snapshot aktual HIBRO + asumsi manual per bulan; angka
 *   asumsi wajib diberikan pemanggil, mesin tidak menebak tren.
 * - Transfer internal antar unit bernilai neto nol pada total lembaga; mesin
 *   tidak menebak scope pemanggil, nilai neto transfer dilaporkan apa adanya.
 * - Bulan tanpa asumsi bukan populasi nol: saldo dibawa (carry forward) dan
 *   diberi tanda; cakupan asumsi dilaporkan agar mudah diaudit.
 * - Populasi negatif ditolak sebagai `invalid`, bukan dibungkam.
 *
 * Semua fungsi murni.
 */

import { ok, partial } from './result.js';

const FLOWS = Object.freeze([
  { key: 'admissions', label: 'penerimaan' },
  { key: 'graduations', label: 'kelulusan' },
  { key: 'exits', label: 'keluar' },
  { key: 'transfersIn', label: 'transfer masuk' },
  { key: 'transfersOut', label: 'transfer keluar' },
]);

const VALID_INITIAL = (value) => Number.isInteger(value) && value >= 0;

/**
 * Proyeksi populasi bulanan.
 *
 * @param {{
 *   initial?: number,
 *   months?: Array<{
 *     month?: number,
 *     label?: string,
 *     admissions?: number,
 *     graduations?: number,
 *     exits?: number,
 *     transfersIn?: number,
 *     transfersOut?: number
 *   }>
 * }} input
 */
export function projectPopulation({ initial, months }) {
  const invalidReasons = [];
  const incompleteReasons = [];

  if (initial === undefined || initial === null) {
    incompleteReasons.push({
      code: 'POPULASI_AWAL_TIDAK_TERSEDIA',
      message: 'Saldo awal populasi (snapshot) belum tersedia.',
    });
  } else if (!VALID_INITIAL(initial)) {
    invalidReasons.push({
      code: 'POPULASI_AWAL_TIDAK_VALID',
      message: 'Saldo awal populasi harus bilangan bulat >= 0.',
    });
  }

  if (!Array.isArray(months) || months.length === 0) {
    incompleteReasons.push({
      code: 'BULAN_PROYEKSI_BELUM_ADA',
      message: 'Daftar bulan proyeksi belum tersedia.',
    });
  }

  const monthList = Array.isArray(months) ? months : [];
  let population = VALID_INITIAL(initial) ? initial : null;
  let running = true;

  const series = [];
  let monthsWithAssumption = 0;

  for (let index = 0; index < monthList.length; index += 1) {
    const month = monthList[index] ?? {};
    const label = month.label ?? `B${index + 1}`;

    const resolved = {};
    let hasAssumption = false;
    let flowsValid = true;

    for (const flow of FLOWS) {
      const raw = month[flow.key];
      if (raw === undefined || raw === null) {
        resolved[flow.key] = 0;
        continue;
      }
      hasAssumption = true;
      if (!Number.isInteger(raw) || raw < 0) {
        flowsValid = false;
        invalidReasons.push({
          code: 'ASUMSI_BULANAN_TIDAK_VALID',
          message: `Asumsi ${flow.label} bulan ${label} harus bilangan bulat >= 0.`,
        });
        resolved[flow.key] = null;
      } else {
        resolved[flow.key] = raw;
      }
    }

    if (hasAssumption) monthsWithAssumption += 1;

    const computable = running && population !== null && flowsValid;
    let netChange = null;
    let netInternalTransfer = null;
    let carryForward = !hasAssumption;
    let halted = !running;

    if (computable) {
      netChange =
        resolved.admissions +
        resolved.transfersIn -
        resolved.graduations -
        resolved.exits -
        resolved.transfersOut;
      netInternalTransfer = resolved.transfersIn - resolved.transfersOut;
      population += netChange;

      if (population < 0) {
        invalidReasons.push({
          code: 'POPULASI_NEGATIF',
          message: `Populasi ${label} menjadi negatif (${population}); asumsi masuk/keluar tidak konsisten.`,
        });
        series.push({
          month: month.month ?? index + 1,
          label,
          ...resolved,
          hasAssumption,
          netChange,
          netInternalTransfer,
          population: null,
          carryForward,
          halted: true,
        });
        running = false;
        continue;
      }
    } else if (flowsValid && population === null) {
      // Saldo awal tidak tersedia/tidak sah: bulan tetap dicatat tanpa angka.
    }

    series.push({
      month: month.month ?? index + 1,
      label,
      ...resolved,
      hasAssumption,
      netChange,
      netInternalTransfer,
      population: computable ? population : null,
      carryForward,
      halted,
    });
  }

  const lastKnown = [...series].reverse().find((item) => item.population !== null);

  const value = {
    initial: VALID_INITIAL(initial) ? initial : null,
    months: series,
    final: lastKnown ? lastKnown.population : null,
    coverage: {
      monthsWithAssumption,
      totalMonths: monthList.length,
    },
  };

  return partial(value, invalidReasons, incompleteReasons);
}

/**
 * Jumlah populasi pada bulan tertentu dari hasil proyeksi (null bila bulan itu
 * belum dapat dihitung).
 *
 * @param {{months?: Array<{month?: number, population?: number|null}>}} projection hasil projectPopulation
 * @param {number} month
 */
export function populationAtMonth(projection, month) {
  if (!Number.isInteger(month) || month < 1) {
    return {
      status: 'invalid',
      value: null,
      reasons: [{ code: 'BULAN_TIDAK_VALID', message: 'Bulan harus bilangan bulat >= 1.' }],
    };
  }

  const row = projection?.months?.find((item) => item.month === month);
  if (!row) {
    return {
      status: 'incomplete',
      value: null,
      reasons: [
        {
          code: 'BULAN_TIDAK_ADA_DI_PROYEKSI',
          message: `Bulan ${month} tidak ada dalam proyeksi.`,
        },
      ],
    };
  }

  return ok(row.population);
}
