import { useSyncExternalStore } from 'react';
type T = 'dark' | 'light';
const subs = new Set<() => void>();
let theme: T = (localStorage.getItem('taut-theme') as T) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
document.documentElement.dataset.theme = theme;
export const flipTheme = () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme; localStorage.setItem('taut-theme', theme);
  subs.forEach((f) => f());
};
export const useTheme = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => theme);
export const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
