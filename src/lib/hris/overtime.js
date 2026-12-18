import { validDate } from './calc/ssu.js';

export const dayTypes = {
  work5: 'Hari kerja · 5 hari',
  work6: 'Hari kerja · 6 hari',
  rest5: 'Istirahat mingguan · 5 hari',
  rest6: 'Istirahat mingguan · 6 hari',
  holiday5: 'Libur resmi · 5 hari',
  holiday6: 'Libur resmi · 6 hari',
  short6: 'Libur resmi pada hari terpendek · 6 hari',
};
export const blankOvertime = () => ({
  date: '',
  code: '',
  revision: null,
  day: '',
  task: '',
  consent: '',
  verified: false,
  meal: false,
  segments: [{ start: '', end: '' }],
});

function minutesOf(time) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function overtimeDuration(segments) {
  let minutes = 0;
  let last = 0;
  for (const segment of segments) {
    const start = minutesOf(segment.start);
    const end = segment.end === '24:00' ? 1440 : minutesOf(segment.end);
    if (!(start >= last && end > start)) return null;
    minutes += end - start;
    last = end;
  }
  return minutes || null;
}

export function overtimeTiers(day, minutes) {
  if (!Object.hasOwn(dayTypes, day) || !minutes) return [];
  if (day.startsWith('work'))
    return [
      [Math.min(60, minutes), 1.5],
      [Math.max(0, minutes - 60), 2],
    ].filter(([m]) => m);
  const first = day === 'short6' ? 300 : day.endsWith('5') ? 480 : 420;
  if (minutes > first + 240) return [];
  return [
    [Math.min(minutes, first), 2],
    [Math.min(Math.max(0, minutes - first), 60), 3],
    [Math.max(0, minutes - first - 60), 4],
  ].filter(([m]) => m);
}

export function monday(date) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function calculate(line, month, catalog, bases, fixed) {
  const component = catalog.find((c) => c.code === line.code && c.revision === line.revision);
  if (!component) return { error: 'Pilih versi aktif komponen lembur.' };
  if (
    !validDate(line.date) ||
    !line.date.startsWith(month) ||
    line.date < '2026-10-28' ||
    line.date < component.effective
  )
    return { error: 'Periksa bulan dan masa berlaku komponen. Perhitungan mulai 28 Oktober 2026.' };
  if (!Object.hasOwn(dayTypes, line.day)) return { error: 'Pilih jenis hari dan pola kerja.' };
  const minutes = overtimeDuration(line.segments);
  if (!minutes)
    return { error: 'Isi jam berurutan tanpa tumpang tindih. Pisahkan tugas lintas tengah malam.' };
  const tiers = overtimeTiers(line.day, minutes);
  if (!tiers.length) return { error: 'Jam di luar jenjang tarif libur. Tinjau tersendiri.' };
  const applies = (x) => x.from <= line.date && (!x.to || x.to >= line.date);
  const base = bases.find(applies);
  const allowance = fixed.find(applies);
  if (!(base?.amount > 0) || allowance?.amount == null)
    return {
      error:
        'Periksa penetapan gaji pokok dan tunjangan tetap di cabang ini pada tanggal tugas. Rp0 juga perlu penetapan.',
    };
  const weighted = tiers.reduce((n, [m, factor]) => n + m * factor, 0);
  // Dalam sen, pengali dikali dua agar 1,5 tetap eksak. Pembulatan sekali per tanggal.
  const cents = BigInt(Math.round(base.amount * 100)) + BigInt(Math.round(allowance.amount * 100));
  const divisor = 2n * 173n * 60n;
  const amount = Number((cents * BigInt(weighted * 2) + divisor / 2n) / divisor) / 100;
  const error =
    !line.task.trim() || !line.consent.trim()
      ? 'Isi tugas dan rujukan persetujuan pegawai.'
      : !line.verified || (minutes >= 240 && !line.meal)
        ? 'Periksa syarat tugas, istirahat dan konsumsi.'
        : '';
  return {
    minutes,
    weighted,
    base: base.amount,
    baseId: base.id,
    fixed: allowance.amount,
    fixedId: allowance.id,
    amount,
    error,
  };
}

export function overtimePlan(lines, none, month, catalog, bases, fixed) {
  if (none) return { items: [], results: [], total: 0 };
  const results = lines.map((line) => calculate(line, month, catalog, bases, fixed));
  const dates = new Set();
  const weeks = new Map();
  let error = lines.length ? '' : 'Tambah tanggal atau konfirmasi tanpa lembur.';
  let warning = '';
  const items = lines.map(
    ({ date, day, segments, code, revision, task, consent, verified, meal }, i) => {
      const { minutes, baseId, fixedId } = results[i];
      if (dates.has(date)) error ||= 'Gabungkan semua jam pada tanggal yang sama.';
      dates.add(date);
      error ||= results[i].error;
      if (minutes) {
        const key = monday(date);
        const sum = (weeks.get(key) || 0) + minutes;
        weeks.set(key, sum);
        if (minutes > 240 || sum > 1080)
          warning =
            'Melebihi 4 jam sehari atau 18 jam seminggu. Hanya bisa disimpan sebagai draf untuk ditinjau.';
      }
      return {
        date,
        day,
        segments,
        code,
        revision,
        task,
        consent,
        verified,
        meal,
        baseId,
        fixedId,
      };
    }
  );
  const total =
    !results.length || dates.size !== items.length || results.some((r) => r.amount == null)
      ? null
      : results.reduce((n, r) => n + Math.round(r.amount * 100), 0) / 100;
  return { items, results, error, warning, total, weeks };
}
