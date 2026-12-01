// Boot, game loop and input wiring.
import { GRID } from './config.ts';
import { ctx, setCtx } from './draw.ts';
import { state, session, initState, applyElapsedTime, save, growingStage } from './state.ts';
import { updateEgg, drawIdleEgg, drawHatching, tapEgg } from './egg.ts';
import { pet, updatePet, drawPet } from './pet.ts';
import { drawFood } from './food.ts';
import { drawMesses, drawSweep, catchUpDigestion } from './mess.ts';
import { updateParticles, drawParticles } from './particles.ts';
import { playTap, drawPlay } from './play.ts';
import { updateDim, drawDim } from './sleep.ts';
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
  } else {
    updatePet(time, dt);
    drawPet(growingStage(time));
    drawMesses(time);
    drawFood(pet.action);
    drawPlay();
    // Asleep: the screen dims, but the Z's (and hearts) stay bright
    updateDim(dt);
    drawDim(session.dim);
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
// ...or hops during the Play mini-game. That reacts on press, not release,
// so the hop starts the instant the mouse button or finger goes down.
canvas.onpointerdown = e => {
  if (e.button === 0) playTap(performance.now());
};
// Space or Up also hops (and doesn't scroll the page or press a button)
window.addEventListener('keydown', e => {
  if ((e.code === 'Space' || e.code === 'ArrowUp') && playTap(performance.now())) e.preventDefault();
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
