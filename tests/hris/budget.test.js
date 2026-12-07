/**
 * Uji mesin anggaran upah (D21-D24): prorata, komponen, lowongan, rekrut,
 * pembagian unit, dan pegawai tanpa upah resmi.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  budgetProjection,
  monthCostForPerson,
  prorataFactor,
  recruitmentCost,
  vacancyCost,
} from '../../src/lib/hris/calc/budget.js';
import { buildSalaryStructure } from '../../src/lib/hris/calc/wage.js';
import { EXAMPLE_BUDGET_POLICY, EXAMPLE_WAGE_POLICY } from '../../src/lib/hris/calc/policy-examples.js';

const COMPONENTS = EXAMPLE_BUDGET_POLICY;

const STRUKTUR = [
  { grade: 'I', minimum: 5_000_000, maximum: 7_000_000, midpoint: 6_000_000 },
  { grade: 'II', minimum: 6_000_000, maximum: 8_400_000, midpoint: 7_200_000 },
];

test('prorata hari kalender (D24)', () => {
  const setengah = prorataFactor({ monthDays: 30, daysEmployed: 15 });
  assert.equal(setengah.status, 'ok');
  assert.equal(setengah.value.factor, 0.5);
  assert.equal(setengah.value.fullMonth, false);

  const penuh = prorataFactor({ monthDays: 30 });
  assert.equal(penuh.value.factor, 1);
  assert.equal(penuh.value.fullMonth, true);

  const lewat = prorataFactor({ monthDays: 30, daysEmployed: 31 });
  assert.equal(lewat.status, 'invalid');
  assert.equal(lewat.reasons[0].code, 'HARI_KERJA_PRORATA_TIDAK_VALID');

  const tanpaHari = prorataFactor({});
  assert.equal(tanpaHari.status, 'incomplete');
  assert.equal(tanpaHari.reasons[0].code, 'HARI_BULAN_TIDAK_TERSEDIA');
});

test('biaya bulanan satu pegawai: pokok + tunjangan + bpjs, THR hanya di bulannya', () => {
  const person = { id: 'P1', officialMonthly: 5_000_000, tunjanganBulanan: 500_000 };

  const jan = monthCostForPerson({ person, month: 1, monthDays: 30, componentsPolicy: COMPONENTS });
  assert.equal(jan.status, 'ok');
  assert.deepEqual(
    {
      pokok: jan.value.pokok,
      tunjangan: jan.value.tunjangan,
      thr: jan.value.thr,
      bpjs: jan.value.bpjs,
      total: jan.value.total,
    },
    { pokok: 5_000_000, tunjangan: 500_000, thr: 0, bpjs: 500_000, total: 6_000_000 }
  );
  assert.deepEqual(jan.value.componentsIncomplete, []);

  const mar = monthCostForPerson({ person, month: 3, monthDays: 30, componentsPolicy: COMPONENTS });
  assert.equal(mar.value.thr, 5_000_000);
  assert.equal(mar.value.total, 11_000_000);
});

test('prorata pertengahan bulan memotong semua komponen', () => {
  const result = monthCostForPerson({
    person: { id: 'P1', officialMonthly: 5_000_000, tunjanganBulanan: 500_000, startDay: 16 },
    month: 1,
    monthDays: 30,
    componentsPolicy: COMPONENTS,
  });

  assert.equal(result.value.daysEmployed, 15);
  assert.equal(result.value.factor, 0.5);
  assert.equal(result.value.pokok, 2_500_000);
  assert.equal(result.value.tunjangan, 250_000);
  assert.equal(result.value.bpjs, 250_000);
  assert.equal(result.value.total, 3_000_000);
});

test('pegawai tanpa upah resmi: tidak dihitung nol, dilaporkan', () => {
  const result = monthCostForPerson({
    person: { id: 'P2' },
    month: 1,
    monthDays: 30,
    componentsPolicy: COMPONENTS,
  });

  assert.equal(result.status, 'incomplete');
  assert.equal(result.value.priced, false);
  assert.equal(result.reasons[0].code, 'KEBIJAKAN_UPAH_BELUM_EFEKTIF');

  const nominalInvalid = monthCostForPerson({
    person: { id: 'P3', officialMonthly: -1 },
    month: 1,
    monthDays: 30,
    componentsPolicy: COMPONENTS,
  });
  assert.equal(nominalInvalid.status, 'invalid');
  assert.equal(nominalInvalid.reasons[0].code, 'NOMINAL_UPAH_TIDAK_VALID');
});

test('komponen belum ditetapkan ditandai belum lengkap, bukan nol diam-diam', () => {
  const result = monthCostForPerson({
    person: { id: 'P1', officialMonthly: 5_000_000 },
    month: 1,
    monthDays: 30,
    componentsPolicy: {},
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.pokok, 5_000_000);
  assert.ok(result.value.componentsIncomplete.includes('tunjangan'));
  assert.ok(result.value.componentsIncomplete.includes('thr'));
  assert.ok(result.value.componentsIncomplete.includes('bpjs'));

  const thrTanpaTarif = monthCostForPerson({
    person: { id: 'P1', officialMonthly: 5_000_000, tunjanganBulanan: 0 },
    month: 3,
    monthDays: 30,
    componentsPolicy: { thr: { month: 3 }, bpjs: { employerRate: 0.1, basis: 'pokok' } },
  });
  assert.ok(thrTanpaTarif.value.componentsIncomplete.includes('thr-tarif'));
  assert.equal(thrTanpaTarif.value.thr, 0);

  const basisTunjangan = monthCostForPerson({
    person: { id: 'P1', officialMonthly: 5_000_000 },
    month: 1,
    monthDays: 30,
    componentsPolicy: { thr: { month: 3, rate: 1 }, bpjs: { employerRate: 0.1, basis: 'pokok+tunjangan' } },
  });
  assert.ok(basisTunjangan.value.componentsIncomplete.includes('bpjs-basis-tunjangan'));
});

test('pembagian unit proporsional: orang dibayar sekali', () => {
  const result = monthCostForPerson({
    person: {
      id: 'P1',
      officialMonthly: 5_000_000,
      tunjanganBulanan: 500_000,
      allocations: [
        { unitKey: 'asrama', share: 0.6 },
        { unitKey: 'akademik', share: 0.4 },
      ],
    },
    month: 1,
    monthDays: 30,
    componentsPolicy: COMPONENTS,
  });

  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.perUnit, { asrama: 3_600_000, akademik: 2_400_000 });
  assert.equal(result.value.roundingResidue, 0);

  const porsiSalah = monthCostForPerson({
    person: {
      id: 'P1',
      officialMonthly: 5_000_000,
      allocations: [
        { unitKey: 'asrama', share: 0.6 },
        { unitKey: 'akademik', share: 0.5 },
      ],
    },
    month: 1,
    monthDays: 30,
    componentsPolicy: COMPONENTS,
  });
  assert.equal(porsiSalah.status, 'invalid');
  assert.ok(porsiSalah.reasons.some((reason) => reason.code === 'PEMBAGIAN_UNIT_TIDAK_VALID'));
});

test('biaya lowongan: headcount x midpoint, berlabel asumsi (D23)', () => {
  const result = vacancyCost({
    vacancies: [{ poolKey: 'guru', grade: 'I', headcount: 2 }],
    salaryStructure: STRUKTUR,
    monthDays: 30,
  });

  assert.equal(result.status, 'ok');
  assert.equal(result.value.assumption, 'midpoint');
  assert.equal(result.value.items[0].monthlyPerPerson, 6_000_000);
  assert.equal(result.value.total, 12_000_000);

  const mulaiTengahBulan = vacancyCost({
    vacancies: [{ poolKey: 'guru', grade: 'I', headcount: 2 }],
    salaryStructure: STRUKTUR,
    monthDays: 30,
    startDay: 16,
  });
  assert.equal(mulaiTengahBulan.value.total, 6_000_000);

  const gradeSalah = vacancyCost({
    vacancies: [{ poolKey: 'guru', grade: 'IX', headcount: 1 }],
    salaryStructure: STRUKTUR,
    monthDays: 30,
  });
  assert.equal(gradeSalah.status, 'invalid');
  assert.ok(gradeSalah.reasons.some((reason) => reason.code === 'GRADE_TIDAK_DITEMUKAN'));

  const tanpaStruktur = vacancyCost({
    vacancies: [{ poolKey: 'guru', grade: 'I', headcount: 1 }],
    monthDays: 30,
  });
  assert.equal(tanpaStruktur.status, 'incomplete');
  assert.equal(tanpaStruktur.reasons[0].code, 'STRUKTUR_UPAH_BELUM_TERSEDIA');
});

test('lowongan memakai struktur dari buildSalaryStructure', () => {
  const structure = buildSalaryStructure({
    umk: EXAMPLE_WAGE_POLICY.umk,
    gradeGap: EXAMPLE_WAGE_POLICY.gradeGap,
    rangeWidth: EXAMPLE_WAGE_POLICY.rangeWidth,
    grades: ['I', 'II'],
  });

  assert.equal(structure.status, 'ok');
  const result = vacancyCost({
    vacancies: [{ poolKey: 'guru', grade: 'II', headcount: 1 }],
    salaryStructure: structure.value,
    monthDays: 30,
  });
  assert.equal(result.status, 'ok');
  assert.equal(result.value.total, 7_200_000);
});

test('biaya rekrut: hires x tarif; tarif kosong incomplete kecuali nol hires', () => {
  const normal = recruitmentCost({ hires: 2, costPerHire: 1_000_000 });
  assert.equal(normal.status, 'ok');
  assert.equal(normal.value.cost, 2_000_000);

  const tanpaRekrut = recruitmentCost({ hires: 0 });
  assert.equal(tanpaRekrut.status, 'ok');
  assert.equal(tanpaRekrut.value.cost, 0);

  const adaRekrutTanpaTarif = recruitmentCost({ hires: 2 });
  assert.equal(adaRekrutTanpaTarif.status, 'incomplete');
  assert.equal(adaRekrutTanpaTarif.value.cost, null);
  assert.equal(adaRekrutTanpaTarif.reasons[0].code, 'BIAYA_REKRUT_BELUM_DITETAPKAN');

  const invalid = recruitmentCost({ hires: -1, costPerHire: 1_000_000 });
  assert.equal(invalid.status, 'invalid');
});

test('proyeksi anggaran bulanan: eksisting + lowongan + rekrut', () => {
  const result = budgetProjection({
    months: [
      { month: 1, label: 'Jan', days: 30 },
      { month: 2, label: 'Feb', days: 28, newHires: 2 },
    ],
    staff: [{ id: 'P1', officialMonthly: 5_000_000, tunjanganBulanan: 500_000 }],
    componentsPolicy: COMPONENTS,
    salaryStructure: STRUKTUR,
  });

  assert.equal(result.status, 'ok');
  assert.deepEqual(result.value.months[0].existing, {
    pokok: 5_000_000,
    tunjangan: 500_000,
    thr: 0,
    bpjs: 500_000,
    total: 6_000_000,
  });
  assert.equal(result.value.months[0].total, 6_000_000);
  assert.equal(result.value.months[1].recruitment.cost, 2_000_000);
  assert.equal(result.value.months[1].total, 8_000_000);
  assert.equal(result.value.totals.total, 14_000_000);
  assert.deepEqual(result.value.unpricedPersonIds, []);
});

test('proyeksi dengan pegawai tanpa upah resmi: total bulan itu belum lengkap', () => {
  const result = budgetProjection({
    months: [
      {
        month: 3,
        label: 'Mar',
        days: 30,
        vacancies: [{ poolKey: 'guru', grade: 'I', headcount: 2 }],
        newHires: 2,
      },
    ],
    staff: [
      { id: 'P1', officialMonthly: 5_000_000, tunjanganBulanan: 500_000 },
      { id: 'P2' },
    ],
    componentsPolicy: COMPONENTS,
    salaryStructure: STRUKTUR,
  });

  assert.equal(result.status, 'incomplete');
  assert.deepEqual(result.value.unpricedPersonIds, ['P2']);
  assert.ok(result.reasons.some((reason) => reason.code === 'KEBIJAKAN_UPAH_BELUM_EFEKTIF'));

  const mar = result.value.months[0];
  assert.equal(mar.existing.total, 11_000_000, 'THR bulan Mar masuk untuk P1');
  assert.equal(mar.vacancy.total, 12_000_000);
  assert.equal(mar.recruitment.cost, 2_000_000);
  assert.equal(mar.total, null, 'total belum dapat dihitung selama ada pegawai tanpa upah resmi');
  assert.equal(result.value.totals.total, null);
});

test('proyeksi menolak id duplikat dan menandai komponen belum lengkap', () => {
  const duplikat = budgetProjection({
    months: [{ month: 1, label: 'Jan', days: 30 }],
    staff: [
      { id: 'P1', officialMonthly: 5_000_000 },
      { id: 'P1', officialMonthly: 5_000_000 },
    ],
    componentsPolicy: COMPONENTS,
    salaryStructure: STRUKTUR,
  });
  assert.equal(duplikat.status, 'invalid');
  assert.ok(duplikat.reasons.some((reason) => reason.code === 'ID_PEGAWAI_DUPLIKAT'));

  const komponenKosong = budgetProjection({
    months: [{ month: 1, label: 'Jan', days: 30, newHires: 1 }],
    staff: [{ id: 'P1', officialMonthly: 5_000_000 }],
    componentsPolicy: {},
    salaryStructure: STRUKTUR,
  });
  assert.equal(komponenKosong.status, 'incomplete');
  assert.ok(komponenKosong.reasons.some((reason) => reason.code === 'KOMPONEN_ANGGARAN_BELUM_LENGKAP'));
  assert.ok(komponenKosong.reasons.some((reason) => reason.code === 'BIAYA_REKRUT_BELUM_DITETAPKAN'));
  assert.ok(komponenKosong.value.componentsIncomplete.includes('tunjangan'));
  assert.equal(komponenKosong.value.months[0].total, 5_000_000, 'pokok tetap terhitung parsial');
});

test('pembulatan Excel per komponen (setengah menjauhi nol)', () => {
  const result = monthCostForPerson({
    person: { id: 'P1', officialMonthly: 5_000_003, startDay: 16 },
    month: 1,
    monthDays: 30,
    componentsPolicy: { thr: { month: 3, rate: 1 }, bpjs: { employerRate: 0, basis: 'pokok' } },
  });

  assert.equal(result.value.pokok, 2_500_002, 'ROUND(2.500.001,5) = 2.500.002');
});
