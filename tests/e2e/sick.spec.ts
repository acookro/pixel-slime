import { test, expect } from './fixtures.ts';

test('medicine: refused when healthy', async ({ game, page }) => {
  await game.hatch();
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.press('feed');
  await page.click('[data-food="medicine"]');
  await game.until(() => true, '', 1);
  for (let i = 0; i < 120 && (await game.text('mood')) !== "I'm not sick!"; i++) await game.frames(1);
  expect(await game.text('mood')).toBe("I'm not sick!");
  await game.frames(150);
  const s = await game.save();
  expect(s.happy).toBeGreaterThan(49);        // nothing taken
  expect(s.leftovers).toHaveLength(0);         // and nothing left lying around
});

test('sick: no playing, then one dose of medicine cures it', async ({ game, page }) => {
  await game.hatch();
  await game.cleanUp();                        // the egg shell
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.press('admin-sick');
  expect((await game.save()).sick).not.toBeNull();
  await game.frames(5);
  expect(await game.disabled('play')).toBe(true);
  expect(await game.text('mood')).toBe("I don't feel well...");

  await game.press('feed');
  await page.click('[data-food="medicine"]');
  const s = await game.until(s => s.sick === null, 'the medicine cures it');
  expect(s.happy).toBeLessThan(50);            // it tasted bad
  expect(s.hunger).toBeGreaterThan(95);        // and isn't food
  await game.frames(150);
  expect(await game.disabled('play')).toBe(false);
});

test('sick: the skull shows beside it', async ({ game }) => {
  await game.hatch('mochi', 'plum', 'adult');
  await game.cleanUp();
  const pale = async () => {
    const px = await game.pixels();
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] === 0xe6 && px[i + 1] === 0xef && px[i + 2] === 0xc4) n++;
    return n;
  };
  const before = await pale();
  await game.press('admin-sick');
  await game.frames(5);
  expect(await pale()).toBeGreaterThan(before + 10);   // the skull's pale face
});
