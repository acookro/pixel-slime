// Poop, tidiness, stink and the cleaning sweep.
import {
  GRID, GROUND, MAX_MESS, TIDY_PER_POOP, TIDY_PER_SPOILED,
  POOP_UNHAPPY_PER_MIN, SPOILED_UNHAPPY_PER_MIN, POOP_EVERY, POOP_MIN, SPEED, TIDY_PER_SHELL, SHELL_UNHAPPY_PER_MIN,
  TAPS_TO_HATCH, type StageKey
} from './config.ts';
import { C } from './palette.ts';
import { ctx, px, sprite, groundShadow, type Sprite } from './draw.ts';
import { state } from './state.ts';
import { isSpoiled, drawLeftovers } from './food.ts';
import type { Action } from './pet.ts';
import { clamp } from './util.ts';
import { drawEgg } from './egg.ts';

// A stacked swirl: dark rows between the tiers read as the grooves.
// One size per life stage, about the same size relative to the slime.
export const POOPS: Record<StageKey, Sprite> = {
  baby: [            // too small for a groove: just a little mound
    '..#..',
    '.#p#.',
    '#opp#',
    '#ppp#',
    '#####'
  ],
  child: [
    '...#...',
    '..#p#..',
    '.#ppp#.',
    '.#####.',
    '#poppp#',
    '#######'
  ],
  teen: [           // three tiers, still narrow
    '...#...',
    '..#p#..',
    '..###..',
    '.#ppp#.',
    '.#####.',
    '#poppp#',
    '#######'
  ],
  adult: [
    '....#....',
    '...#p#...',
    '..#ppp#..',
    '..#####..',
    '.#poppp#.',
    '.#######.',
    '#ppppppp#',
    '#########'
  ]
};
export const POOP_PAL = { p: '#8a6a48', o: '#b89a74' };
export const poopWidth = (size: StageKey) => POOPS[size][0].length;

// Tidy isn't stored: it's worked out from what's on screen
export function tidiness() {
  const spoiled = state.leftovers.filter(isSpoiled).length;
  const poops = state.poops.reduce((sum, p) => sum + TIDY_PER_POOP[p.size], 0);
  return clamp(100 - poops - TIDY_PER_SPOILED * spoiled - TIDY_PER_SHELL * state.shells.length);
}
export function messCount() {
  return state.poops.length + state.leftovers.filter(isSpoiled).length + state.shells.length;
}

// Extra happiness lost per minute because of the mess on screen
export function messUnhappiness() {
  const spoiled = state.leftovers.filter(isSpoiled).length;
  const poops = state.poops.reduce((sum, p) => sum + POOP_UNHAPPY_PER_MIN[p.size], 0);
  return poops + SPOILED_UNHAPPY_PER_MIN * spoiled + SHELL_UNHAPPY_PER_MIN * state.shells.length;
}

// Where things lie on the ground, so new things don't land on top of them.
// A shell is wide, so it takes up a few spots.
export function occupied() {
  return [
    ...[...state.poops, ...state.leftovers].map(i => i.x),
    ...state.shells.flatMap(s => [s.x - 8, s.x, s.x + 8])
  ];
}

// Pick a spot on the ground that isn't on top of something else
export function freeSpot() {
  const taken = occupied();
  let best = 32, bestGap = -1;
  for (let i = 0; i < 12; i++) {
    const x = 8 + Math.round(Math.random() * 48);
    const gap = Math.min(99, ...taken.map(t => Math.abs(t - x)));
    if (gap > bestGap) { best = x; bestGap = gap; }
  }
  return best;
}
// size: the slime's life stage when it pooped
export function addPoop(x = freeSpot(), size: StageKey = state.stage) {
  state.poops.push({ x, at: Date.now(), size });
}

// It ate: amount is how much hunger the food restored. Every POOP_EVERY of
// that makes a poop, due POOP_MIN minutes later, so a few berries in a row
// usually make one poop, and a candy barely counts.
export function digest(amount: number, now = Date.now()) {
  state.digestion += amount;
  while (state.digestion >= POOP_EVERY) {
    state.digestion -= POOP_EVERY;
    const [lo, hi] = POOP_MIN;
    state.digest.push(now + (lo + Math.random() * (hi - lo)) * 60000 / SPEED);
  }
}

// A meal is ready to come out (the pet plays the pooping animation for it)
export const poopDue = () => state.digest.some(t => t <= Date.now());

// Takes the next due meal off the list. Returns false if the room is
// already as messy as it gets, in which case that poop is skipped.
export function takeDuePoop() {
  const i = state.digest.findIndex(t => t <= Date.now());
  if (i >= 0) state.digest.splice(i, 1);
  return messCount() < MAX_MESS;
}

// Meals digested while the page was closed. The slime was wandering around
// meanwhile, so those poops are scattered at random spots. (Not if it's
// asleep: it holds on until it wakes up, then poops the usual way.)
export function catchUpDigestion() {
  if (state.asleep) return;
  while (poopDue()) if (takeDuePoop()) addPoop();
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

// The egg shells left from hatching. They're big, so they're drawn
// behind the slime (unlike the other messes).
export function drawShells() {
  for (const s of state.shells) drawEgg(0, 'bottom', s.x - 32, 0, TAPS_TO_HATCH);
}

// Leftover food (fresh or spoiled) and poops
export function drawMesses(time: number) {
  drawLeftovers(time);
  for (const p of state.poops) {
    const frame = POOPS[p.size];
    const w = frame[0].length;
    const x = p.x - Math.floor(w / 2), y = GROUND - frame.length;
    groundShadow(x, w);
    sprite(frame, x, y, POOP_PAL);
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
