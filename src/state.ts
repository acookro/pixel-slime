import {
  params, SPEED, STAGES, SLEEP, SICK,
  type StageKey, type StatKey
} from './config.ts';
import { COLORS, type ColorKey } from './palette.ts';
import { VARIANTS, type Mood, type VariantKey } from './slimes.ts';
import type { FoodKey, Flavour } from './food.ts';
import { messUnhappiness, tidiness } from './mess.ts';
import { pet } from './pet.ts';
import { germRate, getSick, type Sickness } from './sick.ts';
import { clamp, pickKey, isKey } from './util.ts';

const KEY = 'pixel-slime-v5';

export type { StatKey };
export interface Leftover { food: FoodKey; x: number; at: number; flavour?: Flavour }
export interface Poop { x: number; at: number; size: StageKey }
export interface Shell { x: number; at: number }

export interface State {
  phase: 'egg' | 'pet';
  taps: number;
  variant: VariantKey;
  color: ColorKey;
  name: string | null;    // what the player named it (asked for right after it hatches)
  spots: ColorKey[];      // the egg's spot colours: random, so they don't give the slime away
  stage: StageKey;
  bornAt: number | null;
  leftovers: Leftover[];
  poops: Poop[];
  shells: Shell[];        // the bottom of the egg, left behind until it's cleaned up
  germs: number;          // 0-100: builds up from mess; at 100 it gets sick
  sick: Sickness | null;  // see sick.ts
  treats: number[];       // when it ate each recent treat (too many: a tummy ache)
  pets: number[];         // when each rewarded pet in the last hour happened
  digest: number[];       // times when each poop on its way comes out
  digestion: number;      // food eaten towards the next poop (see digest in mess.ts)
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
  // Set while the growing animation plays (see grow.ts). older: it grew up
  // (not made younger by the admin tools). step: how far the celebration
  // has got (0: not started, 1: first sparkles, 2: the new size has landed).
  grow: null as { start: number; from: StageKey; older: boolean; step: number } | null,
  announce: { text: '', until: 0 },
  wokeGrumpy: false,      // the last wake-up was a grumpy one (for its animation)
  dim: 0,                 // how dark the screen is (0 to 1), fades with sleep
  status: false,          // the Status page is showing on the screen
  naming: false,          // renaming it (from the menu)
  strokes: [] as number[] // when it was tapped recently (too many: it gets annoyed)
};

export function say(text: string, ms = 4000) {
  session.announce = { text, until: Date.now() + ms };
}

// What will hatch is decided when the egg is laid, but it stays a surprise
// until it hatches: the egg's spots are random colours.
export function newState(): State {
  const v = params.get('variant'), c = params.get('color');
  return {
    phase: 'egg', taps: 0,
    variant: isKey(VARIANTS, v) ? v : pickKey(VARIANTS),
    color: isKey(COLORS, c) ? c : pickKey(COLORS),
    spots: randomSpots(),
    name: null,
    stage: 'baby', bornAt: null,
    leftovers: [], poops: [], shells: [], digest: [], digestion: 0, germs: 0, sick: null, treats: [], pets: [],
    hunger: 100, happy: 100, energy: 100,
    asleep: null,
    lastSeen: Date.now()
  };
}

// Three different random colours for the egg's three spots
export function randomSpots(): ColorKey[] {
  const keys = Object.keys(COLORS) as ColorKey[];
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys.slice(0, 3);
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
  state.shells = state.shells || [];
  state.germs = state.germs || 0;
  state.sick = state.sick || null;
  state.treats = state.treats || [];
  state.pets = state.pets || [];
  // The cookie became a candy
  for (const l of state.leftovers as { food: string }[]) if (l.food === 'cookie') l.food = 'candy';
  state.name = state.name ?? null;
  state.spots = state.spots || randomSpots();
  state.digest = state.digest || [];
  state.digestion = state.digestion || 0;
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
    // Living in a mess makes it unhappy faster, asleep or not, and builds up germs
    const messDrain = messUnhappiness();
    const germs = germRate();
    // It never passes out in the middle of something (eating, playing...):
    // it finishes first, and passes out on the next tick
    const canPassOut = pet.action === null;

    while (minutes > 0) {
      if (state.asleep && state.energy >= 100) { wakeUp(); continue; }
      if (!state.asleep && state.energy <= 0 && canPassOut) { passOut(now - minutes * 60000 / SPEED); continue; }
      // Sickness: germs reaching 100, and getting worse when left untreated
      const at = now - minutes * 60000 / SPEED;
      if (!state.sick && state.germs >= 100) { getSick(at, 'mess'); continue; }
      const sickFor = state.sick ? (at - state.sick.since) * SPEED / 60000 : 0;
      if (state.sick && !state.sick.severe && sickFor >= SICK.severeAfterMin) { state.sick.severe = true; continue; }

      const stage = STAGES.find(s => age < s.until)!;
      let dt = Math.min(minutes, stage.until - age);
      if (state.asleep) dt = Math.min(dt, (100 - state.energy) / stage.sleepRegen);
      else if (canPassOut) dt = Math.min(dt, state.energy / stage.decay.energy);
      if (!state.sick && germs > 0) dt = Math.min(dt, (100 - state.germs) / germs);
      if (state.sick && !state.sick.severe) dt = Math.min(dt, SICK.severeAfterMin - sickFor);
      dt = Math.max(dt, 1e-9);   // always make progress

      const drain = state.asleep ? SLEEP.drainFactor : 1;
      state.hunger = clamp(state.hunger - stage.decay.hunger * drain * dt);
      const sickDrain = !state.sick ? 0 : state.sick.severe ? SICK.severeHappyPerMin : SICK.happyPerMin;
      state.happy = clamp(state.happy - (stage.decay.happy * drain + messDrain + sickDrain) * dt);
      if (!state.sick) state.germs = clamp(state.germs + germs * dt);
      if (state.germs > 99.9999) state.germs = 100;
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
      session.grow = { start: performance.now(), from: state.stage, older, step: 0 };
      state.stage = next;
      // (it only gets younger through the admin age buttons: no message)
      const kind = VARIANTS[state.variant].name;
      const who = state.name ?? 'Your ' + kind;
      // The first growth shows what kind of slime it is
      if (older) say(next === 'child' ? (state.name ? state.name + ' is a ' : "It's a ") + kind + '!' :
                     next === 'adult' ? who + ' is all grown up!' : who + ' grew bigger!');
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

export function currentMood(): Mood {
  if (state.sick) return 'sad';
  if (state.energy < 30) return 'sleepy';
  if (tidiness() < 50) return 'sad';
  if (state.happy >= 50 && state.hunger >= 30) return 'happy';
  return 'sad';
}
