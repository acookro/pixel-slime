import { test, expect, columnsOf, type Game } from './fixtures.ts';

// The top-left corner is normally empty (the canvas is cleared each
// frame), so any colour there means the screen is flashing
const flashing = async (game: Game) => (await game.pixels())[3] > 0;
const hearts = async (game: Game) => columnsOf(await game.pixels(), '#a8506c').length > 0;

test('growing up: a flash, sparkles, then hearts and a happy hop', async ({ game, page }) => {
  await game.hatch('drop', 'plum');
  await game.setStats({ hunger: 100, happy: 100, energy: 100 });
  await game.frames(300);
  await page.click('[data-age="child"]');
  await game.frames(1);
  expect(await flashing(game), 'a soft flash as it starts').toBe(true);
  await game.frames(20);
  expect(await flashing(game)).toBe(false);
  expect(columnsOf(await game.pixels(), '#e6efc4').length, 'sparkles').toBeGreaterThan(0);
  await game.frames(75);                        // ~1.5 s: the new size lands
  expect(await flashing(game), 'a brighter flash when it lands').toBe(true);
  await game.frames(15);
  expect(await hearts(game)).toBe(true);
  expect(await game.disabled('feed'), 'busy with its happy hop').toBe(true);
  await game.frames(80);
  expect(await game.disabled('feed')).toBe(false);
});

test('getting younger (admin tools) just switches, without celebrating', async ({ game, page }) => {
  await game.hatch('drop', 'plum');
  await page.click('[data-age="child"]');
  await game.frames(300);
  await page.click('[data-age="baby"]');
  for (let i = 0; i < 130; i++) {
    await game.frames(1);
    expect(await flashing(game)).toBe(false);
  }
  expect(await hearts(game)).toBe(false);
  expect((await game.save()).stage).toBe('baby');
});
