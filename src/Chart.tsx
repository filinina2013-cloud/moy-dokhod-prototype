import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { axisRub, formatRub, plural, Totals } from './model';

/** One column of the bar chart: a day of the week, or a 7-day chunk of the month (1–7, 8–14…) */
export interface Col {
  key: string;        // start date, used as selection key
  start: string;
  end: string;
  top: string;        // first label line (weekday or day range)
  bottom?: string;    // second label line (day number)
  title: string;      // spoken title and chip text
  total?: Totals;
  future: boolean;
  today: boolean;
}

interface Props {
  cols: Col[];
  selected: string | null;
  onSelect: (iso: string | null) => void;
  /** data bubble over the selected column: date and «сумма · время · ₽/ч» */
  tooltip?: { title: string; line: string } | null;
}

/** Top of the scale: 1 / 2 / 2.5 / 5 × 10ⁿ rubles, in kopecks */
function niceMax(kop: number) {
  const rub = Math.max(kop / 100, 1000);
  const p = Math.pow(10, Math.floor(Math.log10(rub)));
  return [1, 2, 2.5, 5, 10].find(s => s * p >= rub)! * p * 100;
}

/**
 * All columns always fit the width: 7 days for a week, 5 chunks for a month.
 * A tap selects a column: a tooltip with its numbers appears above it and the records list below is filtered by it.
 * A second tap (or the chip above the list) clears the selection.
 * Days without records are a dashed outline — no data, not 0 ₽.
 */
export function Chart({ cols, selected, onSelect, tooltip }: Props) {
  const isChunks = cols.some(c => c.start !== c.end);
  const max = niceMax(Math.max(0, ...cols.map(c => c.total?.kop ?? 0)));
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const selectable = cols.filter(c => !c.future).map(c => c.key);
  const todayKey = cols.find(c => c.today)?.key;
  const focusDay = selected && selectable.includes(selected) ? selected
    : todayKey && selectable.includes(todayKey) ? todayKey : selectable[selectable.length - 1];

  // tooltip: centred on the selected column, kept inside the chart
  const box = useRef<HTMLDivElement | null>(null);
  const tip = useRef<HTMLDivElement | null>(null);
  const [tipPos, setTipPos] = useState<{ left: number; arrow: number } | null>(null);
  useLayoutEffect(() => {
    const b = selected ? refs.current[selected] : null, t = tip.current, c = box.current;
    if (!tooltip || !b || !t || !c) { setTipPos(null); return; }
    const place = () => {
      const center = b.getBoundingClientRect().left + b.offsetWidth / 2 - c.getBoundingClientRect().left;
      const w = t.offsetWidth, W = c.clientWidth;
      const left = Math.max(0, Math.min(W - w, center - w / 2));
      setTipPos({ left, arrow: Math.max(12, Math.min(w - 12, center - left)) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [tooltip?.title, tooltip?.line, selected, cols.length]);

  // roving tabindex: arrows move between columns
  const move = (from: string, dir: number) => {
    const next = selectable[Math.max(0, Math.min(selectable.length - 1, selectable.indexOf(from) + dir))];
    if (!next) return;
    onSelect(next);
    refs.current[next]?.focus();
  };

  return (
    <div className={`chart ${isChunks ? 'is-chunks' : 'is-week'}`} ref={box}>
      {tooltip && (
        <div className="chart-tip" role="status" ref={tip}
          style={{ left: tipPos ? `${tipPos.left}px` : 0, visibility: tipPos ? 'visible' : 'hidden', ['--arrow' as any]: tipPos ? `${tipPos.arrow}px` : '50%' }}>
          <p className="chart-tip-title">{tooltip.title}</p>
          <p className="chart-tip-line num">{tooltip.line}</p>
        </div>
      )}
      <p className="chart-label num" aria-hidden="true">{axisRub(max)}</p>
      <div className="chart-scroller">
        <div className="bars" role="group" aria-label={isChunks ? 'Доход по неделям месяца. Стрелками можно переходить между столбцами' : 'Доход по дням. Стрелками влево и вправо можно переходить между днями'}>
          <span className="gl top" aria-hidden="true" />
          <span className="gl mid" aria-hidden="true" />
          {cols.map(c => {
            const t = c.total;
            const isSel = selected === c.key;
            const label = c.future ? `${c.title}: ещё не наступило`
              : t ? `${c.title}: ${formatRub(t.kop)}, ${t.count} ${plural(t.count, 'запись', 'записи', 'записей')}`
                : `${c.title}: нет записей`;
            return (
              <button key={c.key} type="button"
                ref={(el: HTMLButtonElement | null) => { refs.current[c.key] = el; }}
                className={`col${isSel ? ' sel' : ''}${c.future ? ' future' : ''}${c.today ? ' today' : ''}`}
                disabled={c.future} aria-pressed={c.future ? undefined : isSel} aria-label={label}
                tabIndex={c.key === focusDay ? 0 : -1}
                onClick={() => onSelect(isSel ? null : c.key)}
                onKeyDown={(e: KeyboardEvent) => {
                  if (e.key === 'ArrowRight') { e.preventDefault(); move(c.key, 1); }
                  if (e.key === 'ArrowLeft') { e.preventDefault(); move(c.key, -1); }
                  if (e.key === 'Escape' && selected) { e.preventDefault(); onSelect(null); }
                }}>
                <span className="plot">
                  {t ? <span className="bar" style={{ height: `${Math.max(3, (t.kop / max) * 100)}%` }} />
                    : !c.future ? <span className="nodata" /> : null}
                </span>
                <span className="tick" aria-hidden="true">
                  <span className={c.bottom ? 'wd' : 'dn num'}>{c.top}</span>
                  {c.bottom && <span className="dn num">{c.bottom}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
