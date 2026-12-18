import { validDate } from './calc/ssu.js';

export const adjustmentModes = {
  prorate: 'Prorata',
  arrears: 'Rapel',
  correction: 'Koreksi',
};

export const blankAdjustment = (origin) => ({
  origin,
  mode: '',
  source: null,
  baseId: '',
  target: '',
  method: '',
  days: [],
  divisor: '',
  reason: '',
  evidence: '',
});

export const monthDays = (origin) =>
  new Date(Date.UTC(+origin.slice(0, 4), +origin.slice(5, 7), 0)).getUTCDate();

export const span = (part) => Number(part.to.slice(-2)) - Number(part.from.slice(-2)) + 1;
const cents = (value) => Math.round(value * 100);

export function calculateAdjustment(line, month) {
  const { origin, mode, source, baseId, method } = line;
  if (!validDate(origin) || !origin.endsWith('-01') || origin > month)
    return { error: 'Pilih bulan asal hingga bulan rencana.' };
  if (!Object.hasOwn(adjustmentModes, mode)) return { error: 'Pilih jenis penyesuaian.' };
  if (mode === 'arrears' && origin === month)
    return { error: 'Rapel harus berasal dari bulan sebelumnya.' };
  if (!source) return { error: 'Pilih komponen yang telah disetujui.' };
  const base = source.parts.find((p) => p.id === baseId);
  if (!base) return { error: 'Pilih nominal pembanding.' };
  const input = {
    origin,
    mode,
    source,
    baseId,
    reason: line.reason.trim(),
    evidence: line.evidence.trim(),
  };
  let target;
  if (mode === 'prorate') {
    if (!source.canProrate) return { error: 'Prorata tidak tersedia untuk keputusan ini.' };
    if (!['calendar', 'work'].includes(method))
      return { error: 'Pilih dasar hari sesuai kebijakan HSIBS.' };
    const divisor = method === 'calendar' ? monthDays(origin) : Number(line.divisor);
    if (!Number.isInteger(divisor) || divisor < 1 || divisor > monthDays(origin))
      return { error: 'Periksa jumlah hari kerja sebulan.' };
    let weighted = 0;
    const days = [];
    for (const [i, part] of source.parts.entries()) {
      const raw = line.days[i];
      if (!/^\d{1,2}$/.test(raw) || Number(raw) > span(part))
        return { error: 'Isi hari hak sesuai masa berlaku masing-masing keputusan.' };
      days.push(Number(raw));
      weighted += cents(part.amount) * Number(raw);
    }
    if (days.reduce((a, b) => a + b, 0) > divisor) return { error: 'Hari hak melebihi pembagi.' };
    // Maksimal 31 hari × nominal dalam sen. Bulatkan sekali setelah seluruh segmen dijumlahkan.
    target = Math.round(weighted / divisor);
    Object.assign(input, { method, days, divisor });
  } else {
    const raw = String(line.target).trim().replace(',', '.');
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(raw))
      return { error: 'Isi hak yang benar, minimal nol dan maksimal dua desimal.' };
    target = cents(Number(raw));
  }
  input.target = target / 100;
  const amount = (target - cents(base.amount)) / 100;
  if (amount === 0) return { error: 'Nilai hak sama dengan pembanding.' };
  if (mode === 'arrears' && amount < 0) return { error: 'Rapel harus menambah penghasilan.' };
  return {
    amount,
    input,
    error: !input.reason || !input.evidence ? 'Lengkapi alasan dan rujukan bukti.' : '',
  };
}

export function adjustmentPlan(lines, none, month) {
  if (none) return { items: [], results: [], total: 0 };
  const results = lines.map((line) => calculateAdjustment(line, month));
  const keys = new Set();
  let error = lines.length ? '' : 'Tambah penyesuaian atau konfirmasi tanpa penyesuaian.';
  let sum = 0n;
  for (const [i, result] of results.entries()) {
    if (result.error) error ||= 'Baris ' + (i + 1) + ' · ' + result.error;
    if (!result.input) continue;
    const key = result.input.origin + ':' + result.input.source.code;
    if (keys.has(key)) error ||= 'Gunakan satu baris per kode dan bulan asal.';
    keys.add(key);
    sum += BigInt(cents(result.amount));
  }
  if (sum <= -100000000000000n || sum >= 100000000000000n) error ||= 'Periksa total penyesuaian.';
  return {
    results,
    error,
    items: results.map((r) => r.input),
    total: error ? null : Number(sum) / 100,
  };
}
