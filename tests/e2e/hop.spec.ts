import { test, expect, VARIANTS, STAGES, bodyHalf, columnsOf, type Game } from './fixtures.ts';

// The hop: 14 pixels high, 1100 ms long. It's above the 5-pixel ball from
// t1 to t2 ms after the tap.
const HOP_MS = 1100, HOP_HEIGHT = 14;
const t1 = HOP_MS * Math.asin(4.5 / HOP_HEIGHT) / Math.PI, t2 = HOP_MS - t1;

// Plays a whole game in the page and returns how many balls it cleared.
// perfect: taps in the middle of the timing window. early: far too soon.
// never: doesn't tap at all.
async function playGame(game: Game, w: number, mode: 'perfect' | 'early' | 'never') {
  await game.startGame('hop');
  await game.page.evaluate(([mode, w, t1, t2]) => {
    const screen = document.querySelector<HTMLCanvasElement>('#screen')!;
    // The beach ball's centre, found by its red and blue wedges (together
    // they always span the ball, whichever way it has turned), or null
    const ball = () => {
      const d = screen.getContext('2d')!.getImageData(0, 0, 64, 64).data;
      let min = 99, max = -1;
      for (let y = 30; y < 52; y++) for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        const red = d[i] === 0xc4 && d[i + 1] === 0x7a && d[i + 2] === 0x6a;
        const blue = d[i] === 0x6f && d[i + 1] === 0x8f && d[i + 2] === 0xb0;
        if (red || blue) { min = Math.min(min, x); max = Math.max(max, x); }
      }
      return max < 0 ? null : (min + max) / 2;
    };
    const petX = w + 4;   // where it stands to play
    let first: { x: number; f: number } | null = null, prev: number | null = null, tapped = false;
    for (let f = 0; f < 3000; f++) {
      window.__step(16);
      if (!document.querySelector<HTMLButtonElement>('#play')!.disabled) return;   // game over
      const x = ball();
      if (x === null) { first = prev = null; tapped = false; continue; }
      if (prev !== null && x > prev) tapped = true;      // bounced off: nothing to do
      prev = x;
      if (mode === 'never' || tapped) continue;
      // Speed measured over several frames (drawn positions are whole pixels)
      if (x <= 60 && !first) first = { x, f };
      if (!first || f - first.f < 8) continue;
      const speed = (first.x - x) / ((f - first.f) * 16);
      const gap = (x - 2) - (petX + w);
      const target = mode === 'early' ? 45 : (speed * (t1 + t2) - (2 * w + 5)) / 2;
      if (gap <= target) {
        screen.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
        tapped = true;
      }
    }
  }, [mode, w, t1, t2] as const);
  const mood = (await game.text('mood'))!;
  return Number(mood.match(/(\d) (?:of|out of) \d/)![1]);
}

test.describe('every slime at every age can clear all five balls', () => {
  for (const variant of VARIANTS) for (const stage of STAGES) {
    test(`${variant} ${stage}`, async ({ game }) => {
      await game.hatch(variant, 'plum', stage);
      await game.setStats({ hunger: 100, happy: 50, energy: 100 });
      await game.frames(200);
      const before = await game.save();
      expect(await playGame(game, bodyHalf(variant, stage), 'perfect')).toBe(5);
      expect(await game.text('mood')).toBe('Perfect! 5 out of 5!');
      const after = await game.save();
      // +5 for playing and +3 per clear, minus a few seconds of normal drop
      expect(after.happy - before.happy).toBeGreaterThan(19);
      expect(after.happy - before.happy).toBeLessThanOrEqual(20);
      expect(before.energy - after.energy).toBeGreaterThanOrEqual(10);
      expect(before.energy - after.energy).toBeLessThan(11);
    });
  }
});

test('not tapping misses every ball, and still pays +5 for playing', async ({ game }) => {
  await game.hatch('drop', 'plum', 'baby');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.frames(200);
  const before = await game.save();
  expect(await playGame(game, bodyHalf('drop', 'baby'), 'never')).toBe(0);
  const gained = (await game.save()).happy - before.happy;
  expect(gained).toBeGreaterThan(4);
  expect(gained).toBeLessThanOrEqual(5);
});

test('tapping far too early mostly misses', async ({ game }) => {
  await game.hatch('mochi', 'plum', 'child');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.frames(200);
  expect(await playGame(game, bodyHalf('mochi', 'child'), 'early')).toBeLessThan(3);
});

test.describe('hopping', () => {
  const PLUM = '#a58fb0';
  // The slime's lowest row on screen
  const bottom = async (game: Game) => {
    const px = await game.pixels();
    let low = -1;
    for (let y = 0; y < 64; y++) if (columnsOf(px, PLUM, y, y).length) low = y;
    return low;
  };

  test('starts when the mouse button goes down, not on release', async ({ game, page }) => {
    await game.hatch('mochi', 'plum');
    await game.setStats({ hunger: 100, energy: 100 });
    await game.startGame('hop');
    await game.frames(200);
    const ground = await bottom(game);
    const box = (await page.locator('#screen').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await game.frames(20);
    expect(await bottom(game)).toBeLessThan(ground - 5);   // in the air, button still held
    await game.frames(60);
    expect(await bottom(game)).toBe(ground);               // landed
    await page.mouse.up();
    await game.frames(20);
    expect(await bottom(game)).toBe(ground);               // releasing doesn't hop again
    await page.mouse.down({ button: 'right' });
    await game.frames(20);
    await page.mouse.up({ button: 'right' });
    expect(await bottom(game)).toBe(ground);               // right button: no hop
  });
});
