import { test, expect, columnsOf, STAGES, type Game } from './fixtures.ts';

const PLUM = '#a58fb0';
const HEART = '#a8506c';

// Taps the screen at an art pixel (0-63)
async function tapAt(game: Game, x: number, y: number) {
  const box = (await game.page.locator('#screen').boundingBox())!;
  await game.page.click('#screen', { position: { x: (x + 0.5) * box.width / 64, y: (y + 0.5) * box.height / 64 } });
}

// The middle of the slime's body, found from its colour on screen
async function slimeCentre(game: Game) {
  const px = await game.pixels();
  const xs = columnsOf(px, PLUM, 0, 51);
  const ys: number[] = [];
  for (let y = 0; y <= 51; y++) if (columnsOf(px, PLUM, y, y).length) ys.push(y);
  expect(xs.length, 'the slime is on screen').toBeGreaterThan(0);
  return { x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.round((ys[0] + ys.at(-1)!) / 2) };
}

const petIt = async (game: Game) => { const c = await slimeCentre(game); await tapAt(game, c.x, c.y); };

for (const stage of STAGES) {
  test(`${stage}: tapping the slime pets it (+2 happy and a heart)`, async ({ game }) => {
    await game.hatch('bun', 'plum', stage);
    if (stage === 'baby') await game.cleanUp();   // (the egg shell)
    await game.setStats({ hunger: 100, happy: 50, energy: 100 });
    await petIt(game);
    const s = await game.save();
    expect(s.happy).toBe(52);
    expect(s.pets).toHaveLength(1);
    await game.frames(10);
    expect(columnsOf(await game.pixels(), HEART).length, 'a heart').toBeGreaterThan(0);
  });
}

test('tapping the empty screen does nothing', async ({ game }) => {
  await game.hatch('bun', 'plum', 'adult');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  const c = await slimeCentre(game);
  await tapAt(game, c.x < 32 ? 60 : 3, 10);
  expect((await game.save()).happy).toBe(50);
});

test('too many taps in a row annoy it', async ({ game }) => {
  await game.hatch('bun', 'plum', 'adult');
  await game.setStats({ hunger: 100, happy: 50, energy: 100 });
  for (let i = 0; i < 6; i++) { await petIt(game); await game.frames(5); }
  // +2 for five pets, then -3 (and a moment of normal drain)
  expect((await game.save()).happy).toBeCloseTo(57, 0);
  expect(await game.text('mood')).toBe('Hey! That tickles!');
});

test('it can not be petted while it is asleep', async ({ game }) => {
  await game.hatch('bun', 'plum', 'adult');
  await game.setStats({ hunger: 100, happy: 50, energy: 40 });
  const c = await slimeCentre(game);   // (it lies down where it stands)
  await game.press('admin-bed');
  await game.frames(150);
  const s0 = await game.save();
  expect(s0.asleep).not.toBeNull();
  await game.setStats({ happy: 50 });
  await tapAt(game, c.x, 49);
  await tapAt(game, c.x, c.y);
  expect((await game.save()).happy).toBe(50);
});
