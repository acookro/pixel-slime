// Poop, tidiness, stink and the cleaning sweep.
import { GRID, GROUND, TIDY_PER_POOP, TIDY_PER_SPOILED } from './config.ts';
import { C } from './palette.ts';
import { ctx, px, sprite, groundShadow } from './draw.ts';
import { state } from './state.ts';
import { isSpoiled, drawLeftovers } from './food.ts';
import type { Action } from './pet.ts';
import { clamp } from './util.ts';

// A stacked swirl: dark rows between the tiers read as the grooves
export const POOP = [
  '....#....',
  '...#p#...',
  '..#ppp#..',
  '..#####..',
  '.#poppp#.',
  '.#######.',
  '#ppppppp#',
  '#########'
];
export const POOP_PAL = { p: '#8a6a48', o: '#b89a74' };

// Tidy isn't stored: it's worked out from what's on screen
export function tidiness() {
  const spoiled = state.leftovers.filter(isSpoiled).length;
  return clamp(100 - TIDY_PER_POOP * state.poops.length - TIDY_PER_SPOILED * spoiled);
}
export function messCount() {
  return state.poops.length + state.leftovers.filter(isSpoiled).length;
}

// Pick a spot on the ground that isn't on top of something else
export function freeSpot() {
  const taken = [...state.poops, ...state.leftovers].map(i => i.x);
  let best = 32, bestGap = -1;
  for (let i = 0; i < 12; i++) {
    const x = 8 + Math.round(Math.random() * 48);
    const gap = Math.min(99, ...taken.map(t => Math.abs(t - x)));
    if (gap > bestGap) { best = x; bestGap = gap; }
  }
  return best;
}
export function addPoop() {
  state.poops.push({ x: freeSpot(), at: Date.now() });
}

// Wavy stink lines above something smelly
export function drawStink(x: number, y: number, time: number) {
  const phase = Math.floor(time / 300) % 2;
  ctx.globalAlpha = 0.55;
  for (const sx of [x - 2, x + 2]) {
    for (let i = 0; i < 4; i++) px(sx + ((i + phase) % 2), y - i, C.dark);
  }
  ctx.globalAlpha = 1;
}

// Leftover food (fresh or spoiled) and poops, drawn behind the slime
export function drawMesses(time: number) {
  drawLeftovers(time);
  for (const p of state.poops) {
    const x = p.x - 4, y = GROUND - POOP.length;
    groundShadow(x, 9);
    sprite(POOP, x, y, POOP_PAL);
    drawStink(p.x, y - 2, time + p.x * 37);
  }
}

// The cleaning wave
export function drawSweep(a: Action | null, time: number) {
  if (!a || a.kind !== 'clean') return;
  for (let y = 0; y < GRID; y++) {
    const x = Math.round(a.sweepX + Math.sin(y / 3 + time / 60));
    px(x, y, C.dark);
    px(x + 1, y, C.egg);
    px(x + 2, y, C.egg);
  }
}
