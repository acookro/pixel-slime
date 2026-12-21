// The pet on screen: movement, actions (feed, refuse, clean, cheer, poop,
// play, doze, wake) and drawing.
import {
  GRID, GROUND, WALK_SPEED, FULL_AT, AUTO_EAT_BELOW,
  CLEAN_HAPPY, SICK, type StageKey
} from './config.ts';
import { C, COLORS, mix } from './palette.ts';
import { px, fillShape, shadeShape, bodyRows, bumpRows, lobeRows, drawShadow, drawFace, type Rows } from './draw.ts';
import { state, session, save, say, stageInfo, currentMood, applyElapsedTime } from './state.ts';
import { shapeOf, type Mood, type Mouth, type Variant } from './slimes.ts';
import { FOODS, isSpoiled, foodPal, randomFlavour, type FoodKey, type Flavour } from './food.ts';
import { ateTreat, drawSkull, sickFx, updateMedicine, SICK_MOUTH, SICK_BLUSH, SICK_TINT, type MedicineAction } from './sick.ts';
import { POOP_PAL, addPoop, poopDue, poopWidth, takeDuePoop, occupied, digest } from './mess.ts';
import { SHELL_HALF } from './egg.ts';
import { spawnBits, spawnCrumbs, spawnHearts, spawnSparkles } from './particles.ts';
import type { GameAction } from './play.ts';
import { updateHop } from './hop.ts';
import { updateCatch } from './catch.ts';
import { updateDoze, updateWake, updateSleeping } from './sleep.ts';
import { absorbs, updateAbsorb, drawAbsorbed, absorbRows } from './absorb.ts';
import { updatePetting, type PetAction } from './petting.ts';
import { renderUI, setBusy, tick } from './ui.ts';
import { clamp } from './util.ts';

export type FeedAction = Extract<Action, { kind: 'feed' }>;

// What the pet is busy doing
export type Action =
  // Food drops, it walks over, takes three bites
  // (a candy has a flavour, and lands wrapped: unwrapAt is when it popped
  // its wrapper; refuse: it's too full)
  | { kind: 'feed'; stage: 'drop' | 'walk' | 'eat'; t0: number; food: FoodKey;
      fx: number; fy: number; vy: number;   // food position and fall speed
      bounced: boolean; bites: number; side: number; refuse: boolean;
      flavour?: Flavour; unwrapAt: number | null;
      // absorbing it (absorb.ts): where it started, and
      // where the food floats inside (as fractions of its width / height)
      startX?: number; spot?: { u: number; v: number } }
  // Shakes its head "no" (too full)
  | { kind: 'refuse'; t0: number }
  // A wave sweeps the screen
  | { kind: 'clean'; t0: number; sweepX: number; cleaned: number }
  // A happy hop (after eating or cleaning)
  | { kind: 'cheer'; t0: number }
  // Walks to a clear spot if needed, squats, strains, and a poop plops out
  // beside it. petX: where it squats. poopX: where the poop lands.
  | { kind: 'poop'; stage: 'walk' | 'strain'; t0: number; petX: number; poopX: number; popped: boolean }
  // A Play mini-game (see play.ts)
  | GameAction
  // Lying down to sleep, or passing out (sways dizzily, then flops)
  | { kind: 'doze'; t0: number; passedOut: boolean }
  // Waking up with a stretch (grumpy: a sad face)
  | { kind: 'wake'; t0: number; grumpy: boolean }
  // Taking medicine: drops from a bottle above it, into its mouth (sick.ts)
  | MedicineAction
  // Being petted: a squish and a happy wobble (petting.ts)
  | PetAction;

// Pooping: how squashed it gets while straining, and when the poop comes out
export const SQUAT = { sx: 1.12, sy: 0.84 };
const STRAIN_START = 200, POP_AT = 1100, RELIEF_MS = 500;
const BLINK_MS = 130;   // how long a blink keeps its eyes shut

// sx / sy: stretch factors. lean: how far the top tilts toward travel.
// y: how high it is off the ground (for hops). action: what it's busy doing.
// mood: a temporary face that overrides its real mood. mouth: eating mouth.
// sleeping: lying asleep on screen (it lags state.asleep by the doze and
// wake animations). nextZ: when the next Z floats up. grumpyUntil: shows a
// sad face until then, after a grumpy wake-up. blinkAt / blinking: when
// the next blink starts, and whether its eyes are shut for one right now.
export interface Pet {
  x: number; targetX: number; nextMoveAt: number;
  sx: number; sy: number; lean: number; y: number;
  action: Action | null;
  mood: Mood | null;
  mouth: Mouth | null;
  sleeping: boolean;
  nextZ: number;
  grumpyUntil: number;
  blinkAt: number;
  blinking: boolean;
}
export const pet: Pet = {
  x: 32, targetX: 32, nextMoveAt: 0, sx: 1, sy: 1, lean: 0, y: 0,
  action: null, mood: null, mouth: null,
  sleeping: false, nextZ: 0, grumpyUntil: 0, blinkAt: 0, blinking: false
};

// Put the pet back in the middle, doing nothing (for a new egg)
export function resetPet() {
  pet.x = pet.targetX = 32;
  pet.action = null;
  pet.y = 0;
  pet.sleeping = false;
  pet.grumpyUntil = 0;
}

// ---- Starting actions --------------------------------------------------------
export function startFeed(key: FoodKey) {
  applyElapsedTime();
  setBusy(true);
  // Drop the food on the side of the slime that has more room.
  // If it's full, it will refuse and the food stays on the ground.
  const dir = pet.x >= 32 ? -1 : 1;
  const taken = occupied();
  const candidates = [16, 22, 10, 28].flatMap(d => [pet.x + dir * d, pet.x - dir * d])
    .map(x => Math.round(Math.max(8, Math.min(56, x))));
  const fx = candidates.find(x => taken.every(t => Math.abs(t - x) >= 9)) ?? candidates[0];
  pet.action = { kind: 'feed', food: key, stage: 'drop', t0: performance.now(),
                 fx, fy: -45, vy: 0, bounced: false, bites: 0, side: 1,
                 refuse: state.hunger >= FULL_AT,
                 flavour: key === 'candy' ? randomFlavour() : undefined, unwrapAt: null };
}

// Medicine: only when it's sick (otherwise it shakes its head)
export function startMedicine() {
  applyElapsedTime();
  setBusy(true);
  const time = performance.now();
  if (!state.sick) {
    pet.action = { kind: 'refuse', t0: time };
    say("I'm not sick!", 2000);
    renderUI();
    return;
  }
  pet.action = { kind: 'medicine', t0: time, gulps: 0 };
}

export function startClean() {
  applyElapsedTime();
  setBusy(true);
  pet.action = { kind: 'clean', t0: performance.now(), sweepX: GRID + 2, cleaned: 0 };
}

function startPoop(time: number, v: Variant, scale: number) {
  if (!takeDuePoop()) return;   // already too messy: skip this one
  setBusy(true);
  const { petX, poopX } = planPoop(v, scale);
  pet.action = { kind: 'poop', stage: 'walk', t0: time, petX, poopX, popped: false };
}

// How far the poop lands from the slime's centre, so it sits right beside
// the squashed body with a 1-2 pixel gap
export const poopDistance = (v: Variant, stage: StageKey) =>
  Math.round(v.half * stageInfo(stage).scale * SQUAT.sx) + Math.floor(poopWidth(stage) / 2) + 2;

// Where to squat and which side the poop lands on. It poops right where it
// is if there's room on either side; otherwise it walks to the nearest spot
// that leaves the poop clear of other poops and food. If the room is too
// full for that, it picks the clearest spot it can find.
function planPoop(v: Variant, scale: number) {
  const CLEAR = 10;   // widest poop + 1 pixel gap
  const dist = poopDistance(v, state.stage);
  const half = Math.floor(poopWidth(state.stage) / 2);
  const margin = wanderMargin(v, scale);
  const taken = occupied();
  const gap = (x: number) => Math.min(CLEAR, ...taken.map(t => Math.abs(t - x)));

  const spots = [pet.x];
  for (let x = margin; x <= GRID - margin; x++) spots.push(x);
  let best = { petX: pet.x, poopX: 32, score: -Infinity };
  for (const petX of spots) {
    for (const side of [-1, 1]) {
      const poopX = Math.round(petX + side * dist);
      if (poopX < half || poopX > GRID - 1 - half) continue;   // poop must fit on screen
      // Room first, then the shortest walk; the random bit breaks ties
      const score = gap(poopX) * 100 - Math.abs(petX - pet.x) + Math.random() * 0.5;
      if (score > best.score) best = { petX, poopX, score };
    }
  }
  return best;
}

// How close to the walls it wanders
const wanderMargin = (v: Variant, scale: number) => Math.round(v.half * scale * 1.25) + 3;

// Admin: walk over to the left (-1) or right (1) edge and stay there a while
// (as close as it would ever wander). Does nothing while it's busy.
export const EDGE_STAY_MS = 20000;
export function walkToEdge(side: -1 | 1, time = performance.now()) {
  if (pet.action || pet.sleeping) return;
  const margin = wanderMargin(shapeOf(state.variant, state.stage), stageInfo(state.stage).scale);
  pet.targetX = side < 0 ? margin : GRID - margin;
  pet.nextMoveAt = time + EDGE_STAY_MS;
}


// ---- Running actions ---------------------------------------------------------
// Runs the current action. Returns true if the action set the body's shape
// itself this frame (so the normal walking/idle shape is skipped).
function updateAction(a: Action, time: number, dt: number, v: Variant, scale: number): boolean {
  const t = time - a.t0;

  if (a.kind === 'hop') return updateHop(a, time, dt, v, scale);
  if (a.kind === 'catch') return updateCatch(a, time, dt, v, scale);
  if (a.kind === 'doze') return updateDoze(a, time, scale);
  if (a.kind === 'wake') return updateWake(a, time);
  if (a.kind === 'medicine') return updateMedicine(a, time, dt, scale);
  if (a.kind === 'pet') return updatePetting(a, time);

  if (a.kind === 'refuse') {
    // Shake its head "no"
    pet.mood = 'sad';
    pet.targetX = pet.x;
    pet.lean = Math.sin(t / 60) * 2.2 * Math.max(0, 1 - t / 1000);
    pet.sx += (1 - pet.sx) * 0.2;
    pet.sy += (1 - pet.sy) * 0.2;
    if (t > 1000) endAction(time);
    return true;
  }

  if (a.kind === 'clean') {
    // A wave sweeps from right to left, washing away anything it passes
    pet.targetX = pet.x;
    a.sweepX = GRID + 2 - t * 0.075;
    const count = () => state.poops.length + state.leftovers.length + state.shells.length;
    const before = count();
    const washed = (i: { x: number }) => i.x + 4 > a.sweepX;
    const shellWashed = (s: { x: number }) => s.x + SHELL_HALF > a.sweepX;
    for (const item of [...state.poops, ...state.leftovers].filter(washed)) spawnSparkles(item.x);
    for (const s of state.shells.filter(shellWashed)) { spawnSparkles(s.x - 5); spawnSparkles(s.x + 5); }
    state.poops = state.poops.filter(i => !washed(i));
    state.leftovers = state.leftovers.filter(i => !washed(i));
    state.shells = state.shells.filter(s => !shellWashed(s));
    a.cleaned += before - count();
    if (a.sweepX < -4) {
      if (a.cleaned) {
        state.happy = clamp(state.happy + CLEAN_HAPPY);
        say('All clean!', 2500);
        // A happy hop, unless it's asleep (it just sleeps on)
        if (pet.sleeping) endAction(time);
        else pet.action = { kind: 'cheer', t0: time };
      } else {
        say('Already spotless!', 2000);
        endAction(time);
      }
      save();
      renderUI();
    }
    return false;
  }

  if (a.kind === 'cheer') {
    // A big hop and a little hop
    pet.mood = 'happy';
    pet.y = t < 450 ? 5 * scale * Math.sin(Math.PI * t / 450)
          : t < 750 ? 2 * scale * Math.sin(Math.PI * (t - 450) / 300) : 0;
    const air = pet.y > 0.5;
    pet.sy += ((air ? 1.1 : 1) - pet.sy) * 0.3;
    pet.sx += ((air ? 0.92 : 1) - pet.sx) * 0.3;
    pet.lean += (0 - pet.lean) * 0.2;
    if (t > 950) endAction(time);
    return true;
  }

  if (a.kind === 'poop') {
    if (a.stage === 'walk') {
      // Head to a spot with room (often it's already there)
      pet.targetX = a.petX;
      if (Math.abs(pet.targetX - pet.x) < 0.1) { a.stage = 'strain'; a.t0 = time; }
      return false;
    }
    // Stops, squats down and strains with its eyes squeezed shut...
    pet.targetX = pet.x;
    if (t < POP_AT) {
      const squat = t > STRAIN_START;
      const k = 1 - Math.exp(-dt / 120);
      pet.sx += ((squat ? SQUAT.sx : 1) - pet.sx) * k;
      pet.sy += ((squat ? SQUAT.sy : 1) - pet.sy) * k;
      pet.lean = squat ? Math.sin(t / 25) * 0.9 : pet.lean * (1 - k);
      if (squat) pet.mood = 'sleepy';
      return true;
    }
    // ...then a poop plops out beside it
    if (!a.popped) {
      a.popped = true;
      addPoop(a.poopX);
      spawnBits(Object.values(POOP_PAL), a.poopX);
      save();
      renderUI();
    }
    // Relieved: springs back up with a little stretch, then scoots away from it
    const r = t - POP_AT;
    pet.mood = 'happy';
    pet.sy += ((r < 150 ? 1.08 : 1) - pet.sy) * 0.3;
    pet.sx += ((r < 150 ? 0.94 : 1) - pet.sx) * 0.3;
    pet.lean += (0 - pet.lean) * 0.3;
    if (r > RELIEF_MS) {
      endAction(time);
      const margin = wanderMargin(v, scale);
      const away = Math.sign(pet.x - a.poopX) || 1;
      pet.targetX = Math.max(margin, Math.min(GRID - margin, pet.x + away * 8));
    }
    return true;
  }

  // Feeding
  if (a.stage === 'drop') {
    // Food falls, bounces once, and settles. The slime waits and watches.
    a.vy += 0.0006 * dt;
    a.fy = Math.min(0, a.fy + a.vy * dt);
    if (a.fy === 0 && a.vy > 0) {
      if (!a.bounced) {
        a.bounced = true; a.vy = -0.07;
        if (FOODS[a.food].wrapped) a.unwrapAt = time;   // the wrapper pops off
      }
      else if (a.refuse) {
        // Not hungry: leave it on the ground and shake its head
        state.leftovers.push({ food: a.food, x: a.fx, at: Date.now(), flavour: a.flavour });
        pet.action = { kind: 'refuse', t0: time };
        say("I'm full! I'll save it for later.", 2500);
        save();
        renderUI();
        return false;
      }
      else a.stage = 'walk';
    }
    pet.targetX = pet.x;
    return false;
  }

  if (a.stage === 'walk') {
    // Hurry over and stop right beside the food
    a.side = Math.sign(pet.x - a.fx) || 1;
    pet.targetX = a.fx + a.side * (Math.round(v.half * scale) + 3);
    if (Math.abs(pet.targetX - pet.x) < 6) pet.mouth = 'open';
    if (Math.abs(pet.targetX - pet.x) < 0.1) { a.stage = 'eat'; a.t0 = time; }
    return false;
  }

  // Absorbing it whole (absorb.ts), or the old chomping (an admin switch)
  if (absorbs()) return updateAbsorb(a, time, v, scale) || finishEating(a, time, v, scale);

  // Eating: three chomps, squashing down and lunging toward the food each time
  const CHOMP = 420, BITES = 3;
  const k = Math.floor(t / CHOMP), c = (t % CHOMP) / CHOMP;
  pet.mood = 'happy';
  if (k < BITES) {
    if (c > 0.25 && a.bites <= k) { a.bites = k + 1; spawnCrumbs(Object.values(foodPal(a.food, a.flavour)), a.fx); }
    // Mouth: open wide, snap shut on the bite, then chew (shut / smile)
    pet.mouth = c < 0.22 ? 'open'
              : c < 0.5 ? 'shut'
              : Math.floor((c - 0.5) / 0.12) % 2 ? 'shut' : null;
    const squeeze = c < 0.4 ? Math.sin(Math.PI * c / 0.4) : 0;
    pet.sy = 1 - 0.14 * squeeze;
    pet.sx = 1 + 0.1 * squeeze;
    pet.lean = -a.side * (1 + 2 * squeeze) * scale;
    return true;
  }
  return finishEating(a, time, v, scale);
}

// Finished eating: apply the food's effects and celebrate
function finishEating(a: FeedAction, time: number, v: Variant, scale: number) {
  const f = FOODS[a.food];
  state.happy = clamp(state.happy + f.happy);
  const before = state.hunger;
  state.hunger = clamp(state.hunger + f.hunger * stageInfo(state.stage).foodFill);
  digest(state.hunger - before);   // what it ate counts towards the next poop
  say(f.say, 2500);
  spawnHearts(f.hearts, pet.x, GROUND - v.h * scale);
  pet.action = { kind: 'cheer', t0: time };
  // One candy too many: a tummy ache (it still enjoyed it)
  if (a.food === 'candy' && ateTreat()) pet.action = null;
  if (!pet.action) endAction(time);
  tick();
  return true;
}

export function endAction(time: number) {
  pet.action = null;
  pet.y = 0;
  pet.targetX = pet.x;
  pet.nextMoveAt = time + 1500;
  setBusy(false);
}

export function updatePet(time: number, dt: number) {
  const v = shapeOf(state.variant, state.stage);
  const scale = stageInfo(state.stage).scale;
  const margin = wanderMargin(v, scale);
  // A grumpy face lingers for a while after a bad wake-up
  pet.mood = time < pet.grumpyUntil ? 'sad' : null;
  // Blinks every few seconds (only adult faces have closed eyes for it)
  if (time >= pet.blinkAt + BLINK_MS) pet.blinkAt = time + 2500 + Math.random() * 3500;
  pet.blinking = time >= pet.blinkAt;
  pet.mouth = null;

  // Falling asleep or waking up: the state changes first (from the Sleep
  // button, or the clock), and the pet catches up once it's free
  if (!pet.action && state.asleep && !pet.sleeping) {
    pet.action = { kind: 'doze', t0: time, passedOut: state.asleep.passedOut };
    setBusy(true);
  } else if (!pet.action && !state.asleep && pet.sleeping) {
    pet.sleeping = false;
    pet.action = { kind: 'wake', t0: time, grumpy: session.wokeGrumpy };
    setBusy(true);
  }

  // Sick: the skull bobs, it walks slower and wanders less
  sickFx.bob = Math.floor(time / 600) % 2;
  const sick = state.sick !== null;
  let speed = WALK_SPEED * (sick ? SICK.walkSpeed : 1);
  if (pet.action) {
    if (updateAction(pet.action, time, dt, v, scale)) return;
    if (pet.sleeping) { updateSleeping(time, dt, v, scale); return; }   // e.g. cleaning around it
    speed *= 1.6;
  } else if (pet.sleeping) {
    updateSleeping(time, dt, v, scale);
    return;
  } else if (poopDue() && Math.abs(pet.targetX - pet.x) < 0.1) {
    // A meal is ready to come out, and it has stopped walking
    startPoop(time, v, scale);
    return;
  } else if (state.hunger < AUTO_EAT_BELOW && state.leftovers.some(i => !isSpoiled(i))) {
    // Hungry again, and there's still good food on the ground: go eat it
    const item = state.leftovers.find(i => !isSpoiled(i))!;
    state.leftovers = state.leftovers.filter(i => i !== item);
    pet.action = { kind: 'feed', food: item.food, stage: 'walk', t0: time,
                   fx: item.x, fy: 0, vy: 0, bounced: true, bites: 0, side: 1, refuse: false,
                   flavour: item.flavour, unwrapAt: time - 1000 };
    setBusy(true);
    return;
  } else if (time > pet.nextMoveAt) {
    pet.targetX = Math.random() < (sick ? 0.7 : 0.35) ? pet.x : margin + Math.random() * (GRID - 2 * margin);
    pet.nextMoveAt = time + (3000 + Math.random() * 5000) * (sick ? 1.6 : 1);
  }

  const dx = pet.targetX - pet.x;
  const moving = Math.abs(dx) > 0.05;
  if (moving) pet.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
  const dir = moving ? Math.sign(dx) : 0;

  // Idle: barely-there breathing. Moving: stretch wide, squish down, lean in.
  const breath = Math.sin(time / 1600) * 0.012;
  const k = 1 - Math.exp(-dt / 150);
  pet.sx += ((moving ? 1.2 : 1 + breath) - pet.sx) * k;
  pet.sy += ((moving ? 0.84 : 1 - breath) - pet.sy) * k;
  pet.lean += (dir * 2 * scale - pet.lean) * k;
  // ...and now and then a little shiver
  if (sick && !moving) {
    const s = time % 4500;
    if (s < 400) pet.lean = Math.sin(s / 30) * 0.8 * scale;
  }
}

// ---- Drawing -----------------------------------------------------------------
// How glossy and rounded the body looks at each age: a baby is simple and
// flat, an adult has a highlight across the top of its dome with a glint,
// and fuller shading.
// shine: rows in the shine streak (down the upper-left edge). curl: pixels
// it curls along the top. rise: how high it sits (multiplies the variant's
// shineAt; lower is higher, away from the eyes). glint: a separate dot,
// to the right of the curl or below the streak.
// shade: rows of shading along the bottom. dither: plus a checkerboard row
// that fades it into the body. sideShade: shading up the lower right side
// too. shadeMix: how far the shading goes from the body colour towards the
// shade colour.
export const LOOK: Record<StageKey, {
  shine: number; curl: number; rise: number; glint: 'none' | 'below' | 'right';
  shade: number; dither: boolean; sideShade: boolean; shadeMix: number;
}> = {
  baby:  { shine: 1, curl: 0, rise: 1, glint: 'none',  shade: 0, dither: false, sideShade: false, shadeMix: 0 },
  child: { shine: 2, curl: 2, rise: 0.5, glint: 'none',  shade: 1, dither: true,  sideShade: false, shadeMix: 0.35 },
  teen:  { shine: 3, curl: 2, rise: 0.47, glint: 'none', shade: 2, dither: true,  sideShade: false, shadeMix: 0.38 },
  adult: { shine: 3, curl: 3, rise: 0.45, glint: 'right', shade: 2, dither: true,  sideShade: true,  shadeMix: 0.4 }
};

// Where its mouth is (and the top of its head), updated each time it's drawn
export const mouthAt = { x: 32, y: 40, top: 30 };
// The box around its body as last drawn (for tapping it)
export const petBox = { left: 0, right: -1, top: 0, bottom: -1 };

// One span per row: the leftmost one (for shapes with bumps, which can have
// several spans in a row)
function leftEdges(rows: Rows): Rows {
  const out = new Map<number, [number, number, number]>();
  for (const r of rows) if (!out.has(r[0]) || r[1] < out.get(r[0])![1]) out.set(r[0], r);
  return [...out.values()].sort((a, b) => a[0] - b[0]);
}

export function drawPet(stageKey: StageKey) {
  const v = shapeOf(state.variant, stageKey);
  // Sick: a drab body, green cheeks, a wavy mouth and a skull
  const sick = state.sick !== null;
  const col = sick ? { ...COLORS[state.color], body: mix(COLORS[state.color].body, SICK_TINT, 0.4) } : COLORS[state.color];
  const scale = stageInfo(stageKey).scale;
  const cx = Math.round(pet.x);
  const half = v.half * scale * pet.sx;
  const h = Math.max(3, Math.round(v.h * scale * pet.sy));
  const bottom = GROUND - Math.round(pet.y);
  const top = bottom - h;
  // The body, and any bumps on top (the base body is then shorter, and leans
  // less, so it lines up with the bumps)
  const lobes = v.lobes?.[stageKey];
  const baseH = Math.max(3, Math.round(h * (lobes?.baseH ?? v.baseH ?? 1)));
  const base = bodyRows(v.frac, cx, half, baseH, pet.lean * baseH / h, bottom);
  const bumps = v.bumps?.[stageKey];
  const offset = (y: number) => Math.round(pet.lean * (bottom - y - 0.5) / h);
  const headY = bottom - baseH;
  const lobed = lobes && lobeRows(Math.round(lobes.w * pet.sx), Math.max(2, Math.round(lobes.cap * pet.sy)),
                                   cx, top, headY + Math.round(5 * scale * pet.sy), offset);
  const extraRows = bumps ? bumpRows(bumps, cx, half, h, pet.sy / pet.sx, pet.lean, bottom) : lobed ? lobed.rows : null;
  let rows = extraRows ? [...base, ...extraRows].sort((a, b) => a[0] - b[0]) : base;
  // Absorbing food: its skin reaches out over the food in a lump
  const absorbing = absorbs() && pet.action?.kind === 'feed' && pet.action.stage === 'eat' ? pet.action : null;
  if (absorbing) rows = absorbRows(absorbing, performance.now(), rows);

  drawShadow(rows);
  petBox.top = rows[0][0];
  petBox.bottom = bottom - 1;
  petBox.left = Math.min(...rows.map(r => r[1]));
  petBox.right = Math.max(...rows.map(r => r[2]));

  if (v.extra) v.extra(cx, rows[0][0], pet.lean, stageKey);
  fillShape(rows, col.body);

  // Shading along the bottom (and up the lower right side), for volume
  const look = LOOK[stageKey];
  shadeShape(rows, mix(col.body, col.shade, look.shadeMix), look.shade,
             look.sideShade ? base[Math.round(base.length * 0.45)][0] : null, look.dither);
  // Lobes: the line between them, from where they meet down to the head
  if (lobed) for (let y = lobed.lineTop; y <= headY; y++) px(cx + offset(y), y, C.dark);
  // Food being absorbed, seen through the jelly (behind the shine and face)
  if (absorbing) drawAbsorbed(absorbing, performance.now(), rows, cx, half, h, bottom);

  // Shine: a short streak just inside the upper-left edge that follows the
  // curve of the body and curls along the top, plus (on an adult) a glint
  // (worked out on the base body: a bumpy one's left edge is still its own)
  const shineRows = extraRows ? leftEdges(rows) : base;
  const i = Math.min(shineRows.length - 2, Math.round(shineRows.length * v.shineAt * look.rise));
  for (let k = 0; k < look.shine && shineRows[i + k]; k++) px(shineRows[i + k][1] + 2, shineRows[i + k][0], C.egg);
  for (let k = 1; k <= look.curl; k++) px(shineRows[i][1] + 2 + k, shineRows[i][0], C.egg);
  if (look.glint === 'right') px(shineRows[i][1] + 4 + look.curl, shineRows[i][0], C.egg);
  const g = shineRows[i + look.shine + 1];
  if (look.glint === 'below' && g) px(g[1] + 2, g[0], C.egg);

  // Face: placed relative to this body's height and lean, so it always fits
  const face = stageKey === 'adult' ? v.adult ?? v.face : v.face;
  const eyeY = top + Math.round(h * (face.eyeAt ?? v.eyeAt));
  const eyeT = (eyeY - top) / h;
  const faceCx = cx + Math.round(pet.lean * (1 - eyeT));
  const mood = pet.mood || currentMood();
  const gapScale = stageKey === 'child' ? 0.8 : stageKey === 'teen' ? 0.9 : 1;
  mouthAt.x = faceCx;
  mouthAt.y = eyeY + face.mouthDy;
  drawFace(face, gapScale, faceCx, eyeY, mood, pet.mouth, pet.blinking,
           sick ? { blush: SICK_BLUSH, mouth: face.sickMouth ?? SICK_MOUTH } : undefined);
  mouthAt.top = rows[0][0];
  if (sick) drawSkull(cx, Math.round(half), rows[0][0]);
}
