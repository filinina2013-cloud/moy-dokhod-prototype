// Data model, date helpers, calculations, formatting and validation.
// Pure functions only, so the same rules drive every number on screen and the tests.

export type ServiceId = 'ya-eda' | 'ya-dostavka' | 'kuper' | 'samokat' | 'vkusvill' | 'other';

export interface Service { id: ServiceId; name: string; short: string }

export const SERVICES: Service[] = [
  { id: 'ya-eda', name: 'Яндекс Еда', short: 'ЯЕ' },
  { id: 'ya-dostavka', name: 'Яндекс Доставка', short: 'ЯД' },
  { id: 'kuper', name: 'Купер', short: 'К' },
  { id: 'samokat', name: 'Самокат', short: 'С' },
  { id: 'vkusvill', name: 'ВкусВилл', short: 'В' },
  { id: 'other', name: 'Другое', short: '•' },
];

export const serviceName = (id: ServiceId) => SERVICES.find(s => s.id === id)?.name ?? 'Другое';

export interface Entry {
  id: string;
  service: ServiceId;
  date: string;       // YYYY-MM-DD, local
  amountKop: number;  // integer kopecks, >= 0
  minutes: number;    // integer, 1..1440
  createdAt: number;
}

export type PeriodType = 'week' | 'month';
export interface Period { type: PeriodType; start: string; end: string }

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso: string, n: number) => { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const todayISO = () => toISO(new Date());

export function periodFor(type: PeriodType, anchor: string): Period {
  const d = fromISO(anchor);
  if (type === 'week') {
    const shift = (d.getDay() + 6) % 7; // Monday = 0
    const start = addDays(anchor, -shift);
    return { type, start, end: addDays(start, 6) };
  }
  const start = toISO(new Date(d.getFullYear(), d.getMonth(), 1));
  const end = toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return { type, start, end };
}

export function shiftPeriod(p: Period, dir: -1 | 1): Period {
  if (p.type === 'week') return periodFor('week', addDays(p.start, 7 * dir));
  const d = fromISO(p.start);
  return periodFor('month', toISO(new Date(d.getFullYear(), d.getMonth() + dir, 1)));
}

export const inPeriod = (p: Period, iso: string) => iso >= p.start && iso <= p.end;

export function daysOf(p: Period): string[] {
  const out: string[] = [];
  for (let d = p.start; d <= p.end; d = addDays(d, 1)) out.push(d);
  return out;
}

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_SHORT = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
export const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const WEEKDAYS_FULL = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

export const weekdayIdx = (iso: string) => (fromISO(iso).getDay() + 6) % 7;

/** "26 ноября", plus year when it differs from the current one */
export function dayLabel(iso: string, today = todayISO()) {
  const d = fromISO(iso);
  const base = `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  return d.getFullYear() === fromISO(today).getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** "Сегодня, 26 ноября" / "Вчера, 25 ноября" / "Пн, 23 ноября" */
export function dayTitle(iso: string, today = todayISO()) {
  const rel = iso === today ? 'Сегодня' : iso === addDays(today, -1) ? 'Вчера' : WEEKDAYS[weekdayIdx(iso)];
  return `${rel}, ${dayLabel(iso, today)}`;
}

export const weekdayFull = (iso: string) => WEEKDAYS_FULL[weekdayIdx(iso)];

export function periodLabel(p: Period, today = todayISO()) {
  const s = fromISO(p.start), e = fromISO(p.end);
  const thisYear = fromISO(today).getFullYear();
  if (p.type === 'month') return `${MONTHS_NOM[s.getMonth()]} ${s.getFullYear()}`;
  const yr = e.getFullYear() !== thisYear ? ` ${e.getFullYear()}` : '';
  if (s.getMonth() === e.getMonth()) return `${s.getDate()}–${e.getDate()} ${MONTHS_GEN[e.getMonth()]}${yr}`;
  return `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]} – ${e.getDate()} ${MONTHS_SHORT[e.getMonth()]}${yr}`;
}

/** "за неделю", "за эту неделю", "в ноябре" */
export function periodPhrase(p: Period, today = todayISO()) {
  if (p.type === 'week') return inPeriod(p, today) ? 'за эту неделю' : 'за неделю';
  return `в ${MONTHS_PREP[fromISO(p.start).getMonth()]}`;
}

/* ---------- calculations ---------- */

export interface Totals { kop: number; minutes: number; count: number }

export const totalsOf = (list: Entry[]): Totals =>
  list.reduce((t, e) => ({ kop: t.kop + e.amountKop, minutes: t.minutes + e.minutes, count: t.count + 1 }), { kop: 0, minutes: 0, count: 0 });

/** Rubles per hour = total income / total hours. Never an average of per-entry rates. null when time is 0. */
export const perHourRub = (kop: number, minutes: number): number | null =>
  minutes > 0 ? (kop / 100) / (minutes / 60) : null;

export const entriesIn = (list: Entry[], p: Period) => list.filter(e => inPeriod(p, e.date));

export const sortEntries = (list: Entry[]) =>
  [...list].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));

export function byDay(list: Entry[]): Map<string, Totals & { entries: Entry[] }> {
  const m = new Map<string, Totals & { entries: Entry[] }>();
  for (const e of sortEntries(list)) {
    const cur = m.get(e.date) ?? { kop: 0, minutes: 0, count: 0, entries: [] };
    m.set(e.date, { kop: cur.kop + e.amountKop, minutes: cur.minutes + e.minutes, count: cur.count + 1, entries: [...cur.entries, e] });
  }
  return m;
}

export function byService(list: Entry[]): (Totals & { service: ServiceId })[] {
  const m = new Map<ServiceId, Totals>();
  for (const e of list) {
    const cur = m.get(e.service) ?? { kop: 0, minutes: 0, count: 0 };
    m.set(e.service, { kop: cur.kop + e.amountKop, minutes: cur.minutes + e.minutes, count: cur.count + 1 });
  }
  return [...m.entries()].map(([service, t]) => ({ service, ...t }))
    .sort((a, b) => Number(a.service === 'other') - Number(b.service === 'other') || b.kop - a.kop || b.minutes - a.minutes);
}

/* ---------- formatting ---------- */

const NBSP = ' ';
const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

export function formatRub(kop: number) {
  const rub = Math.floor(kop / 100), k = kop % 100;
  return `${group(rub)}${k ? ',' + pad(k) : ''}${NBSP}₽`;
}

export const formatPerHour = (v: number | null) => (v === null ? '—' : `${group(Math.round(v))}${NBSP}₽/ч`);

export function formatDuration(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m}${NBSP}мин`;
  return m ? `${h}${NBSP}ч${NBSP}${m}${NBSP}мин` : `${h}${NBSP}ч`;
}

export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

/** compact axis label: 12 400 ₽ → "12,4 тыс." */
export function compactRub(kop: number) {
  const r = kop / 100;
  if (r >= 1000) return `${(Math.round(r / 100) / 10).toString().replace('.', ',')}${NBSP}тыс.`;
  return `${Math.round(r)}${NBSP}₽`;
}

/** Chart axis value: «20 тыс. ₽», «2,5 тыс. ₽», «500 ₽». */
export function axisRub(kop: number) {
  const r = kop / 100;
  if (r >= 1000) return `${String(Math.round(r / 10) / 100).replace('.', ',')}${NBSP}тыс.${NBSP}₽`;
  return `${Math.round(r)}${NBSP}₽`;
}

/* ---------- form parsing & validation ---------- */

export interface Draft {
  id: string;
  amount: string;   // raw text as typed
  service: ServiceId | null;
  date: string;     // YYYY-MM-DD or ''
  hours: string;
  minutes: string;
}

export type FieldErrors = Partial<Record<'amount' | 'service' | 'date' | 'duration' | 'hours' | 'minutes', string>>;

export const MAX_AMOUNT_KOP = 1_000_000_00;

/** Parses "3 200,5" / "3200.50" into kopecks. Returns error text instead of a number when invalid. */
export function parseAmount(raw: string): { kop: number } | { error: string } | null {
  const s = raw.replace(/[\s  ]/g, '');
  if (!s) return null;
  if (s.includes('-')) return { error: 'Сумма не может быть отрицательной' };
  if (!/^\d*([.,]\d*)?$/.test(s) || s === ',' || s === '.') return { error: 'Введите сумму цифрами, например 2 500 или 2 500,50' };
  const [int, frac = ''] = s.split(/[.,]/);
  if (frac.length > 2) return { error: 'Укажите не больше двух знаков после запятой' };
  const kop = Number(int || '0') * 100 + Number((frac + '00').slice(0, 2));
  if (kop > MAX_AMOUNT_KOP) return { error: 'Сумма слишком большая: максимум 1 000 000 ₽' };
  return { kop };
}

const intOrNull = (s: string) => (s.trim() === '' ? null : /^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** total minutes or null when no valid duration yet */
export function parseDuration(hours: string, minutes: string): { minutes: number } | { error: string; field: 'hours' | 'minutes' | 'duration' } | null {
  const h = intOrNull(hours), m = intOrNull(minutes);
  if (h === null && m === null) return null;
  if (Number.isNaN(h)) return { error: 'Часы — целым числом от 0 до 24', field: 'hours' };
  if (Number.isNaN(m)) return { error: 'Минуты — целым числом от 0 до 59', field: 'minutes' };
  if ((m ?? 0) > 59) return { error: 'Минуты — от 0 до 59', field: 'minutes' };
  if ((h ?? 0) > 24) return { error: 'Не больше 24 часов', field: 'hours' };
  const total = (h ?? 0) * 60 + (m ?? 0);
  if (total === 0) return { error: 'Время работы должно быть больше нуля', field: 'duration' };
  if (total > 24 * 60) return { error: 'Не больше 24 часов', field: 'duration' };
  return { minutes: total };
}

export function validate(d: Draft, today = todayISO()): { errors: FieldErrors; entry?: Omit<Entry, 'createdAt'> } {
  const errors: FieldErrors = {};
  const amount = parseAmount(d.amount);
  if (amount === null) errors.amount = 'Укажите сумму — можно 0';
  else if ('error' in amount) errors.amount = amount.error;

  if (!d.service) errors.service = 'Выберите сервис';

  if (!d.date) errors.date = 'Выберите дату';
  else if (d.date > today) errors.date = 'Будущую дату выбрать нельзя';

  const dur = parseDuration(d.hours, d.minutes);
  if (dur === null) errors.duration = 'Укажите, сколько вы работали';
  else if ('error' in dur) { errors.duration = dur.error; if (dur.field !== 'duration') errors[dur.field] = dur.error; }

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    entry: {
      id: d.id, service: d.service!, date: d.date,
      amountKop: (amount as { kop: number }).kop, minutes: (dur as { minutes: number }).minutes,
    },
  };
}

/** Live preview of ₽/ч while typing; null → show "—" */
export function previewPerHour(d: Draft): number | null {
  const a = parseAmount(d.amount), dur = parseDuration(d.hours, d.minutes);
  if (!a || 'error' in a || !dur || 'error' in dur) return null;
  return perHourRub(a.kop, dur.minutes);
}

export function draftFromEntry(e: Entry): Draft {
  const rub = Math.floor(e.amountKop / 100), k = e.amountKop % 100;
  return {
    id: e.id, service: e.service, date: e.date,
    amount: `${group(rub)}${k ? ',' + pad(k) : ''}`,
    hours: String(Math.floor(e.minutes / 60)), minutes: String(e.minutes % 60),
  };
}

export const sameDraft = (a: Draft, b: Draft) =>
  (['amount', 'service', 'date', 'hours', 'minutes'] as const).every(k => String(a[k] ?? '').replace(/\s/g, '') === String(b[k] ?? '').replace(/\s/g, ''));

export const newId = () => `e_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/** «8–14 ноября», «29–30 ноября», «1 ноября» */
/** Heading the period belongs to in the period picker: month of a week (by most of its days), year of a month. */
export function periodGroup(p: Period) {
  if (p.type === 'month') return String(fromISO(p.start).getFullYear());
  const thu = fromISO(addDays(p.start, 3));
  return `${MONTHS_NOM[thu.getMonth()]}${thu.getFullYear() !== new Date().getFullYear() ? ` ${thu.getFullYear()}` : ''}`;
}

export function rangeTitle(start: string, end: string) {
  const a = fromISO(start), b = fromISO(end);
  if (start === end) return `${a.getDate()}\u00A0${MONTHS_GEN[a.getMonth()]}`;
  if (a.getMonth() !== b.getMonth()) return `${a.getDate()}\u00A0${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()}\u00A0${MONTHS_SHORT[b.getMonth()]}`;
  return `${a.getDate()}–${b.getDate()}\u00A0${MONTHS_GEN[b.getMonth()]}`;
}

const dayDiff = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);

export interface Comparison { deltaKop: number; hasPrev: boolean; text: string; dir: -1 | 0 | 1 }

/**
 * Income compared with the previous period of the same type.
 * Current (unfinished) period → same number of days from the start of the previous one («к этому же дню»).
 * Finished period → whole previous period. No records before → no comparison with zero.
 */
export function comparePeriods(all: Entry[], p: Period, today: string): Comparison | null {
  const prev = shiftPeriod(p, -1);
  const partial = inPeriod(p, today);
  const curEnd = partial ? today : p.end;
  const prevEndRaw = partial ? addDays(prev.start, dayDiff(p.start, today)) : prev.end;
  const prevEnd = prevEndRaw > prev.end ? prev.end : prevEndRaw;
  const cur = totalsOf(entriesIn(all, { ...p, end: curEnd }));
  if (!cur.count) return null;
  const before = totalsOf(entriesIn(all, { ...prev, end: prevEnd }));
  const whole = prevEnd === prev.end && prev.type === 'month';
  const where = whole ? `в\u00A0${MONTHS_PREP[fromISO(prev.start).getMonth()]}` : `за\u00A0${rangeTitle(prev.start, prevEnd)}`;
  if (!before.count) return { deltaKop: 0, hasPrev: false, dir: 0, text: `${whole ? 'В' : 'За'}\u00A0${whole ? MONTHS_PREP[fromISO(prev.start).getMonth()] : rangeTitle(prev.start, prevEnd)} записей нет — сравнить не с чем` };
  const d = cur.kop - before.kop;
  if (d === 0) return { deltaKop: 0, hasPrev: true, dir: 0, text: `Столько же, сколько ${where}` };
  if (d > 0) return { deltaKop: d, hasPrev: true, dir: 1, text: `На ${formatRub(d)} больше, чем ${where}` };
  // less than before: a neutral fact without an arrow or «меньше» — the courier still sees both numbers
  return { deltaKop: d, hasPrev: true, dir: -1, text: `${where[0].toUpperCase()}${where.slice(1)} было ${formatRub(before.kop)}` };
}

/** Month split into 7-day chunks from the 1st: 1–7, 8–14, 15–21, 22–28, 29–end */
export function monthChunks(p: Period): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  for (let s = p.start; s <= p.end; s = addDays(s, 7)) {
    const e = addDays(s, 6);
    out.push({ start: s, end: e > p.end ? p.end : e });
  }
  return out;
}

export const sumTotals = (list: Totals[]): Totals =>
  list.reduce((a, t) => ({ kop: a.kop + t.kop, minutes: a.minutes + t.minutes, count: a.count + t.count }), { kop: 0, minutes: 0, count: 0 });
