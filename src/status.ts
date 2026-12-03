// The Status page: like the handheld originals, the pet's needs aren't on
// screen all the time. The Status button shows them on the device's screen
// instead of the scene: one row per need, its name and 5 hearts.
import { sprite, type Sprite } from './draw.ts';
import { drawText } from './font.ts';
import { state, session } from './state.ts';
import { tidiness } from './mess.ts';
import { renderUI } from './ui.ts';
import { SKULL } from './sick.ts';
import { C } from './palette.ts';

export const HEART_PAL = { r: '#a8506c' };
// The big heart (7 x 6), used for the Status button's icon
export const HEART_FULL: Sprite = ['.##.##.', '#rr#rr#', '#rrrrr#', '.#rrr#.', '..#r#..', '...#...'];

// The small hearts on the page (5 x 5): full, half (left side) and empty
export const HEARTS: Record<'full' | 'half' | 'empty', Sprite> = {
  full:  ['.#.#.', '#r#r#', '#rrr#', '.#r#.', '..#..'],
  half:  ['.#.#.', '#r#o#', '#rro#', '.#o#.', '..#..'],
  empty: ['.#.#.', '#o#o#', '#ooo#', '.#o#.', '..#..']
};

export const HEART_COUNT = 5;

// Each row: the need's name and how full it is (0 to 100)
export const STATUS_ROWS: [name: string, level: () => number][] = [
  ['HUNGER', () => state.hunger],
  ['HAPPY', () => state.happy],
  ['ENERGY', () => state.energy],
  ['TIDY', () => tidiness()]
];

// How many half hearts a level shows: 5 hearts, so each half is 10
export const halfHeartsFor = (level: number) => Math.round(level / (100 / (2 * HEART_COUNT)));

// Layout: rows 14 pixels apart, words on the left, hearts on the right
export const rowY = (i: number) => 6 + i * 14;
export const heartX = (k: number) => 64 - 3 - (HEART_COUNT * 6 - 1) + k * 6;

export function drawStatus() {
  // Sick: a skull and SICK along the bottom
  if (state.sick) {
    sprite(SKULL, 20, 56, { o: C.egg });
    drawText('SICK', 30, 57);
  }
  STATUS_ROWS.forEach(([name, level], i) => {
    const y = rowY(i);
    drawText(name, 3, y);
    const halves = halfHeartsFor(level());
    for (let k = 0; k < HEART_COUNT; k++) {
      const kind = halves >= 2 * k + 2 ? 'full' : halves === 2 * k + 1 ? 'half' : 'empty';
      sprite(HEARTS[kind], heartX(k), y, HEART_PAL);
    }
  });
}

// Shows or hides the Status page (toggles if `on` isn't given)
export function toggleStatus(on = !session.status) {
  if (session.status === on) return;
  session.status = on;
  renderUI();
}
