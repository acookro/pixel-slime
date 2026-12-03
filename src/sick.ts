// Sickness: germs from living in a mess, a tummy ache from too many treats,
// getting worse when left untreated, and medicine.
import { SICK, type StageKey } from './config.ts';
import { C } from './palette.ts';
import { ctx, sprite, type Sprite } from './draw.ts';
import { state, say } from './state.ts';
import { pet, endAction, mouthAt } from './pet.ts';
import { spawnSparkles } from './particles.ts';
import { tick } from './ui.ts';
import { isSpoiled } from './food.ts';

export interface Sickness {
  since: number;               // when it got sick
  severe: boolean;             // left untreated too long: needs more medicine
  doses: number;               // medicine taken so far
  cause: 'mess' | 'treats';
}

// Germs per minute: they build up from whatever mess is on screen (bigger
// poops are worse), and slowly fade away while the room is clean
export function germRate() {
  const spoiled = state.leftovers.filter(isSpoiled).length;
  const rate = state.poops.reduce((sum, p) => sum + SICK.germsPerPoop[p.size as StageKey], 0)
             + SICK.germsPerSpoiled * spoiled + SICK.germsPerShell * state.shells.length;
  return rate > 0 ? rate : -SICK.germFade;
}

// at: when it happened (it may have been while the page was closed)
export function getSick(at: number, cause: Sickness['cause']) {
  if (state.sick) return;
  state.sick = { since: at, severe: false, doses: 0, cause };
  state.germs = 0;
  say(cause === 'treats' ? 'My tummy hurts...' : "I don't feel well...", 3000);
}

// It ate a treat. Too many within the hour (the Nth) gives it a tummy
// ache. Returns true if it just got sick.
export function ateTreat(now = Date.now()) {
  const windowMs = SICK.treatWindowMin * 60000;
  state.treats = [...state.treats.filter(t => now - t < windowMs), now];
  if (state.treats.length >= SICK.treatLimit && !state.sick) {
    state.treats = [];
    getSick(now, 'treats');
    return true;
  }
  return false;
}

// It took a dose of medicine. A normal sickness needs one; a severe one
// needs two. Returns 'cured' or 'more' (still needs another dose).
export function takeMedicine(): 'cured' | 'more' {
  if (!state.sick) return 'cured';
  state.sick.doses++;
  if (state.sick.doses < (state.sick.severe ? SICK.severeDoses : 1)) return 'more';
  state.sick = null;
  state.germs = 0;
  return 'cured';
}

// ---- Taking medicine ------------------------------------------------------------
// A bottle of blue syrup appears upside down above it and three drops fall,
// one at a time, into its open mouth; it gulps each one. Then the bottle
// fades, it pulls a face (yuck), and the dose works.
export const BOTTLE: Sprite = ['..###..', '..#k#..', '.##g##.', '#orrrr#', '#rrwrr#', '#rwwwr#', '#rrwrr#', '#rrrrr#', '.#####.'];
export const BOTTLE_PAL = { r: '#6f8fb0', g: '#dfe8c9', k: '#8a6a48', w: '#e6efc4' };
const POURING: Sprite = [...BOTTLE].reverse().map(r => r.replace('k', 'r'));   // upside down, cork off
const DROP: Sprite = ['rr', 'rr'];
export const MEDICINE = {
  drops: 3,
  appearMs: 400,        // the bottle fades in
  dropEvery: 900,       // a drop starts falling this often
  fallMs: 500,          // and takes this long to reach its mouth
  gulpMs: 250,
  yuckMs: 700,          // the face it pulls after the last drop
  happy: -5             // it tastes bad
};
export interface MedicineAction { kind: 'medicine'; t0: number; gulps: number }

// When each drop starts falling, and when the whole dose is done
const dropStart = (i: number) => MEDICINE.appearMs + i * MEDICINE.dropEvery;
const lastLands = () => dropStart(MEDICINE.drops - 1) + MEDICINE.fallMs;
const bottleX = () => Math.round(mouthAt.x) - 3;

export function updateMedicine(a: MedicineAction, time: number, dt: number, scale: number): boolean {
  const t = time - a.t0;
  pet.targetX = pet.x;
  pet.lean += (0 - pet.lean) * 0.3;
  const k = 1 - Math.exp(-dt / 80);
  let sx = 1, sy = 1;
  // Waiting with its mouth open while a drop falls, gulping when one lands
  for (let i = 0; i < MEDICINE.drops; i++) {
    const s = t - dropStart(i);
    if (s >= 0 && s < MEDICINE.fallMs) pet.mouth = 'open';
    if (s >= MEDICINE.fallMs && s < MEDICINE.fallMs + MEDICINE.gulpMs) {
      pet.mouth = 'shut';
      sx = 1.05; sy = 0.92;
      if (a.gulps <= i) a.gulps = i + 1;
    }
  }
  // Then: yuck
  if (t > lastLands() + MEDICINE.gulpMs) { pet.mood = 'sad'; sx = 1.06; sy = 0.9; }
  pet.sx += (sx - pet.sx) * k;
  pet.sy += (sy - pet.sy) * k;
  void scale;
  if (t < lastLands() + MEDICINE.gulpMs + MEDICINE.yuckMs) return true;

  // The dose works (a very sick slime needs a second one)
  state.happy = Math.max(0, state.happy + MEDICINE.happy);
  if (takeMedicine() === 'cured') {
    say('Yuck! ...but I feel better!', 3000);
    spawnSparkles(pet.x);
    pet.action = { kind: 'cheer', t0: time };
  } else {
    say('Yuck! I still feel sick...', 3000);
    endAction(time);
  }
  tick();
  return true;
}

// The bottle above it and the falling drop (drawn over the slime)
export function drawMedicine(a: MedicineAction, time: number) {
  const t = time - a.t0;
  const end = lastLands() + MEDICINE.gulpMs;
  if (t > end + 300) return;
  const x = bottleX();
  ctx.globalAlpha = Math.max(0, Math.min(1, t / MEDICINE.appearMs, 1 - (t - end) / 300));
  sprite(POURING, x, 0, BOTTLE_PAL);
  ctx.globalAlpha = 1;
  for (let i = 0; i < MEDICINE.drops; i++) {
    const s = t - dropStart(i);
    if (s < 0 || s >= MEDICINE.fallMs) continue;
    const p = s / MEDICINE.fallMs;
    const from = POURING.length, to = mouthAt.y;
    sprite(DROP, x + 2, Math.round(from + (to - from) * p * p), BOTTLE_PAL);
  }
}

// ---- Looks -------------------------------------------------------------------
// A little skull floats beside its head, like the handheld originals
export const SKULL: Sprite = ['.#####.', '#ooooo#', '#o#o#o#', '#ooooo#', '.#o#o#.', '..###..'];
// Its mouth goes wavy (queasy), its cheeks green, and its body a bit drab
export const SICK_MOUTH: Sprite = ['.#.#.', '#.#.#'];
export const SICK_BLUSH = '#6f8a4a';
export const SICK_TINT = '#9aa86a';

// bob: how far the skull is bobbing right now (set while the game runs).
// side: which side of its head it's on (1: right, -1: left).
export const sickFx = { bob: 0, side: 1 };

// Which side the skull goes on: it stays where it is unless it no longer
// fits there, so wobbling near the edge can't flip it back and forth.
const SKULL_W = 7, ROOM = 2;   // ROOM: a little spare, so it isn't right at the edge
export function skullSide(cx: number, half: number, side: number) {
  const fitsRight = cx + half + 1 + SKULL_W + ROOM <= 64;
  const fitsLeft = cx - half - 1 - SKULL_W - ROOM >= 0;
  if (side > 0 ? fitsRight : fitsLeft) return side;
  return fitsRight ? 1 : fitsLeft ? -1 : side;
}

// The skull, beside the top of its head. cx: where it stands; half: half
// its width; top: its top row. It floats on its own: it doesn't lean (or
// shiver) with the head, only moves along when the slime walks.
export function drawSkull(cx: number, half: number, top: number) {
  sickFx.side = skullSide(cx, half, sickFx.side);
  const x = sickFx.side > 0 ? cx + half + 1 : cx - half - SKULL_W - 1;
  sprite(SKULL, x, top - 3 + sickFx.bob, { o: C.egg });
}
