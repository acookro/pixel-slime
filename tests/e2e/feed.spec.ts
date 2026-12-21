import { test, expect, STAGES, type Game } from './fixtures.ts';

const feed = async (game: Game, food: 'berry' | 'candy') => {
  await game.press('feed');
  await game.page.click(`[data-food="${food}"]`);
};

test('the Feed menu stays open to feed again, until Back', async ({ game, page }) => {
  await game.hatch();
  await game.setStats({ hunger: 0, happy: 50, energy: 100 });
  await feed(game, 'berry');
  await game.until(s => s.hunger > 5, 'it eats the first berry');
  await game.frames(200);                     // the happy hop, then buttons back
  await expect(page.locator('#food-menu')).toBeVisible();
  await page.click('[data-food="berry"]');
  await game.until(s => s.hunger > 50, 'it eats the second berry');
  await game.frames(200);                     // done eating (the buttons are off meanwhile)
  await game.press('food-back');
  await expect(page.locator('#actions')).toBeVisible();
});

test.describe('food fills more for younger slimes', () => {
  // Berry: +30 hunger x1.5 / x1.2 / x1, and +5 happy
  const BERRY = { baby: 45, child: 36, teen: 33, adult: 30 };
  for (const stage of STAGES) {
    test(`${stage}: a berry fills ${BERRY[stage]}`, async ({ game }) => {
      await game.hatch('mochi', 'moss', stage);
      await game.setStats({ hunger: 0, happy: 50, energy: 100 });
      await feed(game, 'berry');
      const s = await game.until(s => s.hunger > 5, 'it eats the berry');
      // a few seconds of normal drop pass while it walks over and eats
      expect(s.hunger).toBeGreaterThan(BERRY[stage] - 0.5);
      expect(s.hunger).toBeLessThanOrEqual(BERRY[stage]);
      expect(s.happy - 50).toBeGreaterThan(4.5);
      expect(s.leftovers).toHaveLength(0);
    });
  }

  test('adult: a candy barely fills but cheers a lot (+5 / +15)', async ({ game }) => {
    await game.hatch('mochi', 'moss', 'adult');
    await game.setStats({ hunger: 0, happy: 50, energy: 100 });
    await feed(game, 'candy');
    const s = await game.until(s => s.hunger > 2, 'it eats the candy');
    expect(s.hunger).toBeGreaterThan(4.5);
    expect(s.hunger).toBeLessThanOrEqual(5);
    expect(s.happy - 50).toBeGreaterThan(14.5);
    expect(s.treats).toHaveLength(1);
  });
});

test.describe('leftovers', () => {
  test('too full: shakes its head and leaves the food for later', async ({ game }) => {
    await game.hatch();
    await game.setStats({ hunger: 95, energy: 100 });
    await feed(game, 'berry');
    const s = await game.until(s => s.leftovers.length > 0, 'the berry is left on the ground');
    expect(await game.text('mood')).toBe("I'm full! I'll save it for later.");
    expect(s.hunger).toBeLessThanOrEqual(95);
    expect(s.leftovers[0].food).toBe('berry');
  });

  test('eats leftovers on its own when it gets hungry again', async ({ game }) => {
    await game.hatch();
    await game.setStats({ hunger: 95, energy: 100 });
    await feed(game, 'berry');
    await game.until(s => s.leftovers.length > 0, 'the berry is left on the ground');
    await game.frames(100);
    expect((await game.save()).leftovers).toHaveLength(1);   // still full: leaves it
    await game.setStats({ hunger: 50 });
    const s = await game.until(s => s.hunger > 60, 'it eats the leftover');
    expect(s.leftovers).toHaveLength(0);
    expect(s.hunger).toBeGreaterThan(50 + 45 - 1);            // baby: berry fills 45
  });

  test('never eats spoiled food', async ({ game }) => {
    await game.hatch();
    await game.press('admin-spoil');                          // a spoiled berry
    await game.setStats({ hunger: 50, energy: 100 });
    await game.frames(400);
    const s = await game.save();
    expect(s.leftovers).toHaveLength(1);
    expect(s.hunger).toBeLessThan(50);
  });
});

// How many frames from dropping a berry until it has eaten it
async function framesToEat(game: Game) {
  await game.setStats({ hunger: 10, happy: 50, energy: 100 });
  await game.frames(5);
  await feed(game, 'berry');
  for (let i = 1; i <= 900; i++) {
    await game.frames(1);
    if ((await game.save()).hunger > 30) return i;
  }
  throw new Error('it never ate the berry');
}

test('it absorbs its food, or chomps it with the admin switch (remembered)', async ({ game, page }) => {
  await game.hatch('bun', 'plum', 'adult');
  // Absorbing (the default) takes a few seconds longer than three chomps
  expect(await page.locator('#admin-chomp').isChecked()).toBe(false);
  const absorbing = await framesToEat(game);
  await game.frames(200);
  await game.press('food-back');
  await page.locator('#admin-chomp').check();
  await game.open('?variant=bun&color=plum');
  expect(await page.locator('#admin-chomp').isChecked(), 'the switch is remembered').toBe(true);
  const chomping = await framesToEat(game);
  expect(absorbing - chomping).toBeGreaterThan(100);
});
