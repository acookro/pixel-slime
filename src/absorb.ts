// Eating: the slime absorbs its food whole (the old chomping is still there,
// behind an admin switch: settings.chomp). It opens its mouth out of habit, but the food goes in through
// its side: its front edge reaches out and wraps over the food (a lump in
// its skin), holds it there for a moment, then the rest of the body slides
// up after it, the lump goes in with a gloop and a heavy jiggle, and the
// mouth shuts on nothing. The food drifts slowly up inside, seen through
// the jelly, and dissolves in a couple of seconds.
import { GRID, GROUND } from './config.ts';
import { C } from './palette.ts';
import { ctx, px, type Rows, type Sprite } from './draw.ts';
import { FOODS, foodPal } from './food.ts';
import { pet, type FeedAction } from './pet.ts';
import type { Variant } from './slimes.ts';
import { settings } from './ui.ts';

// Does it absorb its food (or chomp it, the old way)?
export const absorbs = () => !settings.chomp;

// When each part happens, in ms from when it reaches the food
const REACH = 450;                // its front edge reaches over the food...
const HOLD = REACH + 350;         // ...the skin strains around it...
const PULL = HOLD + 450;          // ...the back slides up after it (gloop!)...
const JIGGLE = PULL + 750;        // ...a heavy jiggle that settles...
const DONE = JIGGLE + 1900;       // ...while the food dissolves
const DRIFT_MS = 1400;            // how long the food takes to drift into place
const SHUT_MS = 250, BLINK_MS = 160;   // the mouth shuts on nothing, then a blink
// (for the asset gallery)
export const ABSORB_MS = { REACH, HOLD, PULL, JIGGLE, DONE, DRIFT_MS };
// How clearly food shows through the jelly
const ALPHA = 0.85;

// Inside, food is just the fruit (a berry's leaf and stem dissolve first),
// getting smaller as it dissolves
const insideFrames = (a: FeedAction): Sprite[] => {
  const f = FOODS[a.food].frames;
  return a.food === 'berry' ? [f[0].slice(2), f[1], f[2]] : [f[0], f[1], f[2]];
};
const size = (s: Sprite) => [Math.max(...s.map(r => r.length)), s.length];
const ease = (p: number) => p * p * (3 - 2 * p);
const clamp01 = (p: number) => Math.max(0, Math.min(1, p));
// Eases out past the end a little, and back (the body's weight carrying on)
const overshoot = (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;

// Runs the absorbing. Returns false once it's done (then it celebrates).
export function updateAbsorb(a: FeedAction, time: number, v: Variant, scale: number) {
  const t = time - a.t0;
  if (t >= DONE) return false;
  a.startX ??= pet.x;
  const toward = -a.side;           // the food is on this side
  // It ends up right over the food (but stays on screen)
  const half = Math.round(v.half * scale);
  const onFood = Math.max(half + 1, Math.min(GRID - half - 1, a.fx));
  pet.targetX = pet.x;
  pet.mood = 'happy';
  if (t < REACH) {
    // Stays put, leaning a little, while its front edge reaches out (the lump: see absorbRows)
    const p = ease(t / REACH);
    pet.sx = 1 + 0.04 * p;
    pet.sy = 1 - 0.06 * p;
    pet.lean = toward * 1.5 * scale * p;
    pet.mouth = 'open';
  } else if (t < HOLD) {
    // Holding on: it squeezes down slowly, pulling against the lump (no
    // tremble: at this size a shake is a whole pixel, and looks like laughing)
    const q = (t - REACH) / (HOLD - REACH);
    pet.sx = 1.04;
    pet.sy = 0.94 - 0.05 * ease(q);
    pet.lean = toward * (1.5 + q) * scale;
    pet.mouth = 'open';
  } else if (t < PULL) {
    // The rest of it slides up after its front edge, stretched out, and its
    // weight carries it a little past before it settles back
    const q = (t - HOLD) / (PULL - HOLD);
    pet.x = pet.targetX = a.startX + (onFood - a.startX) * overshoot(q);
    const stretch = Math.sin(Math.PI * q);
    pet.sx = 1 + 0.18 * stretch;
    pet.sy = 0.94 - 0.12 * stretch;
    pet.lean = toward * 2.5 * scale * (1 - q);
    pet.mouth = 'open';
  } else if (t < JIGGLE) {
    // Gloop: squashed flat as the lump goes in, then a heavy jiggle that
    // takes a few bounces to settle. Its open mouth shuts on nothing, and
    // it blinks.
    const q = (t - PULL) / (JIGGLE - PULL);
    pet.x = pet.targetX = onFood;
    pet.sy = 1 - 0.18 * Math.cos(q * Math.PI * 5) * Math.exp(-3.5 * q);
    pet.sx = 1 + (1 - pet.sy) * 0.7;
    pet.lean = 0;
    pet.mouth = t - PULL < SHUT_MS ? 'shut' : null;
    pet.blinking = t - PULL >= SHUT_MS && t - PULL < SHUT_MS + BLINK_MS;
  } else {
    // Settled and happy while the food dissolves
    pet.x = pet.targetX = onFood;
    pet.sx = pet.sy = 1;
    pet.lean = 0;
    pet.mouth = null;
  }
  return true;
}

// Is the food still lying on the ground, drawn the usual way? (Until it
// reaches it; after that the pet draws it, see drawAbsorbed.)
export const onGround = (a: FeedAction) => !absorbs() || a.stage !== 'eat';

// Where the food lies on the ground (its full sprite, bottom on the ground)
function onGroundAt(a: FeedAction, sprite: Sprite) {
  const [w, h] = size(sprite);
  return { x: a.fx - Math.floor(w / 2), y: GROUND - h, w, h };
}

// The lump: its front edge reaching out and wrapping over the food, the
// skin rounded over the top of it. The rows nearest the ground reach first.
// Then the rest of the body slides up after it until it's all inside (the
// lump stays where the food is, so it shrinks away as the body arrives).
export function absorbRows(a: FeedAction, time: number, rows: Rows): Rows {
  const t = time - a.t0;
  const reach = t < REACH ? ease(t / REACH) : t < PULL ? 1 : 0;
  if (reach <= 0) return rows;
  const food = onGroundAt(a, FOODS[a.food].frames[0]);
  const toward = -a.side;
  // One pixel past the food's far side (the skin's outline goes there)
  const far = toward > 0 ? food.x + food.w : food.x - 1;
  const r = Math.ceil(food.w / 2) + 1;   // how round the top of the lump is (as wide as the food)
  const out = rows.map(row => [...row] as [number, number, number]);
  // The outermost span of each row, on the food's side
  const outer = new Map<number, number>();
  out.forEach(([y, l, rt], i) => {
    const j = outer.get(y);
    if (j === undefined || (toward > 0 ? rt > out[j][2] : l < out[j][1])) outer.set(y, i);
  });
  for (const [y, i] of outer) {
    const above = food.y - y;            // rows above the top of the food
    if (above - 1 >= r) continue;
    // (the bottom corner rounded off too)
    const round = above <= 0 ? (y === GROUND - 1 ? 1 : 0) : Math.round(r - Math.sqrt(r * r - (above - 1) ** 2));
    const edge = far - toward * round;
    // the rows nearest the ground reach out first
    const up = (GROUND - 1 - y) / (food.h + r);
    const p = clamp01(reach * 1.6 - 0.6 * up);
    if (toward > 0 && edge > out[i][2]) out[i][2] += Math.round((edge - out[i][2]) * p);
    if (toward < 0 && edge < out[i][1]) out[i][1] -= Math.round((out[i][1] - edge) * p);
  }
  // Surface tension: the skin pulls taut between its shoulder and the lump
  // (fills any dip in the edge with a smooth curve, so the lump doesn't look
  // stuck on)
  const ys = [...outer.keys()].sort((a, b) => a - b);
  const side = toward > 0 ? 2 : 1;
  const out_ = (y: number) => toward * out[outer.get(y)!][side];   // how far out, on the food's side
  // Above the lump the skin drapes down to it at a slope, so a narrow top
  // (a Drop's) doesn't end in a ledge: each row steps in at most 2 pixels
  // from the one below (only where the row below was pushed out)
  const pushed = (y: number) => out_(y) > toward * rows[outer.get(y)!][side];
  for (let k = ys.length - 2; k >= 0; k--) {
    const min = out_(ys[k + 1]) - 2;
    if (pushed(ys[k + 1]) && out_(ys[k]) < min) out[outer.get(ys[k])!][side] = toward * min;
  }
  for (let pass = 0; pass < 4; pass++) {
    for (let k = 1; k < ys.length - 1; k++) {
      const mid = Math.floor((out_(ys[k - 1]) + out_(ys[k + 1])) / 2);
      if (mid > out_(ys[k])) out[outer.get(ys[k])!][side] = toward * mid;
    }
  }
  return out;
}

// Spans of the body per row, and whether a pixel is inside the outline
function interior(rows: Rows) {
  const spans = new Map<number, [number, number][]>();
  for (const [y, l, r] of rows) {
    if (!spans.has(y)) spans.set(y, []);
    spans.get(y)!.push([l, r]);
  }
  return (x: number, y: number, margin = 0) =>
    (spans.get(y) ?? []).some(([l, r]) => x > l + margin && x < r - margin);
}

// Picks a random spot inside the body where the food fits with a pixel of
// room, as fractions of the body's width and height (so it moves and
// squishes with the body)
function pickSpot(sprite: Sprite, inside: ReturnType<typeof interior>, cx: number, half: number, h: number, bottom: number) {
  const [w, sh] = size(sprite);
  for (let i = 0; i < 60; i++) {
    const u = (Math.random() * 2 - 1) * 0.6, v = 0.15 + Math.random() * 0.6;
    const x0 = Math.round(cx + u * half) - Math.floor(w / 2), y0 = Math.round(bottom - v * h) - sh;
    let ok = true;
    sprite.forEach((row, j) => [...row].forEach((ch, k) => {
      if (ch !== '.' && !(inside(x0 + k, y0 + j, 1) && inside(x0 + k, y0 + j - 1, 1) && inside(x0 + k, y0 + j + 1, 1))) ok = false;
    }));
    if (ok) return { u, v };
  }
  return { u: 0.3, v: 0.25 };       // (nowhere roomy: it's clipped to the body)
}

// Draws the food during the absorbing: on the ground under the lump, then
// inside the body, drifting slowly into place, shrinking and fading. Under
// the skin it's blended into the jelly (drawn before the shine and face, so
// they stay on top); anything still outside the skin is drawn solid.
export function drawAbsorbed(a: FeedAction, time: number, rows: Rows, cx: number, half: number, h: number, bottom: number) {
  const t = time - a.t0;
  if (t >= DONE) return;
  const inside = interior(rows);
  const pal: Record<string, string> = { o: C.egg, ...foodPal(a.food, a.flavour) };
  let sprite: Sprite, x0: number, y0: number, alpha = ALPHA;
  if (t < PULL) {
    sprite = FOODS[a.food].frames[0];
    ({ x: x0, y: y0 } = onGroundAt(a, sprite));
  } else {
    const frames = insideFrames(a);
    const start = onGroundAt(a, frames[0]);
    a.spot ??= pickSpot(frames[0], inside, cx, half, h, bottom);
    // drifts slowly (it's thick in there), then dissolves
    const f = 1 - (1 - clamp01((t - PULL) / DRIFT_MS)) ** 3;
    const d = clamp01((t - PULL - DRIFT_MS / 2) / (DONE - PULL - DRIFT_MS / 2));
    sprite = frames[d < 0.4 ? 0 : d < 0.75 ? 1 : 2];
    const [w, sh] = size(sprite);
    const sx = Math.round(cx + a.spot.u * half) - Math.floor(start.w / 2), sy = Math.round(bottom - a.spot.v * h) - start.h;
    x0 = Math.round(start.x + (sx - start.x) * f) + Math.floor((start.w - w) / 2);
    y0 = Math.round(start.y + (sy - start.y) * f) + (start.h - sh);
    alpha = ALPHA * (1 - 0.75 * d);
  }
  sprite.forEach((row, j) => [...row].forEach((ch, k) => {
    if (ch === '.') return;
    const x = x0 + k, y = y0 + j;
    const covered = inside(x, y);
    if (!covered && t >= PULL) return;                  // (only inside, once it's in)
    // Under the skin, its outline is soft: just a darker patch of jelly
    ctx.globalAlpha = !covered ? 1 : ch === '#' ? 0.3 * alpha : alpha;
    px(x, y, ch === '#' ? C.dark : pal[ch]);
  }));
  ctx.globalAlpha = 1;
}
