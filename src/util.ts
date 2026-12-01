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
