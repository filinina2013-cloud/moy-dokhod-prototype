// Line icons, 24px grid, stroke = currentColor. Decorative: aria-hidden.
const S = (p: { d: string; size?: number; w?: number }) => (
  <svg width={p.size ?? 24} height={p.size ?? 24} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={p.w ?? 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={p.d} />
  </svg>
);

export const IcPlus = (p: { size?: number }) => <S size={p.size} d="M12 5v14M5 12h14" />;
export const IcLeft = (p: { size?: number }) => <S size={p.size} d="M15 5l-7 7 7 7" />;
export const IcRight = (p: { size?: number }) => <S size={p.size} d="M9 5l7 7-7 7" />;
export const IcClose = (p: { size?: number }) => <S size={p.size} d="M6 6l12 12M18 6L6 18" />;
export const IcCheck = (p: { size?: number }) => <S size={p.size} w={2.4} d="M5 12.5l4.5 4.5L19 7.5" />;
export const IcTrash = (p: { size?: number }) => <S size={p.size} d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />;
export const IcAlert = (p: { size?: number }) => <S size={p.size ?? 16} w={2.2} d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5v5.5M12 16.5v.01" />;
export const IcUndo = (p: { size?: number }) => <S size={p.size ?? 18} d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />;
export const IcTabCompare = () => <S d="M3 17l6-6 4 4 8-8M15 7h6v6" />;
export const IcTabIncome = () => <S d="M5 20V12M12 20V5M19 20v-9" w={2.4} />;
export const IcTabChat = () => <S d="M7 18l-4 3V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7zM8 10h8M8 14h5" />;
export const IcClear = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <circle cx="10" cy="10" r="9" fill="currentColor" />
    <path d="M7 7l6 6M13 7l-6 6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
export const IcChevronDown = () => <S size={18} w={2.2} d="M6 9l6 6 6-6" />;
export const IcCalendar = () => <S size={22} d="M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM4 10h16M8 3v4M16 3v4" />;
export const IcArrowUp = () => <S size={16} w={2.4} d="M12 19V5M6 11l6-6 6 6" />;
export const IcArrowDown = () => <S size={16} w={2.4} d="M12 5v14M6 13l6 6 6-6" />;
