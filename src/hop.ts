// Play, "hop over": the slime stands on the left, balls roll in from the
// right one at a time, and the player taps (or presses Space) to hop over them.
import { GRID, GROUND, HOP } from './config.ts';
import { sprite, groundShadow, type Sprite } from './draw.ts';
import { state, say } from './state.ts';
import type { Variant } from './slimes.ts';
import { pet } from './pet.ts';
import { spawnSparkles } from './particles.ts';
import { drawPips, finishGame } from './play.ts';
import { renderUI } from './ui.ts';

interface Ball {
  x: number;            // centre column
  y: number;            // height offset: 0 on the ground, negative in the air
  vx: number; vy: number;
  rolled: number;       // distance rolled, for the spin frames
  scored: boolean;      // already counted as cleared or missed
}

export interface HopAction {
  kind: 'hop';
  // walk: heading to the left side. ready: a short pause before the first
  // ball. game: balls rolling. (When it ends it switches to 'cheer' or idle.)
  stage: 'walk' | 'ready' | 'game';
  t0: number;                       // when the current stage started
  results: ('clear' | 'miss')[];
  ball: Ball | null;
  nextBallAt: number;
  hopAt: number | null;             // when the current hop started
  bonkAt: number | null;            // when it was last hit by a ball
}

// ---- Art ---------------------------------------------------------------------
// A beach ball: red, cream and blue wedges that turn as it rolls
// (counterclockwise, since it rolls to the left; each frame is the last
// one turned a quarter)
export const BALL_PAL = { r: '#c47a6a', w: '#e6efc4', b: '#6f8fb0' };
export const BALL_FRAMES: Sprite[] = [
  ['.###.', '#rrw#', '#rwb#', '#wbb#', '.###.'],
  ['.###.', '#wbb#', '#rwb#', '#rrw#', '.###.'],
  ['.###.', '#bbw#', '#bwr#', '#wrr#', '.###.'],
  ['.###.', '#wrr#', '#bwr#', '#bbw#', '.###.']
];
const BALL_SIZE = 5;

export function drawBall(x: number, y: number, rolled: number) {
  const frame = BALL_FRAMES[Math.floor(rolled / 4) % 4];
  const half = Math.floor(BALL_SIZE / 2);
  if (y > -3) groundShadow(Math.round(x) - half, BALL_SIZE);   // only near the ground
  sprite(frame, Math.round(x) - half, GROUND - BALL_SIZE + Math.round(y), BALL_PAL);
}

// ---- Geometry ----------------------------------------------------------------
// Half the slime's widest row, used for hit tests (kept constant through
// the hop's stretching, so it's fair)
const bodyHalf = (v: Variant, scale: number) => Math.round(v.half * scale);

// Where it stands to play: near the left wall, so balls have room to roll in
const hopX = (v: Variant, scale: number) => bodyHalf(v, scale) + 4;

// How long a hop keeps its bottom above the ball
const AIR_ABOVE_BALL = HOP.hopMs * (1 - 2 * Math.asin((BALL_SIZE - 0.5) / HOP.hopHeight) / Math.PI);

// Ball speed (pixels per ms) for ball number i. The ball has to travel the
// slime's width plus its own while the slime is up; whatever airtime is
// left over is the player's timing window.
function ballSpeed(i: number, v: Variant, scale: number) {
  const [start, shrink] = HOP.windowMs;
  const window = start - shrink * i + (state.stage === 'baby' ? HOP.babyExtraMs : 0);
  return (2 * bodyHalf(v, scale) + BALL_SIZE) / (AIR_ABOVE_BALL - window);
}

// ---- Running the game ----------------------------------------------------------
export function newHopAction(time: number): HopAction {
  return { kind: 'hop', stage: 'walk', t0: time, results: [], ball: null,
           nextBallAt: 0, hopAt: null, bonkAt: null };
}

// A tap on the screen (or Space): hop, if it can. Returns true if it did.
export function hopTap(a: HopAction, time: number) {
  if (a.stage === 'walk' || a.hopAt !== null) return false;
  a.hopAt = time;
  return true;
}

// Same contract as updateAction in pet.ts: returns true if it set the
// body's shape itself this frame.
export function updateHop(a: HopAction, time: number, dt: number, v: Variant, scale: number): boolean {
  if (a.stage === 'walk') {
    pet.targetX = hopX(v, scale);
    if (Math.abs(pet.targetX - pet.x) < 0.1) {
      a.stage = 'ready';
      a.t0 = time;
      say('Tap the screen to hop over the ball!', 3000);
      renderUI();
    }
    return false;
  }

  if (a.stage === 'ready' && time - a.t0 > 800) {
    a.stage = 'game';
    a.nextBallAt = time;
  }

  // The slime: hopping, squished by a ball, or bouncing on the spot
  const bonked = a.bonkAt !== null && time - a.bonkAt < 450;
  pet.mood = bonked ? 'sad' : 'happy';
  pet.lean += (0 - pet.lean) * 0.3;
  if (a.hopAt !== null) {
    const h = time - a.hopAt;
    if (h >= HOP.hopMs) {
      a.hopAt = null;
      pet.y = 0;
      pet.sy = 0.86;            // land with a squish
      pet.sx = 1.1;
    } else {
      pet.y = HOP.hopHeight * Math.sin(Math.PI * h / HOP.hopMs);
      pet.sy += (1.1 - pet.sy) * 0.3;
      pet.sx += (0.92 - pet.sx) * 0.3;
    }
  } else if (bonked) {
    pet.sy += (0.78 - pet.sy) * 0.5;
    pet.sx += (1.15 - pet.sx) * 0.5;
  } else {
    pet.sy += (1 - pet.sy) * 0.2;
    pet.sx += (1 - pet.sx) * 0.2;
  }

  if (a.stage !== 'game') return true;

  // The ball
  const b = a.ball;
  if (!b) {
    if (a.results.length >= HOP.balls) { finish(a, time, GROUND - v.h * scale); return true; }
    if (time >= a.nextBallAt) {
      a.ball = { x: GRID + 3, y: 0, vx: -ballSpeed(a.results.length, v, scale), vy: 0, rolled: 0, scored: false };
    }
    return true;
  }

  b.x += b.vx * dt;
  b.rolled += Math.abs(b.vx * dt);
  if (b.vy !== 0 || b.y < 0) {
    // Knocked back: arcs away and rolls off to the right
    b.vy += 0.0004 * dt;
    b.y = Math.min(0, b.y + b.vy * dt);
    if (b.y === 0) b.vy = 0;
  }

  if (!b.scored) {
    const w = bodyHalf(v, scale);
    const half = Math.floor(BALL_SIZE / 2);
    const overlaps = b.x + half >= pet.x - w && b.x - half <= pet.x + w;
    if (overlaps && Math.round(pet.y) < BALL_SIZE) {
      // Bonk: the ball hits it on the ground and bounces back
      b.scored = true;
      a.results.push('miss');
      a.bonkAt = time;
      b.vx = 0.04;
      b.vy = -0.08;
    } else if (b.x + half < pet.x - w) {
      // Cleared it
      b.scored = true;
      a.results.push('clear');
      spawnSparkles(Math.round(pet.x));
    }
  }

  if (b.x < -4 || b.x > GRID + 4) {
    a.ball = null;
    a.nextBallAt = time + HOP.ballGapMs;
  }
  return true;
}

// top: the slime's top row, where the hearts start
function finish(a: HopAction, time: number, top: number) {
  const hops = a.results.filter(r => r === 'clear').length;
  finishGame(time, top, {
    happy: HOP.happyBase + HOP.happyPerHop * hops,
    energy: HOP.energy,
    message: hops === HOP.balls ? 'Perfect! ' + hops + ' out of ' + hops + '!'
      : hops >= HOP.cheerAt ? 'Hopped ' + hops + ' of ' + HOP.balls + '! That was fun!'
      : 'Hopped ' + hops + ' of ' + HOP.balls + '. Fun anyway!',
    hearts: hops === HOP.balls ? 3 : hops >= HOP.cheerAt ? 1 : 0
  });
}

// Drawn after the messes, so the ball rolls over them
export function drawHop(a: HopAction) {
  if (a.stage === 'walk') return;
  drawPips(a.results, HOP.balls);
  if (a.ball) drawBall(a.ball.x, a.ball.y, a.ball.rolled);
}
