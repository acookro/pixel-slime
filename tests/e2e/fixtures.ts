// Shared setup for the browser tests.
//
// Every test gets a `game` with a clock the test controls: before the game
// loads, Date.now, performance.now, requestAnimationFrame, setInterval and
// Math.random are replaced, so time only moves when the test says so (one
// frame, or a jump of many minutes) and every run is exactly the same.
import { test as base, expect, type Page } from '@playwright/test';
import type { State } from '../../src/state.ts';

declare global {
  interface Window {
    __step(ms: number): void;   // advance the clock and draw one frame
    __jump(ms: number): void;   // time passes without frames (page "closed")
  }
}

function installTestClock() {
  // 9 am local time (bedtimes go by the local clock), hours before any bedtime
  let now = new Date(2023, 10, 14, 9).getTime(), perf = 1000, sinceTick = 0, seed = 12345;
  Date.now = () => now;
  performance.now = () => perf;
  Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const frames: FrameRequestCallback[] = [];
  const intervals: (() => void)[] = [];
  window.requestAnimationFrame = cb => { frames.push(cb); return frames.length; };
  (window as { setInterval: unknown }).setInterval = (cb: () => void) => { intervals.push(cb); return intervals.length; };
  window.__step = ms => {
    now += ms; perf += ms; sinceTick += ms;
    while (sinceTick >= 1000) { sinceTick -= 1000; intervals.forEach(f => f()); }
    frames.splice(0).forEach(cb => cb(perf));
  };
  window.__jump = ms => { now += ms; };
}

export type Variant = 'mochi' | 'drop' | 'bun' | 'bumpy' | 'humps';
export type Stage = 'baby' | 'child' | 'teen' | 'adult';
export const VARIANTS: Variant[] = ['mochi', 'drop', 'bun', 'bumpy', 'humps'];
export const STAGES: Stage[] = ['baby', 'child', 'teen', 'adult'];
// Copied from the game's tuning, for working out where things should be.
// Every baby is the same blob; each kind's own shape shows from child on.
const HALF: Record<Variant, number> = { mochi: 15, drop: 11, bun: 12, bumpy: 14, humps: 12.5 };
const BABY_HALF = 11.5;
export const SCALE: Record<Stage, number> = { baby: 0.5, child: 0.8, teen: 0.9, adult: 1 };
// (ages in minutes, chosen so it lands at 11 am: awake, after a night's sleep)
const AGE: Record<Stage, number> = { baby: 0, child: 120, teen: 26 * 60, adult: 74 * 60 };
// The body's half-width at full size (before scaling)
export const halfOf = (v: Variant, s: Stage) => s === 'baby' ? BABY_HALF : HALF[v];
export const bodyHalf = (v: Variant, s: Stage) => Math.round(halfOf(v, s) * SCALE[s]);

export class Game {
  readonly page: Page;
  constructor(page: Page) { this.page = page; }

  async open(query = '') {
    await this.page.goto('/' + query);
    await this.frames(3);
  }

  // A freshly hatched slime, grown to the given stage
  async hatch(variant: Variant = 'bun', color = 'plum', stage: Stage = 'baby') {
    await this.open(`?variant=${variant}&color=${color}&reset`);
    for (let i = 0; i < 5; i++) { await this.page.click('#screen'); await this.frames(5); }
    await this.frames(150);
    // Grown up by jumping the clock; then wait out the celebration (flicker,
    // flash and happy hop, about 2.5 s). The egg shell is cleaned up first:
    // hours next to it would make it sick.
    if (AGE[stage]) { await this.cleanUp(); await this.jump(AGE[stage]); await this.frames(200); }
  }

  // Cleans up (e.g. the egg shell left from hatching) and waits for the
  // sweep and the happy hop to finish
  async cleanUp() {
    await this.press('clean');
    await this.frames(160);
  }

  // n frames of 16 ms each
  frames(n: number) { return this.step(16, n); }
  step(ms: number, n = 1) {
    return this.page.evaluate(([ms, n]) => { for (let i = 0; i < n; i++) window.__step(ms); }, [ms, n]);
  }
  jump(minutes: number) { return this.page.evaluate(m => window.__jump(m * 60000), minutes); }

  save(): Promise<State> {
    return this.page.evaluate(() => JSON.parse(localStorage.getItem('pixel-slime-v5')!));
  }

  // Steps frame by frame until the save matches, and returns it
  async until(check: (s: State) => boolean, what: string, maxFrames = 600) {
    for (let i = 0; i < maxFrames; i++) {
      await this.frames(1);
      const s = await this.save();
      if (check(s)) return s;
    }
    throw new Error(`timed out waiting for: ${what}`);
  }

  // Sets stats with the admin sliders
  setStats(values: Partial<Record<'hunger' | 'happy' | 'energy', number>>) {
    return this.page.evaluate(values => {
      for (const [k, v] of Object.entries(values)) {
        const r = document.querySelector<HTMLInputElement>(`[data-stat="${k}"]`)!;
        r.value = String(v);
        r.dispatchEvent(new Event('input'));
      }
    }, values);
  }

  // Play → pick a mini-game
  async startGame(game: 'hop' | 'catch') {
    await this.press('play');
    await this.page.click(`[data-game="${game}"]`);
  }

  text(id: string) { return this.page.locator('#' + id).textContent(); }
  disabled(id: string) { return this.page.locator('#' + id).isDisabled(); }
  press(id: string) { return this.page.click('#' + id); }

  // The screen's pixels, as [r, g, b, a] per pixel, row by row
  pixels(): Promise<number[]> {
    return this.page.evaluate(() =>
      Array.from(document.querySelector<HTMLCanvasElement>('#screen')!.getContext('2d')!.getImageData(0, 0, 64, 64).data));
  }
}

// Columns where a colour appears on screen (rows from..to), or [] if none
export function columnsOf(px: number[], hex: string, from = 0, to = 63) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const xs: number[] = [];
  for (let y = from; y <= to; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4;
    if (px[i] === r && px[i + 1] === g && px[i + 2] === b) xs.push(x);
  }
  return xs;
}

export const test = base.extend<{ game: Game }>({
  game: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(installTestClock);
    // The tests use the admin tools, which players have to unlock
    await page.addInitScript(() => {
      const key = 'pixel-slime-settings';
      const s = JSON.parse(localStorage.getItem(key) || 'null') || { bg: 'classic', admin: true };
      if (s.unlocked === undefined) { s.unlocked = true; localStorage.setItem(key, JSON.stringify(s)); }
    });
    await use(new Game(page));
    expect(errors, 'errors in the page').toEqual([]);
  }
});
export { expect };
