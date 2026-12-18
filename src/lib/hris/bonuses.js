import { validDate } from './calc/ssu.js';

export const awardNames = { incentive: 'Insentif', bonus: 'Bonus' };
export const bonusSources = {
  pk: 'Perjanjian kerja',
  pp: 'Peraturan perusahaan',
  pkb: 'Perjanjian kerja bersama',
};
export const blankAward = () => ({
  award: '',
  sourceType: '',
  periodFrom: '',
  periodTo: '',
  evidence: '',
});

export function awardIssue(input) {
  if (
    !Object.hasOwn(awardNames, input.award) ||
    (input.award === 'incentive'
      ? input.sourceType !== 'policy'
      : !Object.hasOwn(bonusSources, input.sourceType))
  )
    return 'Pilih jenis penghasilan dan dasar kebijakan yang sesuai.';
  if (
    !validDate(input.periodFrom) ||
    !validDate(input.periodTo) ||
    input.periodFrom > input.periodTo ||
    input.periodTo > input.date
  )
    return 'Periode penilaian harus berurutan dan selesai paling lambat pada tanggal acuan.';
  if (!input.event || !input.task || !input.evidence)
    return 'Isi referensi program, hasil verifikasi dan bukti pendukung.';
  if (input.event.length > 100 || input.task.length > 250 || input.evidence.length > 250)
    return 'Periksa panjang referensi, hasil verifikasi dan bukti.';
  return '';
}

export function awardTotals(rows) {
  const cents = { incentive: 0n, bonus: 0n };
  for (const { item } of rows) cents[item.award] += BigInt(Math.round(item.amount * 100));
  return Object.entries(cents).map(([kind, value]) => ({
    kind,
    label: awardNames[kind],
    amount: rows.length ? Number(value) / 100 : null,
  }));
}
