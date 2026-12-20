// Boot, game loop and input wiring.
import { GRID } from './config.ts';
import { ctx, setCtx } from './draw.ts';
import { state, session, initState, applyElapsedTime, save } from './state.ts';
import { growingStage, updateGrowth, drawGrowFlash } from './grow.ts';
import { updateEgg, drawIdleEgg, drawHatching, tapEgg } from './egg.ts';
import { pet, updatePet, drawPet } from './pet.ts';
import { drawFood } from './food.ts';
import { drawMesses, drawShells, drawSweep, catchUpDigestion } from './mess.ts';
import { updateParticles, drawParticles } from './particles.ts';
import { playPress, playMove, playRelease, playKey, drawGame } from './play.ts';
import { updateDim, drawDim } from './sleep.ts';
import { drawStatus, toggleStatus } from './status.ts';
import { drawMedicine } from './sick.ts';
import { tryPet, canPet, onSlime } from './petting.ts';
import { loadSettings, applyBackground, renderUI, tick, initUI } from './ui.ts';
import { applyAdmin, initAdmin } from './admin.ts';
import { $ } from './util.ts';

let lastTime = 0;
function animate(time: number) {
  const dt = lastTime ? Math.min(100, time - lastTime) : 0;
  lastTime = time;
  ctx.clearRect(0, 0, GRID, GRID);

  if (state.phase === 'egg') {
    updateEgg(time, dt);
    drawIdleEgg(time);
  } else if (session.hatchStart !== null) {
    drawHatching(time - session.hatchStart);
  } else if (session.status) {
    // The Status page replaces the scene (the pet keeps living underneath)
    updatePet(time, dt);
    updateGrowth(time);
    drawStatus();
  } else {
    updatePet(time, dt);
    updateGrowth(time);
    drawShells();
    drawPet(growingStage(time));
    drawMesses(time);
    drawFood(pet.action, time);
    if (pet.action?.kind === 'medicine') drawMedicine(pet.action, time);
    drawGame(time);
    // Asleep: the screen dims, but the Z's (and hearts) stay bright
    updateDim(dt);
    drawDim(session.dim);
    drawGrowFlash(time);   // growing up: a light flash, under the sparkles
    updateParticles(dt);
    drawParticles();
    drawSweep(pet.action, time);
  }
  requestAnimationFrame(animate);
}

loadSettings();
initState();

const canvas = $<HTMLCanvasElement>('screen');
setCtx(canvas.getContext('2d')!);
// Tapping the screen cracks the egg (on click)...
canvas.onclick = () => {
  if (state.phase === 'egg') tapEgg();
};
// ...or plays the Play mini-games. These react on press, not release, so
// a hop starts the instant the mouse button or finger goes down. In Catch,
// holding the left or right half of the screen slides that way.
const sideOf = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return e.clientX < r.left + r.width / 2 ? -1 : 1;
};
// Where the pointer is, in art pixels (0-63)
const gridAt = (e: PointerEvent) => {
  const r = canvas.getBoundingClientRect();
  return [Math.floor((e.clientX - r.left) / r.width * GRID), Math.floor((e.clientY - r.top) / r.height * GRID)] as const;
};
canvas.onpointerdown = e => {
  if (e.button !== 0) return;
  if (session.status) { toggleStatus(false); return; }   // tapping the screen closes the Status page
  const time = performance.now();
  if (!playPress(sideOf(e), time)) {
    // Not playing: tapping the slime pets it
    tryPet(...gridAt(e), time);
    return;
  }
  // Keep getting this pointer's events (so letting go is noticed) even if
  // it leaves the screen
  try { canvas.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ }
};
canvas.onpointermove = e => {
  if (e.buttons & 1) playMove(sideOf(e));
  // A hand over the slime when it can be petted
  canvas.style.cursor = canPet() && onSlime(...gridAt(e)) ? 'pointer' : '';
};
canvas.onpointerup = canvas.onpointercancel = () => { playRelease(); };
// Holding the screen (in Catch) is a long press: no menu for it
canvas.oncontextmenu = e => e.preventDefault();
// Keys: Space / Up hop, Left / Right (or A / D) slide. Used keys don't
// scroll the page or press a focused button.
// (not while typing its name)
const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement;
window.addEventListener('keydown', e => {
  if (!typing(e) && playKey(e.code, true, performance.now())) e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (!typing(e) && playKey(e.code, false, performance.now())) e.preventDefault();
});
initUI();
initAdmin();

applyElapsedTime();
catchUpDigestion();
// If it's asleep when the page opens, it's already lying down in the dark
// (no lying-down animation)
pet.sleeping = state.asleep !== null;
session.dim = pet.sleeping ? 1 : 0;
save();
applyBackground();
applyAdmin();
renderUI();
setInterval(tick, 1000);
requestAnimationFrame(animate);
