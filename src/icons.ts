// Pixel icons for the buttons, drawn with the same sprite code as the game
// art (no image files). Each is drawn once onto a small canvas and used as
// an image, scaled up with pixelated rendering.
import { ctx, setCtx, sprite, type Sprite } from './draw.ts';
import { FOODS } from './food.ts';
import { BALL_FRAMES, BALL_PAL } from './hop.ts';
import { STAR_FRAMES, STAR_PAL } from './catch.ts';
import { HEART_FULL, HEART_PAL } from './status.ts';
import { BOTTLE, BOTTLE_PAL } from './sick.ts';

// A light bulb: lit, and switched off
const BULB = ['..###..', '.#yyy#.', '#yoyyy#', '#yyyyy#', '.#yyy#.', '..#y#..', '..###..', '..#g#..', '...#...'];
const BULB_ON = { y: '#d9c45e', g: '#9aa08c' };
const BULB_OFF = { y: '#7c8370', o: '#9aa08c', g: '#9aa08c' };

// Built the first time an icon is needed, not when this file loads: it
// uses art from the mini-game modules, which may not have loaded yet then
// (the modules import each other in a circle)
type Icon = { s: Sprite; pal?: Record<string, string> };
let ICONS: Record<string, Icon> | null = null;
const icons = (): Record<string, Icon> => ICONS ??= {
  // Actions
  feed:   { s: FOODS.berry.frames[0], pal: FOODS.berry.pal },
  play:   { s: BALL_FRAMES[0], pal: BALL_PAL },
  light:  { s: BULB, pal: BULB_ON },
  'light-off': { s: BULB, pal: BULB_OFF },
  clean:  { s: ['...#...', '..#o#..', '.#ooo#.', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'] },                // sparkle
  // Feed and Play menus
  berry:  { s: FOODS.berry.frames[0], pal: FOODS.berry.pal },
  candy:  { s: FOODS.candy.wrapped!, pal: FOODS.candy.pal },
  medicine: { s: BOTTLE, pal: BOTTLE_PAL },
  hop:    { s: BALL_FRAMES[0], pal: BALL_PAL },
  catch:  { s: STAR_FRAMES[0], pal: STAR_PAL },
  back:   { s: ['..#....', '.##....', '#######', '.##....', '..#....'] },
  // The Status button: a heart, like on the Status page
  status: { s: HEART_FULL, pal: HEART_PAL },
  // The menu button
  menu:   { s: ['#######', '.......', '#######', '.......', '#######'] }
};

const SIZE = 9;   // every icon is centred on a 9 x 9 grid

// Every icon's name (for the asset gallery)
export const iconNames = () => Object.keys(icons());

// Draws an icon centred on (x, y) in whatever the drawing code is drawing into
export function drawIcon(name: string, x: number, y: number) {
  const { s, pal } = icons()[name];
  const w = Math.max(...s.map(r => r.length));
  sprite(s, x - Math.floor(w / 2), y - Math.floor(s.length / 2), pal);
}
const cache = new Map<string, string>();

export function iconURL(name: string) {
  let url = cache.get(name);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const { s, pal } = icons()[name];
    const w = Math.max(...s.map(r => r.length));
    const saved = ctx;
    setCtx(c.getContext('2d')!);
    try { sprite(s, Math.floor((SIZE - w) / 2), Math.floor((SIZE - s.length) / 2), pal); }
    finally { setCtx(saved); }
    url = c.toDataURL();
    cache.set(name, url);
  }
  return url;
}

// Gives a button its icon (from data-icon), keeping its text as the label
export function addIcon(b: HTMLElement) {
  const img = document.createElement('img');
  img.className = 'icon';
  img.alt = '';
  img.src = iconURL(b.dataset.icon!);
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = (b.textContent ?? '').trim();
  b.replaceChildren(img, label);
}

// Changes a button's icon and label (e.g. Light off / Light on)
export function setButton(b: HTMLElement, icon: string, label: string) {
  b.querySelector<HTMLImageElement>('img.icon')!.src = iconURL(icon);
  b.querySelector('.label')!.textContent = label;
}
