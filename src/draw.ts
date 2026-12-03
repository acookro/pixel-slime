// Low-level drawing helpers. Everything is drawn into a 64 x 64 grid, one
// canvas pixel per art pixel.
import { GRID, GROUND } from './config.ts';
import { C, COLORS } from './palette.ts';
import { state } from './state.ts';
import type { FaceSpec, Mood, Mouth } from './slimes.ts';

// Sprites are rows of characters, one per pixel
export type Sprite = string[];
// A filled shape: rows of [y, left x, right x]
export type Rows = [number, number, number][];

// The context everything draws into. The asset gallery points it at its
// own small canvases while it draws each tile.
export let ctx: CanvasRenderingContext2D;
export function setCtx(c: CanvasRenderingContext2D) { ctx = c; }

export function px(x: number, y: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, 1, 1);
}

// Draw a small sprite from strings:
// '#' outline colour, 'o' shine, 'm' the slime's shade colour, '.' skip
export function sprite(lines: Sprite, x: number, y: number, extra: Record<string, string> = {}) {
  const pal: Record<string, string> = { '#': C.dark, 'o': C.egg, 'm': COLORS[state.color].shade, ...extra };
  lines.forEach((row, j) => {
    [...row].forEach((ch, i) => { if (ch !== '.') px(x + i, y + j, pal[ch]); });
  });
}

// Fill a shape with a dark outline.
// keep(x, y) can drop pixels, e.g. to split the egg along its crack.
export function fillShape(rows: Rows, fill: string, keep: (x: number, y: number) => boolean = () => true) {
  const { on, edge } = shapeMask(rows, keep);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (on(x, y)) px(x, y, edge(x, y) ? C.dark : fill);
    }
  }
}

// Which pixels a shape covers, and which of those are its outline
function shapeMask(rows: Rows, keep: (x: number, y: number) => boolean = () => true) {
  const mask = new Uint8Array(GRID * GRID);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && mask[y * GRID + x] === 1;
  for (const [y, x0, x1] of rows) {
    for (let x = x0; x <= x1; x++) {
      if (x >= 0 && y >= 0 && x < GRID && y < GRID && keep(x, y)) mask[y * GRID + x] = 1;
    }
  }
  const edge = (x: number, y: number) =>
    on(x, y) && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1));
  return { on, edge };
}

// Shading that gives a filled shape some volume, with the light from the
// upper left: the `depth` pixels just above its bottom outline, and (when
// sideFrom is set) the pixel just inside its right outline, from row
// sideFrom down. dither: one more row above that in a checkerboard, so the
// shading fades into the body instead of ending in a hard stripe.
export function shadeShape(rows: Rows, colour: string, depth: number,
                           sideFrom: number | null = null, dither = false) {
  if (depth <= 0) return;
  const { on, edge } = shapeMask(rows);
  const inside = (x: number, y: number) => on(x, y) && !edge(x, y);
  const bottomEdge = (x: number, y: number) => edge(x, y) && !on(x, y + 1);
  const rightEdge = (x: number, y: number) => edge(x, y) && !on(x + 1, y);
  for (const [y, x0, x1] of rows) {
    for (let x = x0; x <= x1; x++) {
      if (!inside(x, y)) continue;
      let shade = false;
      for (let d = 1; d <= depth && !shade; d++) shade = bottomEdge(x, y + d);
      if (!shade && dither && (x + y) % 2 === 0) shade = bottomEdge(x, y + depth + 1);
      if (!shade && sideFrom !== null && y >= sideFrom) shade = rightEdge(x + 1, y);
      if (shade) px(x, y, colour);
    }
  }
}

// Rows for a body: width per row comes from frac(t), t = 0 at top, 1 at bottom.
// lean shifts the upper rows sideways (the bottom stays planted).
export function bodyRows(frac: (t: number) => number, cx: number, half: number, h: number,
                         lean: number, bottom = GROUND): Rows {
  const top = bottom - h;
  const rows: Rows = [];
  for (let r = 0; r < h; r++) {
    const t = (r + 0.5) / h;
    const raw = half * frac(t);
    if (raw < 0.3) continue;
    const w = Math.round(raw);
    const off = Math.round(lean * (1 - t));
    rows.push([top + r, cx + off - w, cx + off + w]);
  }
  return rows;
}

// Round bumps on top of a body (see Bump in slimes.ts), as extra rows that
// merge with the body's. half and h: the body's current half-width and
// height; aspect: how squished it is (sy / sx), so the bumps squish too.
// They lean with the body, as much as the body's rows at the same height.
export function bumpRows(bumps: { x: number; y: number; r: number }[], cx: number, half: number, h: number,
                         aspect: number, lean: number, bottom = GROUND): Rows {
  const rows: Rows = [];
  for (const b of bumps) {
    const rx = b.r * half, ry = b.r * half * aspect;
    const cy = bottom - b.y * h;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const d = (y + 0.5 - cy) / ry;
      if (Math.abs(d) >= 1 || y >= bottom) continue;
      const w = rx * Math.sqrt(1 - d * d);
      if (w < 0.3) continue;
      const off = lean * (bottom - y - 0.5) / h;
      rows.push([y, Math.round(cx + b.x * half + off - w), Math.round(cx + b.x * half + off + w)]);
    }
  }
  return rows;
}

// Two equal lobes rising from the top of a body, side by side (see Lobes in
// slimes.ts). Each lobe is w pixels wide from the centre line out, with a
// rounded cap `cap` rows tall worked out around its own middle, so both
// curves match. They run from `top` down to `until` (inside the head).
// Returns the rows, and the row where the lobes first meet in the middle
// (where the dividing line starts).
export function lobeRows(w: number, cap: number, cx: number, top: number, until: number,
                         offset: (y: number) => number) {
  const rows: Rows = [];
  let lineTop: number | null = null;
  for (let y = top; y <= until; y++) {
    const fromTop = y - top + 0.5;
    const k = fromTop < cap ? Math.sqrt(1 - ((cap - fromTop) / cap) ** 2) : 1;
    const hw = (w / 2 + 0.5) * k;
    for (const side of [-1, 1]) {
      const mid = cx + side * w / 2;
      const x0 = Math.ceil(mid - hw - 1e-9), x1 = Math.floor(mid + hw + 1e-9);
      if (x1 < x0) continue;
      rows.push([y, x0 + offset(y), x1 + offset(y)]);
      if (lineTop === null && (side < 0 ? x1 >= cx : x0 <= cx)) lineTop = y;
    }
  }
  return { rows, lineTop: lineTop ?? top };
}

// Contact shadow directly under the bottom row of a shape, so it sits on
// the ground: a darker row right under it and a fainter, wider row below.
export function drawShadow(rows: Rows) {
  const bottom = Math.max(...rows.map(r => r[0]));
  const last = rows.filter(r => r[0] === bottom);
  const x0 = Math.min(...last.map(r => r[1])), x1 = Math.max(...last.map(r => r[2]));
  ctx.fillStyle = C.dark;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x0 - 1, GROUND, x1 - x0 + 3, 1);
  ctx.globalAlpha = 0.12;
  ctx.fillRect(x0 - 3, GROUND, 2, 1);
  ctx.fillRect(x1 + 2, GROUND, 2, 1);
  ctx.fillRect(x0, GROUND + 1, x1 - x0 + 1, 1);
  ctx.globalAlpha = 1;
}

// A flat one-row shadow under a small object (food, poop)
export function groundShadow(x: number, w: number) {
  ctx.fillStyle = C.dark;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(x, GROUND, w, 1);
  ctx.globalAlpha = 1;
}

// Draw a face from a spec. Eyes are placed by "gap": the distance from the
// centre to the inner edge of each eye. gapScale shrinks the face for a child.
// mouthMode: null for the normal mood mouth, or 'open' / 'shut' while eating
// blinking: show the face's closed eyes instead (if it has them, and the
// eyes aren't closed already). Also used for sleeping eyes.
// sick: green cheeks and a queasy mouth instead of the mood's
export function drawFace(spec: FaceSpec, gapScale: number, cx: number, eyeY: number,
                         mood: Mood, mouthMode: Mouth | null = null, blinking = false,
                         sick?: { blush: string; mouth: Sprite }) {
  const open = spec.eyes[mood];
  const eye = blinking && spec.blink && !open.noBlink ? spec.blink : open;
  const ew = eye.s[0].length;
  const eg = Math.round(eye.gap * gapScale);
  const ey = eyeY + (eye.dy || 0);
  sprite(eye.s, cx - eg - ew + 1, ey);
  sprite(eye.s, cx + eg, ey);

  // Eyebrows (left as drawn, right mirrored)
  const brow = spec.brows?.[mood];
  if (brow) {
    const w = brow.s[0].length;
    const g = Math.round(brow.gap * gapScale);
    sprite(brow.s, cx - g - w + 1, eyeY + brow.dy);
    sprite(brow.s.map(r => [...r].reverse().join('')), cx + g, eyeY + brow.dy);
  }

  const b = spec.blush;
  const bw = b.s[0].length;
  const bg = Math.round(b.gap * gapScale);
  const blushPal: Record<string, string> = sick ? { m: sick.blush } : {};
  sprite(b.s, cx - bg - bw + 1, eyeY + b.dy, blushPal);
  sprite(b.s, cx + bg, eyeY + b.dy, blushPal);

  const m = mouthMode ? spec.eat[mouthMode] : sick && mood === 'sad' ? sick.mouth : spec.mouth[mood];
  sprite(m, cx - Math.floor(m[0].length / 2), eyeY + spec.mouthDy);
}
