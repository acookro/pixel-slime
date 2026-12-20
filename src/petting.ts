// Petting: tap the slime and it squishes down, springs back with a happy
// wobble, and a heart floats up. Too many taps in a row annoy it.
import { PET } from './config.ts';
import { state, session, save, say } from './state.ts';
import { pet, petBox, endAction } from './pet.ts';
import { spawnHearts } from './particles.ts';
import { renderUI } from './ui.ts';
import { clamp } from './util.ts';

export interface PetAction { kind: 'pet'; t0: number }

// The rules for one pet. Returns 'happy' (it got happier), 'enough' (it
// enjoyed it, but it's had its fill of petting this hour) or 'annoyed'.
export function stroke(now = Date.now()): 'happy' | 'enough' | 'annoyed' {
  session.strokes = [...session.strokes.filter(t => now - t < PET.annoyMs), now];
  if (session.strokes.length > PET.annoyAfter) {
    session.strokes = [];
    state.happy = clamp(state.happy + PET.annoyHappy);
    return 'annoyed';
  }
  state.pets = state.pets.filter(t => now - t < 3600000);
  if (state.pets.length >= PET.perHour) return 'enough';
  state.pets.push(now);
  state.happy = clamp(state.happy + PET.happy);
  return 'happy';
}

// Is the point (in screen pixels, 0-63) on the slime?
export function onSlime(x: number, y: number) {
  const b = petBox, r = PET.reach;
  return x >= b.left - r && x <= b.right + r && y >= b.top - r && y <= b.bottom + r;
}

// Can it be petted right now? Only when it's free (idle or wandering), or
// already being petted. Not while it's busy, asleep or growing up.
export function canPet() {
  return state.phase === 'pet' && session.hatchStart === null && !session.status &&
         session.grow === null && !state.asleep && !pet.sleeping &&
         (pet.action === null || pet.action.kind === 'pet');
}

// A tap at (x, y) on the screen. Returns true if it petted the slime.
export function tryPet(x: number, y: number, time: number) {
  if (!canPet() || !onSlime(x, y)) return false;
  const result = stroke();
  if (result === 'annoyed') {
    pet.action = { kind: 'refuse', t0: time };
    say('Hey! That tickles!', 2000);
  } else {
    pet.action = { kind: 'pet', t0: time };
    if (result === 'happy') spawnHearts(1, pet.x, petBox.top);
  }
  save();
  renderUI();
  return true;
}

// The squish: down at once, then a springy wobble back up
export function updatePetting(a: PetAction, time: number) {
  const t = time - a.t0;
  pet.targetX = pet.x;
  pet.mood = 'happy';
  pet.y = 0;
  const squish = 0.18 * Math.exp(-t / 160) * Math.cos(t / 65);
  pet.sy = 1 - squish;
  pet.sx = 1 + squish * 0.7;
  pet.lean *= 0.8;
  if (t > PET.squishMs) endAction(time);
  return true;
}
