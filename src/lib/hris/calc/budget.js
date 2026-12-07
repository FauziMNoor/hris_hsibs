/**
 * Mesin hitung anggaran upah bulanan.
 *
 * Keputusan yang dipakai:
 * - D22: komponen anggaran = pokok + tunjangan tetap + THR + iuran pemberi
 *   kerja (BPJS) + biaya rekrut. Komponen yang belum ditetapkan ditandai
 *   "belum lengkap" pada hasil, BUKAN dianggap nol.
 * - D23: tarif lowongan = midpoint grade, berlabel asumsi; bukan gaji resmi
 *   calon pegawai.
 * - D24: prorata masuk/keluar pertengahan bulan memakai hari kalender.
 * - D21: biaya satu orang dihitung sekali; pegawai multi-unit dibayar sekali
 *   dengan pembagian proporsional antar unit.
 * - Biaya eksisting mengikuti keputusan resmi yang efektif pada bulan itu;
 *   pegawai tanpa keputusan resmi dikeluarkan dari total dan dilaporkan,
 *   bukan dihitung nol.
 *
 * Pembulatan memakai ROUND Excel (setengah menjauhi nol) per komponen per
 * pegawai per bulan. Semua fungsi murni; parameter wajib diberikan pemanggil.
 */

import { ok, partial, roundHalfAwayFromZero } from './result.js';

const VALID_BPJS_BASIS = ['pokok', 'pokok+tunjangan'];

function monthDaysError(days) {
  if (days === undefined || days === null) {
    return {
      code: 'HARI_BULAN_TIDAK_TERSEDIA',
      severity: 'incomplete',
      message: 'Jumlah hari kalender bulan tersebut belum tersedia.',
    };
  }
  if (!Number.isInteger(days) || days < 1) {
    return {
      code: 'HARI_BULAN_TIDAK_VALID',
      severity: 'invalid',
      message: 'Jumlah hari kalender harus bilangan bulat >= 1.',
    };
  }
  return null;
}

/**
 * Faktor prorata hari kalender (D24): hari tercatat bekerja / hari bulan.
 * Tanpa tanggal masuk/keluar -> 1 (bulan penuh).
 *
 * @param {{monthDays?: number, daysEmployed?: number}} input
 */
export function prorataFactor({ monthDays, daysEmployed }) {
  const error = monthDaysError(monthDays);
  if (error) {
    return { status: error.severity, value: null, reasons: [error] };
  }

  if (daysEmployed === undefined || daysEmployed === null) {
    return ok({ factor: 1, daysEmployed: monthDays, fullMonth: true });
  }
  if (!Number.isFinite(daysEmployed) || daysEmployed < 0 || daysEmployed > monthDays) {
    return {
      status: 'invalid',
      value: null,
      reasons: [
        {
          code: 'HARI_KERJA_PRORATA_TIDAK_VALID',
          message: `Hari tercatat bekerja harus 0..${monthDays}.`,
        },
      ],
    };
  }

  return ok({ factor: daysEmployed / monthDays, daysEmployed, fullMonth: false });
}

/**
 * Hari tercatat bekerja dari tanggal masuk/keluar (basis hari kalender).
 * @param {object} person
 * @param {number} monthDays
 */
function daysEmployedFromBounds(person, monthDays) {
  const startDay = person?.startDay;
  const endDay = person?.endDay;

  const validDay = (value) =>
    value === undefined ||
    value === null ||
    (Number.isInteger(value) && value >= 1 && value <= monthDays);

  if (!validDay(startDay) || !validDay(endDay)) {
    return {
      error: {
        code: 'TANGGAL_PRORATA_TIDAK_VALID',
        severity: 'invalid',
        message: `Tanggal masuk/keluar prorata harus bilangan bulat 1..${monthDays} (hari kalender).`,
      },
    };
  }
  if (
    startDay !== undefined &&
    startDay !== null &&
    endDay !== undefined &&
    endDay !== null &&
    startDay > endDay
  ) {
    return {
      error: {
        code: 'TANGGAL_PRORATA_TERBALIK',
        severity: 'invalid',
        message: 'Tanggal keluar sebelum tanggal masuk pada bulan yang sama.',
      },
    };
  }

  const start = startDay ?? 1;
  const end = endDay ?? monthDays;
  return { daysEmployed: end - start + 1 };
}

/**
 * Biaya satu pegawai pada satu bulan (komponen terpisah + prorata + pembagian
 * unit). Pegawai tanpa nominal resmi menghasilkan `priced: false` + alasan.
 *
 * @param {{
 *   person: {
 *     id: string,
 *     officialMonthly?: number|null,
 *     source?: string,
 *     tunjanganBulanan?: number,
 *     startDay?: number,
 *     endDay?: number,
 *     allocations?: Array<{unitKey: string, share?: number}>
 *   },
 *   month: number,
 *   monthDays?: number,
 *   componentsPolicy?: {
 *     thr?: {month?: number, rate?: number},
 *     bpjs?: {employerRate?: number, basis?: string},
 *     recruitmentCostPerHire?: number
 *   }
 * }} input
 */
export function monthCostForPerson({ person, month, monthDays, componentsPolicy }) {
  const invalidReasons = [];
  const incompleteReasons = [];

  const id = person?.id;
  if (typeof id !== 'string' || id.trim() === '') {
    invalidReasons.push({ code: 'ID_PEGAWAI_TIDAK_VALID', message: 'Pegawai wajib punya id.' });
    return partial({ id: null, priced: false }, invalidReasons, incompleteReasons);
  }

  const dayError = monthDaysError(monthDays);
  if (dayError) {
    (dayError.severity === 'invalid' ? invalidReasons : incompleteReasons).push(dayError);
    return partial({ id, priced: false }, invalidReasons, incompleteReasons);
  }

  const bounds = daysEmployedFromBounds(person, monthDays);
  if (bounds.error) {
    invalidReasons.push(bounds.error);
    return partial({ id, priced: false }, invalidReasons, incompleteReasons);
  }

  const prorata = prorataFactor({ monthDays, daysEmployed: bounds.daysEmployed });
  const factor = prorata.value ? prorata.value.factor : null;

  const componentsIncomplete = [];

  // --- Gaji pokok: wajib dari keputusan resmi yang efektif -----------------
  let pokok = 0;
  const officialMonthly = person?.officialMonthly;
  if (officialMonthly === undefined || officialMonthly === null) {
    incompleteReasons.push({
      code: 'KEBIJAKAN_UPAH_BELUM_EFEKTIF',
      message: `Pegawai "${id}" belum punya nominal upah resmi yang efektif pada bulan ini.`,
    });
    return partial(
      { id, priced: false, source: person.source ?? null },
      invalidReasons,
      incompleteReasons
    );
  }
  if (
    typeof officialMonthly !== 'number' ||
    !Number.isFinite(officialMonthly) ||
    officialMonthly < 0
  ) {
    invalidReasons.push({
      code: 'NOMINAL_UPAH_TIDAK_VALID',
      message: `Nominal upah resmi pegawai "${id}" harus angka >= 0.`,
    });
    return partial(
      { id, priced: false, source: person.source ?? null },
      invalidReasons,
      incompleteReasons
    );
  }
  if (factor !== null) {
    pokok = roundHalfAwayFromZero(officialMonthly * factor);
  }

  // --- Tunjangan tetap ------------------------------------------------------
  let tunjangan = 0;
  if (person && 'tunjanganBulanan' in person) {
    const raw = person.tunjanganBulanan;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      invalidReasons.push({
        code: 'TUNJANGAN_TIDAK_VALID',
        message: `Tunjangan bulanan pegawai "${id}" harus angka >= 0.`,
      });
    } else if (factor !== null) {
      tunjangan = roundHalfAwayFromZero(raw * factor);
    }
  } else {
    componentsIncomplete.push('tunjangan');
  }

  // --- THR ------------------------------------------------------------------
  let thr = 0;
  const thrPolicy = componentsPolicy?.thr;
  if (!thrPolicy || thrPolicy.month === undefined || thrPolicy.month === null) {
    componentsIncomplete.push('thr');
  } else if (month === thrPolicy.month) {
    const rate = thrPolicy.rate;
    if (rate === undefined || rate === null) {
      componentsIncomplete.push('thr-tarif');
    } else if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0) {
      invalidReasons.push({
        code: 'THR_TARIF_TIDAK_VALID',
        message: 'Tarif THR harus angka >= 0.',
      });
    } else if (factor !== null) {
      thr = roundHalfAwayFromZero(officialMonthly * rate * factor);
    }
  }

  // --- Iuran pemberi kerja (BPJS) -------------------------------------------
  let bpjs = 0;
  const bpjsPolicy = componentsPolicy?.bpjs;
  if (!bpjsPolicy || bpjsPolicy.employerRate === undefined || bpjsPolicy.employerRate === null) {
    componentsIncomplete.push('bpjs');
  } else {
    const rate = bpjsPolicy.employerRate;
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0 || rate > 1) {
      invalidReasons.push({
        code: 'TARIF_BPJS_TIDAK_VALID',
        message: 'Tarif iuran pemberi kerja harus angka 0..1.',
      });
    } else {
      const basis = bpjsPolicy.basis;
      if (basis === undefined || basis === null) {
        componentsIncomplete.push('bpjs-basis');
      } else if (!VALID_BPJS_BASIS.includes(basis)) {
        invalidReasons.push({
          code: 'BASIS_BPJS_TIDAK_VALID',
          message: `Basis iuran harus salah satu dari ${VALID_BPJS_BASIS.join(' / ')}.`,
        });
      } else if (basis === 'pokok+tunjangan' && !(person && 'tunjanganBulanan' in person)) {
        componentsIncomplete.push('bpjs-basis-tunjangan');
      } else if (factor !== null) {
        const base = basis === 'pokok+tunjangan' ? pokok + tunjangan : pokok;
        bpjs = roundHalfAwayFromZero(rate * base);
      }
    }
  }

  const total = pokok + tunjangan + thr + bpjs;

  // --- Pembagian proporsional antar unit (orang dibayar sekali) -------------
  let perUnit = null;
  let roundingResidue = 0;
  const allocations = person?.allocations;
  if (allocations !== undefined && allocations !== null) {
    if (!Array.isArray(allocations) || allocations.length === 0) {
      invalidReasons.push({
        code: 'PEMBAGIAN_UNIT_TIDAK_VALID',
        message: `Alokasi unit pegawai "${id}" harus berupa array berisi.`,
      });
    } else {
      const shares = {};
      let totalShare = 0;
      for (const allocation of allocations) {
        const unitKey = allocation?.unitKey;
        const share = allocation?.share;
        if (typeof unitKey !== 'string' || unitKey.trim() === '') {
          invalidReasons.push({
            code: 'PEMBAGIAN_UNIT_TIDAK_VALID',
            message: `Alokasi unit pegawai "${id}" wajib punya unitKey.`,
          });
          shares.__invalid__ = true;
          continue;
        }
        if (typeof share !== 'number' || !Number.isFinite(share) || share < 0) {
          invalidReasons.push({
            code: 'PEMBAGIAN_UNIT_TIDAK_VALID',
            message: `Porsi unit "${unitKey}" pegawai "${id}" harus angka >= 0.`,
          });
          shares.__invalid__ = true;
          continue;
        }
        shares[unitKey] = (shares[unitKey] ?? 0) + share;
        totalShare += share;
      }
      if (Math.abs(totalShare - 1) > 1e-9) {
        invalidReasons.push({
          code: 'PEMBAGIAN_UNIT_TIDAK_VALID',
          message: `Total porsi unit pegawai "${id}" harus 1 (sekarang ${totalShare}); biaya dibayar sekali dan dibagi proporsional.`,
        });
      } else if (!shares.__invalid__ && factor !== null) {
        perUnit = {};
        let allocated = 0;
        for (const [unitKey, share] of Object.entries(shares)) {
          const amount = roundHalfAwayFromZero(total * share);
          perUnit[unitKey] = amount;
          allocated += amount;
        }
        roundingResidue = total - allocated;
      }
    }
  }

  const value = {
    id,
    priced: true,
    source: person.source ?? null,
    factor,
    daysEmployed: bounds.daysEmployed,
    pokok,
    tunjangan,
    thr,
    bpjs,
    total,
    componentsIncomplete,
    perUnit,
    roundingResidue,
  };

  return partial(value, invalidReasons, incompleteReasons);
}

/**
 * Biaya lowongan: headcount x midpoint grade, prorata bila mulai
 * pertengahan bulan. Berlabel asumsi midpoint (D23), bukan gaji resmi calon.
 *
 * @param {{
 *   vacancies?: Array<{poolKey?: string, grade?: string, headcount?: number}>,
 *   salaryStructure?: Array<{grade: string, minimum: number, maximum: number, midpoint: number}>,
 *   monthDays?: number,
 *   startDay?: number
 * }} input
 */
export function vacancyCost({ vacancies, salaryStructure, monthDays, startDay }) {
  const invalidReasons = [];
  const incompleteReasons = [];

  const vacancyList = vacancies ?? [];
  if (!Array.isArray(vacancyList)) {
    invalidReasons.push({
      code: 'LOWONGAN_TIDAK_VALID',
      message: 'Daftar lowongan harus berupa array.',
    });
  }

  if (!Array.isArray(salaryStructure) || salaryStructure.length === 0) {
    incompleteReasons.push({
      code: 'STRUKTUR_UPAH_BELUM_TERSEDIA',
      message: 'Struktur upah (grade/midpoint) belum tersedia untuk asumsi tarif lowongan.',
    });
    return partial(
      { assumption: 'midpoint', items: [], total: null },
      invalidReasons,
      incompleteReasons
    );
  }

  const dayError = monthDaysError(monthDays);
  if (dayError) {
    (dayError.severity === 'invalid' ? invalidReasons : incompleteReasons).push(dayError);
  }

  let factor = 1;
  if (!dayError && startDay !== undefined && startDay !== null) {
    if (!Number.isInteger(startDay) || startDay < 1 || startDay > monthDays) {
      invalidReasons.push({
        code: 'TANGGAL_MULAI_LOWONGAN_TIDAK_VALID',
        message: `Tanggal mulai lowongan harus bilangan bulat 1..${monthDays}.`,
      });
    } else {
      const prorata = prorataFactor({ monthDays, daysEmployed: monthDays - startDay + 1 });
      factor = prorata.value.factor;
    }
  }

  const structure = Array.isArray(salaryStructure) ? salaryStructure : [];
  const items = [];
  let total = 0;

  for (const vacancy of Array.isArray(vacancyList) ? vacancyList : []) {
    const poolKey = vacancy?.poolKey;
    const grade = vacancy?.grade;
    const headcount = vacancy?.headcount;

    if (typeof poolKey !== 'string' || poolKey.trim() === '') {
      invalidReasons.push({
        code: 'LOWONGAN_TIDAK_VALID',
        message: 'Setiap lowongan wajib punya poolKey.',
      });
      continue;
    }
    if (typeof headcount !== 'number' || !Number.isFinite(headcount) || headcount < 0) {
      invalidReasons.push({
        code: 'JUMLAH_LOWONGAN_TIDAK_VALID',
        message: `Jumlah lowongan pool "${poolKey}" harus angka >= 0.`,
      });
      continue;
    }
    if (headcount === 0) continue;

    const row = structure.find((item) => item?.grade === grade);
    if (!row || !Number.isFinite(row.midpoint)) {
      invalidReasons.push({
        code: 'GRADE_TIDAK_DITEMUKAN',
        message: `Grade "${grade}" tidak ada di struktur upah (lowongan pool "${poolKey}").`,
      });
      continue;
    }

    const cost = roundHalfAwayFromZero(row.midpoint * factor * headcount);
    items.push({
      poolKey,
      grade,
      headcount,
      midpoint: row.midpoint,
      factor,
      monthlyPerPerson: roundHalfAwayFromZero(row.midpoint * factor),
      cost,
    });
    total += cost;
  }

  const value = { assumption: 'midpoint', items, total };

  return partial(value, invalidReasons, incompleteReasons);
}

/**
 * Biaya rekrut pada satu bulan: jumlah rekrut x biaya per rekrut.
 * Tarif belum ditetapkan -> `incomplete` (kecuali tidak ada rekrut).
 *
 * @param {{hires?: number, costPerHire?: number|null}} input
 */
export function recruitmentCost({ hires, costPerHire }) {
  const hireCount = hires ?? 0;
  if (typeof hireCount !== 'number' || !Number.isFinite(hireCount) || hireCount < 0) {
    return {
      status: 'invalid',
      value: null,
      reasons: [{ code: 'JUMLAH_REKRUT_TIDAK_VALID', message: 'Jumlah rekrut harus angka >= 0.' }],
    };
  }

  if (costPerHire === undefined || costPerHire === null) {
    if (hireCount === 0) return ok({ hires: 0, costPerHire: null, cost: 0 });
    return {
      status: 'incomplete',
      value: { hires: hireCount, costPerHire: null, cost: null },
      reasons: [
        {
          code: 'BIAYA_REKRUT_BELUM_DITETAPKAN',
          message: 'Biaya rekrut per orang belum ditetapkan; komponen ini belum lengkap.',
        },
      ],
    };
  }

  if (typeof costPerHire !== 'number' || !Number.isFinite(costPerHire) || costPerHire < 0) {
    return {
      status: 'invalid',
      value: null,
      reasons: [
        { code: 'BIAYA_REKRUT_TIDAK_VALID', message: 'Biaya rekrut per orang harus angka >= 0.' },
      ],
    };
  }

  return ok({
    hires: hireCount,
    costPerHire,
    cost: roundHalfAwayFromZero(hireCount * costPerHire),
  });
}

/**
 * Proyeksi anggaran upah per bulan: biaya eksisting (keputusan resmi) +
 * lowongan (asumsi midpoint) + biaya rekrut.
 *
 * `value.total` hanya boleh dipakai sebagai angka final bila status `ok`;
 * selain itu total bersifat parsial dan kelengkapan komponen ada di
 * `componentsIncomplete` / `unpricedPersonIds`.
 *
 * @param {{
 *   months?: Array<{month?: number, label?: string, days?: number, vacancies?: Array<object>, newHires?: number}>,
 *   staff?: Array<object>,
 *   componentsPolicy?: {
 *     thr?: {month?: number, rate?: number},
 *     bpjs?: {employerRate?: number, basis?: string},
 *     recruitmentCostPerHire?: number|null
 *   },
 *   salaryStructure?: Array<object>
 * }} input
 */
export function budgetProjection({ months, staff, componentsPolicy, salaryStructure }) {
  const invalidReasons = [];
  const incompleteReasons = [];
  const reasonKeys = new Set();

  const pushReason = (reason, severity) => {
    const key = `${reason.code}|${reason.message}`;
    if (reasonKeys.has(key)) return;
    reasonKeys.add(key);
    (severity === 'invalid' ? invalidReasons : incompleteReasons).push(reason);
  };

  if (!Array.isArray(months) || months.length === 0) {
    incompleteReasons.push({
      code: 'BULAN_ANGGARAN_BELUM_ADA',
      message: 'Daftar bulan anggaran belum tersedia.',
    });
  }
  if (!Array.isArray(staff)) {
    invalidReasons.push({
      code: 'DATA_STAFF_TIDAK_VALID',
      message: 'Daftar pegawai harus berupa array.',
    });
  }

  const staffList = Array.isArray(staff) ? staff : [];
  const monthList = Array.isArray(months) ? months : [];

  const seenIds = new Set();
  staffList.forEach((person) => {
    const id = person?.id;
    if (typeof id === 'string' && id.trim() !== '') {
      if (seenIds.has(id)) {
        pushReason(
          {
            code: 'ID_PEGAWAI_DUPLIKAT',
            message: `Pegawai "${id}" terdaftar lebih dari sekali; orang yang sama tidak boleh dibayar dua kali.`,
          },
          'invalid'
        );
      }
      seenIds.add(id);
    }
  });

  const unpricedPersonIds = [];
  const componentsIncomplete = new Set();
  const monthRows = [];

  for (let index = 0; index < monthList.length; index += 1) {
    const month = monthList[index] ?? {};
    const label = month.label ?? `B${index + 1}`;
    const monthNumber = month.month ?? index + 1;
    const days = month.days;

    const existing = { pokok: 0, tunjangan: 0, thr: 0, bpjs: 0, total: 0 };
    const perUnitTotals = {};
    let roundingResidue = 0;
    let monthComputable = true;
    const unpricedThisMonth = [];

    for (const person of staffList) {
      const cost = monthCostForPerson({
        person,
        month: monthNumber,
        monthDays: days,
        componentsPolicy,
      });

      if (cost.status === 'invalid') {
        cost.reasons.forEach((reason) => pushReason(reason, 'invalid'));
        monthComputable = false;
        continue;
      }

      const value = cost.value;
      if (!value || value.priced === false) {
        const unpriced =
          cost.status === 'incomplete' &&
          cost.reasons.some((reason) => reason.code === 'KEBIJAKAN_UPAH_BELUM_EFEKTIF');
        if (unpriced && value?.id) {
          unpricedThisMonth.push(value.id);
        } else {
          cost.reasons.forEach((reason) => pushReason(reason, 'incomplete'));
        }
        monthComputable = false;
        continue;
      }

      existing.pokok += value.pokok;
      existing.tunjangan += value.tunjangan;
      existing.thr += value.thr;
      existing.bpjs += value.bpjs;
      existing.total += value.total;
      value.componentsIncomplete.forEach((component) => componentsIncomplete.add(component));
      if (value.perUnit) {
        for (const [unitKey, amount] of Object.entries(value.perUnit)) {
          perUnitTotals[unitKey] = (perUnitTotals[unitKey] ?? 0) + amount;
        }
      }
      roundingResidue += value.roundingResidue;
    }

    if (unpricedThisMonth.length > 0) {
      unpricedPersonIds.push(...unpricedThisMonth);
      pushReason(
        {
          code: 'KEBIJAKAN_UPAH_BELUM_EFEKTIF',
          message: `${unpricedThisMonth.length} pegawai belum punya upah resmi efektif pada bulan ${label}: ${unpricedThisMonth.join(', ')}.`,
        },
        'incomplete'
      );
    }

    const vacancy = vacancyCost({ vacancies: month.vacancies, salaryStructure, monthDays: days });
    vacancy.reasons.forEach((reason) =>
      pushReason(reason, vacancy.status === 'invalid' ? 'invalid' : 'incomplete')
    );

    const recruitment = recruitmentCost({
      hires: month.newHires ?? 0,
      costPerHire: componentsPolicy?.recruitmentCostPerHire ?? null,
    });
    recruitment.reasons.forEach((reason) =>
      pushReason(reason, recruitment.status === 'invalid' ? 'invalid' : 'incomplete')
    );

    const recruitmentCostValue = recruitment.status === 'ok' ? recruitment.value.cost : 0;
    const total = monthComputable
      ? existing.total + vacancy.value.total + recruitmentCostValue
      : null;

    monthRows.push({
      month: monthNumber,
      label,
      days: Number.isFinite(days) ? days : null,
      existing,
      perUnitTotals,
      roundingResidue,
      vacancy: vacancy.value,
      recruitment: recruitment.value,
      total,
    });
  }

  if (componentsIncomplete.size > 0) {
    incompleteReasons.push({
      code: 'KOMPONEN_ANGGARAN_BELUM_LENGKAP',
      message: `Komponen belum ditetapkan (dihitung sementara 0 dan wajib dilengkapi): ${[
        ...componentsIncomplete,
      ].join(', ')}.`,
    });
  }

  const totals = {
    existing: monthRows.reduce((sum, row) => sum + (row.existing.total ?? 0), 0),
    vacancy: monthRows.reduce((sum, row) => sum + (row.vacancy?.total ?? 0), 0),
    recruitment: monthRows.reduce((sum, row) => sum + (row.recruitment?.cost ?? 0), 0),
    total: monthRows.every((row) => row.total !== null)
      ? monthRows.reduce((sum, row) => sum + row.total, 0)
      : null,
  };

  const value = {
    basis: 'keputusan-resmi + asumsi-midpoint',
    months: monthRows,
    totals,
    unpricedPersonIds,
    componentsIncomplete: [...componentsIncomplete],
  };

  return partial(value, invalidReasons, incompleteReasons);
}
