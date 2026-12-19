import { check } from './calc/ssu.js';

export function salaryStatus(from, to, date) {
  return from > date ? 'future' : to && to < date ? 'past' : 'current';
}

// Cabang lama tetap dapat ditelusuri setelah mutasi jika mandat masih berlaku.
export async function loadSalaryHistory(rpc, employeeId, branches, date) {
  check(
    employeeId && branches.length && branches.every((b) => b.id),
    'Pegawai dan cabang wajib dipilih.'
  );
  const groups = await Promise.all(
    branches.map(async (branch) => {
      const rows = await rpc('hris_get_wage_history', {
        p_cabang_id: branch.id,
        p_pegawai_id: employeeId,
      });
      return rows.map((row) => {
        const amount = Number(row.official_salary);
        check(
          row.pegawai_id === employeeId && Number.isFinite(amount) && amount > 0,
          'Riwayat gaji tidak valid.'
        );
        return { branch: branch.name, amount, from: row.effective_from, to: row.effective_to };
      });
    })
  );
  const records = groups.flat().sort((a, b) => b.from.localeCompare(a.from));
  return records.map((record, index) => {
    const prior = records[index + 1];
    // Jangan menyimpulkan perubahan melewati periode kosong atau di luar mandat.
    const adjacent = prior?.to && Date.parse(record.from) - Date.parse(prior.to) === 86400000;
    const change = adjacent
      ? (Math.round(record.amount * 100) - Math.round(prior.amount * 100)) / 100
      : null;
    return {
      ...record,
      change,
      percent: adjacent ? (change / prior.amount) * 100 : null,
      status: salaryStatus(record.from, record.to, date),
    };
  });
}
