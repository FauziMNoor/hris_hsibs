// j, a, e = indeks jabatan, wilayah, pendidikan. g dan t berbasis nol.
// n, l, w, r = nama, level, bobot (%), rubrik. Parameter simulator hanya asumsi, bukan penetapan resmi.
export const areas = ['Kab. Purworejo', 'Kab. Sukabumi', 'Kab. Bekasi', 'Kota Bekasi'],
  edu = ['≤ SMA/SMK', 'D3', 'S1/D4', 'S2', 'S3'],
  states = ['Di bawah skala', 'Sesuai', 'Di atas rentang'];
export const units = [1, 100, 1000, 5000, 10000];
export const ranges = [
  ['gap', 'Jarak antar-grade', 0, 30],
  ['width', 'Lebar rentang', 1, 120],
  ['step', 'Kenaikan per step', 0, 12],
];
export const sum = (rows, key) =>
  rows.length && rows.every((x) => Number.isFinite(x[key]))
    ? rows.reduce((total, x) => total + x[key], 0)
    : null;
export const score = (job, d) =>
  job.l.length > 0 && job.l.length === d.factors.length && job.l.every(Number.isInteger)
    ? job.l.reduce((s, level, i) => s + level * d.factors[i].w, 0)
    : null;
export function grade(job, d) {
  const points = score(job, d);
  return points == null ? null : d.bounds.findIndex((bound) => points <= bound);
}
const round = (n, unit) => Math.round(n / unit) * unit;
const bp = (percent) => Math.round(percent * 100);

export function bands(d, area, reference = d.umk[area]) {
  if (!d.bounds.length) return [];
  let min = Math.ceil(reference / d.unit) * d.unit;
  return d.bounds.map((_, g) => {
    if (g) min = round((min * (10000 + bp(d.gap))) / 10000, d.unit);
    const max = round((min * (10000 + bp(d.width))) / 10000, d.unit);
    return { g, min, mid: Math.round((min + max) / 2), max };
  });
}

export function scale(d, band, t, e) {
  const raw = round((band.min * (10000 + bp(d.step) * t + bp(d.bonus[e]))) / 10000, d.unit);
  return { target: Math.min(raw, band.max), capped: raw >= band.max };
}
export const stepIndex = (d, years) => Math.min(d.limit - 1, Math.floor(years / d.interval));
export function calculate(d, offset = 0, references = d.umk) {
  const year = Number(d.date.slice(0, 4)) + offset;
  const suffix = d.date.slice(5);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const effective = year + '-' + (suffix === '02-29' && !leap ? '02-28' : suffix);
  const byArea = areas.map((_, i) => bands(d, i, references[i]));
  const grades = d.jobs.map((job) => grade(job, d));
  return d.staff.map((person, i) => {
    const { a, j, e, start } = person;
    const current = person.decisions?.filter((x) => x.from <= effective && (!x.to || x.to >= effective));
    const amount = (component) => {
      const matches = current.filter((x) => x.component === component);
      return matches.length === 1 ? matches[0].amount : null;
    };
    const pay = current ? amount('base_salary') : d.source ? null : person.pay;
    const fixed = current ? amount('fixed_allowance') : d.source ? null : person.fixed;
    const g = grades[j] ?? null;
    const band = byArea[a]?.[g];
    const years =
      validDate(start) && start <= effective
        ? year - Number(start.slice(0, 4)) - Number(effective.slice(5) < start.slice(5))
        : null;
    const t = years == null || !d.bounds.length ? null : stepIndex(d, years);
    const canShow = person.canRead !== false;
    const result = canShow && band && t != null && e != null ? scale(d, band, t, e) : null;
    const target = result?.target ?? null;
    const extra = target != null && pay != null ? Math.max(0, target - pay) : null;
    const missing = [];
    if (!canShow) missing.push('Tanpa mandat nominal');
    else {
      if (!d.bounds.length) missing.push('Parameter HRIS belum tersedia');
      if (pay == null) missing.push('Pokok belum ditetapkan');
      if (j == null) missing.push('Jabatan belum dipetakan');
      else if (g == null) missing.push('Jabatan belum dinilai');
      if (a == null) missing.push('Wilayah belum dipilih');
      if (e == null) missing.push('Pendidikan belum terpetakan');
      if (years == null) missing.push('Tanggal masuk belum valid');
    }
    return {
      ...person,
      ...band,
      g,
      i,
      years,
      t,
      target,
      capped: result?.capped ?? null,
      pay,
      fixed,
      extra,
      newpay: extra == null ? null : pay + extra,
      missing,
      under:
        pay == null || fixed == null || a == null || !d.bounds.length
          ? null
          : pay + fixed < references[a],
      ratio:
        pay == null || fixed == null || d.minBaseShare == null
          ? null
          : pay * 100 < d.minBaseShare * (pay + fixed),
      status: extra == null ? null : extra ? 0 : pay > band.max ? 2 : 1,
    };
  });
}

export function path30(d, band, e) {
  const points = Array.from(
    { length: 31 },
    (_, year) => scale(d, band, stepIndex(d, year), e).target
  );
  const increases = points.map((value, i) => (value > points[i - 1] ? i : 0)).filter(Boolean);
  const last = increases.at(-1) ?? 0;
  return {
    points,
    last,
    count: increases.length,
    full: last === 30 && increases.length === 30 / d.interval,
  };
}
export function audit30(d) {
  const results = areas.flatMap((_, i) =>
    bands(d, i).flatMap((band) => edu.map((level, e) => path30(d, band, e)))
  );
  return {
    pass: results.filter((r) => r.full).length,
    n: results.length,
    first: Math.min(...results.map((r) => r.last)),
    last: Math.max(...results.map((r) => r.last)),
  };
}
export const ceilingBudget = (d, y) => Math.round(d.budget * (1 + d.budgetGrowth / 100) ** y);
export function projections(d) {
  let references = d.umk;
  return Array.from({ length: 6 }, (_, y) => {
    const total = sum(calculate(d, y, references), 'newpay');
    references = references.map((n) => Math.round(n * (1 + d.growth / 100)));
    return [
      Number(d.date.slice(0, 4)) + y,
      total,
      total == null ? null : total * 12,
      d.budget && total != null ? ceilingBudget(d, y) - total : null,
    ];
  });
}
export function budgetSignal(d, rows) {
  if (!d.budget || !d.staff.length || rows.some((row) => row[1] == null)) return null;
  const breach = rows.find((row) => row[3] < 0);
  const required = Math.max(
    0,
    ...rows.slice(1).map((row, i) => ((row[1] / d.budget) ** (1 / (i + 1)) - 1) * 100)
  );
  return { breach, rate: Math.ceil(required * 100) / 100 };
}
export function compare30(d, scenarios = []) {
  return [{ name: 'Aktif', d }, ...scenarios].map(({ name: label, d: policy }) => {
    const audit = audit30(policy),
      rows = projections(policy);
    return {
      label,
      policy,
      audit,
      initial: rows[0][1],
      final: rows[5][1],
      breach:
        rows.some((row) => row[1] == null)
          ? 'Belum lengkap'
          : (rows.find((row) => row[3] < 0)?.[0] ??
            (policy.budget ? 'Cukup 5 tahun' : 'Tanpa plafon')),
    };
  });
}

export function check(ok, message = 'Periksa nilai dan kelengkapan data simulasi.') {
  if (!ok) throw new Error(message);
}
export const validDate = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s &&
  s >= '1950-01-01' &&
  s <= '2100-12-31';
const integer = (x, min = 0, max = 1e9) => Number.isInteger(x) && x >= min && x <= max;
const decimal = (x, max, min = 0) =>
  Number.isFinite(x) && x >= min && x <= max && Math.abs(bp(x) - x * 100) < 1e-6;
const named = (x) => typeof x === 'string' && x.trim() && x.length < 150;
const unique = (list) => new Set(list.map((x) => x.trim().toLowerCase())).size === list.length;
export function validateParameters(d) {
  check(d && [d.staff, d.jobs, d.factors, d.bonus, d.umk, d.bounds].every(Array.isArray));
  check(validDate(d.date), 'Tanggal acuan harus valid (1950–2100).');
  check(
    integer(d.limit, 1, 60) &&
      integer(d.interval, 1, 10) &&
      units.includes(d.unit) &&
      integer(d.budget, 0, 1e12) &&
      decimal(d.growth, 25) &&
      decimal(d.budgetGrowth, 25) &&
      (d.minBaseShare == null || decimal(d.minBaseShare, 100)) &&
      ranges.every(([k, , lo, hi]) => decimal(d[k], hi, lo)),
    'Periksa step, pembulatan, persentase dan anggaran.'
  );
  check(
    d.umk.length === areas.length &&
      d.umk.every((v) => integer(v, 100000, 30000000)) &&
      d.bonus.length === edu.length &&
      d.bonus.every((v) => decimal(v, 100)),
    'Periksa nominal acuan dan tambahan pendidikan.'
  );
  check(
    d.bounds.length >= 2 &&
      d.bounds.length <= 12 &&
      d.bounds.at(-1) === 500 &&
      d.bounds.every((v, i) => integer(v, 100, 500) && (!i || v > d.bounds[i - 1])),
    'Batas grade harus naik berurutan dan berakhir di 500.'
  );
  check(
    d.factors.length >= 1 &&
      d.factors.length <= 12 &&
      d.factors.every(
        (f) =>
          named(f.n) &&
          integer(f.w, 0, 100) &&
          Array.isArray(f.r) &&
          f.r.length === 5 &&
          f.r.every(named)
      ) &&
      sum(d.factors, 'w') === 100,
    'Total bobot harus 100% dan semua rubrik harus terisi.'
  );
  return d;
}
export function validate(d) {
  validateParameters(d);
  check(
    d.jobs.length &&
      d.jobs.every(
        (j) =>
          named(j.n) &&
          Array.isArray(j.l) &&
          j.l.length === d.factors.length &&
          j.l.every((v) => integer(v, 1, 5))
      ) &&
      unique(d.jobs.map((j) => j.n)),
    'Nama jabatan harus unik dan levelnya 1–5.'
  );
  check(
    d.staff.length <= 5000 && d.staff.every((x) => named(x.id)) && unique(d.staff.map((x) => x.id)),
    'Maksimal 5.000 pegawai dengan kode unik.'
  );
  d.staff.forEach((x, i) =>
    check(
      validDate(x.start) &&
        x.start <= d.date &&
        integer(x.a, 0, 3) &&
        integer(x.e, 0, 4) &&
        integer(x.j, 0, d.jobs.length - 1) &&
        integer(x.pay, 1) &&
        integer(x.fixed),
      'Baris ' +
        (i + 2) +
        ' (' +
        x.id +
        ') — periksa tanggal masuk, wilayah, jabatan, pendidikan dan nominal.'
    )
  );
  return d;
}
export function restoreBackup(data) {
  check(
    data?.version === 1 && Array.isArray(data.snaps),
    'Gunakan cadangan JSON simulator SSU versi 1.'
  );
  validate(data.d);
  data.snaps.forEach((s) => {
    check(named(s.name), 'Nama skenario tidak valid.');
    validate(s.d);
  });
  return data;
}
