// Minimal React typings: @types/react is not installed in this workspace (no network).
// Covers only the API this prototype uses, so tsc can still check the app logic.
declare module 'react' {
  export type ReactNode = any;
  export type SetStateAction<S> = S | ((prev: S) => S);
  export type Dispatch<A> = (value: A) => void;
  export interface MutableRefObject<T> { current: T }
  export interface RefObject<T> { current: T | null }
  export function useState<S>(initial: S | (() => S)): [S, Dispatch<SetStateAction<S>>];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useLayoutEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
  export function useCallback<T extends (...args: any[]) => any>(cb: T, deps: readonly unknown[]): T;
  export function useRef<T>(initial: T): MutableRefObject<T>;
  export function useRef<T>(initial: T | null): RefObject<T>;
  export function useId(): string;
  export const Fragment: any;
  export const StrictMode: any;
  export interface KeyboardEvent<T = Element> { key: string; preventDefault(): void; shiftKey: boolean; currentTarget: T; target: EventTarget }
  export interface ChangeEvent<T = Element> { target: T; currentTarget: T }
  export interface FormEvent<T = Element> { preventDefault(): void; currentTarget: T }
  export interface MouseEvent<T = Element> { currentTarget: T; target: EventTarget; clientX: number; preventDefault(): void }
  export interface PointerEvent<T = Element> { currentTarget: T; clientX: number; clientY: number; pointerType: string; pointerId: number }
  export interface FocusEvent<T = Element> { currentTarget: T; target: T }
  export type CSSProperties = Record<string, string | number | undefined>;
  const React: any;
  export default React;
}
declare module 'react-dom/client' {
  export function createRoot(el: Element): { render(node: any): void };
}
declare module 'react/jsx-runtime' {
  export const jsx: any; export const jsxs: any; export const Fragment: any;
}
declare namespace JSX {
  type Element = any;
  interface IntrinsicElements { [name: string]: any }
  interface IntrinsicAttributes { key?: string | number }
}
