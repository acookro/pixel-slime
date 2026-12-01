// Play: the mini-games (hop.ts, catch.ts) and what they share: starting
// one, the score markers, input from the screen and keyboard, and the
// reward at the end.
import { GRID } from './config.ts';
import { sprite, type Sprite } from './draw.ts';
import { state, save, say, applyElapsedTime } from './state.ts';
import { pet, endAction, type Action } from './pet.ts';
import { spawnHearts } from './particles.ts';
import { newHopAction, hopTap, drawHop, type HopAction } from './hop.ts';
import { newCatchAction, catchHold, drawCatch, type CatchAction } from './catch.ts';
import { renderUI, setBusy } from './ui.ts';
import { clamp } from './util.ts';

export type GameKey = 'hop' | 'catch';
export type GameAction = HopAction | CatchAction;

export const isGame = (a: Action | null): a is GameAction => a?.kind === 'hop' || a?.kind === 'catch';

export function startGame(key: GameKey) {
  applyElapsedTime();
  setBusy(true);
  const now = performance.now();
  pet.action = key === 'hop' ? newHopAction(now) : newCatchAction(now);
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
// Each returns true if a game used it.

// Pressing on the screen. side: which half (-1 left, 1 right).
// Hop over: hop. Catch: slide that way while held.
export function playPress(side: -1 | 1, time: number) {
  const a = pet.action;
  if (a?.kind === 'hop') return hopTap(a, time);
  if (a?.kind === 'catch') return catchHold(a, side);
  return false;
}

// Dragging across to the other half while still pressing (catch only)
export function playMove(side: -1 | 1) {
  const a = pet.action;
  return a?.kind === 'catch' && a.hold !== 0 ? catchHold(a, side) : false;
}

// Letting go of the screen
export function playRelease() {
  const a = pet.action;
  return a?.kind === 'catch' ? catchHold(a, 0) : false;
}

// Keys: Space / Up hop; Left / Right (or A / D) slide while held
export function playKey(code: string, down: boolean, time: number) {
  const a = pet.action;
  if (a?.kind === 'hop') return down && (code === 'Space' || code === 'ArrowUp') && hopTap(a, time);
  if (a?.kind === 'catch') {
    const dir = code === 'ArrowLeft' || code === 'KeyA' ? -1 : code === 'ArrowRight' || code === 'KeyD' ? 1 : 0;
    if (!dir) return false;
    if (down) return catchHold(a, dir);
    if (a.hold === dir) catchHold(a, 0);   // let go of the key being held
    return true;
  }
  return false;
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
export function drawGame(time: number) {
  const a = pet.action;
  if (a?.kind === 'hop') drawHop(a);
  if (a?.kind === 'catch') drawCatch(a, time);
}
