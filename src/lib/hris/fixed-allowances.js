import { validDate } from './calc/ssu.js';

export const statuses = {
  draft: 'Draf',
  proposed: 'Menunggu Direktur',
  approved: 'Disetujui',
  rejected: 'Dikembalikan',
};

export function allowanceAt(records, date) {
  return records?.find(
    (row) =>
      (!row.status || row.status === 'approved') && row.from <= date && (!row.to || row.to >= date)
  );
}

export function amountAtLine(input) {
  const raw = String(input).trim().replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return amount > 0 ? amount : null;
}

export function allowanceTotal(lines, none) {
  if (none) return 0;
  let cents = 0;
  if (!lines.length) return null;
  for (const line of lines) {
    const amount = amountAtLine(line.amount);
    if (amount == null) return null;
    cents += Math.round(amount * 100);
    if (cents >= 1e14) return null;
  }
  return cents / 100;
}

export function fixedIssue({ lines, none, from, basis }, catalog) {
  if (!validDate(from)) return 'Periksa tanggal mulai berlaku.';
  if (!basis.trim()) return 'Cantumkan dasar penetapan.';
  if (none) return '';
  if (!lines.length) return 'Tambahkan komponen atau konfirmasi tanpa tunjangan tetap.';
  if (
    lines.some(
      (line) =>
        !catalog.some(
          (c) =>
            c.code === line.code &&
            c.revision === line.revision &&
            (!c.effective || c.effective <= from)
        )
    )
  )
    return 'Periksa komponen, versi dan tanggal berlakunya.';
  if (new Set(lines.map((x) => x.code)).size !== lines.length)
    return 'Setiap komponen hanya boleh dipilih sekali.';
  if (allowanceTotal(lines, false) == null)
    return 'Periksa nominal positif dan total, maksimal dua angka desimal.';
  return '';
}
