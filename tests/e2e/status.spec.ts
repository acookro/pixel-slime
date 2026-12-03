import { test, expect, type Game } from './fixtures.ts';

// The page layout from status.ts: rows 14 px apart, 5 hearts 6 px apart
const rowY = (i: number) => 6 + i * 14;
const heartX = (k: number) => 32 + k * 6;

// How many half hearts each Status row shows. Hearts are 5 x 5 at
// (heartX(k), rowY(i)); in their middle row the left half is pink in a half
// or full heart, and the right half too in a full one.
async function halfHearts(game: Game) {
  const px = await game.pixels();
  const pink = (x: number, y: number) => {
    const i = (y * 64 + x) * 4;
    return px[i] === 0xa8 && px[i + 1] === 0x50 && px[i + 2] === 0x6c;
  };
  return [0, 1, 2, 3].map(i => [0, 1, 2, 3, 4].reduce((n, k) =>
    n + +pink(heartX(k) + 1, rowY(i) + 2) + +pink(heartX(k) + 3, rowY(i) + 2), 0));
}

test('shows 5 hearts per need, in halves of 10', async ({ game }) => {
  await game.hatch();
  await game.frames(300);
  await game.setStats({ hunger: 100, happy: 50, energy: 34 });
  await game.press('status');
  await game.frames(2);
  // hunger 100, happy 50, energy 34 (3.4 halves rounds to 3),
  // tidy 85 (the egg shell is still there; 8.5 rounds to 9)
  expect(await halfHearts(game)).toEqual([10, 5, 3, 9]);
  expect(await game.text('status')).toBe('Back');
  expect(await game.text('info')).toMatch(/^Plum Slime · Baby · \d+ min$/);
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
  expect(await halfHearts(game)).toHaveLength(4);
  expect(await game.text('status')).toBe('Back');
});
