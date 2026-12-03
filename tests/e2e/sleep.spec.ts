import { test, expect, type Game } from './fixtures.ts';

// How dark the top-left corner of the screen is (0 = not dimmed)
const dimness = async (game: Game) => (await game.pixels())[(2 * 64 + 2) * 4 + 3];

test.describe('going to bed', () => {
  test('refuses when too hungry (checked first) or not sleepy', async ({ game }) => {
    await game.hatch();
    await game.setStats({ hunger: 10, energy: 100 });
    await game.press('sleep');
    await game.frames(5);
    expect(await game.text('mood')).toBe("I'm too hungry to sleep!");
    await game.frames(80);
    await game.setStats({ hunger: 80 });
    await game.press('sleep');
    await game.frames(5);
    expect(await game.text('mood')).toBe("I'm not sleepy!");
    expect((await game.save()).asleep).toBeNull();
  });

  test('lies down in the dark; only Clean and Wake up work', async ({ game }) => {
    await game.hatch();
    await game.frames(200);   // past the hatching message
    await game.setStats({ hunger: 80, energy: 50 });
    await game.press('sleep');
    await game.frames(80);
    expect((await game.save()).asleep).toMatchObject({ passedOut: false, hungry: false });
    expect(await game.text('sleep')).toBe('Wake up');
    expect(await game.disabled('feed')).toBe(true);
    expect(await game.disabled('play')).toBe(true);
    expect(await game.disabled('clean')).toBe(false);
    expect(await game.disabled('sleep')).toBe(false);
    expect(await game.text('info')).toBe('Plum Slime · Baby · Asleep');
    expect(await game.text('mood')).toBe('Zzz...');
    expect(await dimness(game)).toBeGreaterThan(50);
  });

  test('going to bed hungry shows a hint', async ({ game }) => {
    await game.hatch();
    await game.frames(200);
    await game.setStats({ hunger: 40, energy: 50 });
    await game.press('sleep');
    await game.frames(80);
    expect(await game.text('mood')).toBe('Zzz... (tummy rumbling)');
  });
});

test('wakes up with a stretch, and the buttons come back', async ({ game }) => {
  await game.hatch();
  await game.setStats({ hunger: 80, energy: 70 });
  await game.press('sleep');
  await game.frames(80);
  await game.press('sleep');
  await game.frames(5);
  expect(await game.text('mood')).toBe('Good morning!');
  await game.frames(70);
  expect(await game.text('sleep')).toBe('Sleep');
  expect(await game.disabled('feed')).toBe(false);
  await game.frames(60);
  expect(await dimness(game)).toBe(0);
});

test('cleaning around it does not wake it', async ({ game }) => {
  await game.hatch();
  await game.press('admin-spoil');
  await game.setStats({ hunger: 80, energy: 40 });
  await game.press('sleep');
  await game.frames(80);
  await game.press('clean');
  await game.frames(300);
  const s = await game.save();
  expect(s.asleep).not.toBeNull();
  expect(s.leftovers).toHaveLength(0);
  expect(await game.disabled('clean')).toBe(false);
});

test('runs out of energy mid-game: finishes the game, then passes out', async ({ game }) => {
  await game.hatch();
  await game.setStats({ hunger: 80, energy: 5 });
  await game.startGame('hop');
  for (let i = 0; i < 1400 && await game.disabled('play'); i += 20) {
    await game.frames(20);
    if (await game.disabled('play')) expect((await game.save()).asleep, 'not during the game').toBeNull();
  }
  await game.frames(200);
  expect((await game.save()).asleep?.passedOut).toBe(true);
  expect(await game.text('sleep')).toBe('Wake up');
});

test('reopening the page while it sleeps: already lying in the dark', async ({ game }) => {
  await game.hatch();
  await game.setStats({ hunger: 80, energy: 30 });
  await game.press('sleep');
  await game.frames(100);
  await game.open('?variant=bun&color=plum');
  expect(await dimness(game)).toBeGreaterThan(50);
  expect(await game.text('sleep')).toBe('Wake up');
});
