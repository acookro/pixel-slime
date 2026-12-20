// Sleep: the light switch, the doze / pass-out / wake animations, the
// sleeping pose with its slow breathing and Z's, and the screen dimming.
// (When it goes to bed, naps, wakes up and passes out is worked out with
// the clock, in applyElapsedTime in state.ts: it does all that by itself.)
import { GRID, GROUND, SLEEP } from './config.ts';
import { C } from './palette.ts';
import { ctx } from './draw.ts';
import { state, session, save, applyElapsedTime } from './state.ts';
import type { Variant } from './slimes.ts';
import { pet, endAction, type Action } from './pet.ts';
import { spawnZ } from './particles.ts';
import { renderUI } from './ui.ts';

// Lying asleep it spreads out flat
export const SLEEP_SHAPE = { sx: 1.14, sy: 0.74 };
// Passing out: it sways dizzily this long before it flops over
const DIZZY_MS = 900;

// The Light button: the room's light, switched off and on whenever the
// player likes (say, when they go to bed). The slime doesn't mind the dark:
// it still goes to bed at its own bedtime, and a night in the dark makes it
// happier in the morning (when the light comes back on).
export function toggleLight() {
  applyElapsedTime();
  state.dark = !state.dark;
  save();
  renderUI();
}

type DozeAction = Extract<Action, { kind: 'doze' }>;
type WakeAction = Extract<Action, { kind: 'wake' }>;

// Lying down to sleep. Passing out, it first sways with its eyes drooping,
// then flops down hard.
export function updateDoze(a: DozeAction, time: number, scale: number) {
  const t = time - a.t0;
  pet.targetX = pet.x;
  pet.mood = 'sleepy';
  if (a.passedOut && t < DIZZY_MS) {
    pet.lean = Math.sin(t / 80) * 2.5 * Math.max(0.5, scale);
    pet.sy += (0.92 - pet.sy) * 0.1;
    pet.sx += (1.04 - pet.sx) * 0.1;
    return true;
  }
  pet.blinking = true;   // eyes closed as it lies down (adults have half-lids when just sleepy)
  const f = a.passedOut ? t - DIZZY_MS : t;
  pet.lean += (0 - pet.lean) * 0.4;
  // Flopping squashes it past flat for a moment; lying down is gentle
  const k = a.passedOut ? 0.45 : 0.12;
  const squash = a.passedOut && f < 120 ? 0.1 : 0;
  pet.sy += (SLEEP_SHAPE.sy - squash - pet.sy) * k;
  pet.sx += (SLEEP_SHAPE.sx + squash - pet.sx) * k;
  if (f > (a.passedOut ? 300 : 700)) {
    endAction(time);
    pet.sleeping = true;
    pet.nextZ = time + 400;
  }
  return true;
}

// Asleep: lies flat, breathing slowly, with Z's floating up
export function updateSleeping(time: number, dt: number, v: Variant, scale: number) {
  pet.mood = 'sleepy';
  pet.blinking = true;   // eyes closed
  pet.targetX = pet.x;
  const breath = Math.sin(time / 900) * 0.04;
  const k = 1 - Math.exp(-dt / 200);
  pet.sx += (SLEEP_SHAPE.sx - breath * 0.5 - pet.sx) * k;
  pet.sy += (SLEEP_SHAPE.sy + breath - pet.sy) * k;
  pet.lean += (0 - pet.lean) * k;
  if (time > pet.nextZ) {
    spawnZ(pet.x + Math.round(v.half * scale * 0.5), GROUND - Math.round(v.h * scale * SLEEP_SHAPE.sy) - 3);
    pet.nextZ = time + SLEEP.zEveryMs;
  }
}

// Waking up: a big stretch, then back to normal. Grumpy: a sad face that
// lingers for a while.
export function updateWake(a: WakeAction, time: number) {
  const t = time - a.t0;
  pet.targetX = pet.x;
  pet.mood = a.grumpy ? 'sad' : 'happy';
  const stretch = t < 250;
  pet.sy += ((stretch ? 1.12 : 1) - pet.sy) * 0.25;
  pet.sx += ((stretch ? 0.9 : 1) - pet.sx) * 0.25;
  pet.lean += (0 - pet.lean) * 0.25;
  if (t > 700) {
    endAction(time);
    if (a.grumpy) pet.grumpyUntil = time + SLEEP.grumpyMs;
  }
  return true;
}

// ---- Screen dimming -----------------------------------------------------------
// Dark with the light off (asleep or not), a little dim while it sleeps
// with the light on, normal otherwise
export const LIGHT_ON_DIM = 0.35;
export function updateDim(dt: number) {
  const target = state.dark ? 1 : state.asleep ? LIGHT_ON_DIM : 0;
  session.dim += (target - session.dim) * (1 - Math.exp(-dt / 400));
}

// level: 0 (normal) to 1 (fully dimmed)
export function drawDim(level: number) {
  if (level < 0.01) return;
  ctx.fillStyle = C.dark;
  ctx.globalAlpha = 0.38 * level;
  ctx.fillRect(0, 0, GRID, GRID);
  ctx.globalAlpha = 1;
}
