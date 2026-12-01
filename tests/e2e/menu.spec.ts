import { test, expect } from './fixtures.ts';

test('"Show admin controls" hides the meters and admin panel, and is remembered', async ({ game, page }) => {
  await game.hatch();
  await expect(page.locator('.stats')).toBeVisible();
  await expect(page.locator('#admin')).toBeVisible();

  await game.press('menu-btn');
  await game.press('admin-toggle');
  await expect(page.locator('.stats')).toBeHidden();
  await expect(page.locator('#admin')).toBeHidden();
  await expect(page.locator('#actions')).toBeVisible();     // the player's buttons stay

  await game.open('?variant=bun&color=plum');               // still hidden after a reload
  await expect(page.locator('#admin')).toBeHidden();
  await game.press('menu-btn');
  await game.press('admin-toggle');
  await expect(page.locator('#admin')).toBeVisible();
});

test('a screen colour is applied and remembered', async ({ game, page }) => {
  await game.hatch();
  await game.press('menu-btn');
  await page.locator('#swatches .swatch[data-bg="teal"]').click();
  const screen = await page.locator('#screen').evaluate(c => c.style.background);
  expect(screen).not.toBe('');
  await expect(page.locator('#swatches .swatch[data-bg="teal"]')).toHaveClass(/active/);
  await game.open('?variant=bun&color=plum');
  expect(await page.locator('#screen').evaluate(c => c.style.background)).toBe(screen);
});

test('New egg asks first, then starts over with an egg', async ({ game, page }) => {
  await game.hatch();
  await game.press('menu-btn');
  await game.press('new-egg');
  await expect(page.locator('#confirm-row')).toBeVisible();
  await game.press('confirm-no');
  expect((await game.save()).phase).toBe('pet');
  await game.press('new-egg');
  await game.press('confirm-yes');
  await game.frames(5);
  expect((await game.save()).phase).toBe('egg');
  expect(await game.text('mood')).toBe('Tap the egg to hatch it');
});
