// Growing up. The old and new sizes flicker like the classic handhelds,
// with a soft flash and a few sparkles; then the new size lands with a
// bigger flash, a ring of sparkles, hearts, and a happy hop.
// (When it grows is worked out with the clock, in applyElapsedTime.)
import { GRID, GROUND, type StageKey } from './config.ts';
import { C } from './palette.ts';
import { ctx } from './draw.ts';
import { state, session, stageInfo } from './state.ts';
import { shapeOf } from './slimes.ts';
import { pet } from './pet.ts';
import { spawnBurst, spawnHearts } from './particles.ts';
import { setBusy } from './ui.ts';

const FLICKER_MS = 1500;     // the sizes take turns this long
const FLICKER_STEP = 150;    // each size shows for this long
const LAND_FLASH_MS = 350;   // the flash when the new size lands
const END_MS = FLICKER_MS + 400;

// Which size to draw right now
export function growingStage(now: number): StageKey {
  const g = session.grow;
  if (!g) return state.stage;
  const t = now - g.start;
  return t < FLICKER_MS && Math.floor(t / FLICKER_STEP) % 2 === 0 ? g.from : state.stage;
}

// Runs the celebration (every frame). Getting younger (admin tools only)
// just flickers.
export function updateGrowth(now: number) {
  const g = session.grow;
  if (!g) return;
  const t = now - g.start;
  if (g.older) {
    const v = shapeOf(state.variant, state.stage);
    const h = v.h * stageInfo(state.stage).scale;
    const middle = GROUND - Math.round(h / 2 + pet.y);
    if (g.step === 0) {
      spawnBurst(pet.x, middle, 6, 0.025);
      g.step = 1;
    }
    if (g.step === 1 && t >= FLICKER_MS) {
      // The new size lands
      spawnBurst(pet.x, middle, 12, 0.045);
      spawnHearts(2, pet.x, GROUND - Math.round(h + pet.y));
      if (!pet.action && !pet.sleeping) {
        pet.action = { kind: 'cheer', t0: now };
        setBusy(true);
      }
      g.step = 2;
    }
  }
  if (t > END_MS) session.grow = null;
}

// A light wash over the screen: soft as it starts growing, brighter when
// the new size lands
export function drawGrowFlash(now: number) {
  const g = session.grow;
  if (!g || !g.older) return;
  const t = now - g.start;
  const land = t - FLICKER_MS;
  const level = t < 200 ? 0.35 * (1 - t / 200)
              : land >= 0 && land < LAND_FLASH_MS ? 0.6 * (1 - land / LAND_FLASH_MS)
              : 0;
  if (level <= 0) return;
  ctx.fillStyle = C.egg;
  ctx.globalAlpha = level;
  ctx.fillRect(0, 0, GRID, GRID);
  ctx.globalAlpha = 1;
}
