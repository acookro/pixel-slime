// Developer tools: the admin panel (stat sliders, forced messes, age), the
// "Show admin controls" toggle, and the asset gallery.
import { GRID, GROUND, HOP, SPEED, SPOIL_MIN, STAGES, TAPS_TO_HATCH, TIDY_PER_POOP, TIDY_PER_SPOILED, type StageKey } from './config.ts';
import { C, COLORS, type ColorKey } from './palette.ts';
import { ctx, setCtx, sprite } from './draw.ts';
import { state, setState, session, save, stageInfo, minutesSince, applyElapsedTime, fallAsleep, wakeUp, type State, type StatKey, say } from './state.ts';
import { VARIANTS, shapeOf, type VariantKey } from './slimes.ts';
import { FOODS, isSpoiled, type FoodKey, FLAVOURS, foodPal, drawFood, type Flavour } from './food.ts';
import { freeSpot, drawMesses, drawShells } from './mess.ts';
import { getSick, SKULL, sickFx, BOTTLE, BOTTLE_PAL, MEDICINE, drawMedicine } from './sick.ts';
import { pet, drawPet, SQUAT, poopDistance, type Pet, type FeedAction, walkToEdge } from './pet.ts';
import { ABSORB_MS, updateAbsorb } from './absorb.ts';
import { drawEgg, drawHatching } from './egg.ts';
import { HEART, HEART_PAL, SPARKLE, Z } from './particles.ts';
import { SLEEP_SHAPE, drawDim } from './sleep.ts';
import { drawPips } from './play.ts';
import { BALL_FRAMES, drawBall } from './hop.ts';
import { iconNames, drawIcon } from './icons.ts';
import { drawStatus, HEARTS, HEART_PAL as HEART_PAL_STATUS } from './status.ts';
import { FONT, drawText } from './font.ts';
import { STAR_FRAMES, drawItem } from './catch.ts';
import { settings, saveSettings, renderUI, openMenu } from './ui.ts';
import { $, clamp, formatAge } from './util.ts';

// ---- Admin toggle ------------------------------------------------------------
// The admin tools (the menu's Admin section and the admin panel) are hidden
// from players. In development (npm run dev) they're always there; on the
// real site, tapping the PIXEL SLIME logo 5 times quickly unlocks them
// (and 5 more taps lock them again).
export const adminAvailable = () => import.meta.env.DEV || settings.unlocked;
const UNLOCK_TAPS = 5, UNLOCK_WITHIN_MS = 2000;
let taps: number[] = [];
function tapLogo() {
  const now = performance.now();
  taps = [...taps.filter(t => now - t < UNLOCK_WITHIN_MS), now];
  if (taps.length < UNLOCK_TAPS) return;
  taps = [];
  if (import.meta.env.DEV) return;
  settings.unlocked = !settings.unlocked;
  saveSettings();
  applyAdmin();
  say(settings.unlocked ? 'Admin tools unlocked.' : 'Admin tools locked.', 2500);
  renderUI();
}

export function applyAdmin() {
  document.body.classList.toggle('no-admin', !adminAvailable());
  document.body.classList.toggle('hide-admin', !settings.admin);
  $<HTMLInputElement>('admin-toggle').checked = settings.admin;
  $<HTMLInputElement>('admin-chomp').checked = settings.chomp;
}

// ---- Admin panel -------------------------------------------------------------
// Sliders set the stats directly; buttons force a mess, or set its age,
// for testing.

// Keeps the panel in step with the pet (called whenever the UI refreshes)
export function syncAdminPanel() {
  document.querySelectorAll<HTMLInputElement>('[data-stat]').forEach(r => {
    if (document.activeElement !== r) r.value = String(Math.round(state[r.dataset.stat as StatKey]));
  });
  const hatched = state.phase === 'pet' && state.bornAt !== null;
  const age = hatched ? minutesSince(state.bornAt!) : 0;
  const next = STAGES.find(s => age < s.until)!;
  const nextStage = STAGES[STAGES.indexOf(next) + 1];
  $('admin-age').textContent = !hatched ? 'Age: not hatched yet'
    : 'Age: ' + formatAge(age) + (nextStage ? ' · ' + nextStage.key + ' at ' + formatAge(next.until) : ' · fully grown')
      + (state.asleep?.wakeAt ? ' · wakes ' + clock(state.asleep.wakeAt)
         : !state.asleep && state.bedtimeAt !== null ? ' · bed ' + clock(state.bedtimeAt) : '');
  document.querySelectorAll<HTMLButtonElement>('[data-age], #admin-grow').forEach(b => { b.disabled = !hatched; });
  $<HTMLButtonElement>('admin-grow').disabled = !hatched || !nextStage;
}

// Makes it this many (game) minutes old. Only its age changes, not its
// stats. Growing up plays the real growing animation and message.
function setAge(minutes: number) {
  if (state.phase !== 'pet' || session.hatchStart !== null) return;
  applyElapsedTime();                          // settle the time so far first
  state.bornAt = Date.now() - minutes * 60000 / SPEED;
  applyElapsedTime();                          // changes stage right away
  save();
  renderUI();
}

// A time of day, like 22:00 (or the date too, if it isn't today)
function clock(t: number) {
  const d = new Date(t), hm = d.toTimeString().slice(0, 5);
  return d.toDateString() === new Date(Date.now()).toDateString() ? hm : d.toDateString().slice(0, 10) + ' ' + hm;
}

// A time far enough back that food left then has spoiled
const spoiledTime = () => Date.now() - (SPOIL_MIN * 60000 / SPEED) - 1000;

function initPanel() {
  document.querySelectorAll<HTMLInputElement>('[data-stat]').forEach(r => {
    r.oninput = () => { state[r.dataset.stat as StatKey] = Number(r.value); save(); renderUI(); };
  });
  $('admin-poop').onclick = () => {
    // Queue a meal that's due now, so the pet plays the real pooping
    // animation (as soon as it's free)
    if (state.phase === 'pet') { state.digest.push(Date.now()); save(); }
  };
  $('admin-spoil').onclick = () => {
    if (state.phase !== 'pet') return;
    if (!state.leftovers.length) state.leftovers.push({ food: 'berry', x: freeSpot(), at: Date.now() });
    const old = spoiledTime();
    state.leftovers.forEach(i => { i.at = old; });
    save();
    renderUI();
  };
  // Walk it to the left or right edge (and keep it there for a while)
  $('admin-left').onclick = () => walkToEdge(-1);
  $('admin-right').onclick = () => walkToEdge(1);
  // Sleep: go to bed for the night right now (a baby naps), or wake up
  // (and stay up tonight)
  $('admin-bed').onclick = () => {
    if (state.phase !== 'pet' || state.asleep) return;
    applyElapsedTime();
    fallAsleep(Date.now(), 'night');
    save();
    renderUI();
  };
  $('admin-wake').onclick = () => {
    if (state.phase !== 'pet' || !state.asleep) return;
    applyElapsedTime();
    wakeUp(Date.now(), true);
    save();
    renderUI();
  };
  // Sickness: make it sick now (as if from mess), or cure it
  $('admin-sick').onclick = () => {
    if (state.phase !== 'pet') return;
    getSick(Date.now(), 'mess');
    save();
    renderUI();
  };
  $('admin-cure').onclick = () => {
    state.sick = null;
    state.germs = 0;
    save();
    renderUI();
  };
  // Age: jump to the start of a stage, or to 5 seconds before the next one
  document.querySelectorAll<HTMLButtonElement>('[data-age]').forEach(b => {
    const i = STAGES.findIndex(s => s.key === b.dataset.age);
    b.onclick = () => setAge(i === 0 ? 0 : STAGES[i - 1].until);
  });
  $('admin-grow').onclick = () => {
    if (state.phase !== 'pet' || state.bornAt === null) return;
    const age = minutesSince(state.bornAt);
    const until = STAGES.find(s => age < s.until)!.until;
    if (until !== Infinity) setAge(until - 5 * SPEED / 60);
  };
  $('logo').onclick = tapLogo;
  $<HTMLInputElement>('admin-chomp').onchange = e => {
    settings.chomp = (e.target as HTMLInputElement).checked;
    saveSettings();
  };
  $<HTMLInputElement>('admin-toggle').onchange = e => {
    settings.admin = (e.target as HTMLInputElement).checked;
    saveSettings();
    applyAdmin();
  };
}

// ---- Asset gallery -----------------------------------------------------------
// Draws every asset by running the real game drawing code against small
// canvases, temporarily swapping in the state each tile needs.
let galleryColor: ColorKey | null = null;

interface SceneOverrides { state?: Partial<State>; pet?: Partial<Pet> }

function withScene(target: HTMLCanvasElement, overrides: SceneOverrides, draw: () => void) {
  const saved = { ctx, state, pet: { ...pet }, sickFx: { ...sickFx } };
  setCtx(target.getContext('2d')!);
  Object.assign(sickFx, { bob: 0, side: 1 });   // the skull still, on the right
  setState({ ...state, leftovers: [], poops: [], shells: [], spots: ['rose', 'teal', 'lime'], sick: null, germs: 0, ...overrides.state });
  Object.assign(pet, { x: 32, sx: 1, sy: 1, lean: 0, y: 0, mood: null, mouth: null, action: null, blinking: false }, overrides.pet);
  ctx.clearRect(0, 0, GRID, GRID);
  try { draw(); } finally {
    setCtx(saved.ctx);
    setState(saved.state);
    Object.assign(pet, saved.pet);
    Object.assign(sickFx, saved.sickFx);
  }
}

function addTile(row: HTMLElement, label: string, overrides: SceneOverrides, draw: () => void) {
  const tile = document.createElement('div');
  tile.className = 'tile';
  const c = document.createElement('canvas');
  c.width = c.height = GRID;
  c.style.background = $('screen').style.background || C.light;
  tile.appendChild(c);
  tile.appendChild(document.createTextNode(label));
  row.appendChild(tile);
  withScene(c, overrides, draw);
}

function addSection(title: string) {
  const h = document.createElement('h3');
  h.textContent = title;
  const row = document.createElement('div');
  row.className = 'tiles';
  $('gallery-body').append(h, row);
  return row;
}

function buildGallery() {
  $('gallery-body').innerHTML = '';
  const color = galleryColor!;
  const GROWN: StageKey[] = ['child', 'teen', 'adult'];
  // Every slime at every stage, for the per-stage sections: the shared baby
  // once, then each kind as it grows
  const slimeStages: [vk: VariantKey, stage: StageKey, label: string][] = [
    ['mochi', 'baby', 'baby'],
    ...(Object.keys(VARIANTS) as VariantKey[]).flatMap(vk =>
      GROWN.map(stage => [vk, stage, VARIANTS[vk].name + ' ' + stage] as [VariantKey, StageKey, string]))
  ];
  const old = spoiledTime();
  const variantKeys = Object.keys(VARIANTS) as VariantKey[];

  // Every slime, every age, every face: the shared baby, then each kind
  const faceSections: [name: string, vk: VariantKey, stages: StageKey[]][] = [
    ['Baby (every kind)', 'mochi', ['baby']],
    ...(Object.entries(VARIANTS) as [VariantKey, typeof VARIANTS[VariantKey]][]).map(([vk, v]) => [v.name, vk, GROWN] as [string, VariantKey, StageKey[]])
  ];
  for (const [name, vk, stages] of faceSections) {
    const row = addSection(name);
    for (const stage of stages) {
      for (const [label, mood, mouth] of [['happy', 'happy', null], ['sad', 'sad', null], ['sleepy', 'sleepy', null],
                                          ['eating: open', 'happy', 'open'], ['eating: shut', 'happy', 'shut']] as const) {
        addTile(row, stage + ' · ' + label,
          { state: { variant: vk, color, stage }, pet: { mood, mouth } },
          () => drawPet(stage));
      }
      addTile(row, stage + ' · walking',
        { state: { variant: vk, color, stage }, pet: { mood: 'happy', sx: 1.2, sy: 0.84, lean: 2 * stageInfo(stage).scale } },
        () => drawPet(stage));
      if (stage === 'adult') {
        // (Bun's happy ^ ^ eyes are already closed, so show its blink on the sad face)
        addTile(row, stage + ' · blink', { state: { variant: vk, color, stage }, pet: { mood: vk === 'bun' ? 'sad' : 'happy', blinking: true } },
          () => drawPet(stage));
      }
    }
  }

  // Pooping: each poop size on its own, then straining with the poop where
  // it lands, at every age
  let row = addSection('Pooping');
  for (const stage of STAGES.map(st => st.key)) {
    addTile(row, 'poop · ' + stage, { state: { poops: [{ x: 32, at: 0, size: stage }] } },
      () => drawMesses(performance.now()));
  }
  for (const [vk, stage, label] of slimeStages) {
    {
      const dist = poopDistance(shapeOf(vk, stage), stage);
      const x = 32 - Math.round(dist / 2);
      addTile(row, label + ' · straining',
        { state: { variant: vk, color, stage, poops: [{ x: x + dist, at: 0, size: stage }] },
          pet: { x, mood: 'sleepy', sx: SQUAT.sx, sy: SQUAT.sy } },
        () => { drawPet(stage); drawMesses(performance.now()); });
    }
  }

  // Play, hop over: the ball rolling, the score markers, and every slime at every
  // age at the top of a hop and getting bonked
  row = addSection('Play');
  BALL_FRAMES.forEach((_, i) => addTile(row, 'ball · roll ' + (i + 1), {}, () => drawBall(32, 0, i * 4)));
  addTile(row, 'markers · 2 clear, 1 miss', {}, () => drawPips(['clear', 'clear', 'miss'], HOP.balls));
  for (const [vk, stage, label] of slimeStages) {
    {
      const w = Math.round(shapeOf(vk, stage).half * stageInfo(stage).scale);
      addTile(row, label + ' · hop',
        { state: { variant: vk, color, stage }, pet: { mood: 'happy', y: HOP.hopHeight, sx: 0.92, sy: 1.1 } },
        () => { drawPet(stage); drawBall(32, 0, 0); });
      addTile(row, label + ' · bonk',
        { state: { variant: vk, color, stage }, pet: { mood: 'sad', sx: 1.15, sy: 0.78 } },
        () => { drawPet(stage); drawBall(32 + w + 3, 0, 0); });
    }
  }

  // Catch: the star twinkling, the pebble (falling and about to land), and
  // every slime at every age about to catch a star
  STAR_FRAMES.forEach((_, i) => addTile(row, 'star · twinkle ' + (i + 1), {}, () => drawItem('star', 32, 24, i)));
  addTile(row, 'pebble', {}, () => drawItem('pebble', 32, 24));
  addTile(row, 'pebble · landing', {}, () => drawItem('pebble', 32, GROUND - 6));
  for (const [vk, stage, label] of slimeStages) {
    {
      const top = GROUND - Math.round(shapeOf(vk, stage).h * stageInfo(stage).scale);
      addTile(row, label + ' · catching',
        { state: { variant: vk, color, stage }, pet: { mood: 'happy', mouth: 'open' } },
        () => { drawPet(stage); drawItem('star', 32, top - 10, 0); });
    }
  }

  // Sleep: the Z, and every slime at every age asleep (dimmed, with a Z)
  // and passing out (swaying dizzily)
  row = addSection('Sleep');
  addTile(row, 'Z', {}, () => { drawDim(1); sprite(Z, 30, 30); });
  for (const [vk, stage, label] of slimeStages) {
    {
      const v = shapeOf(vk, stage);
      const scale = stageInfo(stage).scale;
      addTile(row, label + ' · asleep',
        { state: { variant: vk, color, stage }, pet: { mood: 'sleepy', blinking: true, sx: SLEEP_SHAPE.sx, sy: SLEEP_SHAPE.sy } },
        () => {
          drawPet(stage);
          drawDim(1);
          sprite(Z, 32 + Math.round(v.half * scale * 0.5), GROUND - Math.round(v.h * scale * SLEEP_SHAPE.sy) - 9);
        });
      addTile(row, label + ' · passing out',
        { state: { variant: vk, color, stage }, pet: { mood: 'sleepy', lean: 2.5 * Math.max(0.5, scale), sx: 1.04, sy: 0.92 } },
        () => drawPet(stage));
    }
  }

  // Sick: the skull, and every slime at every age sick (drab, green
  // cheeks, a wavy mouth and the skull), plus very sick and asleep
  row = addSection('Sick');
  addTile(row, 'skull', {}, () => sprite(SKULL, 29, 29, { o: '#e6efc4' }));
  // Medicine: the bottle, then a drop falling into its open mouth
  addTile(row, 'medicine bottle', {}, () => sprite(BOTTLE, 29, GROUND - BOTTLE.length, BOTTLE_PAL));
  addTile(row, 'medicine · a drop falls', { state: { variant: 'drop', color, stage: 'adult', sick: { since: 0, severe: false, doses: 0, cause: 'mess' } }, pet: { mouth: 'open' } },
    () => { drawPet('adult'); drawMedicine({ kind: 'medicine', t0: 0, gulps: 0 }, MEDICINE.appearMs + 350); });
  const sickness = { since: 0, severe: false, doses: 0, cause: 'mess' as const };
  for (const [vk, stage, label] of slimeStages) {
    addTile(row, label + ' · sick', { state: { variant: vk, color, stage, sick: sickness }, pet: { mood: null } },
      () => drawPet(stage));
  }
  addTile(row, 'adult · very sick', { state: { variant: 'drop', color, stage: 'adult', sick: { ...sickness, severe: true } } },
    () => drawPet('adult'));
  addTile(row, 'adult · sick, eating', { state: { variant: 'mochi', color, stage: 'adult', sick: sickness }, pet: { mouth: 'open' } },
    () => drawPet('adult'));
  addTile(row, 'adult · sick, asleep',
    { state: { variant: 'bun', color, stage: 'adult', sick: sickness }, pet: { mood: 'sleepy', blinking: true, sx: SLEEP_SHAPE.sx, sy: SLEEP_SHAPE.sy } },
    () => { drawPet('adult'); drawDim(1); });

  // The Status page: the hearts, and the page at a few levels
  row = addSection('Status');
  for (const kind of ['full', 'half', 'empty'] as const)
    addTile(row, 'heart · ' + kind, {}, () => sprite(HEARTS[kind], 30, 30, HEART_PAL_STATUS));
  addTile(row, 'font', {}, () => {
    const letters = Object.keys(FONT).join('');
    drawText(letters.slice(0, 6), 8, 22);
    drawText(letters.slice(6), 8, 32);
  });
  addTile(row, 'status · sick',
    { state: { hunger: 70, happy: 20, energy: 60, sick: { since: 0, severe: false, doses: 0, cause: 'mess' } } }, () => drawStatus());
  for (const [label, hunger, happy, energy, poops] of [
    ['all full', 100, 100, 100, 0], ['mixed', 63, 30, 85, 1], ['needs care', 10, 45, 20, 2]
  ] as const) {
    addTile(row, 'status · ' + label,
      { state: { hunger, happy, energy, poops: Array.from({ length: poops }, (_, i) => ({ x: 10 + i * 20, at: 0, size: 'adult' as const })) } },
      () => drawStatus());
  }

  // The button icons (drawn small, at their real size)
  row = addSection('Icons');
  for (const name of iconNames()) addTile(row, name, {}, () => drawIcon(name, 32, 32));

  // One adult in each colour
  row = addSection('Colors');
  (Object.entries(COLORS) as [ColorKey, typeof COLORS[ColorKey]][]).forEach(([ck, c], i) => {
    const vk = variantKeys[i % variantKeys.length];
    addTile(row, c.name + ' ' + VARIANTS[vk].name,
      { state: { variant: vk, color: ck, stage: 'adult' }, pet: { mood: 'happy' } },
      () => drawPet('adult'));
  });

  // Egg: crack stages and hatching
  row = addSection('Egg');
  for (let taps = 0; taps < TAPS_TO_HATCH; taps++) {
    addTile(row, taps + (taps === 1 ? ' tap' : ' taps'), { state: { color } }, () => drawEgg(0, 'all', 0, 0, taps));
  }
  for (const t of [200, 550, 850, 1150, 1400]) {
    addTile(row, 'hatching ' + t + 'ms', { state: { color, variant: state.variant || 'mochi', stage: 'baby' } }, () => {
      const keep = session.hatchStart;
      drawHatching(t);
      session.hatchStart = keep;
    });
  }
  addTile(row, 'shell left behind', { state: { shells: [{ x: 32, at: 0 }] } }, () => drawShells());

  // Food: bites and spoiled
  row = addSection('Food');
  for (const [fk, f] of Object.entries(FOODS) as [FoodKey, typeof FOODS[FoodKey]][]) {
    f.frames.slice(0, -1).forEach((frame, i) => {
      addTile(row, fk + (i ? ' · ' + i + ' bite' + (i > 1 ? 's' : '') : ''), {}, () => {
        const w = frame[0].length;
        sprite(frame, 32 - Math.floor(w / 2), GROUND - frame.length, f.pal);
      });
    });
    addTile(row, fk + ' · spoiled', { state: { color, leftovers: [{ food: fk, x: 32, at: old }] } },
      () => drawMesses(performance.now()));
  }
  // The candy: wrapped (as it falls) in each flavour, and its wrapper popping off
  for (const fl of Object.keys(FLAVOURS) as Flavour[]) {
    addTile(row, 'candy · wrapped · ' + fl, {}, () => sprite(FOODS.candy.wrapped!, 28, GROUND - 9, foodPal('candy', fl)));
    addTile(row, 'candy · ' + fl, {}, () => sprite(FOODS.candy.frames[0], 30, GROUND - 5, foodPal('candy', fl)));
  }
  addTile(row, 'candy · unwrapping', {}, () => drawFood({ kind: 'feed', stage: 'drop', t0: 0, food: 'candy', fx: 32, fy: 0, vy: 0,
    bounced: true, bites: 0, side: 1, refuse: false, flavour: 'lemon', unwrapAt: 1000 }, 1150));
  addTile(row, 'heart', {}, () => sprite(HEART, 30, 30, HEART_PAL));
  addTile(row, 'sparkle', {}, () => sprite(SPARKLE, 31, 31));

  // Eating: absorbing a berry, at four moments, for every slime at every age.
  // The food lands to its right; the spot it ends up in is fixed here (in
  // the game it's random).
  row = addSection('Eating');
  const { HOLD, PULL, DRIFT_MS } = ABSORB_MS;
  const moments: [label: string, ms: number][] = [
    ['lump', HOLD], ['pulling', HOLD + (PULL - HOLD) * 0.5], ['gloop', PULL + 40], ['inside', PULL + DRIFT_MS]
  ];
  for (const [vk, stage, label] of slimeStages) {
    const v = shapeOf(vk, stage), scale = stageInfo(stage).scale;
    const reach = Math.round(v.half * scale) + 3;           // where it stops, beside the food
    const x = 32 - Math.round(reach / 2);
    for (const [moment, ms] of moments) {
      addTile(row, label + ' · ' + moment, { state: { variant: vk, color, stage }, pet: { x, targetX: x, mood: 'happy' } }, () => {
        const now = performance.now();
        const a: FeedAction = { kind: 'feed', stage: 'eat', t0: now - ms, food: 'berry', fx: x + reach, fy: 0, vy: 0,
          bounced: true, bites: 0, side: -1, refuse: false, unwrapAt: null, startX: x, spot: { u: 0.25, v: 0.3 } };
        pet.action = a;
        updateAbsorb(a, now, v, scale);   // its pose at that moment
        drawPet(stage);
      });
    }
  }

  // Room messiness: from spotless to filthy, with the slime's reaction
  row = addSection('Messiness (Tidy meter)');
  const vk = state.variant || 'mochi';
  const scenes: [string, { x: number }[], State['leftovers']][] = [
    ['spotless', [], []],
    ['1 poop', [{ x: 10 }], []],
    ['fresh leftover', [], [{ food: 'berry', x: 54, at: Date.now() }]],
    ['2 poops', [{ x: 9 }, { x: 55 }], []],
    ['poop + spoiled', [{ x: 9 }], [{ food: 'candy', x: 55, at: old }]],
    ['filthy', [{ x: 8 }, { x: 56 }, { x: 44 }], [{ food: 'berry', x: 16, at: old }]]
  ];
  for (const [label, poops, leftovers] of scenes) {
    const scene: Partial<State> = { variant: vk, color, stage: 'adult', poops: poops.map(p => ({ ...p, at: 0, size: 'adult' as const })), leftovers,
                                    hunger: 100, happy: 100, energy: 100 };
    const tidy = clamp(100 - TIDY_PER_POOP.adult * poops.length - TIDY_PER_SPOILED * leftovers.filter(isSpoiled).length);
    addTile(row, label + ' · tidy ' + tidy + '%', { state: scene }, () => {
      drawPet('adult');
      drawMesses(performance.now());
    });
  }

  // Swatch highlight
  document.querySelectorAll<HTMLElement>('#gallery-swatches .swatch').forEach(s => s.classList.toggle('active', s.dataset.c === color));
}

function initGallery() {
  for (const [ck, c] of Object.entries(COLORS) as [ColorKey, typeof COLORS[ColorKey]][]) {
    const s = document.createElement('button');
    s.className = 'swatch';
    s.dataset.c = ck;
    s.title = c.name;
    s.style.background = c.body;
    s.onclick = () => { galleryColor = ck; buildGallery(); };
    $('gallery-swatches').appendChild(s);
  }
  $('open-gallery').onclick = () => {
    galleryColor = galleryColor || state.color || 'moss';
    openMenu(false);
    $('gallery').classList.remove('hidden');
    buildGallery();
  };
  $('gallery-close').onclick = () => $('gallery').classList.add('hidden');
}

export function initAdmin() {
  initPanel();
  initGallery();
}
