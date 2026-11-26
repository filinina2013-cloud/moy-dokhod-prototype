// localStorage persistence and demo data. Demo dates are built relative to today,
// so the prototype always opens on a current week that has data.
import { addDays, Entry, ServiceId, todayISO, weekdayIdx } from './model';

const KEY = 'my-income-prototype:v1';

export interface Stored { entries: Entry[]; lastService: ServiceId | null }

export type Scenario = 'full' | 'one' | 'empty';

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}

export function demoEntries(scenario: Scenario, today = todayISO()): Entry[] {
  if (scenario === 'empty') return [];
  if (scenario === 'one') {
    return [{ id: 'demo_one', service: 'ya-eda', date: today, amountKop: 3_250_00, minutes: 5 * 60 + 15, createdAt: 1 }];
  }
  const r = rng(20261126);
  const out: Entry[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  // ~6 weeks of history. Sundays and a few random days are days off (no records).
  for (let back = 41; back >= 0; back--) {
    const date = addDays(today, -back);
    const wd = weekdayIdx(date);
    if (wd === 6 || (back > 0 && r() < 0.16)) continue;
    const shifts = back === 0 ? 1 : r() < 0.45 ? 2 : 1;
    const used = new Set<ServiceId>();
    for (let i = 0; i < shifts; i++) {
      let service: ServiceId = pick<ServiceId>(['ya-eda', 'ya-eda', 'ya-dostavka', 'kuper', 'samokat', 'vkusvill']);
      while (used.has(service)) service = pick<ServiceId>(['ya-eda', 'ya-dostavka', 'kuper', 'samokat']);
      used.add(service);
      const minutes = (shifts === 2 ? 150 : 270) + Math.round(r() * 8) * 15;
      const rate = { 'ya-eda': 560, 'ya-dostavka': 610, kuper: 640, samokat: 520, vkusvill: 500, other: 450 }[service];
      const rub = Math.round((minutes / 60) * rate * (0.82 + r() * 0.36) / 10) * 10;
      out.push({ id: `demo_${back}_${i}`, service, date, amountKop: rub * 100, minutes, createdAt: 1000 - back * 10 + i });
    }
  }
  // One «Другое» record (a one-off job outside the listed services), on a working day four weeks ago.
  const od = addDays(today, -29);
  out.push({ id: 'demo_other', service: 'other', date: od, amountKop: 1_200_00, minutes: 2 * 60 + 30, createdAt: 1 });
  return out;
}

export function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as Stored;
      if (Array.isArray(s.entries)) return { entries: s.entries, lastService: s.lastService ?? null };
    }
  } catch { /* storage unavailable: fall back to demo data in memory */ }
  return { entries: demoEntries('full'), lastService: null };
}

export function save(s: Stored) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore: prototype keeps working in memory */ }
}
