import {
  params, SPEED, STAGES, SLEEP,
  type StageKey, type StatKey
} from './config.ts';
import { COLORS, type ColorKey } from './palette.ts';
import { VARIANTS, type Mood, type VariantKey } from './slimes.ts';
import type { FoodKey } from './food.ts';
import { messUnhappiness, tidiness } from './mess.ts';
import { pet } from './pet.ts';
import { clamp, pickKey, isKey } from './util.ts';

const KEY = 'pixel-slime-v5';

export type { StatKey };
export interface Leftover { food: FoodKey; x: number; at: number }
export interface Poop { x: number; at: number; size: StageKey }

export interface State {
  phase: 'egg' | 'pet';
  taps: number;
  variant: VariantKey;
  color: ColorKey;
  stage: StageKey;
  bornAt: number | null;
  leftovers: Leftover[];
  poops: Poop[];
  digest: number[];       // times when each meal turns into a poop
  hunger: number;
  happy: number;
  energy: number;
  // Set while it's asleep. passedOut: it collapsed from exhaustion. hungry:
  // it went to bed hungry. Either way it wakes up unhappy.
  asleep: { since: number; passedOut: boolean; hungry?: boolean } | null;
  lastSeen: number;
}

// The saved pet. Reassigned (not just mutated) on a new egg, and swapped out
// temporarily by the asset gallery, so always read it through this binding.
export let state: State;
export function setState(s: State) { state = s; }

// Things that only matter while the page is open (never saved)
export const session = {
  hatchStart: null as number | null,                     // set while the hatching animation plays
  grow: null as { start: number; from: StageKey } | null, // set while the growing animation plays
  announce: { text: '', until: 0 },
  wokeGrumpy: false,      // the last wake-up was a grumpy one (for its animation)
  dim: 0                  // how dark the screen is (0 to 1), fades with sleep
};

export function say(text: string, ms = 4000) {
  session.announce = { text, until: Date.now() + ms };
}

// What will hatch is decided when the egg is laid (the egg's spots hint
// at the colour), but it stays a surprise until it hatches.
export function newState(): State {
  const v = params.get('variant'), c = params.get('color');
  return {
    phase: 'egg', taps: 0,
    variant: isKey(VARIANTS, v) ? v : pickKey(VARIANTS),
    color: isKey(COLORS, c) ? c : pickKey(COLORS),
    stage: 'baby', bornAt: null,
    leftovers: [], poops: [], digest: [],
    hunger: 100, happy: 100, energy: 100,
    asleep: null,
    lastSeen: Date.now()
  };
}

function load(): State | null {
  try { return JSON.parse(localStorage.getItem(KEY)!); } catch { return null; }
}

export function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function initState() {
  if (params.has('reset')) localStorage.removeItem(KEY);
  state = load() || newState();
  state.leftovers = state.leftovers || [];
  state.poops = state.poops || [];
  for (const p of state.poops) p.size = p.size || 'adult';   // saved before poops had sizes
  state.digest = state.digest || [];
  state.asleep = state.asleep || null;
}

export const stageInfo = (key: StageKey) => STAGES.find(s => s.key === key)!;
export const minutesSince = (t: number) => (Date.now() - t) * SPEED / 60000;
const ageAt = (time: number) => (time - state.bornAt!) * SPEED / 60000;
const ageMinutes = () => ageAt(Date.now());
const stageForAge = (min: number) => STAGES.find(s => min < s.until)!.key;

// Make the pet "live" while the page was closed (and between ticks), and
// grow it when it's time.
//
// Time is played forward in pieces. A piece ends at a birthday (each life
// stage has its own rates), when it wakes up (energy full), or when it
// passes out (energy empty), so all of those happen at the right moment
// even if the page was closed for hours.
export function applyElapsedTime() {
  const now = Date.now();
  if (state.phase === 'pet') {
    let minutes = (now - state.lastSeen) * SPEED / 60000;
    let age = ageAt(state.lastSeen);
    // Living in a mess makes it unhappy faster, asleep or not
    const messDrain = messUnhappiness();
    // It never passes out in the middle of something (eating, playing...):
    // it finishes first, and passes out on the next tick
    const canPassOut = pet.action === null;

    while (minutes > 0) {
      if (state.asleep && state.energy >= 100) { wakeUp(); continue; }
      if (!state.asleep && state.energy <= 0 && canPassOut) { passOut(now - minutes * 60000 / SPEED); continue; }

      const stage = STAGES.find(s => age < s.until)!;
      let dt = Math.min(minutes, stage.until - age);
      if (state.asleep) dt = Math.min(dt, (100 - state.energy) / stage.sleepRegen);
      else if (canPassOut) dt = Math.min(dt, state.energy / stage.decay.energy);
      dt = Math.max(dt, 1e-9);   // always make progress

      const drain = state.asleep ? SLEEP.drainFactor : 1;
      state.hunger = clamp(state.hunger - stage.decay.hunger * drain * dt);
      state.happy = clamp(state.happy - (stage.decay.happy * drain + messDrain) * dt);
      state.energy = clamp(state.energy + (state.asleep ? stage.sleepRegen : -stage.decay.energy) * dt);
      if (state.energy > 99.9999) state.energy = 100;
      if (state.energy < 0.0001) state.energy = 0;
      age += dt;
      minutes -= dt;
    }

    // Meals that are due to come out are handled by the pet (see startPoop),
    // or by catchUpDigestion if they came due while the page was closed.

    const next = stageForAge(ageMinutes());
    if (next !== state.stage && session.hatchStart === null) {
      const older = STAGES.findIndex(s => s.key === next) > STAGES.findIndex(s => s.key === state.stage);
      session.grow = { start: performance.now(), from: state.stage };
      state.stage = next;
      // (it only gets younger through the admin age buttons: no message)
      const name = VARIANTS[state.variant].name;
      if (older) say(next === 'adult' ? 'Your ' + name + ' is all grown up!' : 'Your ' + name + ' grew bigger!');
    }
  }
  state.lastSeen = now;
}

// ---- Sleep -----------------------------------------------------------------
// at: when it happened (it may have been while the page was closed)
export function fallAsleep(at: number, passedOut: boolean) {
  state.asleep = { since: at, passedOut, hungry: state.hunger < SLEEP.hungryBelow };
}

function passOut(at: number) {
  fallAsleep(at, true);
  say('It passed out from exhaustion!');
}

// Wakes it up. early: woken by the player, not because it was rested.
// Returns true if it woke up grumpy.
export function wakeUp(early = false) {
  const passedOut = state.asleep?.passedOut ?? false;
  const hungry = state.asleep?.hungry ?? false;
  const tired = early && state.energy < SLEEP.grumpyBelow;
  // The penalties add up (passing out hungry is the worst night there is)
  state.happy = clamp(state.happy
    + (passedOut ? SLEEP.passOutHappy : 0)
    + (hungry ? SLEEP.hungryHappy : 0)
    + (tired ? SLEEP.earlyWakeHappy : 0));
  state.asleep = null;
  const grumpy = passedOut || hungry || tired;
  session.wokeGrumpy = grumpy;
  say(passedOut ? 'Ugh... I passed out. I feel awful.'
    : hungry ? 'My tummy rumbled all night...'
    : tired ? 'Five more minutes...'
    : 'Good morning!', grumpy ? 4000 : 2500);
  return grumpy;
}

// Growing: flicker between the old and new size, like the classic handhelds
export function growingStage(now: number): StageKey {
  const grow = session.grow;
  if (!grow) return state.stage;
  const t = now - grow.start;
  if (t > 1500) { session.grow = null; return state.stage; }
  return Math.floor(t / 150) % 2 ? state.stage : grow.from;
}

export function currentMood(): Mood {
  if (state.energy < 30) return 'sleepy';
  if (tidiness() < 50) return 'sad';
  if (state.happy >= 50 && state.hunger >= 30) return 'happy';
  return 'sad';
}
