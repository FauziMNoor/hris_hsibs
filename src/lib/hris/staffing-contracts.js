// SQL 66 mengirim rentang tanggal inklusif. Tanggal ISO dibandingkan tanpa zona waktu.
export function contractCheck(contract, dates) {
  if (!contract) return { blocked: false, label: '' }; // workspace sebelum SQL 66
  const { periods, provisional } = contract;
  const outside = dates.find(
    (date) => !periods.some(({ start, end }) => date >= start && (!end || date <= end))
  );
  const ranges = periods
    .map(({ start, end }) => (end ? `${start} s.d. ${end}` : `sejak ${start}`))
    .join(', ');
  const source = provisional
    ? 'Kontrak belum tersedia. Acuan sementara dari tanggal masuk'
    : 'Kontrak';
  return {
    blocked: !periods.length || Boolean(outside),
    label: !periods.length
      ? 'Tidak ada periode kerja yang dapat diverifikasi di HIBRO.'
      : `${source} ${ranges}.${outside ? ` Tanggal ${outside} di luar periode kerja.` : ''}`,
  };
}
