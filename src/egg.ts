// The egg: wobbling, cracking, and the hatching animation.
import { GROUND, TAPS_TO_HATCH, HATCH_STATS } from './config.ts';
import { C, COLORS } from './palette.ts';
import { px, fillShape, bodyRows, drawShadow } from './draw.ts';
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
const CRACK_ROW = EGG_TOP + 13;

// amp: how hard it's wobbling right now
const egg = { amp: 0, nextIdle: 0 };

// The crack is a zigzag across the middle of the egg
const crackY = (x: number) => CRACK_ROW + [0, 1, 2, 1][((x - 32) % 4 + 4) % 4];
const rowOffset = (y: number, lean: number) => Math.round(lean * (1 - (y - EGG_TOP + 0.5) / EGG.h));

// part: 'all', 'top' (above the crack) or 'bottom'; dx/dy move the piece
export function drawEgg(lean: number, part: 'all' | 'top' | 'bottom' = 'all', dx = 0, dy = 0, cracks = 0) {
  const rows = bodyRows(EGG.frac, 32, EGG.half, EGG.h, lean)
    .map(([y, a, b]): [number, number, number] => [y + dy, a + dx, b + dx]);
  if (part === 'all') drawShadow(rows);
  const keep = (x: number, y: number) => {
    if (part === 'all') return true;
    const ox = x - dx - rowOffset(y - dy, lean);
    const above = (y - dy) < crackY(ox);
    return part === 'top' ? above : !above;
  };
  fillShape(rows, C.egg, keep);

  // Spots in the colour of what's inside
  const spots = [[-5, 7], [-4, 7], [-5, 8], [4, 11], [5, 11], [4, 12], [5, 12], [-2, 19], [-1, 19], [-2, 20]];
  for (const [sx, sy] of spots) {
    const y = EGG_TOP + sy;
    const above = y < crackY(32 + sx);
    if (part === 'top' && !above) continue;
    if (part === 'bottom' && above) continue;
    px(32 + sx + rowOffset(y, lean) + dx, y + dy, COLORS[state.color].body);
  }

  // Cracks grow outward from the middle with each tap
  if (part === 'all' && cracks > 0) {
    const reach = cracks * 3;
    for (let x = 32 - reach; x <= 32 + reach; x++) {
      const y = crackY(x);
      const t = (y - EGG_TOP + 0.5) / EGG.h;
      if (Math.abs(x - 32) < EGG.half * EGG.frac(t)) px(x + rowOffset(y, lean), y, C.dark);
    }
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
  session.hatchStart = performance.now();
  say('A baby ' + COLORS[state.color].name + ' ' + VARIANTS[state.variant].name + ' hatched! It looks hungry.', 5000);
}

// ---- Hatching animation ------------------------------------------------------
const easeOutBack = (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;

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
  // Lift it above the shell's rim, then let it settle as the shell sinks away
  pet.y = s < 900 ? 10 * easeOutBack(p) : 10 * Math.max(0, 1 - (s - 900) / 400);
  drawPet('baby');

  // Bottom half of the shell stays in front for a moment, then sinks away
  if (s < 1300) drawEgg(0, 'bottom', 0, Math.max(0, s - 900) * 0.05);

  // Top half flies off up and to the right
  if (s < 900) drawEgg(0, 'top', Math.round(s * 0.02), -Math.round(s * 0.05 + (s / 120) ** 2));

  if (s > 1300) {
    session.hatchStart = null;
    pet.sx = pet.sy = 1;
    pet.y = 0;
    renderUI();
  }
}
