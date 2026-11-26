import assert from 'node:assert/strict';
import {
  comparePeriods, periodGroup, byDay, byService, Draft, entriesIn, Entry, formatDuration, formatPerHour, formatRub, parseAmount, parseDuration,
  perHourRub, periodFor, periodLabel, previewPerHour, shiftPeriod, totalsOf, validate,
} from '../src/model';
import { demoEntries } from '../src/store';

let n = 0;
const test = (name: string, fn: () => void) => { fn(); n++; console.log('✓', name); };
const E = (p: Partial<Entry>): Entry => ({ id: Math.random().toString(), service: 'ya-eda', date: '2026-11-26', amountKop: 0, minutes: 60, createdAt: 0, ...p });
const T = '2026-11-26'; // Thursday

test('week starts Monday, month covers all days', () => {
  assert.deepEqual(periodFor('week', T), { type: 'week', start: '2026-11-23', end: '2026-11-29' });
  assert.deepEqual(periodFor('week', '2026-11-29'), { type: 'week', start: '2026-11-23', end: '2026-11-29' });
  assert.deepEqual(periodFor('month', T), { type: 'month', start: '2026-11-01', end: '2026-11-30' });
  assert.deepEqual(shiftPeriod(periodFor('week', T), -1).start, '2026-11-16');
  assert.deepEqual(shiftPeriod(periodFor('month', '2026-01-15'), -1), { type: 'month', start: '2025-12-01', end: '2025-12-31' });
  assert.equal(periodLabel(periodFor('week', '2026-12-01'), T), '30 нояб. – 6 дек.');
});

test('average per hour = total income / total hours, not mean of rates', () => {
  const list = [E({ amountKop: 100000, minutes: 60 }), E({ amountKop: 100000, minutes: 240 })];
  const t = totalsOf(list);
  assert.equal(t.kop, 200000);
  assert.equal(t.minutes, 300);
  assert.equal(perHourRub(t.kop, t.minutes), 400); // 2000 ₽ / 5 h; mean of rates would be 625
  assert.equal(perHourRub(0, 0), null);
  assert.equal(formatPerHour(null), '—');
});

test('per-service and per-day sums use the same records', () => {
  const list = [E({ service: 'kuper', amountKop: 50000, minutes: 90 }), E({ service: 'kuper', amountKop: 30000, minutes: 30, date: '2026-11-25' }), E({ amountKop: 10000, minutes: 60 })];
  const s = byService(list);
  assert.equal(s[0].service, 'kuper');
  assert.equal(s[0].kop, 80000);
  assert.equal(perHourRub(s[0].kop, s[0].minutes), 400);
  const d = byDay(list);
  assert.equal(d.get('2026-11-26')!.kop, 60000);
  assert.equal([...d.values()].reduce((a, x) => a + x.kop, 0), totalsOf(list).kop);
  assert.equal(byService(list).reduce((a, x) => a + x.kop, 0), totalsOf(list).kop);
});

test('period filter excludes neighbours', () => {
  const list = [E({ date: '2026-11-22' }), E({ date: '2026-11-23' }), E({ date: '2026-11-29' }), E({ date: '2026-11-30' })];
  assert.equal(entriesIn(list, periodFor('week', T)).length, 2);
});

test('amount parsing: comma, spaces, zero, negatives', () => {
  assert.deepEqual(parseAmount('3 200,5'), { kop: 320050 });
  assert.deepEqual(parseAmount('3200.05'), { kop: 320005 });
  assert.deepEqual(parseAmount('0'), { kop: 0 });
  assert.deepEqual(parseAmount('12,'), { kop: 1200 });
  assert.equal(parseAmount(''), null);
  assert.ok('error' in (parseAmount('-5') as object));
  assert.ok('error' in (parseAmount('1,234') as object));
  assert.ok('error' in (parseAmount('abc') as object));
  assert.ok('error' in (parseAmount('1000001') as object));
  assert.equal(formatRub(320050), '3 200,50 ₽');
});

test('duration rules', () => {
  assert.deepEqual(parseDuration('5', '15'), { minutes: 315 });
  assert.deepEqual(parseDuration('', '45'), { minutes: 45 });
  assert.deepEqual(parseDuration('24', '0'), { minutes: 1440 });
  assert.equal(parseDuration('', ''), null);
  assert.equal((parseDuration('0', '0') as any).field, 'duration');
  assert.equal((parseDuration('3', '60') as any).field, 'minutes');
  assert.equal((parseDuration('25', '') as any).field, 'hours');
  assert.equal((parseDuration('24', '1') as any).field, 'duration');
  assert.equal(formatDuration(315), '5\u00A0ч\u00A015\u00A0мин');
});

test('validation: required fields, future date, live preview never divides by zero', () => {
  const base: Draft = { id: 'x', amount: '', service: null, date: T, hours: '', minutes: '' };
  const r = validate(base, T);
  assert.deepEqual(Object.keys(r.errors).sort(), ['amount', 'duration', 'service']);
  assert.ok(validate({ ...base, date: '2026-11-27' }, T).errors.date);
  assert.ok(validate({ ...base, date: '' }, T).errors.date);
  const ok = validate({ ...base, amount: '0', service: 'kuper', hours: '2' }, T);
  assert.deepEqual(ok.entry, { id: 'x', service: 'kuper', date: T, amountKop: 0, minutes: 120 });
  assert.equal(previewPerHour({ ...base, amount: '1000', hours: '0', minutes: '0' }), null);
  assert.equal(previewPerHour({ ...base, amount: '1000', hours: '', minutes: '' }), null);
  assert.equal(previewPerHour({ ...base, amount: '1000', hours: '2', minutes: '' }), 500);
});

test('demo data: no future dates, valid values, today has a record', () => {
  const d = demoEntries('full', T);
  assert.ok(d.length > 20);
  assert.ok(d.every(e => e.date <= T && e.minutes > 0 && e.minutes <= 1440 && e.amountKop >= 0));
  assert.ok(d.some(e => e.date === T));
  assert.equal(new Set(d.map(e => e.id)).size, d.length);
});

test('comparison with the previous period', () => {
  const list = [E({ date: '2026-11-23', amountKop: 300000 }), E({ date: '2026-11-26', amountKop: 100000 }),
    E({ date: '2026-11-16', amountKop: 150000 }), E({ date: '2026-11-19', amountKop: 50000 }), E({ date: '2026-11-21', amountKop: 900000 })];
  // current week up to Thursday vs Mon–Thu of the previous week (Saturday 21st is not counted)
  const c = comparePeriods(list, periodFor('week', T), T)!;
  assert.equal(c.deltaKop, 200000); assert.equal(c.dir, 1);
  assert.equal(c.text, 'На 2\u00A0000\u00A0₽ больше, чем за\u00A016–19\u00A0ноября');
  // finished week vs the whole week before it: no records there → no comparison with zero
  const p = comparePeriods(list, periodFor('week', '2026-11-16'), T)!;
  assert.equal(p.hasPrev, false); assert.match(p.text, /записей нет/);
  // finished month vs whole previous month
  const m = comparePeriods([E({ date: '2026-10-05', amountKop: 100 }), E({ date: '2026-09-30', amountKop: 300 })], periodFor('month', '2026-10-01'), T)!;
  assert.equal(m.text, 'В\u00A0сентябре было 3\u00A0₽'); assert.equal(m.dir, -1);
  // current month on the 31st vs a 30-day month: window is clipped to the previous month
  const q = comparePeriods([E({ date: '2026-12-31', amountKop: 100 }), E({ date: '2026-11-30', amountKop: 100 })], periodFor('month', '2026-12-31'), '2026-12-31')!;
  assert.equal(q.dir, 0); assert.match(q.text, /Столько же/);
  assert.equal(comparePeriods([], periodFor('week', T), T), null);
  // period picker groups: a week goes to the month that has most of its days
  assert.equal(periodGroup(periodFor('week', '2026-10-28')), 'Октябрь');
  assert.equal(periodGroup(periodFor('week', '2026-11-30')), 'Декабрь');
  assert.equal(periodGroup(periodFor('month', '2025-12-01')), '2025');
});

console.log(`\n${n} groups passed`);
