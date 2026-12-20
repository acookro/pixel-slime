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
// Set while it's asleep. wakeAt: when it wakes up in the morning, or null
// for a nap (it wakes when it's rested). passedOut: it collapsed from
// exhaustion. hungry: it went to bed hungry. dark: the light is off.
// lightOnMin: how long the light was on while it slept the night.
export interface Asleep {
  since: number; wakeAt: number | null; passedOut: boolean;
  hungry?: boolean; dark?: boolean; lightOnMin?: number;
}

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
  asleep: Asleep | null;
  // When it next goes to bed for the night (null: a baby, which only naps)
  bedtimeAt: number | null;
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
    asleep: null, bedtimeAt: null,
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
  if (state.asleep) state.asleep.wakeAt ??= null;   // saved before bedtimes: a nap
  if (state.bedtimeAt === undefined) state.bedtimeAt = state.phase === 'pet' ? scheduleBedtime(Date.now(), state.stage) : null;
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
// stage has its own rates and bedtime), at bedtime, in the morning, when
// it's tired enough for a nap or rested after one, or when it gets sick,
// so all of those happen at the right moment even if the page was closed
// for hours.
export function applyElapsedTime() {
  const now = Date.now();
  if (state.phase === 'pet') {
    let minutes = (now - state.lastSeen) * SPEED / 60000;
    let age = ageAt(state.lastSeen);
    // Living in a mess makes it unhappy faster and builds up germs
    const messDrain = messUnhappiness();
    const germs = germRate();
    // It never falls asleep in the middle of something (eating, playing...):
    // it finishes first, and goes to sleep on the next tick
    const free = pet.action === null;
    // (game minutes until a moment on the clock)
    const until = (t: number, at: number) => (t - at) * SPEED / 60000;
    let bedStage = state.stage;

    // (things due exactly now happen too, so it runs once more at the end)
    for (;;) {
      minutes = Math.max(0, minutes);
      const at = now - minutes * 60000 / SPEED;
      const stage = STAGES.find(s => age < s.until)!;
      // A birthday: the new stage has its own bedtime
      if (stage.key !== bedStage) {
        bedStage = stage.key;
        if (!state.asleep) { state.bedtimeAt = scheduleBedtime(at, stage.key); continue; }
      }
      const bedtime = state.bedtimeAt !== null && at >= state.bedtimeAt;
      if (state.asleep) {
        // Morning, or rested after a nap
        if (state.asleep.wakeAt !== null ? at >= state.asleep.wakeAt : state.energy >= 100) { wakeUp(at, false, stage.key); continue; }
        // Napping at bedtime: it sleeps on through the night
        if (state.asleep.wakeAt === null && bedtime) { sleepTheNight(at, stage.key); continue; }
      } else if (free) {
        if (bedtime) { fallAsleep(at, 'night', stage.key); continue; }
        if (state.energy <= 0) { fallAsleep(at, 'passout', stage.key); continue; }
        if (state.energy <= SLEEP.napBelow) { fallAsleep(at, 'nap', stage.key); continue; }
      }
      // Sickness: germs reaching 100, and getting worse when left untreated
      if (!state.sick && state.germs >= 100) { getSick(at, 'mess'); continue; }
      const sickFor = state.sick ? (at - state.sick.since) * SPEED / 60000 : 0;
      if (state.sick && !state.sick.severe && sickFor >= SICK.severeAfterMin) { state.sick.severe = true; continue; }
      if (minutes <= 0) break;

      let dt = Math.min(minutes, stage.until - age);
      if (state.asleep) {
        dt = Math.min(dt, state.asleep.wakeAt !== null ? until(state.asleep.wakeAt, at)
                                                       : (100 - state.energy) / stage.sleepRegen);
        if (state.asleep.wakeAt === null && state.bedtimeAt !== null) dt = Math.min(dt, until(state.bedtimeAt, at));
      } else if (free) {
        if (state.bedtimeAt !== null) dt = Math.min(dt, until(state.bedtimeAt, at));
        dt = Math.min(dt, (state.energy - (state.energy > SLEEP.napBelow ? SLEEP.napBelow : 0)) / stage.decay.energy);
      }
      if (!state.sick && germs > 0) dt = Math.min(dt, (100 - state.germs) / germs);
      if (state.sick && !state.sick.severe) dt = Math.min(dt, SICK.severeAfterMin - sickFor);
      dt = Math.max(dt, 1e-9);   // always make progress

      // Asleep it hardly notices hunger, boredom or the mess (germs still grow)
      const drain = state.asleep ? SLEEP.drainFactor : 1;
      state.hunger = clamp(state.hunger - stage.decay.hunger * drain * dt);
      const sickDrain = !state.sick ? 0 : state.sick.severe ? SICK.severeHappyPerMin : SICK.happyPerMin;
      state.happy = clamp(state.happy - ((stage.decay.happy + messDrain) * drain + sickDrain) * dt);
      // Sleeping the night with the light on
      if (state.asleep && state.asleep.wakeAt !== null && !state.asleep.dark) {
        state.asleep.lightOnMin = (state.asleep.lightOnMin ?? 0) + dt;
      }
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
// Bedtimes are on the real (local) clock: each stage has its own (night in
// STAGES), and a baby only naps.

// The next time it's this hour o'clock, at or after t
export function nextHour(t: number, hour: number) {
  const d = new Date(t);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() < t) d.setDate(d.getDate() + 1);
  return d.getTime();
}

// Is t in the night (between a stage's bedtime and waking hour)?
export function isNight(t: number, [bed, wake]: [number, number]) {
  const d = new Date(t), h = d.getHours() + d.getMinutes() / 60;
  return bed > wake ? h >= bed || h < wake : h >= bed && h < wake;
}

// When it should next go to bed, from t: right away if it's already night,
// otherwise this evening (or null for a baby)
export function scheduleBedtime(t: number, stage: StageKey) {
  const night = stageInfo(stage).night;
  if (!night) return null;
  return isNight(t, night) ? t : nextHour(t, night[0]);
}

// at: when it happened (it may have been while the page was closed).
// night: going to bed for the night (wakes in the morning). nap: tired
// out (wakes when it's rested). passout: collapsed with no energy left.
export function fallAsleep(at: number, kind: 'night' | 'nap' | 'passout', stage = state.stage) {
  state.asleep = { since: at, wakeAt: null, passedOut: kind === 'passout', dark: false, lightOnMin: 0 };
  if (kind === 'night') sleepTheNight(at, stage);
  say(kind === 'passout' ? 'It passed out from exhaustion!' : kind === 'night' ? 'Time for bed. Good night!' : 'Time for a nap...', 3000);
}

// It's asleep for the night: it wakes up in the morning
function sleepTheNight(at: number, stage: StageKey) {
  const night = stageInfo(stage).night;
  if (!state.asleep || !night) return;
  state.asleep.wakeAt = nextHour(at, night[1]);
  state.asleep.hungry = state.hunger < SLEEP.hungryBelow;
}

// Wakes it up, at the time it happened. early: the admin tools woke it up
// (then it stays up tonight, without a penalty). Returns true if it woke
// up grumpy.
export function wakeUp(at = Date.now(), early = false, stage = state.stage) {
  const a = state.asleep;
  if (!a) return false;
  const night = a.wakeAt !== null;
  const passedOut = a.passedOut;
  const hungry = !early && night && (a.hungry ?? false);
  const lightOn = !early && night && (a.lightOnMin ?? 0) > SLEEP.lightGraceMin;
  // The penalties add up (passing out hungry is the worst night there is)
  state.happy = clamp(state.happy
    + (passedOut ? SLEEP.passOutHappy : 0)
    + (hungry ? SLEEP.hungryHappy : 0)
    + (lightOn ? SLEEP.lightHappy : 0));
  state.asleep = null;
  // The next bedtime: this evening (after a night), or tomorrow's if it
  // was woken up in the night
  const n = stageInfo(stage).night;
  if (night || early) state.bedtimeAt = n ? (early ? nextHour(at + 1, n[0]) : scheduleBedtime(at, stage)) : null;
  const grumpy = passedOut || hungry || lightOn;
  session.wokeGrumpy = grumpy;
  say(passedOut ? 'Ugh... I passed out. I feel awful.'
    : lightOn ? 'The light kept me up all night...'
    : hungry ? 'My tummy rumbled all night...'
    : night ? 'Good morning!' : 'What a nice nap!', grumpy ? 4000 : 2500);
  return grumpy;
}

// It's nearly bedtime (it looks sleepy)
export const nearBedtime = (now = Date.now()) =>
  !state.asleep && state.bedtimeAt !== null && state.bedtimeAt - now <= SLEEP.sleepyBeforeMin * 60000;

export function currentMood(): Mood {
  if (state.sick) return 'sad';
  if (state.energy < 30 || nearBedtime()) return 'sleepy';
  if (tidiness() < 50) return 'sad';
  if (state.happy >= 50 && state.hunger >= 30) return 'happy';
  return 'sad';
}
