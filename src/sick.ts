// Sickness: germs from living in a mess, a tummy ache from too many treats,
// getting worse when left untreated, and medicine.
import { SICK, type StageKey } from './config.ts';
import { C } from './palette.ts';
import { sprite, type Sprite } from './draw.ts';
import { state, say } from './state.ts';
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
// fits there. Worked out from where the slime stands (cx), not where its
// head leans, so a shiver near the edge can't flip it back and forth.
const SKULL_W = 7, ROOM = 2;   // ROOM: spare pixels for the lean
export function skullSide(cx: number, half: number, side: number) {
  const fitsRight = cx + half + 1 + SKULL_W + ROOM <= 64;
  const fitsLeft = cx - half - 1 - SKULL_W - ROOM >= 0;
  if (side > 0 ? fitsRight : fitsLeft) return side;
  return fitsRight ? 1 : fitsLeft ? -1 : side;
}

// The skull, beside the top of its head. cx: where it stands; lean: how far
// its head leans; half: half its width; top: its top row.
export function drawSkull(cx: number, lean: number, half: number, top: number) {
  sickFx.side = skullSide(cx, half, sickFx.side);
  const x = sickFx.side > 0 ? cx + lean + half + 1 : cx + lean - half - SKULL_W - 1;
  sprite(SKULL, x, top - 3 + sickFx.bob, { o: C.egg });
}
