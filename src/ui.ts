// DOM: info and mood text, action buttons, meters, and the menu.
import { TAPS_TO_HATCH } from './config.ts';
import { COLORS, BACKGROUNDS, mix } from './palette.ts';
import { state, setState, session, newState, save, stageInfo, minutesSince, applyElapsedTime } from './state.ts';
import { kindName } from './slimes.ts';
import type { FoodKey } from './food.ts';
import { tidiness } from './mess.ts';
import { pet, resetPet, startFeed, startClean } from './pet.ts';
import { startGame, isGame, type GameKey } from './play.ts';
import { toggleSleep } from './sleep.ts';
import { addIcon, setButton } from './icons.ts';
import { toggleStatus } from './status.ts';
import { clearParticles } from './particles.ts';
import { syncAdminPanel } from './admin.ts';
import { $, formatAge } from './util.ts';

// ---- Settings (kept separate from the pet, so a new egg keeps them) --------
const SETTINGS_KEY = 'pixel-slime-settings';
export interface Settings { bg: string; admin: boolean }
export let settings: Settings;

export function loadSettings() {
  let loaded: Settings | null = null;
  try { loaded = JSON.parse(localStorage.getItem(SETTINGS_KEY)!); } catch {}
  settings = loaded || { bg: 'classic', admin: true };
  if (settings.admin === undefined) settings.admin = true;
}
export const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));

// The screen colour sets the whole theme: the page, the screen and buttons,
// and a light tint of it for the handheld's shell (CSS variables)
export function applyBackground() {
  const bg = BACKGROUNDS[settings.bg] || BACKGROUNDS.classic;
  const root = document.documentElement.style;
  root.setProperty('--page', bg.page);
  root.setProperty('--screen', bg.screen);
  root.setProperty('--shell', mix(bg.page, '#ffffff', 0.45));
  $('screen').style.background = bg.screen;
  document.querySelectorAll<HTMLElement>('.bar').forEach(b => { b.style.background = bg.screen; });
  document.querySelectorAll<HTMLElement>('.swatch').forEach(s => s.classList.toggle('active', s.dataset.bg === settings.bg));
}

// ---- Game loop helpers -------------------------------------------------------
// Catch up on time passing, save, and refresh the text and meters
export function tick() {
  applyElapsedTime();
  save();
  renderUI();
}

export function renderUI() {
  const isPet = state.phase === 'pet';
  $('game-ui').classList.toggle('hidden', !isPet || session.hatchStart !== null);
  $('stats').classList.toggle('hidden', !isPet || session.hatchStart !== null);
  $('screen').classList.toggle('tappable', !isPet || isGame(pet.action));

  if (!isPet) {
    $('info').textContent = 'An egg';
    const left = TAPS_TO_HATCH - state.taps;
    $('mood').textContent = state.taps === 0 ? 'Tap the egg to hatch it' : 'Something is moving... (' + left + ')';
    syncAdminPanel();
    return;
  }

  // The name line; with the Status page open it also shows its age
  $('info').textContent = COLORS[state.color].name + ' ' + kindName(state.variant, state.stage) +
    ' · ' + stageInfo(state.stage).name +
    (session.status ? ' · ' + formatAge(minutesSince(state.bornAt!)) : state.asleep ? ' · Asleep' : '');

  $('hunger').style.width = state.hunger + '%';
  $('happy').style.width = state.happy + '%';
  $('energy').style.width = state.energy + '%';
  $('tidy').style.width = tidiness() + '%';
  syncAdminPanel();
  if (state.asleep) showMenu(null);   // passed out with the Feed or Play menu open
  updateButtons();

  if (Date.now() < session.announce.until) {
    $('mood').textContent = session.announce.text;
    return;
  }
  if (state.asleep) {
    $('mood').textContent = state.asleep.passedOut ? 'Zzz... (out cold)'
                          : state.asleep.hungry ? 'Zzz... (tummy rumbling)' : 'Zzz...';
    return;
  }
  const worst = Object.entries({ hunger: state.hunger, happy: state.happy, energy: state.energy, tidy: tidiness() })
    .sort((a, b) => a[1] - b[1])[0];
  const lines: Record<string, string> = {
    hunger: "I'm starving...", happy: "I'm bored...", energy: 'So sleepy...', tidy: "It's getting stinky in here..."
  };
  $('mood').textContent = worst[1] < 50 && worst[0] === 'tidy' ? lines.tidy
                        : worst[1] < 30 ? lines[worst[0]] : 'Feeling good!';
}

// Feed and Play open a small menu in place of the action buttons
// (null: back to the action buttons)
function showMenu(menu: 'food-menu' | 'play-menu' | null) {
  $('actions').classList.toggle('hidden', menu !== null);
  $('food-menu').classList.toggle('hidden', menu !== 'food-menu');
  $('play-menu').classList.toggle('hidden', menu !== 'play-menu');
}

// The action buttons are all disabled while the pet is busy. While it's
// asleep it won't eat or play, and Sleep becomes Wake up.
let busy = false;
export function setBusy(on: boolean) {
  busy = on;
  updateButtons();
}
function updateButtons() {
  const asleep = state.phase === 'pet' && state.asleep !== null;
  document.querySelectorAll<HTMLButtonElement>('#actions button, #food-menu button, #play-menu button').forEach(b => {
    const noWhileAsleep = b.id === 'feed' || b.id === 'play' || b.closest('#food-menu, #play-menu') !== null;
    // Status only shows a page, so it works even while the pet is busy
    b.disabled = (busy && b.id !== 'status') || (asleep && noWhileAsleep);
  });
  setButton($('sleep'), asleep ? 'wake' : 'sleep', asleep ? 'Wake up' : 'Sleep');
  setButton($('status'), session.status ? 'back' : 'status', session.status ? 'Back' : 'Status');
}

// ---- Menu --------------------------------------------------------------------
function showConfirm(on: boolean) {
  $('reset-row').classList.toggle('hidden', on);
  $('confirm-row').classList.toggle('hidden', !on);
}
export function openMenu(open: boolean) {
  $('menu').classList.toggle('hidden', !open);
  showConfirm(false);
  syncAdminPanel();
}

function startOver() {
  setState(newState());
  session.hatchStart = null;
  session.grow = null;
  session.announce = { text: '', until: 0 };
  session.dim = 0;
  session.status = false;
  session.wokeGrumpy = false;
  resetPet();
  clearParticles();
  setBusy(false);
  showMenu(null);
  save();
  openMenu(false);
  renderUI();
}

export function initUI() {
  // Pixel icons on the buttons
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach(addIcon);

  // Actions
  $('feed').onclick = () => showMenu('food-menu');
  $('food-back').onclick = () => showMenu(null);
  document.querySelectorAll<HTMLButtonElement>('[data-food]').forEach(b => {
    b.onclick = () => { showMenu(null); startFeed(b.dataset.food as FoodKey); };
  });
  $('play').onclick = () => showMenu('play-menu');
  $('play-back').onclick = () => showMenu(null);
  document.querySelectorAll<HTMLButtonElement>('[data-game]').forEach(b => {
    b.onclick = () => { showMenu(null); startGame(b.dataset.game as GameKey); };
  });
  $('clean').onclick = startClean;
  $('status').onclick = () => toggleStatus();
  // Any other action closes the Status page first
  for (const id of ['feed', 'play', 'sleep', 'clean']) $(id).addEventListener('click', () => toggleStatus(false));
  $('sleep').onclick = toggleSleep;

  // Screen colour swatches
  for (const [key, bg] of Object.entries(BACKGROUNDS)) {
    const s = document.createElement('button');
    s.className = 'swatch';
    s.dataset.bg = key;
    s.title = bg.name;
    s.style.background = bg.page;
    s.style.boxShadow = 'inset 0 0 0 6px ' + bg.page + ', inset 0 0 0 30px ' + bg.screen;
    s.onclick = () => { settings.bg = key; saveSettings(); applyBackground(); };
    $('swatches').appendChild(s);
  }

  // Menu
  $('menu-btn').onclick = () => openMenu($('menu').classList.contains('hidden'));
  $('menu-close').onclick = () => openMenu(false);
  $('new-egg').onclick = () => showConfirm(true);
  $('confirm-no').onclick = () => showConfirm(false);
  $('confirm-yes').onclick = startOver;
}
