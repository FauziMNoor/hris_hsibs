import { validDate } from './calc/ssu.js';

export const holidays = {
  fitri: 'Idul Fitri',
  natal: 'Natal',
  nyepi: 'Nyepi',
  waisak: 'Waisak',
  imlek: 'Imlek',
};
export const schemes = { monthly: 'Bulanan', daily: 'Harian lepas', output: 'Satuan hasil' };
export const todayWib = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
export const showDate = (date) =>
  date
    ? new Date(date + 'T00:00:00Z').toLocaleDateString('id-ID', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

export function thrDeadline(date) {
  if (!validDate(date)) return '';
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

export function thrInput(person, previous) {
  return {
    code: '',
    revision: null,
    date: '',
    payDate: '',
    holiday: '',
    contract: '',
    scheme: '',
    start: person.start || '',
    end: '',
    serviceNote: '',
    extra: '',
    reason: '',
    average: '',
    averageSource: '',
    repeatSource: '',
    ...previous,
    verified: false,
  };
}

export function schedule(records) {
  const approved = records
    .filter((r) => r.status === 'approved')
    .sort((a, b) => a.details.payDate.localeCompare(b.details.payDate));
  const byMonth = new Map();
  for (const r of approved) {
    const key = r.details.payDate.slice(0, 7);
    const group = byMonth.get(key) ?? { month: key, count: 0, cents: 0 };
    group.count += 1;
    group.cents += Math.round(r.total * 100);
    byMonth.set(key, group);
  }
  const months = [...byMonth.values()].map((g) => ({
    month: g.month,
    count: g.count,
    total: g.cents / 100,
  }));
  return {
    approved,
    months,
    total: approved.length
      ? approved.reduce((n, r) => n + Math.round(r.total * 100), 0) / 100
      : null,
  };
}
