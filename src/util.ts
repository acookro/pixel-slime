export const clamp = (v: number) => Math.max(0, Math.min(100, v));
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function pickKey<T extends object>(obj: T): keyof T {
  const k = Object.keys(obj);
  return k[Math.floor(Math.random() * k.length)] as keyof T;
}

// True if key is one of obj's own keys (so "?variant=toString" is ignored)
export function isKey<T extends object>(obj: T, key: string | null): key is Extract<keyof T, string> {
  return key !== null && Object.hasOwn(obj, key);
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// An age in (game) minutes: "42 min", "3 h 5 min", "2 d 4 h"
export function formatAge(minutes: number) {
  const m = Math.floor(minutes % 60), h = Math.floor(minutes / 60) % 24, d = Math.floor(minutes / 1440);
  if (d) return d + ' d' + (h ? ' ' + h + ' h' : '');
  if (h) return h + ' h' + (m ? ' ' + m + ' min' : '');
  return m + ' min';
}
