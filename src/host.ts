// Host layer: what the container (Telegram) provides natively vs. what the app draws itself.
// - 'telegram': real Telegram.WebApp — BackButton, BottomButton, showPopup, haptics, closing confirmation.
// - 'demo':     the same contract, drawn by the demo shell OUTSIDE the app content (prototype only).
// - 'browser':  no host chrome — the app renders its own nav back, save bar and action sheets.

export interface PopupButton { id: string; text: string; style: 'default' | 'destructive' | 'cancel' }
export interface PopupParams { title?: string; message: string; buttons: PopupButton[] }

export interface Host {
  kind: 'telegram' | 'demo' | 'browser';
  /** true → back / primary action / confirmations live in the host chrome, not in app content */
  native: boolean;
  setBack(cb: (() => void) | null): void;
  setMain(p: { text: string; onClick: () => void } | null): void;
  popup(p: PopupParams): Promise<string | null>;
  haptic(kind: 'selection' | 'success' | 'error' | 'warning' | 'light'): void;
  hideKeyboard(): void;
  closingConfirmation(on: boolean): void;
}

export const COLORS = { bg: '#F4F5F2', accent: '#D5F45B', text: '#20231F' };

export const blurActive = () => {
  const a = document.activeElement as HTMLElement | null;
  if (a && /INPUT|TEXTAREA/.test(a.tagName)) a.blur();
};

/** Telegram.WebApp when the page runs inside Telegram (script telegram-web-app.js loaded, initData present). */
export function getTelegram(): any | null {
  const tg = (window as any).Telegram?.WebApp;
  return tg && typeof tg.initData === 'string' && tg.initData.length > 0 ? tg : null;
}

export function telegramHost(tg: any): Host {
  let back: (() => void) | null = null;
  let main: (() => void) | null = null;
  const v = (x: string) => (tg.isVersionAtLeast ? tg.isVersionAtLeast(x) : false);
  try {
    tg.ready?.(); tg.expand?.();
    if (v('6.1')) { tg.setHeaderColor?.(COLORS.bg); tg.setBackgroundColor?.(COLORS.bg); }
    if (v('7.10')) tg.setBottomBarColor?.(COLORS.bg);
  } catch { /* older clients: keep defaults */ }
  const btn = tg.MainButton;
  return {
    kind: 'telegram', native: true,
    setBack(cb) {
      if (back) tg.BackButton?.offClick(back);
      back = cb;
      if (cb) { tg.BackButton?.onClick(cb); tg.BackButton?.show(); } else tg.BackButton?.hide();
    },
    setMain(p) {
      if (main) btn?.offClick(main);
      main = p ? p.onClick : null;
      if (!p) { btn?.hide(); return; }
      btn?.setParams({ text: p.text, color: COLORS.accent, text_color: COLORS.text, is_active: true, is_visible: true });
      btn?.onClick(p.onClick);
    },
    popup(p) {
      return new Promise(resolve => {
        if (!v('6.2')) { resolve(window.confirm(p.message) ? p.buttons[0].id : null); return; }
        tg.showPopup({
          title: p.title, message: p.message,
          buttons: p.buttons.map(b => ({
            id: b.id,
            // Telegram's 'cancel' type uses its own localized label, so a custom-text cancel stays 'default'
            type: b.style === 'destructive' ? 'destructive' : b.style === 'cancel' && b.text === 'Отмена' ? 'cancel' : 'default',
            text: b.text,
          })),
        }, (id: string) => resolve(id || null));
      });
    },
    haptic(k) {
      const h = tg.HapticFeedback; if (!h) return;
      if (k === 'selection') h.selectionChanged();
      else if (k === 'light') h.impactOccurred('light');
      else h.notificationOccurred(k);
    },
    hideKeyboard() { if (tg.hideKeyboard && v('9.1')) tg.hideKeyboard(); else blurActive(); },
    closingConfirmation(on) { if (!v('6.2')) return; on ? tg.enableClosingConfirmation() : tg.disableClosingConfirmation(); },
  };
}
