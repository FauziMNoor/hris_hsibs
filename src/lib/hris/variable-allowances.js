import { awardIssue } from './bonuses.js';
import { validDate } from './calc/ssu.js';
import { amountAtLine } from './fixed-allowances.js';

export const units = { day: 'hari', jp: 'JP', shift: 'shift', hour: 'jam', activity: 'kegiatan' };
export const blankLine = (date) => ({
  date,
  code: '',
  revision: null,
  qty: '',
  rate: '',
  event: '',
  task: '',
});

// Dua desimal mengikuti tipe nominal HRIS. Hitung dalam sen agar pembulatan
// per komponen sama dengan round(numeric,2) di PostgreSQL.
const scaled = (n) => BigInt(Math.round(n * 100));
function product(rate, factor, percentage) {
  const divisor = percentage ? 10000n : 100n;
  return Number((scaled(rate) * scaled(factor) + divisor / 2n) / divisor) / 100;
}

const normalize = (value) => value?.trim().replace(/\s+/g, ' ') ?? '';

export function calculateVariableLine(line, month, catalog, bases, honor = false, bonus = false) {
  const component = catalog.find((c) => c.code === line.code && c.revision === line.revision);
  const { date } = line;
  if (!component)
    return { error: line.code ? 'Versi tidak tersedia. Pilih ulang komponen.' : 'Pilih komponen.' };
  if (!validDate(date) || date.slice(0, 7) !== month || date < component.effective)
    return { error: 'Periksa bulan dan tanggal berlaku komponen.' };
  const { method, frequency } = component;
  const base =
    method === 'basePercent' ? bases.find((b) => b.from <= date && (!b.to || b.to >= date)) : null;
  if (method === 'basePercent' && !base)
    return { error: 'Belum ada gaji pokok disetujui di cabang ini pada tanggal acuan.' };
  const rate = amountAtLine(line.rate);
  const qty = units[method] ? amountAtLine(line.qty) : 1;
  const event = bonus || honor || frequency === 'once' ? normalize(line.event).toUpperCase() : null;
  const input = {
    code: component.code,
    revision: component.revision,
    date,
    rate,
    qty,
    event,
    ...(honor || bonus ? { task: normalize(line.task) } : {}),
    ...(bonus
      ? {
          award: line.award,
          sourceType: line.sourceType,
          periodFrom: line.periodFrom,
          periodTo: line.periodTo,
          evidence: normalize(line.evidence),
        }
      : {}),
    baseId: base?.id ?? null,
  };
  if (rate == null || qty == null)
    return { base, error: 'Lengkapi angka positif dengan maksimal dua desimal.' };
  const amount = product(rate, base?.amount ?? qty, !!base);
  if (amount <= 0 || amount >= 1e12) return { base, error: 'Periksa hasil perhitungan.' };
  if (bonus) {
    const issue = awardIssue(input);
    if (issue) return { base, error: issue };
  }
  if (honor && (!event || !input.task))
    return { base, error: 'Isi referensi kegiatan dan uraian tugas tambahan.' };
  if (frequency === 'once' && !event)
    return { base, error: 'Isi referensi kegiatan sekali bayar.' };
  return { base, amount, input, component };
}

function referenceConflict({ input, component }, previous, bonus) {
  return previous.some(
    ({ input: other, component: master }) =>
      ((component.frequency === 'annual' || (bonus && component.frequency === 'monthly')) &&
        other.code === input.code) ||
      (other.event === input.event &&
        (other.code === input.code ||
          other.task.toUpperCase() === input.task.toUpperCase() ||
          component.stack !== 'yes' ||
          master.stack !== 'yes'))
  );
}

export function variablePlan(lines, none, month, catalog, bases, honor = false, bonus = false) {
  if (none) return { items: [], total: 0, results: [] };
  const results = lines.map((line) =>
    calculateVariableLine(line, month, catalog, bases, honor, bonus)
  );
  const items = [];
  const previous = [];
  const keys = new Set();
  let cents = 0n;
  let error = lines.length
    ? ''
    : bonus
      ? 'Tambahkan komponen atau konfirmasi tanpa insentif dan bonus.'
      : honor
        ? 'Tambahkan penugasan atau konfirmasi tanpa honor.'
        : 'Pilih komponen atau konfirmasi tanpa tunjangan.';
  for (const result of results) {
    if (result.error) {
      error ||= result.error;
      continue;
    }
    const { input, amount } = result;
    if (honor || bonus) {
      if (referenceConflict(result, previous, bonus))
        error ||= bonus
          ? 'Insentif atau bonus ganda. Periksa kode, periode, referensi dan izin rangkap.'
          : 'Honor ganda atau rangkap belum diizinkan. Periksa referensi, tugas dan periode.';
      previous.push(result);
    } else {
      const key = JSON.stringify([input.code, input.event]);
      if (keys.has(key)) error ||= 'Komponen atau kegiatan ganda. Periksa kembali rinciannya.';
      keys.add(key);
    }
    items.push(input);
    cents += scaled(amount);
  }
  if (cents >= 100000000000000n) error ||= 'Total di luar batas nominal HRIS.';
  return { results, error, items, total: error ? null : Number(cents) / 100 };
}
