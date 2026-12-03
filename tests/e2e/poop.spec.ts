import { test, expect, STAGES, columnsOf, type Game } from './fixtures.ts';

const POOP_WIDTH = { baby: 5, child: 7, adult: 9 };
const queuePoop = (game: Game) => game.press('admin-poop');

// Steps until a new poop lands (or gives up); returns the save at that frame
async function untilPooped(game: Game, count: number, maxFrames = 700) {
  for (let i = 0; i < maxFrames; i++) {
    await game.frames(1);
    const s = await game.save();
    if (s.poops.length >= count) return s;
  }
  throw new Error('no poop');
}

test('waits until it has finished eating', async ({ game }) => {
  await game.hatch('mochi', 'teal');
  await game.press('feed');
  await game.page.click('[data-food="berry"]');
  await game.frames(30);
  await queuePoop(game);
  const s = await untilPooped(game, 1);
  expect(s.hunger, 'it ate the berry before pooping').toBeGreaterThan(40);
});

for (const stage of STAGES) {
  test(`${stage}: the poop lands right beside it, sized to match`, async ({ game }) => {
    await game.hatch('mochi', 'teal', stage);
    await game.setStats({ hunger: 100, happy: 100, energy: 100 });
    await game.frames(300);
    await queuePoop(game);
    const s = await untilPooped(game, 1);
    const poop = s.poops[0];
    expect(poop.size).toBe(stage);
    // The slime's centre on that frame, from its body colour near the ground
    const xs = columnsOf(await game.pixels(), '#6fa89a', 40, 51);
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
    const scale = { baby: 0.5, child: 0.8, adult: 1 }[stage];
    const expected = Math.round(15 * scale * 1.12) + Math.floor(POOP_WIDTH[stage] / 2) + 2;
    expect(Math.abs(Math.abs(poop.x - centre) - expected)).toBeLessThanOrEqual(1);
  });
}

test('poops in a row spread out, never overlap, and stop at 6', async ({ game }) => {
  await game.hatch('bun', 'lime');
  await game.cleanUp();                       // the egg shell counts towards the 6
  await game.setStats({ hunger: 100, happy: 100, energy: 100 });
  for (let i = 0; i < 7; i++) await queuePoop(game);
  await game.frames(2500);
  const poops = (await game.save()).poops.sort((a, b) => a.x - b.x);
  expect(poops).toHaveLength(6);
  poops.forEach((p, i) => {
    const half = Math.floor(POOP_WIDTH[p.size] / 2);
    expect(p.x - half).toBeGreaterThanOrEqual(0);
    expect(p.x + half).toBeLessThanOrEqual(63);
    if (i) expect(p.x - poops[i - 1].x).toBeGreaterThanOrEqual((POOP_WIDTH[p.size] + POOP_WIDTH[poops[i - 1].size]) / 2);
  });
  expect(await game.disabled('feed')).toBe(false);
});
