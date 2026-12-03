// The Status page: like the handheld originals, the pet's needs aren't on
// screen all the time. The Status button shows them on the device's screen
// instead of the scene: one row per need, with the icon of the button that
// fixes it and up to 4 hearts.
import { sprite, type Sprite } from './draw.ts';
import { state, session } from './state.ts';
import { tidiness } from './mess.ts';
import { drawIcon } from './icons.ts';
import { renderUI } from './ui.ts';

// A heart, full (pink) or empty (pale), each 7 x 6
export const HEART_PAL = { r: '#a8506c' };
export const HEART_FULL: Sprite = ['.##.##.', '#rr#rr#', '#rrrrr#', '.#rrr#.', '..#r#..', '...#...'];
export const HEART_EMPTY: Sprite = ['.##.##.', '#oo#oo#', '#ooooo#', '.#ooo#.', '..#o#..', '...#...'];

// Each row: the icon of the button that helps (Feed, Play, Sleep, Clean)
// and how full that need is (0 to 100)
const ROWS: [icon: string, level: () => number][] = [
  ['feed', () => state.hunger],
  ['play', () => state.happy],
  ['sleep', () => state.energy],
  ['clean', () => tidiness()]
];

// 4 hearts, each a quarter
export const heartsFor = (level: number) => Math.round(level / 25);

export function drawStatus() {
  ROWS.forEach(([icon, level], i) => {
    const y = 11 + i * 13;               // row centres: 11, 24, 37, 50
    drawIcon(icon, 10, y);
    const n = heartsFor(level());
    for (let k = 0; k < 4; k++) sprite(k < n ? HEART_FULL : HEART_EMPTY, 20 + k * 9, y - 3, HEART_PAL);
  });
}

// Shows or hides the Status page (toggles if `on` isn't given)
export function toggleStatus(on = !session.status) {
  if (session.status === on) return;
  session.status = on;
  renderUI();
}
