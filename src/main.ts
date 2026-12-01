// Boot, game loop and input wiring.
import { GRID } from './config.ts';
import { ctx, setCtx } from './draw.ts';
import { state, session, initState, applyElapsedTime, save, growingStage } from './state.ts';
import { updateEgg, drawIdleEgg, drawHatching, tapEgg } from './egg.ts';
import { pet, updatePet, drawPet } from './pet.ts';
import { drawFood } from './food.ts';
import { drawMesses, drawSweep, catchUpDigestion } from './mess.ts';
import { updateParticles, drawParticles } from './particles.ts';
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
canvas.onclick = () => tapEgg();
initUI();
initAdmin();

applyElapsedTime();
catchUpDigestion();
save();
applyBackground();
applyAdmin();
renderUI();
setInterval(tick, 1000);
requestAnimationFrame(animate);
