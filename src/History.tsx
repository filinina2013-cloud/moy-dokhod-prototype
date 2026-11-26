import { useEffect, useRef } from 'react';
import { EntryRow } from './Overview';
import { IcLeft } from './icons';
import { byDay, dayTitle, Entry, entriesIn, formatRub, Period, periodLabel, plural, totalsOf } from './model';
import type { Host } from './host';

/** All records of the selected period. Opened from «Все записи» on the overview; Back returns to the overview. */
export function History({ all, period, today, flashId, host, scrollRef, onEdit, onBack }: {
  all: Entry[]; period: Period; today: string; flashId: string | null; host: Host;
  scrollRef: { current: HTMLDivElement | null }; onEdit: (id: string) => void; onBack: () => void;
}) {
  const list = entriesIn(all, period);
  const t = totalsOf(list);
  const days = [...byDay(list).entries()];
  const backRef = useRef(onBack); backRef.current = onBack;
  useEffect(() => {
    if (!host.native) return;
    host.setBack(() => backRef.current());
    return () => host.setBack(null);
  }, [host]);
  const label = periodLabel(period, today);
  return (
    <>
      {!host.native && (
        <header className="navbar">
          <button type="button" className="nav-back" onClick={onBack} aria-label="Назад к обзору «Мой доход»"><IcLeft size={22} /></button>
          <h1 className="nav-title" aria-hidden="true">Все записи</h1>
          <span className="nav-side" aria-hidden="true" />
        </header>
      )}
      <div className="app-scroll" ref={(el: HTMLDivElement | null) => { scrollRef.current = el; }}>
        <main className="screen history">
          <div>
            <h1 className={host.native ? 'title1' : 'sr-only'}>Все записи</h1>
            <p className="history-sub num">{label} · {t.count} {plural(t.count, 'запись', 'записи', 'записей')} · {formatRub(t.kop)}</p>
          </div>
          {days.map(([iso, d]) => (
            <div key={iso} className="day-group">
              <h2 className="group-label"><span>{dayTitle(iso, today)}</span><span className="num">{formatRub(d.kop)}</span></h2>
              <ul className="card list">
                {d.entries.map(e => <EntryRow key={e.id} e={e} flash={flashId === e.id} onEdit={onEdit} />)}
              </ul>
            </div>
          ))}
        </main>
      </div>
    </>
  );
}
