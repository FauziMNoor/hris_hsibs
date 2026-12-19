// Biaya dibagi oleh RPC sebelum filter. Satu employee bisa muncul pada banyak jabatan.
export function staffingBudgetMonths(data, scope = 'all') {
  const inScope = (r) => scope === 'all' || (r.branch ?? 'institution') === scope;
  const sum = (rows, field) => {
    const known = rows.filter((r) => r[field] != null);
    return known.length ? known.reduce((s, r) => s + Math.round(r[field] * 100), 0) / 100 : null;
  };
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(data.year, 6 + index, 1)).toISOString().slice(0, 10);
    const match = (r) => r.month === month && inScope(r);
    const allocations = data.allocations.filter(match);
    const additions = data.additions.filter(match);
    const employees = new Set(allocations.map((r) => r.employee)).size;
    const vacancies = additions.reduce((s, r) => s + r.quantity, 0);
    const issues = [];
    if (!employees) issues.push('Belum ada alokasi');
    if (data.excluded?.some(match)) issues.push('Ada alokasi di luar periode kerja');
    if (allocations.some((a) => a.provisional)) issues.push('Kontrak belum terverifikasi');
    if (allocations.some((a) => a.cost == null)) issues.push('Upah belum tersedia dalam mandat');
    if (allocations.some((a) => a.source === 'base' || a.source === 'fixed'))
      issues.push('Payroll belum lengkap');
    if (additions.some((v) => v.unallocated))
      issues.push('Pegawai hasil konversi belum dialokasikan');
    if (additions.some((v) => v.quantity && !v.assumptions)) issues.push('Asumsi belum diisi');
    if (additions.some((v) => v.quantity && v.assumptions && v.rate?.midpoint == null))
      issues.push('Grade atau SSU belum tersedia');
    const existing = sum(allocations, 'cost');
    const wage = additions.length ? sum(additions, 'wage') : 0;
    const recruitment = additions.length ? sum(additions, 'recruitment') : 0;
    const additional = additions.every((v) => v.wage != null && v.recruitment != null)
      ? wage + recruitment
      : null;
    const total =
      !issues.length && existing != null && additional != null
        ? (Math.round(existing * 100) + Math.round(additional * 100)) / 100
        : null;
    return {
      month,
      allocations,
      additions,
      employees,
      vacancies,
      existing,
      wage,
      recruitment,
      additional,
      total,
      issues,
    };
  });
}
