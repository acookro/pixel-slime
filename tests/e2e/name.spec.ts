import { test, expect } from './fixtures.ts';

test('asks for a name after hatching, then uses it', async ({ game, page }) => {
  await game.hatch();
  await expect(page.locator('#name-form')).toBeVisible();
  expect(await game.text('info')).toBe('Plum Slime · Baby');     // no name yet: colour and kind
  await page.fill('#name-input', '  Pip  ');
  await page.press('#name-input', 'Enter');
  await expect(page.locator('#name-form')).toBeHidden();
  expect((await game.save()).name).toBe('Pip');
  expect(await game.text('info')).toBe('Pip · Baby');
  expect(await game.text('mood')).toBe('Hi, Pip!');

  // The Status page adds its colour, kind and age
  await game.press('status');
  expect(await game.text('info')).toMatch(/^Pip · Plum Slime · Baby · \d+ min$/);
});

test('an empty name is not accepted, and typing does not play', async ({ game, page }) => {
  await game.hatch();
  await page.fill('#name-input', '   ');
  await page.click('#name-ok');
  await expect(page.locator('#name-form')).toBeVisible();
  expect((await game.save()).name).toBeNull();
});

test('can be renamed from the menu', async ({ game, page }) => {
  await game.hatch();
  await page.fill('#name-input', 'Pip');
  await page.click('#name-ok');
  await game.press('menu-btn');
  await game.press('rename');
  await expect(page.locator('#name-form')).toBeVisible();
  await expect(page.locator('#name-input')).toHaveValue('Pip');
  await page.fill('#name-input', 'Mallow');
  await page.click('#name-ok');
  expect((await game.save()).name).toBe('Mallow');
  expect(await game.text('info')).toBe('Mallow · Baby');
});

test('growing up uses its name', async ({ game, page }) => {
  await game.hatch();
  await page.fill('#name-input', 'Pip');
  await page.click('#name-ok');
  await game.jump(120);
  await game.frames(70);                      // the next tick notices the birthday
  expect(await game.text('mood')).toBe('Pip is a Bun!');
});
