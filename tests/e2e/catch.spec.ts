import { test, expect, VARIANTS, STAGES, bodyHalf, columnsOf, type Game, type Variant, type Stage } from './fixtures.ts';

const PLUM = '#a58fb0';
const HALF: Record<Variant, number> = { mochi: 15, drop: 11, bun: 12 };
const SCALE: Record<Stage, number> = { baby: 0.5, child: 0.8, adult: 1 };

// Plays a whole game of Catch in the page, holding the arrow keys like a
// player. perfect: catches every star, dodges every pebble. pebbles: the
// opposite. still: never moves.
async function playCatch(game: Game, variant: Variant, stage: Stage, mode: 'perfect' | 'pebbles' | 'still') {
  const w = bodyHalf(variant, stage);
  const margin = Math.round(HALF[variant] * SCALE[stage] * 1.25) + 3;
  await game.startGame('catch');
  await game.page.evaluate(([mode, w, left, right]) => {
    const screen = document.querySelector<HTMLCanvasElement>('#screen')!;
    // Where colours are on screen: centre column and top row, or null
    const find = (d: Uint8ClampedArray, hexes: string[], from: number, to: number) => {
      let min = 99, max = -1, top = 99;
      for (let y = from; y <= to; y++) for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        const hex = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
        if (hexes.includes(hex)) { min = Math.min(min, x); max = Math.max(max, x); top = Math.min(top, y); }
      }
      return max < 0 ? null : { x: (min + max) / 2, top };
    };
    let held = '';
    const hold = (key: string) => {
      if (key === held) return;
      if (held) window.dispatchEvent(new KeyboardEvent('keyup', { code: held }));
      if (key) window.dispatchEvent(new KeyboardEvent('keydown', { code: key }));
      held = key;
    };
    for (let f = 0; f < 4000; f++) {
      window.__step(16);
      if (!document.querySelector<HTMLButtonElement>('#play')!.disabled) break;   // game over
      if (mode === 'still') continue;
      const d = screen.getContext('2d')!.getImageData(0, 0, 64, 64).data;
      const pet = find(d, ['#a58fb0'], 30, 51);
      // Items are looked for from the very top (the score markers use none of
      // their colours), so the bot sees them as soon as a player would
      const star = find(d, ['#d9c45e'], 0, 51);
      const pebble = find(d, ['#7f836c', '#b0b39a'], 0, 51);
      if (!pet) continue;
      // Go under the stars and away from the pebbles (or the other way round)
      const want = mode === 'perfect' ? star : pebble;
      const avoid = mode === 'perfect' ? pebble : star;
      let target = pet.x;
      if (want) target = want.x;
      else if (avoid && Math.abs(avoid.x - pet.x) <= w + 2) {
        // Step just clear of it (more than w + 1 away), staying in range,
        // on whichever side is closer
        const sides = [avoid.x - (w + 3), avoid.x + (w + 3)]
          .map(x => Math.max(left, Math.min(right, x)))
          .filter(x => Math.abs(x - avoid.x) > w + 1.5);
        target = sides.sort((a, b) => Math.abs(a - pet.x) - Math.abs(b - pet.x))[0] ?? pet.x;
      }
      hold(target < pet.x - 0.6 ? 'ArrowLeft' : target > pet.x + 0.6 ? 'ArrowRight' : '');
    }
    hold('');
  }, [mode, w, margin, 64 - margin] as const);
  return (await game.text('mood'))!;
}

test.describe('every slime at every age can catch every star and dodge every pebble', () => {
  for (const variant of VARIANTS) for (const stage of STAGES) {
    test(`${variant} ${stage}`, async ({ game }) => {
      await game.hatch(variant, 'plum', stage);
      await game.setStats({ hunger: 100, happy: 50, energy: 100 });
      await game.frames(200);
      const before = await game.save();
      expect(await playCatch(game, variant, stage, 'perfect')).toBe('Perfect! All 7 stars!');
      const after = await game.save();
      // +6 for playing and +2 per star, minus a few seconds of normal drop
      expect(after.happy - before.happy).toBeGreaterThan(19);
      expect(after.happy - before.happy).toBeLessThanOrEqual(20);
      expect(before.energy - after.energy).toBeGreaterThanOrEqual(10);
      expect(before.energy - after.energy).toBeLessThan(11);
    });
  }
});

test('pebbles cost happiness (3 each)', async ({ game }) => {
  // A small slime, so it can get out from under every star
  await game.hatch('drop', 'plum', 'baby');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.frames(200);
  const before = await game.save();
  expect(await playCatch(game, 'drop', 'baby', 'pebbles')).toBe('Caught 0 of 7 stars! Ouch!');
  const gained = (await game.save()).happy - before.happy;
  // +6 for playing, -3 for each of the 3 pebbles, minus the normal drop
  // over a ~30 s game (a baby loses 1.5 a minute)
  expect(gained).toBeGreaterThan(-4);
  expect(gained).toBeLessThanOrEqual(-3);
});

test('standing still misses most stars', async ({ game }) => {
  await game.hatch('drop', 'plum', 'baby');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.frames(200);
  const mood = await playCatch(game, 'drop', 'baby', 'still');
  expect(Number(mood.match(/Caught (\d)/)![1])).toBeLessThan(5);
});

test('holding a side of the screen slides it that way until let go', async ({ game, page }) => {
  await game.hatch('bun', 'plum');
  await game.setStats({ hunger: 100, energy: 100 });
  await game.startGame('catch');
  await game.frames(200);
  const centre = async () => {
    const xs = columnsOf(await game.pixels(), PLUM, 30, 51);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  const start = await centre();
  const box = (await page.locator('#screen').boundingBox())!;
  const y = box.y + box.height / 2;

  await page.mouse.move(box.x + box.width * 0.2, y);      // left half
  await page.mouse.down();
  await game.frames(10);
  const left = await centre();
  expect(left).toBeLessThan(start - 3);
  await page.mouse.up();
  await game.frames(10);
  expect(await centre()).toBe(left);                       // stops when let go

  await page.mouse.move(box.x + box.width * 0.8, y);      // right half
  await page.mouse.down();
  await game.frames(10);
  expect(await centre()).toBeGreaterThan(left + 3);
  await page.mouse.up();

  await page.keyboard.down('ArrowLeft');                   // keys work too
  const beforeKey = await centre();
  await game.frames(10);
  expect(await centre()).toBeLessThan(beforeKey - 3);
  await page.keyboard.up('ArrowLeft');
});

test('Play opens a menu of games; Back returns to the buttons', async ({ game, page }) => {
  await game.hatch();
  await game.press('play');
  await expect(page.locator('#play-menu')).toBeVisible();
  await expect(page.locator('#actions')).toBeHidden();
  await expect(page.locator('[data-game="hop"]')).toHaveText('Hop over');
  await expect(page.locator('[data-game="catch"]')).toHaveText('Catch');
  await game.press('play-back');
  await expect(page.locator('#actions')).toBeVisible();
  await expect(page.locator('#play-menu')).toBeHidden();
});
