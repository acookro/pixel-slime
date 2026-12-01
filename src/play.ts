// Play: the mini-games (hop.ts) and what they share: starting one, the
// score markers, input from the screen and keyboard, and the reward at the end.
import { GRID } from './config.ts';
import { sprite, type Sprite } from './draw.ts';
import { state, save, say, applyElapsedTime } from './state.ts';
import { pet, endAction, type Action } from './pet.ts';
import { spawnHearts } from './particles.ts';
import { newHopAction, hopTap, drawHop, type HopAction } from './hop.ts';
import { renderUI, setBusy } from './ui.ts';
import { clamp } from './util.ts';

export type GameAction = HopAction;

export const isGame = (a: Action | null): a is GameAction => a?.kind === 'hop';

export function startGame() {
  applyElapsedTime();
  setBusy(true);
  pet.action = newHopAction(performance.now());
  renderUI();
}

// ---- Score markers -------------------------------------------------------------
// One per ball (or item) along the top: filled for a success, a cross for
// a miss, hollow for still to come
const PIP: Record<'pending' | 'clear' | 'miss', Sprite> = {
  pending: ['###', '#.#', '###'],
  clear:   ['###', '###', '###'],
  miss:    ['#.#', '.#.', '#.#']
};

export function drawPips(results: ('clear' | 'miss')[], count: number) {
  const w = 3, gap = 2;
  const x0 = Math.round(GRID / 2 - (count * w + (count - 1) * gap) / 2);
  for (let i = 0; i < count; i++) {
    sprite(PIP[results[i] || 'pending'], x0 + i * (w + gap), 3);
  }
}

// ---- Input -------------------------------------------------------------------
// A tap on the screen (or Space / Up). Returns true if a game used it.
export function playTap(time: number) {
  const a = pet.action;
  return a?.kind === 'hop' ? hopTap(a, time) : false;
}

// ---- The end of a game ---------------------------------------------------------
// The reward, a message, and (if it did well) a happy hop with hearts.
// top: the slime's top row, where the hearts start.
export function finishGame(time: number, top: number,
                           r: { happy: number; energy: number; message: string; hearts: number }) {
  state.happy = clamp(state.happy + r.happy);
  state.energy = clamp(state.energy + r.energy);
  say(r.message, 3000);
  pet.y = 0;
  if (r.hearts > 0) {
    spawnHearts(r.hearts, pet.x, top);
    pet.action = { kind: 'cheer', t0: time };
  } else {
    endAction(time);
  }
  save();
  renderUI();
}

// Drawn after the messes, so balls and items go over them
export function drawGame() {
  const a = pet.action;
  if (a?.kind === 'hop') drawHop(a);
}
