import { useLayoutEffect, useRef, useState } from 'react';
import { Chart, Col } from './Chart';
import { IcArrowUp, IcChevronDown, IcClose, IcLeft, IcPlus, IcRight } from './icons';
import {
  comparePeriods, daysOf as daysOfPeriod, byDay, byService, dayTitle, Entry, entriesIn, formatDuration, formatPerHour, formatRub, inPeriod,
  fromISO, monthChunks, Period, periodLabel, periodPhrase, PeriodType, perHourRub, plural, rangeTitle, serviceName, sortEntries,
  sumTotals, Totals, totalsOf, WEEKDAYS, weekdayIdx,
} from './model';

interface Props {
  all: Entry[];
  period: Period;
  today: string;
  selected: string | null;
  flashId: string | null;
  onType: (t: PeriodType) => void;
  onShift: (dir: -1 | 1) => void;
  onPickPeriod: () => void;
  onOpenDate: (iso: string) => void;
  onSelect: (iso: string | null) => void;
  onAdd: (date?: string) => void;
  onEdit: (id: string) => void;
  onAll: () => void;
}

export const RECENT_DAYS = 3;

export function EntryRow({ e, flash, onEdit }: { e: Entry; flash: boolean; onEdit: (id: string) => void }) {
  return (
    <li>
      <button type="button" className={`row entry${flash ? ' flash' : ''}`} onClick={() => onEdit(e.id)}
        aria-label={`${serviceName(e.service)}: ${formatRub(e.amountKop)}, ${formatDuration(e.minutes)}. Изменить`}>
        <span className="row-main">
          <span className="row-title">{serviceName(e.service)}</span>
          <span className="row-sub num">{formatDuration(e.minutes)} · {formatPerHour(perHourRub(e.amountKop, e.minutes))}</span>
        </span>
        <span className="row-value num">{formatRub(e.amountKop)}</span>
        <span className="chev" aria-hidden="true"><IcRight size={18} /></span>
      </button>
    </li>
  );
}

export function Overview(p: Props) {
  const { all, period, today, selected } = p;
  const list = entriesIn(all, period);
  const t = totalsOf(list);
  const days = byDay(list);
  const services = byService(list);
  const nextDisabled = period.end >= today;
  const latest = sortEntries(all)[0];
  const chunks = period.type === 'month'; // a month is shown by 7-day chunks so all columns fit
  const cols: Col[] = chunks
    ? monthChunks(period).map(({ start, end }) => {
        const ds = daysOfPeriod({ ...period, start, end }).map(d => days.get(d)).filter(Boolean) as Totals[];
        const a = fromISO(start).getDate(), b = fromISO(end).getDate();
        return { key: start, start, end, top: a === b ? `${a}` : `${a}–${b}`, title: rangeTitle(start, end),
          total: ds.length ? sumTotals(ds) : undefined, future: start > today, today: start <= today && today <= end };
      })
    : daysOfPeriod(period).map(d => ({ key: d, start: d, end: d, top: WEEKDAYS[weekdayIdx(d)], bottom: String(fromISO(d).getDate()),
        title: dayTitle(d, today), total: days.get(d), future: d > today, today: d === today }));
  const selCol = selected ? cols.find(c => c.key === selected) : undefined;
  const sel = selCol?.total;
  const inSel = (iso: string) => !!selCol && iso >= selCol.start && iso <= selCol.end;
  const filtering = !!selCol;
  const allDays = [...days.entries()];
  // the overview shows the 3 latest days with records; the whole history of the period is a separate screen
  const shownDays = filtering ? allDays.filter(([iso]) => inSel(iso)) : allDays.slice(0, RECENT_DAYS);
  const more = !filtering && allDays.length > RECENT_DAYS;
  const tip = selCol ? {
    title: selCol.title,
    line: sel ? `${formatRub(sel.kop)} · ${formatDuration(sel.minutes)} · ${formatPerHour(perHourRub(sel.kop, sel.minutes))}` : 'Записей нет',
  } : null;
  const hasNoData = cols.some(c => !c.future && !c.total);
  const cmp = comparePeriods(all, period, today);
  const thisNoun = period.type === 'week' ? 'эту неделю' : 'этот месяц';

  if (!all.length) {
    return (
      <main className="screen overview" id="main">
        <h1 className="large-title">Мой доход</h1>
        <section className="empty-first" aria-labelledby="empty-title">
          <div className="empty-illus" aria-hidden="true"><span /><span /><span /></div>
          <h2 id="empty-title" className="title2">Записей пока нет</h2>
          <p className="secondary">Запишите заработок после смены: сумму, сервис и время работы. Здесь появятся итог за неделю и доход в час.</p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => p.onAdd()}>
            <IcPlus /> Добавить доход
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="screen overview" id="main">
      <h1 className="large-title">Мой доход</h1>

      <div className="period">
        <div className="segmented" role="radiogroup" aria-label="Период">
          {(['week', 'month'] as const).map(k => (
            <button key={k} type="button" role="radio" aria-checked={period.type === k}
              className={`segment${period.type === k ? ' on' : ''}`} onClick={() => p.onType(k)}>
              {k === 'week' ? 'Неделя' : 'Месяц'}
            </button>
          ))}
        </div>
        <div className="period-nav">
          <button type="button" className="icon-btn" onClick={() => p.onShift(-1)}
            aria-label={period.type === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'}><IcLeft /></button>
          <button type="button" className="period-label" aria-haspopup="dialog" aria-live="polite" onClick={p.onPickPeriod}
            aria-label={`Период: ${periodLabel(period, today)}. Выбрать период`}>
            <span className="num">{periodLabel(period, today)}</span><IcChevronDown />
          </button>
          <button type="button" className="icon-btn" onClick={() => p.onShift(1)} disabled={nextDisabled}
            aria-label={period.type === 'week' ? 'Следующая неделя' : 'Следующий месяц'}><IcRight /></button>
        </div>
      </div>

      <section className="summary" aria-label="Итог за период">
        <p className="caption">Доход {periodPhrase(period, today)}</p>
        <p className={`total num${t.count ? '' : ' is-empty'}`}>{formatRub(t.kop)}</p>
        {!t.count && <p className="footnote">Нет записей за {thisNoun}</p>}
        {cmp && (
          <p className="compare num">
            {cmp.dir > 0 && <span className="compare-ic" aria-hidden="true"><IcArrowUp /></span>}
            <span>{cmp.text}</span>
          </p>
        )}
        <dl className="metrics">
          <div><dt>Учтённое время</dt><dd className="num">{t.minutes ? formatDuration(t.minutes) : '—'}</dd></div>
          <div><dt>В среднем за час</dt><dd className="num">{formatPerHour(perHourRub(t.kop, t.minutes))}</dd></div>
        </dl>
        <button type="button" className="btn btn-primary btn-block" onClick={() => p.onAdd()}>
          <IcPlus /> Добавить доход
        </button>
      </section>

      <section className="group" aria-labelledby="days-title">
        <div className="group-head">
          <h2 id="days-title" className="headline">{chunks ? 'По неделям' : 'По дням'}</h2>
          <span className="footnote">{chunks ? 'Нажмите на столбец' : 'Нажмите на день'}</span>
        </div>
        <div className="card">
          <Chart cols={cols} selected={selected} onSelect={p.onSelect} tooltip={tip} />
          {hasNoData && (
            <p className="legend"><span className="lg-nodata" aria-hidden="true" />{chunks ? 'Нет записей за эти дни — это не 0\u00A0₽' : 'Нет записей — день не учтён, это не 0\u00A0₽'}</p>
          )}
        </div>
      </section>

      {t.count > 0 ? (
        <>

          {(shownDays.length > 0 || filtering) && (
            <section className="group" aria-labelledby="list-title">
              <div className="group-head">
                <h2 id="list-title" className="headline">{filtering ? (chunks ? 'Записи за выбранные дни' : 'Записи за день') : more ? 'Последние записи' : 'Записи'}</h2>
                <span className="footnote num">{filtering ? `${sel?.count ?? 0} из ${t.count}` : `${t.count} ${plural(t.count, 'запись', 'записи', 'записей')}`}</span>
              </div>
              {filtering && (
                <div className="chip-row">
                  <button type="button" className="filter-chip" onClick={() => p.onSelect(null)}
                    aria-label={`Убрать фильтр «${selCol!.title}» и показать все записи`}>
                    <span className="num">{selCol!.title}</span><IcClose size={16} />
                  </button>
                </div>
              )}
              {filtering && !shownDays.length && (
                <div className="empty-filter">
                  <p className="secondary">Записей за {chunks ? 'эти дни' : 'этот день'} нет</p>
                  {!chunks && (
                    <button type="button" className="btn btn-tinted btn-block" onClick={() => p.onAdd(selected!)}>
                      <IcPlus size={20} /> Добавить за этот день
                    </button>
                  )}
                </div>
              )}
              {shownDays.map(([iso, d]) => (
                <div key={iso} className="day-group">
                  <h3 className="group-label"><span>{dayTitle(iso, today)}</span><span className="num">{formatRub(d.kop)}</span></h3>
                  <ul className="card list">
                    {d.entries.map(e => <EntryRow key={e.id} e={e} flash={p.flashId === e.id} onEdit={p.onEdit} />)}
                  </ul>
                </div>
              ))}
              {more && (
                <button type="button" className="all-btn" onClick={p.onAll}>
                  <span>Все записи за {period.type === 'week' ? 'неделю' : 'месяц'}</span>
                  <span className="all-count num">{t.count}</span>
                  <IcRight size={18} />
                </button>
              )}
            </section>
          )}

          <section className="group" aria-labelledby="svc-title">
            <div className="group-head">
              <h2 id="svc-title" className="headline">По сервисам</h2>
              <span className="footnote">за {period.type === 'week' ? 'неделю' : 'месяц'}</span>
            </div>
            <ServiceTable rows={services} />
          </section>

        </>
      ) : (
        <section className="card empty-period">
          <h2 className="headline">Записей за {thisNoun} нет</h2>
          <p className="secondary">Дни без записей не считаются нулевым заработком — данных просто нет.</p>
          {latest && !inPeriod(period, latest.date) && (
            <button type="button" className="btn btn-tinted btn-block" onClick={() => p.onOpenDate(latest.date)}>
              Открыть период с последней записью
            </button>
          )}
        </section>
      )}
    </main>
  );
}

/** Reference table, not a list: no rows to tap. If columns stop fitting (narrow screen, large text), rows stack. */
function ServiceTable({ rows }: { rows: { service: Entry['service']; kop: number; minutes: number }[] }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const check = () => {
      const t = el.querySelector('table') as HTMLTableElement;
      el.classList.remove('is-stacked');
      const over = t.scrollWidth > el.clientWidth + 1;
      if (stacked !== over) setStacked(over);
      if (over) el.classList.add('is-stacked');
    };
    check();
    const ro = new ResizeObserver(check); ro.observe(el); ro.observe(el.querySelector('table')!); return () => ro.disconnect();
  }, [rows, stacked]);
  return (
    <div ref={box} className={`card svc-card${stacked ? ' is-stacked' : ''}`}>
      <table className="svc-table">
        <caption className="sr-only">Доход, часы работы и доход в час по сервисам</caption>
        <thead>
          <tr><th scope="col">Сервис</th><th scope="col">Доход, ₽</th><th scope="col">Часы</th><th scope="col">₽/ч</th></tr>
        </thead>
        <tbody>
          {rows.map(s => (
            <tr key={s.service}>
              <th scope="row">{serviceName(s.service)}</th>
              <td className="num">{formatRub(s.kop).replace(/\u00A0₽$/, '')}<span className="svc-unit">{'\u00A0₽'}</span></td>
              <td className="num"><span className="svc-short" aria-hidden="true">{Math.floor(s.minutes / 60)}{'\u00A0ч'}{s.minutes % 60 ? `\u00A0${s.minutes % 60}` : ''}</span><span className="svc-long">{formatDuration(s.minutes)}</span></td>
              <td className="num">{formatPerHour(perHourRub(s.kop, s.minutes)).replace(/\u00A0?₽\/ч$/, '')}<span className="svc-unit">{'\u00A0₽/ч'}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
