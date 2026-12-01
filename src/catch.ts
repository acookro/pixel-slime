// Play, "catch": stars and pebbles fall one at a time from the top. The
// player holds the left or right side of the screen (or the arrow keys) to
// slide the slime under the stars and out from under the pebbles.
import { GRID, GROUND, CATCH } from './config.ts';
import { sprite, groundShadow, type Sprite } from './draw.ts';
import { state, say } from './state.ts';
import type { Variant } from './slimes.ts';
import { pet } from './pet.ts';
import { spawnBits, spawnSparkles } from './particles.ts';
import { drawPips, finishGame } from './play.ts';
import { renderUI } from './ui.ts';

type ItemKind = 'star' | 'pebble';

interface Item {
  kind: ItemKind;
  x: number;            // centre column
  y: number;            // top row
  vx: number; vy: number;
  scored: boolean;      // already counted
}

export interface CatchAction {
  kind: 'catch';
  // walk: heading to the middle. ready: a short pause before the first
  // item. game: items falling. (When it ends it switches to 'cheer' or idle.)
  stage: 'walk' | 'ready' | 'game';
  t0: number;                       // when the current stage started
  order: ItemKind[];                // what falls, in order
  results: ('clear' | 'miss')[];    // star caught / pebble dodged, or not
  caught: number;                   // stars caught
  hits: number;                     // pebbles that landed on it
  item: Item | null;
  nextItemAt: number;
  hold: -1 | 0 | 1;                 // which way the player is holding
  munchAt: number | null;           // when it last caught a star
  bonkAt: number | null;            // when a pebble last hit it
}

// ---- Art ---------------------------------------------------------------------
// A star that twinkles (its shine comes and goes), and a pebble
export const STAR_PAL = { y: '#d9c45e' };
export const STAR_FRAMES: Sprite[] = [
  ['...#...', '..#y#..', '###y###', '#yyoyy#', '.#yyy#.', '.#y#y#.', '.##.##.'],
  ['...#...', '..#o#..', '###y###', '#yyyyy#', '.#yyy#.', '.#y#y#.', '.##.##.']
];
const PEBBLE_PAL = { g: '#7f836c', l: '#b0b39a' };
export const PEBBLE: Sprite = ['.###.', '#lgg#', '#ggg#', '.###.'];
const SIZE: Record<ItemKind, number> = { star: 7, pebble: 5 };

// y: its top row. twinkle: which star frame.
export function drawItem(kind: ItemKind, x: number, y: number, twinkle = 0) {
  const size = SIZE[kind];
  const left = Math.round(x) - Math.floor(size / 2);
  const top = Math.round(y);
  const rows = kind === 'star' ? STAR_FRAMES[twinkle % 2] : PEBBLE;
  if (GROUND - (top + rows.length) < 4) groundShadow(left, size);   // about to land
  sprite(rows, left, top, kind === 'star' ? STAR_PAL : PEBBLE_PAL);
}

// ---- Geometry ----------------------------------------------------------------
// Half the slime's widest row: an item within this (plus a pixel) lands on it
const bodyHalf = (v: Variant, scale: number) => Math.round(v.half * scale);

// How far it can slide: the same range it wanders in
const range = (v: Variant, scale: number) => {
  const margin = Math.round(v.half * scale * 1.25) + 3;
  return [margin, GRID - margin];
};

// The row where things land on its head (its normal height, so it's fair)
const headY = (v: Variant, scale: number) => GROUND - Math.round(v.h * scale);

// Where an item can fall. A star: anywhere it can be caught (with a wide
// slime that reaches past its range). A pebble: only where it can be got
// out from under (a wide slime can't dodge one falling in the middle).
function dropX(kind: ItemKind, v: Variant, scale: number) {
  const [left, right] = range(v, scale);
  const w = bodyHalf(v, scale);
  const lo = 4, hi = GRID - 5;
  const spots: number[] = [];
  for (let x = lo; x <= hi; x++) {
    const catchable = x >= left - w && x <= right + w;
    const dodgeable = x < right - w - 1 || x > left + w + 1;
    if (kind === 'star' ? catchable : dodgeable) spots.push(x);
  }
  return spots[Math.floor(Math.random() * spots.length)];
}

// Fall speed (pixels per ms) for item number i. It must have time to slide
// across its whole range, plus the leeway for that item.
function fallSpeed(i: number, v: Variant, scale: number, kind: ItemKind) {
  const [left, right] = range(v, scale);
  const [start, shrink] = CATCH.leewayMs;
  const leeway = start - shrink * i + (state.stage === 'baby' ? CATCH.babyExtraMs : 0);
  const fallTime = (right - left) / CATCH.moveSpeed + leeway;
  return (headY(v, scale) - (-SIZE[kind])) / fallTime;
}

// ---- Running the game ----------------------------------------------------------
export function newCatchAction(time: number): CatchAction {
  // The stars and pebbles, shuffled
  const order: ItemKind[] = [];
  for (let i = 0; i < CATCH.items; i++) order.push(i < CATCH.stars ? 'star' : 'pebble');
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { kind: 'catch', stage: 'walk', t0: time, order, results: [], caught: 0, hits: 0,
           item: null, nextItemAt: 0, hold: 0, munchAt: null, bonkAt: null };
}

// Same contract as updateAction in pet.ts: returns true if it set the
// body's shape itself this frame.
export function updateCatch(a: CatchAction, time: number, dt: number, v: Variant, scale: number): boolean {
  if (a.stage === 'walk') {
    pet.targetX = GRID / 2;
    if (Math.abs(pet.targetX - pet.x) < 0.1) {
      a.stage = 'ready';
      a.t0 = time;
      say('Hold left or right to catch the stars!', 3000);
      renderUI();
    }
    return false;
  }

  if (a.stage === 'ready' && time - a.t0 > 800) {
    a.stage = 'game';
    a.nextItemAt = time;
  }

  // The slime: slides while the player holds a side
  const [left, right] = range(v, scale);
  const before = pet.x;
  pet.x = Math.max(left, Math.min(right, pet.x + a.hold * CATCH.moveSpeed * dt));
  pet.targetX = pet.x;
  const moving = Math.abs(pet.x - before) > 0.01;
  const bonked = a.bonkAt !== null && time - a.bonkAt < 450;
  const k = 1 - Math.exp(-dt / 80);
  pet.sx += ((bonked ? 1.15 : moving ? 1.15 : 1) - pet.sx) * k;
  pet.sy += ((bonked ? 0.78 : moving ? 0.88 : 1) - pet.sy) * k;
  pet.lean += ((moving ? a.hold * 1.5 * scale : 0) - pet.lean) * k;

  // Face: sad when bonked, chewing after a catch, mouth open when a star
  // is about to land on it
  const it = a.item;
  const w = bodyHalf(v, scale);
  pet.mood = bonked ? 'sad' : 'happy';
  if (!bonked && a.munchAt !== null && time - a.munchAt < 360) {
    pet.mouth = Math.floor((time - a.munchAt) / 90) % 2 ? null : 'shut';
  } else if (!bonked && it && it.kind === 'star' && !it.scored
             && Math.abs(it.x - pet.x) <= w + 1 && headY(v, scale) - (it.y + SIZE.star) < 12) {
    pet.mouth = 'open';
  }

  if (a.stage !== 'game') return true;

  // The falling item
  if (!it) {
    if (a.results.length >= CATCH.items) { finish(a, time, headY(v, scale)); return true; }
    if (time >= a.nextItemAt) {
      const i = a.results.length;
      const kind = a.order[i];
      a.item = { kind, x: dropX(kind, v, scale), y: -SIZE[kind],
                 vx: 0, vy: fallSpeed(i, v, scale, kind), scored: false };
    }
    return true;
  }

  it.x += it.vx * dt;
  it.y += it.vy * dt;
  if (it.scored && it.vx !== 0) it.vy += 0.0004 * dt;   // knocked off: arcs away and falls

  const bottom = it.y + SIZE[it.kind];
  if (!it.scored && bottom >= headY(v, scale) && Math.abs(it.x - pet.x) <= w + 1) {
    // It lands on the slime
    it.scored = true;
    if (it.kind === 'star') {
      a.results.push('clear');
      a.caught++;
      a.munchAt = time;
      spawnSparkles(Math.round(pet.x));
      a.item = null;
      a.nextItemAt = time + CATCH.gapMs;
    } else {
      a.results.push('miss');
      a.hits++;
      a.bonkAt = time;
      it.vx = it.x >= pet.x ? 0.03 : -0.03;
      it.vy = -0.06;
    }
    return true;
  }
  if (!it.scored && bottom >= GROUND) {
    // It reaches the ground: a missed star, or a dodged pebble
    it.scored = true;
    a.results.push(it.kind === 'star' ? 'miss' : 'clear');
    spawnBits(it.kind === 'star' ? [STAR_PAL.y] : [PEBBLE_PAL.g, PEBBLE_PAL.l], Math.round(it.x));
    a.item = null;
    a.nextItemAt = time + CATCH.gapMs;
    return true;
  }
  if (it.scored && (it.y > GRID || it.x < -6 || it.x > GRID + 6)) {
    a.item = null;                                       // the knocked-off pebble is gone
    a.nextItemAt = time + CATCH.gapMs;
  }
  return true;
}

// top: the slime's top row, where the hearts start
function finish(a: CatchAction, time: number, top: number) {
  const perfect = a.caught === CATCH.stars && a.hits === 0;
  finishGame(time, top, {
    happy: CATCH.happyBase + CATCH.happyPerStar * a.caught + CATCH.pebbleHappy * a.hits,
    energy: CATCH.energy,
    message: perfect ? 'Perfect! All ' + CATCH.stars + ' stars!'
      : 'Caught ' + a.caught + ' of ' + CATCH.stars + ' stars!' + (a.hits ? ' Ouch!' : ''),
    hearts: perfect ? 3 : a.caught >= CATCH.cheerAt ? 1 : 0
  });
}

// The player holding a side (-1 left, 1 right), or letting go (0)
export function catchHold(a: CatchAction, dir: -1 | 0 | 1) {
  if (a.stage === 'walk') return false;
  a.hold = dir;
  return true;
}

// Drawn after the messes, so items fall over them
export function drawCatch(a: CatchAction, time: number) {
  if (a.stage === 'walk') return;
  const it = a.item;
  if (it) drawItem(it.kind, it.x, it.y, Math.floor(time / 250));
  drawPips(a.results, CATCH.items);   // on top, as items fall in past them
}
