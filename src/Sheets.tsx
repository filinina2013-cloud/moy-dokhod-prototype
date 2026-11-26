import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { PopupParams } from './host';
import { IcCheck } from './icons';
import { Period, periodFor, periodGroup, periodLabel, ServiceId, SERVICES, shiftPeriod } from './model';

function useFocusTrap(open: boolean) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>('button');
    first?.focus({ preventScroll: true });
    return () => { prev?.focus?.(); };
  }, [open]);
  const trap = (e: KeyboardEvent, onEsc: () => void) => {
    if (e.key === 'Escape') { e.preventDefault(); onEsc(); return; }
    if (e.key !== 'Tab' || !box.current) return;
    const f = [...box.current.querySelectorAll<HTMLElement>('button')];
    const i = f.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  };
  return { box, trap };
}

/** iOS sheet: grabber, Cancel on the leading edge, list with a checkmark. Swipe down, Cancel or Esc dismiss. */
export function ServiceSheet({ value, onPick, onClose }: { value: ServiceId | null; onPick: (s: ServiceId) => void; onClose: () => void }) {
  const { box, trap } = useFocusTrap(true);
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const down = (e: PointerEvent) => { start.current = e.clientY; (e.currentTarget as Element).setPointerCapture?.((e as any).pointerId); };
  const move = (e: PointerEvent) => { if (start.current !== null) setDy(Math.max(0, e.clientY - start.current)); };
  const up = () => { if (start.current === null) return; start.current = null; if (dy > 90) onClose(); else setDy(0); };

  return (
    <div className="scrim" onClick={(e: any) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" ref={box}
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
        onKeyDown={(e: KeyboardEvent) => trap(e, onClose)}>
        <div className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <span className="grabber" aria-hidden="true" />
          <div className="sheet-bar">
            <button type="button" className="text-btn bar-btn" onClick={onClose}>Отмена</button>
            <h2 id="sheet-title" className="sheet-title">Сервис</h2>
            <span className="bar-btn" aria-hidden="true" />
          </div>
        </div>
        <div className="sheet-body"><ul className="card list" role="listbox" aria-label="Сервисы">
          {SERVICES.map(s => {
            const on = value === s.id;
            return (
              <li key={s.id}>
                <button type="button" role="option" aria-selected={on} className={`row option${on ? ' on' : ''}`}
                  data-autofocus={on ? '' : undefined} onClick={() => onPick(s.id)}>
                  <span className="row-title">{s.name}</span>
                  <span className="check" aria-hidden="true">{on && <IcCheck size={20} />}</span>
                </button>
              </li>
            );
          })}
        </ul></div>
      </div>
    </div>
  );
}

/** Web version of an iOS action sheet: actions on top (destructive first), Cancel separately at the bottom. */
export function ActionSheet({ p, onResult }: { p: PopupParams; onResult: (id: string | null) => void }) {
  const { box, trap } = useFocusTrap(true);
  const cancel = p.buttons.find(b => b.style === 'cancel');
  const actions = p.buttons.filter(b => b !== cancel).sort((a, b) => (a.style === 'destructive' ? -1 : b.style === 'destructive' ? 1 : 0));
  return (
    <div className="scrim" onClick={(e: any) => { if (e.target === e.currentTarget) onResult(cancel?.id ?? null); }}>
      <div className="action-sheet" role="alertdialog" aria-modal="true" aria-labelledby="as-title" aria-describedby="as-msg"
        ref={box} onKeyDown={(e: KeyboardEvent) => trap(e, () => onResult(cancel?.id ?? null))}>
        <div className="as-group">
          <div className="as-head">
            {p.title && <p id="as-title" className="as-title">{p.title}</p>}
            <p id="as-msg" className="as-msg">{p.message}</p>
          </div>
          {actions.map(b => (
            <button key={b.id} type="button" className={`as-btn${b.style === 'destructive' ? ' destructive' : ''}`} onClick={() => onResult(b.id)}>{b.text}</button>
          ))}
        </div>
        {cancel && <button type="button" className="as-btn as-cancel" data-autofocus="" onClick={() => onResult(cancel.id)}>{cancel.text}</button>}
      </div>
    </div>
  );
}

/** Demo shell only: imitation of Telegram's native popup (showPopup), drawn over the whole phone. */
export function TgPopup({ p, onResult }: { p: PopupParams; onResult: (id: string | null) => void }) {
  const { box, trap } = useFocusTrap(true);
  const cancel = p.buttons.find(b => b.style === 'cancel');
  return (
    <div className="tg-scrim">
      <div className="tg-popup" role="alertdialog" aria-modal="true" aria-label={p.title ?? 'Подтверждение'} ref={box}
        onKeyDown={(e: KeyboardEvent) => trap(e, () => onResult(cancel?.id ?? null))}>
        <span className="tg-native-tag">Нативный попап Telegram</span>
        {p.title && <p className="tg-popup-title">{p.title}</p>}
        <p className="tg-popup-msg">{p.message}</p>
        <div className={`tg-popup-btns${p.buttons.length > 2 ? ' stacked' : ''}`}>
          {p.buttons.map(b => (
            <button key={b.id} type="button" className={b.style === 'destructive' ? 'destructive' : b.style === 'cancel' ? 'cancel' : ''}
              data-autofocus={b.style === 'cancel' ? '' : undefined} onClick={() => onResult(b.id)}>{b.text}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Period picker: quick action for the current period + recent periods with a checkmark. */
export function PeriodSheet({ period, today, onPick, onClose }: {
  period: Period; today: string; onPick: (p: Period) => void; onClose: () => void;
}) {
  const { box, trap } = useFocusTrap(true);
  const current = periodFor(period.type, today);
  const list: Period[] = [];
  for (let p = current, i = 0; i < 12; i++, p = shiftPeriod(p, -1)) list.push(p);
  const isWeek = period.type === 'week';
  // divide the list where a new month (weeks) or year (months) begins
  const groups: [string, Period[]][] = [];
  for (const p of list) { const g = periodGroup(p); const last = groups[groups.length - 1]; if (last && last[0] === g) last[1].push(p); else groups.push([g, [p]]); }
  return (
    <div className="scrim" onClick={(e: any) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="period-title" ref={box}
        onKeyDown={(e: KeyboardEvent) => trap(e, onClose)}>
        <div className="sheet-head">
          <span className="grabber" aria-hidden="true" />
          <div className="sheet-bar">
            <button type="button" className="text-btn bar-btn" onClick={onClose}>Отмена</button>
            <h2 id="period-title" className="sheet-title">{isWeek ? 'Неделя' : 'Месяц'}</h2>
            <span className="bar-btn" aria-hidden="true" />
          </div>
        </div>
        <div className="sheet-body">
          <button type="button" className="btn btn-tinted btn-block" data-autofocus="" onClick={() => onPick(current)}>
            {isWeek ? 'Эта неделя' : 'Этот месяц'}
          </button>
          {groups.map(([g, ps]) => (
            <section key={g} className="period-group" aria-labelledby={`pg-${g}`}>
              <h3 id={`pg-${g}`} className="group-label"><span>{g}</span></h3>
              <ul className="card list" role="listbox" aria-labelledby={`pg-${g}`}>
                {ps.map(p => {
                  const on = p.start === period.start;
                  return (
                    <li key={p.start}>
                      <button type="button" role="option" aria-selected={on} className={`row option${on ? ' on' : ''}`} onClick={() => onPick(p)}>
                        <span className="row-title num">{periodLabel(p, today)}</span>
                        <span className="check" aria-hidden="true">{on && <IcCheck size={20} />}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
