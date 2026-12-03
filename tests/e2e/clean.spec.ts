import { test, expect } from './fixtures.ts';

test('cleaning up a mess: "All clean!" and +5 happy', async ({ game }) => {
  await game.hatch();
  await game.press('admin-spoil');           // a spoiled berry on the ground
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.press('clean');
  await game.frames(80);
  const s = await game.save();
  expect(s.leftovers).toHaveLength(0);
  expect(await game.text('mood')).toBe('All clean!');
  expect(s.happy - 50).toBeGreaterThan(4.5);
  expect(s.happy - 50).toBeLessThanOrEqual(5);
  await game.frames(80);                      // the happy hop, then buttons back
  expect(await game.disabled('feed')).toBe(false);
});

test('the egg shell stays after hatching until it is cleaned up', async ({ game }) => {
  await game.hatch();
  let s = await game.save();
  expect(s.shells).toEqual([{ x: 32, at: expect.any(Number) }]);
  await game.press('clean');
  await game.frames(80);
  s = await game.save();
  expect(s.shells).toHaveLength(0);
  expect(await game.text('mood')).toBe('All clean!');
});

test('nothing to clean: "Already spotless!" and no reward', async ({ game }) => {
  await game.hatch();
  await game.cleanUp();                       // the egg shell
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  await game.press('clean');
  await game.frames(80);
  expect(await game.text('mood')).toBe('Already spotless!');
  expect((await game.save()).happy).toBeLessThanOrEqual(50);
});
