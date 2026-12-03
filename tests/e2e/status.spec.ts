import { test, expect, type Game } from './fixtures.ts';

// How many full (pink) hearts each Status row shows. Rows are centred at
// y = 11, 24, 37, 50; heart k starts at x = 20 + 9k, and a full heart's
// pixel one in and one down is pink.
async function heartCounts(game: Game) {
  const px = await game.pixels();
  const pink = (x: number, y: number) => {
    const i = (y * 64 + x) * 4;
    return px[i] === 0xa8 && px[i + 1] === 0x50 && px[i + 2] === 0x6c;
  };
  return [11, 24, 37, 50].map(y => [0, 1, 2, 3].filter(k => pink(20 + 9 * k + 1, y - 2)).length);
}

test('shows a row of hearts per need, rounded to quarters', async ({ game }) => {
  await game.hatch();
  await game.frames(300);
  await game.setStats({ hunger: 100, happy: 50, energy: 30 });
  await game.press('status');
  await game.frames(2);
  // hunger 100, happy 50, energy 30, tidy 100 (no mess)
  expect(await heartCounts(game)).toEqual([4, 2, 1, 4]);
  expect(await game.text('status')).toBe('Back');
  expect(await game.text('info')).toMatch(/^Plum Bun · Baby · \d+ min$/);
});

test('Back, tapping the screen, or any action closes it', async ({ game, page }) => {
  await game.hatch();
  await game.frames(300);
  const open = async () => { await game.press('status'); await game.frames(2); };
  const showing = async () => (await game.text('status')) === 'Back';

  await open();
  await game.press('status');
  expect(await showing()).toBe(false);

  await open();
  await page.click('#screen');
  expect(await showing()).toBe(false);

  await open();
  await game.press('feed');
  expect(await showing()).toBe(false);
  await expect(page.locator('#food-menu')).toBeVisible();
});

test('works while the pet is busy', async ({ game }) => {
  await game.hatch();
  await game.frames(300);
  await game.press('clean');
  await game.frames(5);
  expect(await game.disabled('feed')).toBe(true);
  expect(await game.disabled('status')).toBe(false);
  await game.press('status');
  await game.frames(2);
  expect(await heartCounts(game)).toHaveLength(4);
  expect(await game.text('status')).toBe('Back');
});
