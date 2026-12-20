import { test, expect, columnsOf } from './fixtures.ts';

test('"Show admin controls" hides the admin panel, and is remembered', async ({ game, page }) => {
  await game.hatch();
  await expect(page.locator('#admin')).toBeVisible();

  await game.press('menu-btn');
  await game.press('admin-toggle');
  await expect(page.locator('#admin')).toBeHidden();
  await expect(page.locator('#actions')).toBeVisible();     // the player's buttons stay

  await game.open('?variant=bun&color=plum');               // still hidden after a reload
  await expect(page.locator('#admin')).toBeHidden();
  await game.press('menu-btn');
  await game.press('admin-toggle');
  await expect(page.locator('#admin')).toBeVisible();
});

test.describe('admin age tools', () => {
  test('are disabled until it hatches', async ({ game, page }) => {
    await game.open('?reset');
    expect(await game.text('admin-age')).toBe('Age: not hatched yet');
    await expect(page.locator('[data-age="child"]')).toBeDisabled();
    await expect(page.locator('#admin-grow')).toBeDisabled();
  });

  test('jump between stages without touching its stats', async ({ game, page }) => {
    await game.hatch();
    await game.setStats({ hunger: 70, happy: 70, energy: 70 });
    expect(await game.text('admin-age')).toBe('Age: 0 min · child at 1 h');

    await page.click('[data-age="child"]');
    let s = await game.save();
    expect(s.stage).toBe('child');
    expect(await game.text('mood')).toBe("It's a Bun!");
    expect(await game.text('info')).toBe('Plum Bun · Child');
    expect(await game.text('admin-age')).toBe('Age: 1 h · teen at 1 d · bed 20:00');
    expect([s.hunger, s.happy, s.energy].map(Math.round)).toEqual([70, 70, 70]);

    await page.click('[data-age="adult"]');
    expect((await game.save()).stage).toBe('adult');
    expect(await game.text('mood')).toBe('Your Bun is all grown up!');
    expect(await game.text('admin-age')).toBe('Age: 3 d · fully grown · bed 22:00');
    await expect(page.locator('#admin-grow')).toBeDisabled();

    // Back to a baby: no "grew bigger" message
    await game.frames(300);
    await page.click('[data-age="baby"]');
    await game.frames(5);
    expect((await game.save()).stage).toBe('baby');
    expect(await game.text('mood')).not.toContain('grew');
  });

  test('"Grow up in 5 s" grows it up 5 seconds later, the normal way', async ({ game, page }) => {
    await game.hatch();
    await game.frames(300);
    await page.click('#admin-grow');
    expect(await game.text('admin-age')).toBe('Age: 59 min · child at 1 h');
    await game.frames(250);                      // 4 s
    expect((await game.save()).stage).toBe('baby');
    await game.frames(140);                      // 6.2 s: growing is checked once a second
    expect((await game.save()).stage).toBe('child');
    expect(await game.text('mood')).toBe("It's a Bun!");
  });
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

test('Reset game asks first, then starts over with an egg', async ({ game, page }) => {
  await game.hatch();
  await game.press('menu-btn');
  await game.press('reset-game');
  await expect(page.locator('#confirm-row')).toBeVisible();
  await game.press('confirm-no');
  expect((await game.save()).phase).toBe('pet');
  await game.press('reset-game');
  await game.press('confirm-yes');
  await game.frames(5);
  expect((await game.save()).phase).toBe('egg');
  expect(await game.text('mood')).toBe('Tap the egg to hatch it');
});

test('admin: walk it to either edge, and it stays there a while', async ({ game }) => {
  await game.hatch('bun', 'plum', 'adult');
  const body = async () => columnsOf(await game.pixels(), '#a58fb0', 40, 51);
  await game.press('admin-right');
  await game.frames(250);
  expect(Math.max(...await body())).toBeGreaterThanOrEqual(56);
  await game.frames(600);                     // ~10 s later, still there
  expect(Math.max(...await body())).toBeGreaterThanOrEqual(56);
  await game.press('admin-left');
  await game.frames(400);
  expect(Math.min(...await body())).toBeLessThanOrEqual(7);
});

test('the admin tools are hidden from players until the logo is tapped 5 times', async ({ game, page }) => {
  await game.open('?variant=bun&color=plum&reset');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('pixel-slime-settings')!);
    localStorage.setItem('pixel-slime-settings', JSON.stringify({ ...s, unlocked: false }));
  });
  await game.open('?variant=bun&color=plum');
  await expect(page.locator('#admin')).toBeHidden();
  await game.press('menu-btn');
  await expect(page.locator('#open-gallery')).toBeHidden();
  await game.press('menu-close');

  for (let i = 0; i < 4; i++) await game.press('logo');
  await expect(page.locator('#admin')).toBeHidden();          // 4 isn't enough
  await game.press('logo');
  await expect(page.locator('#admin')).toBeVisible();
  expect(await game.text('mood')).toBe('Admin tools unlocked.');

  await game.open('?variant=bun&color=plum');                 // remembered
  await expect(page.locator('#admin')).toBeVisible();
  for (let i = 0; i < 5; i++) await game.press('logo');       // and locked again
  await expect(page.locator('#admin')).toBeHidden();
});
