import {
  params, SPEED, DECAY_PER_MIN, STAGES, MESS_UNHAPPY_PER_MIN,
  type StageKey
} from './config.ts';
import { COLORS, type ColorKey } from './palette.ts';
import { VARIANTS, type Mood, type VariantKey } from './slimes.ts';
import type { FoodKey } from './food.ts';
import { messCount, tidiness } from './mess.ts';
import { clamp, pickKey, isKey } from './util.ts';

const KEY = 'pixel-slime-v5';

export type StatKey = keyof typeof DECAY_PER_MIN;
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
  announce: { text: '', until: 0 }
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
}

export const stageInfo = (key: StageKey) => STAGES.find(s => s.key === key)!;
export const minutesSince = (t: number) => (Date.now() - t) * SPEED / 60000;
const ageMinutes = () => minutesSince(state.bornAt!);
const stageForAge = (min: number) => STAGES.find(s => min < s.until)!.key;

// Make the pet "live" while the page was closed, and grow it when it's time
export function applyElapsedTime() {
  const now = Date.now();
  if (state.phase === 'pet') {
    const minutes = (now - state.lastSeen) * SPEED / 60000;
    for (const stat of Object.keys(DECAY_PER_MIN) as StatKey[]) {
      state[stat] = clamp(state[stat] - DECAY_PER_MIN[stat] * minutes);
    }
    // Living in a mess makes it unhappy faster
    state.happy = clamp(state.happy - MESS_UNHAPPY_PER_MIN * messCount() * minutes);

    // Meals that are due to come out are handled by the pet (see startPoop),
    // or by catchUpDigestion if they came due while the page was closed.

    const next = stageForAge(ageMinutes());
    if (next !== state.stage && session.hatchStart === null) {
      session.grow = { start: performance.now(), from: state.stage };
      state.stage = next;
      const name = VARIANTS[state.variant].name;
      say(next === 'adult' ? 'Your ' + name + ' is all grown up!' : 'Your ' + name + ' grew bigger!');
    }
  }
  state.lastSeen = now;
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
