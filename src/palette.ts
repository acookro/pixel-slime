// Fixed colours: outline, screen, and the pale egg / shine colour
export const C = {
  dark:  '#0f380f',
  light: '#cadc9f',
  egg:   '#e6efc4'
};

// Slime colours: all muted and slightly dusty, in the same retro-handheld family
export type ColorKey = 'moss' | 'mint' | 'lime' | 'teal' | 'sage' | 'plum' | 'rose' | 'lilac';
export interface SlimeColor { name: string; body: string; shade: string }
export const COLORS: Record<ColorKey, SlimeColor> = {
  moss:  { name: 'Moss',  body: '#8bac0f', shade: '#306230' },
  mint:  { name: 'Mint',  body: '#9cc59a', shade: '#4d7a52' },
  lime:  { name: 'Lime',  body: '#b5c43a', shade: '#6b7a1c' },
  teal:  { name: 'Teal',  body: '#6fa89a', shade: '#2f5f55' },
  sage:  { name: 'Sage',  body: '#a3b88c', shade: '#5c7046' },
  plum:  { name: 'Plum',  body: '#a58fb0', shade: '#5e4a6b' },
  rose:  { name: 'Rose',  body: '#c49aa6', shade: '#7a5060' },
  lilac: { name: 'Lilac', body: '#a9a3c9', shade: '#5d5880' }
};

// Blend two hex colours: t = 0 gives a, t = 1 gives b
export function mix(a: string, b: string, t: number): string {
  const n = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [n(a), n(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

// Screen colours: the classic screen, plus a pale tint of each slime colour
export interface Background { name: string; screen: string; page: string }
export const BACKGROUNDS: Record<string, Background> = {
  classic: { name: 'Classic', screen: '#cadc9f', page: '#9bbc0f' }
};
for (const [key, c] of Object.entries(COLORS)) {
  BACKGROUNDS[key] = { name: c.name, screen: mix(c.body, '#ffffff', 0.6), page: c.body };
}
