import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { EntryForm } from './EntryForm';
import { blurActive, getTelegram, Host, PopupParams, telegramHost } from './host';
import { IcCheck, IcChevronDown, IcClose, IcLeft, IcTabChat, IcTabCompare, IcTabIncome, IcUndo } from './icons';
import {
  entriesIn,
  dayLabel, Draft, draftFromEntry, Entry, formatRub, inPeriod, newId, Period, periodFor, periodLabel,
  PeriodType, serviceName, shiftPeriod, todayISO,
} from './model';
import { Overview, RECENT_DAYS } from './Overview';
import { History } from './History';
import { ActionSheet, PeriodSheet, TgPopup } from './Sheets';
import { demoEntries, load, save, Scenario, Stored } from './store';

type Back = 'overview' | 'history';
type View = { name: 'overview' } | { name: 'history' } | { name: 'form'; mode: 'add' | 'edit'; draft: Draft; from: Back };
interface Toast { id: number; text: string; undo?: Entry }
interface PendingPopup { p: PopupParams; resolve: (id: string | null) => void; style: 'web' | 'tg' }

export function App() {
  const today = useMemo(() => todayISO(), []);
  const tg = useMemo(() => getTelegram(), []);
  const [data, setData] = useState<Stored>(() => load());
  const [view, setView] = useState<View>({ name: 'overview' });
  const [period, setPeriod] = useState<Period>(() => periodFor('week', today));
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<Scenario>('full');
  const [shell, setShell] = useState(true); // browser preview opens inside the Telegram demo shell
  const [periodSheet, setPeriodSheet] = useState(false);
  const [popup, setPopup] = useState<PendingPopup | null>(null);
  const [demoBack, setDemoBack] = useState<{ fn: () => void } | null>(null);
  const [demoMain, setDemoMain] = useState<{ text: string; onClick: () => void } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const overviewScroll = useRef(0);

  // ---- host: real Telegram, demo shell imitation, or plain browser ----
  const host: Host = useMemo(() => {
    if (tg) return telegramHost(tg);
    const ask = (style: 'web' | 'tg') => (p: PopupParams) => new Promise<string | null>(resolve => setPopup({ p, resolve, style }));
    if (shell) return {
      kind: 'demo', native: true,
      setBack: cb => setDemoBack(cb ? { fn: cb } : null),
      setMain: p => setDemoMain(p),
      popup: ask('tg'), haptic: () => {}, hideKeyboard: blurActive, closingConfirmation: () => {},
    };
    return {
      kind: 'browser', native: false,
      setBack: () => {}, setMain: () => {}, popup: ask('web'),
      haptic: () => {}, hideKeyboard: blurActive, closingConfirmation: () => {},
    };
  }, [tg, shell]);

  useEffect(() => save(data), [data]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!flashId) return;
    const t = setTimeout(() => setFlashId(null), 2400);
    return () => clearTimeout(t);
  }, [flashId]);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = view.name === 'overview' ? overviewScroll.current : view.name === 'history' ? historyScroll.current : 0;
  }, [view.name]);

  // keyboard: the app follows the visual viewport, so the bottom bar stays above the keyboard
  useEffect(() => {
    const vv = window.visualViewport;
    const r = document.documentElement.style;
    const apply = () => {
      if (tg) r.setProperty('--app-h', `${tg.viewportStableHeight || window.innerHeight}px`);
      else if (vv) r.setProperty('--app-h', `${vv.height}px`);
    };
    apply();
    vv?.addEventListener('resize', apply);
    tg?.onEvent?.('viewportChanged', apply);
    return () => { vv?.removeEventListener('resize', apply); tg?.offEvent?.('viewportChanged', apply); };
  }, [tg]);

  const historyScroll = useRef(0);
  const remember = () => {
    if (view.name === 'overview') overviewScroll.current = scrollRef.current?.scrollTop ?? 0;
    if (view.name === 'history') historyScroll.current = scrollRef.current?.scrollTop ?? 0;
  };
  const openForm = (mode: 'add' | 'edit', draft: Draft) => {
    remember();
    setToast(null);
    setView({ name: 'form', mode, draft, from: view.name === 'history' ? 'history' : 'overview' });
  };
  const openHistory = () => { remember(); historyScroll.current = 0; setToast(null); setView({ name: 'history' }); };
  const backTo = () => (view.name === 'form' ? view.from : 'overview');
  const add = (date?: string) => openForm('add', { id: newId(), amount: '', service: data.lastService, date: date ?? today, hours: '', minutes: '' });
  const edit = (id: string) => { const e = data.entries.find(x => x.id === id); if (e) openForm('edit', draftFromEntry(e)); };

  const onSave = (e: Omit<Entry, 'createdAt'>) => {
    const existing = data.entries.find(x => x.id === e.id);
    const entry: Entry = { ...e, createdAt: existing?.createdAt ?? Date.now() };
    // upsert by id: the id is fixed when the form opens, so a repeated submit cannot add a duplicate
    setData(prev => ({ entries: [...prev.entries.filter(x => x.id !== e.id), entry], lastService: e.service }));
    let moved = '';
    if (!inPeriod(period, e.date)) {
      const p = periodFor(period.type, e.date);
      setPeriod(p); overviewScroll.current = 0;
      moved = ` Открыт период ${periodLabel(p, today)}.`;
    }
    if (selected && selected !== e.date) setSelected(null);
    host.haptic('success');
    // show the saved record where it is visible: the overview lists only the latest days of the period
    const p2 = inPeriod(period, e.date) ? period : periodFor(period.type, e.date);
    const recent = [...new Set(entriesIn([...data.entries.filter(x => x.id !== e.id), entry], p2).map(x => x.date))].sort().reverse().slice(0, RECENT_DAYS);
    const target: Back = backTo() === 'history' || !recent.includes(e.date) ? 'history' : 'overview';
    if (target === 'history' && backTo() !== 'history') historyScroll.current = 0;
    setView(target === 'history' ? { name: 'history' } : { name: 'overview' });
    setFlashId(e.id);
    setToast({ id: Date.now(), text: `${existing ? 'Изменения сохранены' : 'Запись добавлена'}: ${formatRub(e.amountKop)}, ${serviceName(e.service)}, ${dayLabel(e.date, today)}.${moved}` });
  };

  const onDelete = (id: string) => {
    const removed = data.entries.find(x => x.id === id);
    setData(prev => ({ ...prev, entries: prev.entries.filter(x => x.id !== id) }));
    host.haptic('warning');
    setView(backTo() === 'history' ? { name: 'history' } : { name: 'overview' });
    if (removed) setToast({ id: Date.now(), text: `Запись удалена: ${formatRub(removed.amountKop)}, ${serviceName(removed.service)}`, undo: removed });
  };
  const undo = (e: Entry) => {
    setData(prev => ({ ...prev, entries: [...prev.entries.filter(x => x.id !== e.id), e] }));
    setFlashId(e.id);
    setToast({ id: Date.now(), text: 'Запись восстановлена' });
  };

  const setType = (t: PeriodType) => {
    if (t === period.type) return;
    host.haptic('selection');
    const anchor = selected ?? (inPeriod(period, today) ? today : period.end);
    setPeriod(periodFor(t, anchor)); setSelected(null);
  };
  const shift = (dir: -1 | 1) => {
    const p = shiftPeriod(period, dir);
    if (p.start > today) return;
    setPeriod(p); setSelected(null);
  };
  const select = (iso: string | null) => { if (iso) host.haptic('selection'); setSelected(iso); };

  const applyScenario = (s: Scenario) => {
    setScenario(s);
    setData({ entries: demoEntries(s, today), lastService: null });
    setPeriod(periodFor('week', today)); setSelected(null);
    setView({ name: 'overview' }); setToast(null); overviewScroll.current = 0; historyScroll.current = 0;
  };

  const resolvePopup = (id: string | null) => { popup?.resolve(id); setPopup(null); };

  const app = (
    <div className={`app${shell ? ' in-shell' : ''}`} data-host={host.kind}>
      {view.name === 'overview' ? (
        <>
          <div className="app-scroll" ref={scrollRef}>
            <Overview all={data.entries} period={period} today={today} selected={selected} flashId={flashId}
              onType={setType} onShift={shift}
              onPickPeriod={() => setPeriodSheet(true)}
              onOpenDate={iso => { setPeriod(periodFor(period.type, iso)); setSelected(null); }}
              onSelect={select} onAdd={add} onEdit={edit} onAll={openHistory} />
          </div>
          {toast && (
            <div className="toast" role="status" key={toast.id}>
              <span className="toast-ic" aria-hidden="true"><IcCheck size={16} /></span>
              <span className="toast-text">{toast.text}</span>
              {toast.undo && <button type="button" className="toast-btn" onClick={() => undo(toast.undo!)}><IcUndo /> Вернуть</button>}
            </div>
          )}
          <nav className="tabbar" aria-label="Разделы приложения">
            <button type="button" className="tab" onClick={() => setToast({ id: Date.now(), text: 'Раздел «Сравни доход» не входит в прототип' })}><IcTabCompare /><span>Сравни доход</span></button>
            <button type="button" className="tab on" aria-current="page"><span className="tab-ic"><IcTabIncome /></span><span>Мой доход</span></button>
            <button type="button" className="tab" onClick={() => setToast({ id: Date.now(), text: 'Раздел «Обсудить» не входит в прототип' })}><IcTabChat /><span>Обсудить</span></button>
          </nav>
        </>
      ) : view.name === 'history' ? (
        <>
          <History all={data.entries} period={period} today={today} flashId={flashId} host={host} scrollRef={scrollRef}
            onEdit={edit} onBack={() => setView({ name: 'overview' })} />
          {toast && (
            <div className="toast no-tabbar" role="status" key={toast.id}>
              <span className="toast-ic" aria-hidden="true"><IcCheck size={16} /></span>
              <span className="toast-text">{toast.text}</span>
              {toast.undo && <button type="button" className="toast-btn" onClick={() => undo(toast.undo!)}><IcUndo /> Вернуть</button>}
            </div>
          )}
        </>
      ) : (
        <EntryForm key={view.draft.id} mode={view.mode} initial={view.draft} today={today} host={host} scrollRef={scrollRef}
          onSave={onSave} onDelete={onDelete} onBack={() => setView(view.from === 'history' ? { name: 'history' } : { name: 'overview' })} />
      )}
      {periodSheet && view.name === 'overview' && (
        <PeriodSheet period={period} today={today}
          onPick={p => { setPeriod(p); setSelected(null); setPeriodSheet(false); host.haptic('selection'); }}
          onClose={() => setPeriodSheet(false)} />
      )}
      {popup?.style === 'web' && <ActionSheet p={popup.p} onResult={resolvePopup} />}
    </div>
  );

  if (tg) return app; // inside Telegram: just the app, no demo panel

  const demoPanel = (
    <aside className="demo" aria-label="Панель прототипа (не часть интерфейса)">
      <h2 className="demo-title">Панель прототипа</h2>
      <p className="demo-note">Не часть интерфейса. Данные хранятся в localStorage этого браузера.</p>
      <fieldset>
        <legend>Демоданные</legend>
        {([['full', 'Несколько дней и сервисов'], ['one', 'Одна запись'], ['empty', 'Нет ни одной записи']] as [Scenario, string][]).map(([k, l]) => (
          <label key={k} className="demo-check"><input type="radio" name="scenario" checked={scenario === k} onChange={() => applyScenario(k)} /> {l}</label>
        ))}
      </fieldset>
      <button type="button" className="demo-btn" onClick={() => applyScenario(scenario)}>Сбросить демоданные</button>
      <label className="demo-check">
        <input type="checkbox" checked={shell} onChange={(e: ChangeEvent<HTMLInputElement>) => { setShell(e.target.checked); setPopup(null); }} />
        Оболочка Telegram
      </label>
      <p className="demo-note">В оболочке «Назад», «Сохранить» и подтверждения переходят в элементы Telegram — внутри приложения их нет.</p>
      <h3 className="demo-sub">Что попробовать</h3>
      <ol className="demo-list">
        <li>Добавить доход: сумма, сервис, дата, часы — доход в час считается сразу.</li>
        <li>Нажать на столбец графика: над ним появится подсказка с суммой, временем и доходом в час, а в списке останутся записи этого дня с чипом. Крестик на чипе вернёт все.</li>
        <li>Переключить «Месяц» и нажать на период — выбрать неделю или месяц из списка.</li>
        <li>Открыть запись, изменить или удалить её и вернуть удалённую из уведомления.</li>
        <li>Листать недели назад стрелкой: если доход меньше, чем неделей раньше, под итогом только факт — без стрелки вниз.</li>
      </ol>
    </aside>
  );

  return (
    <div className={`stage${shell ? ' with-shell' : ''}`}>
      {shell ? (
        <div className="phone" aria-label="Демонстрационная оболочка Telegram">
          <div className="phone-status" aria-hidden="true">
            <b>9:41</b>
            <span className="phone-icons">
              <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
              <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 11.5l2.2-2.6a3.2 3.2 0 00-4.4 0L8 11.5zM3.6 6.3a6.4 6.4 0 018.8 0l1.5-1.8a8.8 8.8 0 00-11.8 0l1.5 1.8zM.1 2.6a12 12 0 0115.8 0L14.4 4.4a9.6 9.6 0 00-12.8 0L.1 2.6z" /></svg>
              <svg width="26" height="12" viewBox="0 0 26 12"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="19" height="8" rx="2" /><rect x="24" y="4" width="1.6" height="4" rx=".8" opacity=".4" /></svg>
            </span>
          </div>
          <div className="tg-header">
            {demoBack
              ? <button type="button" className="tg-pill" onClick={demoBack.fn}><IcLeft size={18} /> Назад</button>
              : <span className="tg-pill" aria-hidden="true"><IcClose size={16} /> Закрыть</span>}
            <span className="tg-pill tg-pill-menu" aria-hidden="true">
              <IcChevronDown />
              <svg width="16" height="4" viewBox="0 0 16 4" fill="currentColor"><circle cx="2" cy="2" r="1.6" /><circle cx="8" cy="2" r="1.6" /><circle cx="14" cy="2" r="1.6" /></svg>
            </span>
          </div>
          {app}
          {demoMain && (
            <div className="tg-bottom">
              <button type="button" className="tg-main" onClick={demoMain.onClick}>{demoMain.text}</button>
            </div>
          )}
          <div className="phone-home" aria-hidden="true" />
          {popup?.style === 'tg' && <TgPopup p={popup.p} onResult={resolvePopup} />}
        </div>
      ) : app}
      {demoPanel}
    </div>
  );
}
