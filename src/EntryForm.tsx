import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FocusEvent, MouseEvent as RMouseEvent, PointerEvent } from 'react';
import type { Host } from './host';
import { IcAlert, IcCalendar, IcClear, IcLeft, IcRight, IcTrash } from './icons';
import {
  dayLabel, dayTitle, Draft, Entry, FieldErrors, formatDuration, formatPerHour, formatRub, parseAmount,
  previewPerHour, sameDraft, serviceName, ServiceId, validate,
} from './model';
import { ServiceSheet } from './Sheets';

interface Props {
  mode: 'add' | 'edit';
  initial: Draft;
  today: string;
  host: Host;
  scrollRef: { current: HTMLDivElement | null };
  onSave: (e: Omit<Entry, 'createdAt'>) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

const EMPTY_DURATION = 'Укажите, сколько вы работали';
const EMPTY_AMOUNT = 'Укажите сумму — можно 0';

function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return <p className="field-error" id={id}><IcAlert /> <span>{text}</span></p>;
}

const groupDigits = (kop: number) => {
  const rub = Math.floor(kop / 100), k = kop % 100;
  return `${String(rub).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${k ? ',' + String(k).padStart(2, '0') : ''}`;
};

export function EntryForm({ mode, initial, today, host, scrollRef, onSave, onDelete, onBack }: Props) {
  const [d, setD] = useState<Draft>(initial);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState(false);
  const saving = useRef(false);
  const amountRef = useRef<HTMLInputElement | null>(null);
  const svcRef = useRef<HTMLButtonElement | null>(null);
  const dateRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const drag = useRef<number | null>(null);

  const { errors } = validate(d, today);
  const dirty = !sameDraft(d, initial);
  const rate = previewPerHour(d);
  const title = mode === 'add' ? 'Новая запись' : 'Изменить запись';
  const saveText = mode === 'add' ? 'Сохранить' : 'Сохранить изменения';

  useEffect(() => { if (mode === 'add') amountRef.current?.focus(); }, [mode]);

  const show = (k: keyof FieldErrors): string | undefined => {
    const e = errors[k];
    if (!e) return undefined;
    if (submitted) return e;
    if (k === 'amount') return touched.amount && e !== EMPTY_AMOUNT ? e : undefined;
    if (k === 'duration' || k === 'hours' || k === 'minutes')
      return (touched.hours || touched.minutes) && errors.duration !== EMPTY_DURATION ? e : undefined;
    return undefined;
  };

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(prev => ({ ...prev, [k]: v }));
  const touch = (k: string) => setTouched(prev => ({ ...prev, [k]: true }));

  const submit = () => {
    if (saving.current) return; // repeated taps never create a second record
    setSubmitted(true);
    const res = validate(d, today);
    if (!res.entry) {
      host.haptic('error');
      const order: [keyof FieldErrors, string][] = [['amount', 'f-amount'], ['service', 'f-service'], ['date', 'f-date'], ['hours', 'f-hours'], ['minutes', 'f-minutes'], ['duration', 'f-hours']];
      const first = order.find(([k]) => res.errors[k]);
      const el = first && (formRef.current?.querySelector(`#${first[1]}`) as HTMLElement | null);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'center' });
      return;
    }
    saving.current = true;
    host.hideKeyboard();
    onSave(res.entry);
  };

  const back = async () => {
    if (sheet) { setSheet(false); return; }
    if (!dirty) { onBack(); return; }
    host.hideKeyboard();
    const r = await host.popup({
      title: 'Выйти без сохранения?',
      message: 'Изменения в этой записи не сохранятся.',
      buttons: [
        { id: 'discard', style: 'destructive', text: 'Выйти без сохранения' },
        { id: 'keep', style: 'cancel', text: 'Продолжить редактирование' },
      ],
    });
    if (r === 'discard') onBack();
  };

  const askDelete = async () => {
    const a = parseAmount(initial.amount);
    const r = await host.popup({
      title: 'Удалить запись?',
      message: `${initial.service ? serviceName(initial.service) : ''}, ${dayLabel(initial.date, today)}: ${a && !('error' in a) ? formatRub(a.kop) : ''}, ${formatDuration(Number(initial.hours || 0) * 60 + Number(initial.minutes || 0))}. Итог и график пересчитаются.`,
      buttons: [
        { id: 'delete', style: 'destructive', text: 'Удалить запись' },
        { id: 'cancel', style: 'cancel', text: 'Отмена' },
      ],
    });
    if (r === 'delete') onDelete(initial.id);
  };

  // Host chrome (Telegram BackButton + BottomButton). Handlers go through refs so they always see fresh state.
  const submitRef = useRef(submit); submitRef.current = submit;
  const backRef = useRef(back); backRef.current = back;
  useEffect(() => {
    if (!host.native) return;
    host.setBack(() => backRef.current());
    host.setMain({ text: saveText, onClick: () => submitRef.current() });
    return () => { host.setBack(null); host.setMain(null); };
  }, [host, saveText]);
  useEffect(() => { host.closingConfirmation(dirty); return () => host.closingConfirmation(false); }, [host, dirty]);

  const onAmountBlur = () => {
    touch('amount');
    const p = parseAmount(d.amount);
    if (p && !('error' in p)) set('amount', groupDigits(p.kop));
  };
  const digits = (k: 'hours' | 'minutes') => (e: ChangeEvent<HTMLInputElement>) =>
    set(k, e.target.value.replace(/[^\d]/g, '').slice(0, 2));

  // keyboard: dismiss on drag (like iOS keyboardDismissMode = .onDrag) or on a tap on empty space
  const onPointerDown = (e: PointerEvent) => { drag.current = e.pointerType === 'touch' ? e.clientY : null; };
  const onPointerMove = (e: PointerEvent & { clientY?: number }) => {
    if (drag.current !== null && Math.abs((e as any).clientY - drag.current) > 12) { drag.current = null; host.hideKeyboard(); }
  };
  const onBlankTap = (e: RMouseEvent) => {
    if (!(e.target as HTMLElement).closest('input, button, label, a')) host.hideKeyboard();
  };
  // keep the focused field above the keyboard and the bottom bar
  const onFocusIn = (e: FocusEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT') setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280);
  };

  const amountErr = show('amount'), svcErr = show('service'), dateErr = show('date'), durErr = show('duration');
  const hoursInvalid = !!(show('hours') || (durErr && !errors.minutes));
  const minutesInvalid = !!(show('minutes') || (durErr && !errors.hours));

  return (
    <>
      {!host.native && (
        <header className="navbar">
          <button type="button" className="nav-back" onClick={back} aria-label="Назад к обзору «Мой доход»"><IcLeft size={22} /></button>
          <h1 className="nav-title" aria-hidden="true">{title}</h1>
          <span className="nav-side" aria-hidden="true" />
        </header>
      )}
      <div className="app-scroll" ref={(el: HTMLDivElement | null) => { scrollRef.current = el; }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}>
        <form ref={formRef} className={`screen form${host.native ? ' native' : ''}`} noValidate
          onSubmit={(e: any) => { e.preventDefault(); submit(); }} onClick={onBlankTap} onFocus={onFocusIn}>
          <h1 className={host.native ? 'title1' : 'sr-only'}>{title}</h1>

          <div className="field">
            <label htmlFor="f-amount" className="label">Сумма</label>
            <div className={`amount-box${amountErr ? ' invalid' : ''}`}>
              <input id="f-amount" ref={amountRef} className="amount-input num" inputMode="decimal" autoComplete="off"
                enterKeyHint="next" placeholder="0" value={d.amount}
                aria-invalid={!!amountErr} aria-describedby={amountErr ? 'e-amount' : undefined}
                onChange={(e: ChangeEvent<HTMLInputElement>) => set('amount', e.target.value)} onBlur={onAmountBlur} />
              <span className="amount-suffix" aria-hidden="true">₽</span>
              {d.amount && (
                <button type="button" className="clear-btn" aria-label="Очистить сумму"
                  onClick={() => { set('amount', ''); amountRef.current?.focus(); }}><IcClear /></button>
              )}
            </div>
            <FieldError id="e-amount" text={amountErr} />
          </div>

          <div className="field">
            <span className="label" id="l-service">Сервис</span>
            <button type="button" id="f-service" ref={svcRef} className={`select-row${svcErr ? ' invalid' : ''}`}
              aria-haspopup="dialog" aria-labelledby="l-service f-service-value" aria-describedby={svcErr ? 'e-service' : undefined}
              onClick={() => { host.hideKeyboard(); setSheet(true); }}>
              <span id="f-service-value" className={d.service ? 'row-title' : 'placeholder'}>{d.service ? serviceName(d.service) : 'Выберите сервис'}</span>
              <span className="chev" aria-hidden="true"><IcRight size={18} /></span>
            </button>
            <FieldError id="e-service" text={svcErr} />
          </div>

          <div className="field">
            <label htmlFor="f-date" className="label">Дата</label>
            <div className={`date-box${dateErr ? ' invalid' : ''}`} onClick={() => { const i = dateRef.current as any; try { i?.showPicker?.(); } catch { i?.focus(); } }}>
              <span className={d.date ? 'row-title' : 'placeholder'} aria-hidden="true">{d.date ? dayTitle(d.date, today) : 'Выберите дату'}</span>
              <span className="date-icon" aria-hidden="true"><IcCalendar /></span>
              <input id="f-date" ref={dateRef} className="date-native" type="date" max={today} value={d.date}
                aria-invalid={!!dateErr} aria-describedby={dateErr ? 'e-date' : undefined}
                onChange={(e: ChangeEvent<HTMLInputElement>) => set('date', e.target.value)} />
            </div>
            <FieldError id="e-date" text={dateErr} />
          </div>

          <fieldset className="field">
            <legend className="label">Продолжительность</legend>
            <div className="dur-row">
              <div className="dur-field">
                <label htmlFor="f-hours" className="sublabel">Часы</label>
                <input id="f-hours" className={`dur-input num${hoursInvalid ? ' invalid' : ''}`} inputMode="numeric" pattern="[0-9]*"
                  autoComplete="off" enterKeyHint="next" placeholder="0" value={d.hours}
                  aria-invalid={hoursInvalid} aria-describedby={durErr ? 'e-duration' : undefined}
                  onChange={digits('hours')} onBlur={() => touch('hours')} />
              </div>
              <div className="dur-field">
                <label htmlFor="f-minutes" className="sublabel">Минуты</label>
                <input id="f-minutes" className={`dur-input num${minutesInvalid ? ' invalid' : ''}`} inputMode="numeric" pattern="[0-9]*"
                  autoComplete="off" enterKeyHint="done" placeholder="0" value={d.minutes}
                  aria-invalid={minutesInvalid} aria-describedby={durErr ? 'e-duration' : undefined}
                  onChange={digits('minutes')} onBlur={() => touch('minutes')} />
              </div>
            </div>
            <FieldError id="e-duration" text={durErr} />
          </fieldset>

          <div className="rate" aria-live="polite">
            <p className="headline">Доход в час</p>
            <p className={`rate-value num${rate === null ? ' is-empty' : ''}`}>{formatPerHour(rate)}</p>
          </div>

          {mode === 'edit' && (
            <div className="card">
              <button type="button" className="row destructive-row" onClick={askDelete}><IcTrash size={20} /> Удалить запись</button>
            </div>
          )}
          {/* lets Enter submit from any field on hardware keyboards */}
          {host.native && <button type="submit" className="sr-only" tabIndex={-1}>{saveText}</button>}
        </form>
      </div>

      {!host.native && (
        <div className="bottom-bar">
          <button type="button" className="btn btn-primary btn-block" onClick={submit}>{saveText}</button>
        </div>
      )}

      {sheet && (
        <ServiceSheet value={d.service}
          onPick={(s: ServiceId) => { set('service', s); host.haptic('selection'); setSheet(false); setTimeout(() => svcRef.current?.focus(), 0); }}
          onClose={() => { setSheet(false); setTimeout(() => svcRef.current?.focus(), 0); }} />
      )}
    </>
  );
}
