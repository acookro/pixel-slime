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
  const mask = new Uint8Array(GRID * GRID);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && mask[y * GRID + x];
  for (const [y, x0, x1] of rows) {
    for (let x = x0; x <= x1; x++) {
      if (x >= 0 && y >= 0 && x < GRID && y < GRID && keep(x, y)) mask[y * GRID + x] = 1;
    }
  }
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!on(x, y)) continue;
      const edge = !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1);
      px(x, y, edge ? C.dark : fill);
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

// Contact shadow directly under the bottom row of a shape, so it sits on
// the ground: a darker row right under it and a fainter, wider row below.
export function drawShadow(rows: Rows) {
  const [, x0, x1] = rows[rows.length - 1];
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
export function drawFace(spec: FaceSpec, gapScale: number, cx: number, eyeY: number,
                         mood: Mood, mouthMode: Mouth | null = null) {
  const eye = spec.eyes[mood];
  const ew = eye.s[0].length;
  const eg = Math.round(eye.gap * gapScale);
  const ey = eyeY + (eye.dy || 0);
  sprite(eye.s, cx - eg - ew + 1, ey);
  sprite(eye.s, cx + eg, ey);

  const b = spec.blush;
  const bw = b.s[0].length;
  const bg = Math.round(b.gap * gapScale);
  sprite(b.s, cx - bg - bw + 1, eyeY + b.dy);
  sprite(b.s, cx + bg, eyeY + b.dy);

  const m = mouthMode ? spec.eat[mouthMode] : spec.mouth[mood];
  sprite(m, cx - Math.floor(m[0].length / 2), eyeY + spec.mouthDy);
}
