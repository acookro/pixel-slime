// The egg: wobbling, cracking, and the hatching animation.
import { GRID, GROUND, TAPS_TO_HATCH, HATCH_STATS } from './config.ts';
import { C, COLORS, mix } from './palette.ts';
import { ctx, px, fillShape, bodyRows, drawShadow } from './draw.ts';
import { state, session, save, say } from './state.ts';
import { VARIANTS } from './slimes.ts';
import { pet, drawPet } from './pet.ts';
import { renderUI } from './ui.ts';
import { clamp01 } from './util.ts';

const EGG = {
  h: 28, half: 11,
  frac: (t: number) => {
    const d = t < 0.58 ? (0.58 - t) / 0.58 : (t - 0.58) / 0.42;
    return Math.sqrt(Math.max(0, 1 - d * d));
  }
};
const EGG_TOP = GROUND - EGG.h;
export const SHELL_HALF = EGG.half;   // half the width of the shell left behind
const CX = 32;

// amp: how hard it's wobbling right now
const egg = { amp: 0, nextIdle: 0 };

const rowOffset = (y: number, lean: number) => Math.round(lean * (1 - (y - EGG_TOP + 0.5) / EGG.h));

// ---- Cracks ------------------------------------------------------------------
// Crack art is in egg coordinates: rx is the column from the centre
// (-11..11), ry the row from the top of the egg (0..27).

// The seam: an irregular crack around the lower part of the egg. One row per
// column, rx -11..11. At hatching the shell breaks along it, leaving a short
// bottom shell for the baby to peek out of.
const SEAM = [18, 18, 17, 17, 15, 16, 17, 18, 17, 16, 16, 17, 19, 19, 18, 17, 16, 17, 19, 19, 18, 17, 17];
const seamY = (rx: number) => SEAM[Math.max(-11, Math.min(11, rx)) + 11];

// The split: a crack from the seam up to the top, so the top half breaks
// into two pieces. One column per row, ry 0..16.
const SPLIT = [0, 0, 0, -1, -1, 0, 1, 1, 0, -1, -1, 0, 0, 1, 2, 2, 1];
const splitX = (ry: number) => SPLIT[Math.max(0, Math.min(SPLIT.length - 1, ry))];

// Which piece of shell a pixel belongs to when the egg breaks
type Piece = 'bottom' | 'left' | 'right';
const pieceAt = (rx: number, ry: number): Piece =>
  ry >= seamY(rx) ? 'bottom' : rx < splitX(ry) ? 'left' : 'right';

// Every crack pixel, with the tap it appears on. hair: a fine, lighter crack.
interface CrackPixel { rx: number; ry: number; tap: number; hair?: boolean }
const CRACKS: CrackPixel[] = (() => {
  const out: CrackPixel[] = [];
  // The seam spreads outward from the middle, reaching the edges on tap 4
  for (let rx = -11; rx <= 11; rx++) {
    const tap = Math.abs(rx) <= 2 ? 1 : Math.abs(rx) <= 5 ? 2 : Math.abs(rx) <= 8 ? 3 : 4;
    out.push({ rx, ry: seamY(rx), tap });
    // Where the seam jumps two rows, fill the gap so the line stays joined
    if (rx !== 0) {
      const inner = seamY(rx - Math.sign(rx)), y = seamY(rx);
      for (let ry = Math.min(inner, y) + 1; ry < Math.max(inner, y); ry++) out.push({ rx, ry, tap });
    }
  }
  // The split creeps up from the seam to the top over taps 2 to 4
  SPLIT.forEach((rx, ry) => out.push({ rx, ry, tap: ry >= 12 ? 2 : ry >= 6 ? 3 : 4 }));
  // Hairline branches
  const hair = (tap: number, pts: number[][]) => pts.forEach(([rx, ry]) => out.push({ rx, ry, tap, hair: true }));
  hair(3, [[-5, 16], [-6, 15], [-6, 14], [-7, 13]]);     // up-left, on the left piece
  hair(4, [[5, 18], [5, 19], [6, 20]]);                  // down-right, on the bottom shell
  hair(4, [[3, 14], [4, 14], [5, 15]]);                  // off the split, on the right piece
  return out;
})();
const HAIR = mix(C.dark, C.egg, 0.45);

const SPOTS = [
  [[-5, 7], [-4, 7], [-5, 8]],
  [[4, 11], [5, 11], [4, 12], [5, 12]],
  [[-2, 19], [-1, 19], [-2, 20]]
];

// part: 'all', or one piece of the broken shell. dx/dy move the piece.
// cracks: how many taps' worth of cracks to show.
export function drawEgg(lean: number, part: 'all' | Piece = 'all', dx = 0, dy = 0, cracks = 0) {
  const rows = bodyRows(EGG.frac, CX, EGG.half, EGG.h, lean)
    .map(([y, a, b]): [number, number, number] => [y + dy, a + dx, b + dx]);
  // The whole egg and the bottom shell sit on the ground (and the bottom
  // shell's shadow stands in for the baby's while it's inside)
  if (part === 'all' || part === 'bottom') drawShadow(rows);
  const inPart = (rx: number, ry: number) => part === 'all' || pieceAt(rx, ry) === part;
  fillShape(rows, C.egg, (x, y) => {
    const ry = y - dy - EGG_TOP;
    return inPart(x - dx - CX - rowOffset(y - dy, lean), ry);
  });

  // Three spots, each a random colour (so they don't give away what's inside)
  SPOTS.forEach((spot, i) => {
    for (const [rx, ry] of spot) {
      if (!inPart(rx, ry)) continue;
      const y = EGG_TOP + ry;
      px(CX + rx + rowOffset(y, lean) + dx, y + dy, COLORS[state.spots[i]].body);
    }
  });

  // Cracks (inside the outline only)
  for (const c of CRACKS) {
    if (c.tap > cracks || !inPart(c.rx, c.ry)) continue;
    if (Math.abs(c.rx) >= EGG.half * EGG.frac((c.ry + 0.5) / EGG.h)) continue;
    const y = EGG_TOP + c.ry;
    px(CX + c.rx + rowOffset(y, lean) + dx, y + dy, c.hair ? HAIR : C.dark);
  }
}

export function updateEgg(time: number, dt: number) {
  if (time > egg.nextIdle) {
    egg.amp = Math.max(egg.amp, 0.9 + state.taps * 0.3);   // wobbles more as it gets closer
    egg.nextIdle = time + 2200 + Math.random() * 2000;
  }
  egg.amp *= Math.exp(-dt / 350);
}

// The egg as it sits on screen, wobbling
export function drawIdleEgg(time: number) {
  drawEgg(Math.sin(time / 70) * egg.amp, 'all', 0, 0, state.taps);
}

export function tapEgg() {
  if (state.phase !== 'egg') return;
  state.taps++;
  egg.amp = 2.5;
  if (state.taps >= TAPS_TO_HATCH) hatch();
  save();
  renderUI();
}

function hatch() {
  state.phase = 'pet';
  state.stage = 'baby';
  state.bornAt = state.lastSeen = Date.now();
  state.hunger = HATCH_STATS.hunger;
  state.happy = HATCH_STATS.happy;
  state.energy = HATCH_STATS.energy;
  state.shells.push({ x: CX, at: Date.now() });   // the bottom of the egg stays behind
  session.hatchStart = performance.now();
  say('A baby ' + COLORS[state.color].name + ' ' + VARIANTS[state.variant].name + ' hatched! It looks hungry.', 5000);
}

// ---- Hatching animation ------------------------------------------------------
const easeOutBack = (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
const HATCH_LIFT = 9;   // how far the baby rises: its eyes just clear the rim
// Then it hops out of the shell, to the right
const HOP_OUT_MS = 500, HOP_OUT_DX = 18, HOP_OUT_HEIGHT = 7;

// Draws something (the baby) so that below the shell's rim it only shows
// inside the egg's outline. Squashed wide as it pops up, the baby would
// otherwise poke out of the sides of the bottom shell. dy: how far the
// shell has sunk.
function drawInShell(dy: number, draw: () => void) {
  const rimTop = EGG_TOP + Math.min(...SEAM) + dy;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, GRID, rimTop);                      // above the rim: no limit
  for (const [y, x0, x1] of bodyRows(EGG.frac, CX, EGG.half, EGG.h, 0)) {
    if (y + dy >= rimTop) ctx.rect(x0, y + dy, x1 - x0 + 1, 1);
  }
  ctx.clip();
  try { draw(); } finally { ctx.restore(); }
}

// t: milliseconds since the hatch started
export function drawHatching(t: number) {
  if (t < 350) {
    // Big shake before it breaks
    drawEgg(Math.sin(t / 25) * 2, 'all', 0, 0, TAPS_TO_HATCH);
    return;
  }
  const s = t - 350;

  // Baby pops up out of the shell
  const p = clamp01(s / 600);
  pet.sy = 0.3 + 0.7 * easeOutBack(p);
  pet.sx = 1 / Math.sqrt(pet.sy);
  pet.lean = 0;
  pet.x = 32;
  // Lift it so it peeks over the broken rim, then it hops out of the
  // shell to the side and lands on the ground. The shell stays.
  if (s < 900) {
    pet.y = HATCH_LIFT * easeOutBack(p);
    drawInShell(0, () => drawPet('baby'));
  } else {
    const h = clamp01((s - 900) / HOP_OUT_MS);
    pet.x = CX + HOP_OUT_DX * h;
    pet.y = HATCH_LIFT * (1 - h) + HOP_OUT_HEIGHT * Math.sin(Math.PI * h);
    drawPet('baby');   // behind the shell's front while it climbs out
  }
  drawEgg(0, 'bottom', 0, 0, TAPS_TO_HATCH);

  // The top breaks in two along the cracks: the pieces pop up and tumble
  // off to either side
  if (s < 900) {
    drawEgg(0, 'left', -Math.round(s * 0.045), Math.round(-0.06 * s + 0.00008 * s * s), TAPS_TO_HATCH);
    drawEgg(0, 'right', Math.round(s * 0.05), Math.round(-0.07 * s + 0.0001 * s * s), TAPS_TO_HATCH);
  }

  if (s > 900 + HOP_OUT_MS) {
    session.hatchStart = null;
    pet.sx = pet.sy = 1;
    pet.y = 0;
    pet.x = pet.targetX = CX + HOP_OUT_DX;
    renderUI();
  }
}
