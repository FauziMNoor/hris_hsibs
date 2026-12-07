/**
 * Mesin hitung gap kebutuhan tenaga vs kapasitas eksisting per bulan.
 *
 * Keputusan yang dipakai:
 * - D21: gap dihitung dari penugasan HIBRO + alokasi manual HRIS; pegawai
 *   multi-unit dihitung SEKALI dengan pembagian proporsional (alokasi FTE per
 *   pool; headcount unik dilaporkan terpisah dari jumlah alokasi).
 * - D18: pooling per FT/PT + unit/cabang + kompetensi; pengurangan
 *   `max(0, kebutuhan - tersedia)` hanya sah dalam pool yang sama.
 * - D19: bulan pertama gap yang belum tertutup = saat tambahan tenaga
 *   diperlukan; tanggal mulai rekrut = bulan kebutuhan - lead time.
 *
 * Aturan:
 * - Keanggotaan unit bukan bukti ketersediaan: FTE alokasi wajib eksplisit;
 *   FTE tidak tersedia -> `incomplete`, bukan kapasitas nol.
 * - Kapasitas orang yang sama tidak boleh dihitung penuh berulang: total FTE
 *   per orang tidak boleh melebihi 1.
 * - Kebutuhan yang belum dihitung untuk sebuah pool -> `incomplete`
 *   (KEBUTUHAN_BELUM_TERHITUNG), bukan gap nol.
 *
 * Semua fungsi murni.
 */

import { ok, partial } from './result.js';
import { normalizeWorkType, capacityForWorkType } from './manpower.js';

/** Kode sebab yang berarti "data belum tersedia" (bukan input salah). */
const INCOMPLETE_CODES = new Set([
  'ALOKASI_TIDAK_TERSEDIA',
  'FTE_TIDAK_TERSEDIA',
  'PARAMETER_KAPASITAS_BELUM_DITETAPKAN',
  'BULAN_PROYEKSI_BELUM_ADA',
  'HARI_EFEKTIF_BELUM_DIISI',
  'POOL_KONFIGURASI_BELUM_ADA',
  'KEBUTUHAN_BELUM_TERHITUNG',
]);

/**
 * Router sebab: dedup (kode+pesan) dan pisahkan invalid vs incomplete.
 * @param {{code: string, message: string}} reason
 * @param {Array<{code: string, message: string}>} invalidReasons
 * @param {Array<{code: string, message: string}>} incompleteReasons
 */
function routeReason(reason, invalidReasons, incompleteReasons) {
  const exists = (list) =>
    list.some((item) => item.code === reason.code && item.message === reason.message);
  const target = INCOMPLETE_CODES.has(reason.code) ? incompleteReasons : invalidReasons;
  if (!exists(target)) target.push(reason);
}

/**
 * Kapasitas jam tersedia per pool pada satu periode.
 *
 * @param {{
 *   staff?: Array<{
 *     id: string,
 *     allocations?: Array<{poolKey: string, workType: string, fte?: number, leaveHours?: number}>
 *   }>,
 *   policy: object,
 *   days: number
 * }} input
 */
export function staffAvailability({ staff, policy, days }) {
  const invalidReasons = [];
  const incompleteReasons = [];

  if (!Array.isArray(staff)) {
    invalidReasons.push({
      code: 'DATA_STAFF_TIDAK_VALID',
      message: 'Daftar pegawai harus berupa array.',
    });
  }

  const byPool = new Map();
  const seenIds = new Set();
  let headcountUnik = 0;

  for (const person of Array.isArray(staff) ? staff : []) {
    const id = person?.id;
    if (typeof id !== 'string' || id.trim() === '') {
      invalidReasons.push({
        code: 'ID_PEGAWAI_TIDAK_VALID',
        message: 'Setiap pegawai wajib punya id.',
      });
      continue;
    }
    if (seenIds.has(id)) {
      invalidReasons.push({
        code: 'ID_PEGAWAI_DUPLIKAT',
        message: `Pegawai "${id}" terdaftar lebih dari sekali; kapasitas tidak boleh dihitung ganda.`,
      });
      continue;
    }
    seenIds.add(id);
    headcountUnik += 1;

    const allocations = person?.allocations;
    if (!Array.isArray(allocations) || allocations.length === 0) {
      incompleteReasons.push({
        code: 'ALOKASI_TIDAK_TERSEDIA',
        message: `Pegawai "${id}" belum punya alokasi FTE; keanggotaan unit bukan bukti ketersediaan.`,
      });
      continue;
    }

    let totalFte = 0;
    for (const allocation of allocations) {
      const poolKey = allocation?.poolKey;
      if (typeof poolKey !== 'string' || poolKey.trim() === '') {
        invalidReasons.push({
          code: 'POOL_ALOKASI_TIDAK_VALID',
          message: `Alokasi pegawai "${id}" wajib punya poolKey.`,
        });
        continue;
      }

      const workType = normalizeWorkType(allocation.workType);
      if (!workType) {
        invalidReasons.push({
          code: 'TIPE_KERJA_TIDAK_DIKENAL',
          message: `Tipe kerja alokasi pegawai "${id}" di pool "${poolKey}" tidak dikenal (FT/PT).`,
        });
        continue;
      }

      const { fte } = allocation;
      if (typeof fte !== 'number' || !Number.isFinite(fte)) {
        incompleteReasons.push({
          code: 'FTE_TIDAK_TERSEDIA',
          message: `FTE alokasi pegawai "${id}" di pool "${poolKey}" belum tersedia.`,
        });
        continue;
      }
      if (fte < 0 || fte > 1) {
        invalidReasons.push({
          code: 'FTE_TIDAK_VALID',
          message: `FTE alokasi pegawai "${id}" di pool "${poolKey}" harus 0..1.`,
        });
        continue;
      }

      const leaveHours = allocation.leaveHours ?? 0;
      if (!Number.isFinite(leaveHours) || leaveHours < 0) {
        invalidReasons.push({
          code: 'CUTI_TIDAK_VALID',
          message: `Jam cuti/tidak tersedia pegawai "${id}" harus angka >= 0.`,
        });
        continue;
      }

      totalFte += fte;

      const capacity = capacityForWorkType(workType, policy, days);
      if (capacity.status !== 'ok') {
        routeReason(
          {
            ...capacity.reasons[0],
            message: `${capacity.reasons[0].message} (pegawai ${id}, pool ${poolKey})`,
          },
          invalidReasons,
          incompleteReasons
        );
        continue;
      }

      const hours = Math.max(0, fte * capacity.value - leaveHours);
      const current = byPool.get(poolKey) ?? { hours: 0, allocatedFte: 0 };
      byPool.set(poolKey, {
        hours: current.hours + hours,
        allocatedFte: current.allocatedFte + fte,
      });
    }

    if (totalFte > 1 + 1e-9) {
      invalidReasons.push({
        code: 'ALOKASI_MELEBIHI_SATU_FTE',
        message: `Total alokasi pegawai "${id}" (${totalFte.toFixed(4)} FTE) melebihi 1; kapasitas orang yang sama tidak boleh dihitung penuh berulang.`,
      });
    }
  }

  const pools = Object.fromEntries(
    [...byPool.entries()].map(([key, entry]) => [
      key,
      { hours: entry.hours, allocatedFte: entry.allocatedFte },
    ])
  );

  return partial({ byPool: pools, headcountUnik }, invalidReasons, incompleteReasons);
}

/**
 * Proyeksi gap per bulan per pool.
 *
 * `needHours` per pool wajib eksplisit (hasil projectMonthly/projectTeacherHours
 * atau rasio); nilai kosong menjadi `incomplete`, bukan gap nol. `pools`
 * menentukan tipe kerja tiap pool (pembagi gap FTE); pegawai dengan tipe kerja
 * yang tidak cocok dengan pool-nya ditolak.
 *
 * @param {{
 *   months?: Array<{month?: number, label?: string, days?: number, needHours?: Record<string, number>}>,
 *   staff?: Array<object>,
 *   policy: object,
 *   pools?: Array<{key: string, workType: 'FT'|'PT'}>
 * }} input
 */
export function gapProjection({ months, staff, policy, pools }) {
  const invalidReasons = [];
  const incompleteReasons = [];

  if (!Array.isArray(pools) || pools.length === 0) {
    incompleteReasons.push({
      code: 'POOL_KONFIGURASI_BELUM_ADA',
      message: 'Konfigurasi pool (kelompok kompetensi + FT/PT) belum tersedia.',
    });
  }

  const poolList = Array.isArray(pools) ? pools : [];
  const poolKeys = new Set();
  for (const pool of poolList) {
    if (
      typeof pool?.key !== 'string' ||
      pool.key.trim() === '' ||
      !normalizeWorkType(pool.workType)
    ) {
      invalidReasons.push({
        code: 'POOL_KONFIGURASI_TIDAK_VALID',
        message: 'Setiap pool wajib punya key dan workType (FT/PT).',
      });
      continue;
    }
    poolKeys.add(pool.key);
  }

  if (!Array.isArray(months) || months.length === 0) {
    incompleteReasons.push({
      code: 'BULAN_PROYEKSI_BELUM_ADA',
      message: 'Daftar bulan proyeksi belum tersedia.',
    });
  }

  const monthList = Array.isArray(months) ? months : [];
  const monthRows = [];
  let firstShortfall = null;
  let headcountUnik = 0;

  for (let index = 0; index < monthList.length; index += 1) {
    const month = monthList[index] ?? {};
    const label = month.label ?? `B${index + 1}`;

    const days = month.days;
    if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0) {
      incompleteReasons.push({
        code: 'HARI_EFEKTIF_BELUM_DIISI',
        message: `Hari efektif bulan ${label} belum diisi.`,
      });
    }

    const availability = staffAvailability({ staff, policy, days });
    availability.reasons.forEach((reason) =>
      routeReason(reason, invalidReasons, incompleteReasons)
    );
    headcountUnik = availability.value.headcountUnik;

    const needHours = month.needHours;
    if (needHours !== undefined && needHours !== null && typeof needHours !== 'object') {
      invalidReasons.push({
        code: 'KEBUTUHAN_TIDAK_VALID',
        message: `Kebutuhan bulan ${label} harus berupa peta pool -> jam.`,
      });
    }

    const poolResults = {};
    let totalGapHours = 0;
    let totalAdditionalHeadcount = 0;
    let monthComputable = true;

    for (const pool of poolList) {
      if (!poolKeys.has(pool.key)) continue;

      const poolCapacity = capacityForWorkType(pool.workType, policy, days);
      if (poolCapacity.status !== 'ok') {
        routeReason(
          {
            ...poolCapacity.reasons[0],
            message: `${poolCapacity.reasons[0].message} (pool ${pool.key}, bulan ${label})`,
          },
          invalidReasons,
          incompleteReasons
        );
        poolResults[pool.key] = null;
        monthComputable = false;
        continue;
      }

      const availableHours = availability.value.byPool[pool.key]?.hours ?? 0;

      // Tipe kerja alokasi harus cocok dengan pool (kompetensi/FT/PT sejenis).
      const mismatchedAllocation = (Array.isArray(staff) ? staff : []).some((person) =>
        (person?.allocations ?? []).some(
          (allocation) =>
            allocation?.poolKey === pool.key &&
            normalizeWorkType(allocation.workType) !== pool.workType
        )
      );
      if (mismatchedAllocation) {
        invalidReasons.push({
          code: 'POOL_TIPE_KERJA_TIDAK_COCOK',
          message: `Ada alokasi di pool "${pool.key}" dengan tipe kerja berbeda dari konfigurasi pool (bulan ${label}).`,
        });
        poolResults[pool.key] = null;
        monthComputable = false;
        continue;
      }

      const need =
        needHours && typeof needHours === 'object' && needHours[pool.key] !== undefined
          ? needHours[pool.key]
          : undefined;
      if (typeof need !== 'number' || !Number.isFinite(need) || need < 0) {
        if (need !== undefined) {
          invalidReasons.push({
            code: 'KEBUTUHAN_TIDAK_VALID',
            message: `Kebutuhan jam pool "${pool.key}" bulan ${label} harus angka >= 0.`,
          });
        } else {
          incompleteReasons.push({
            code: 'KEBUTUHAN_BELUM_TERHITUNG',
            message: `Kebutuhan jam pool "${pool.key}" bulan ${label} belum dihitung.`,
          });
        }
        poolResults[pool.key] = null;
        monthComputable = false;
        continue;
      }

      const gapHours = Math.max(0, need - availableHours);
      const surplusHours = Math.max(0, availableHours - need);
      const gapFteExact = gapHours / poolCapacity.value;
      const additionalHeadcount = gapHours > 0 ? Math.ceil(gapFteExact) : 0;

      poolResults[pool.key] = {
        needHours: need,
        availableHours,
        poolCapacityHours: poolCapacity.value,
        gapHours,
        surplusHours,
        gapFteExact,
        additionalHeadcount,
      };

      totalGapHours += gapHours;
      totalAdditionalHeadcount += additionalHeadcount;

      if (gapHours > 0 && !firstShortfall) {
        firstShortfall = {
          monthIndex: index + 1,
          month: month.month ?? index + 1,
          label,
          poolKey: pool.key,
          gapHours,
          additionalHeadcount,
        };
      }
    }

    monthRows.push({
      month: month.month ?? index + 1,
      label,
      days: Number.isFinite(days) ? days : null,
      pools: poolResults,
      totalGapHours: monthComputable ? totalGapHours : null,
      totalAdditionalHeadcount: monthComputable ? totalAdditionalHeadcount : null,
    });
  }

  const value = {
    months: monthRows,
    headcountUnik,
    firstShortfall,
  };

  return partial(value, invalidReasons, incompleteReasons);
}

/**
 * Waktu mulai rekrut = bulan kebutuhan - lead time (D19).
 * Lead time belum ditetapkan -> `incomplete`, bukan nol (rekrut instan).
 *
 * @param {{shortfallMonthIndex?: number, leadTimeMonths?: number, monthLabels?: string[]}} input
 */
export function recruitmentStart({ shortfallMonthIndex, leadTimeMonths, monthLabels }) {
  if (!Number.isInteger(shortfallMonthIndex) || shortfallMonthIndex < 1) {
    return {
      status: 'invalid',
      value: null,
      reasons: [
        {
          code: 'BULAN_KEBUTUHAN_TIDAK_VALID',
          message: 'Indeks bulan kebutuhan (kekurangan pertama) harus bilangan bulat >= 1.',
        },
      ],
    };
  }

  if (
    typeof leadTimeMonths !== 'number' ||
    !Number.isFinite(leadTimeMonths) ||
    leadTimeMonths < 0
  ) {
    return {
      status: 'incomplete',
      value: null,
      reasons: [
        {
          code: 'LEAD_TIME_BELUM_DITETAPKAN',
          message:
            'Lead time rekrut (bulan) belum ditetapkan; tanggal mulai rekrut tidak dapat dihitung.',
        },
      ],
    };
  }

  const startMonthIndex = shortfallMonthIndex - leadTimeMonths;

  return ok({
    shortfallMonthIndex,
    leadTimeMonths,
    startMonthIndex,
    immediate: startMonthIndex <= 1,
    startLabel:
      startMonthIndex >= 1 && Array.isArray(monthLabels)
        ? (monthLabels[startMonthIndex - 1] ?? null)
        : null,
  });
}
