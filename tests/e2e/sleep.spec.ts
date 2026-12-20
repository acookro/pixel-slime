import { test, expect, type Game } from './fixtures.ts';

// How dark the top-left corner of the screen is (0 = not dimmed)
const dimness = async (game: Game) => (await game.pixels())[(2 * 64 + 2) * 4 + 3];

// A child (hatched at 9 am, 11 am now) at its 8 pm bedtime, well fed
async function bedtime(game: Game) {
  await game.hatch('bun', 'plum', 'child');
  await game.jump(8 * 60 + 59);   // 7:59 pm
  await game.frames(70);
  await game.setStats({ hunger: 100, happy: 80, energy: 50 });
  await game.jump(1);
  await game.frames(150);         // a tick, then it lies down
}

test('goes to bed by itself at bedtime; only Clean and the light work', async ({ game }) => {
  await bedtime(game);
  const s = await game.save();
  expect(s.asleep).toMatchObject({ passedOut: false, hungry: false });
  expect(s.dark).toBe(false);
  expect(s.asleep!.wakeAt).not.toBeNull();
  expect(await game.disabled('feed')).toBe(true);
  expect(await game.disabled('play')).toBe(true);
  expect(await game.disabled('clean')).toBe(false);
  expect(await game.disabled('light')).toBe(false);
  expect(await game.text('info')).toBe('Plum Bun · Child · Asleep');
  expect(await game.text('mood')).toBe('Time for bed. Good night!');
  await game.frames(150);
  expect(await game.text('mood')).toBe('Zzz... (the light is on)');
  // with the light on, the screen is only a little dim
  expect(await dimness(game)).toBeGreaterThan(20);
  expect(await dimness(game)).toBeLessThan(50);
});

test('turning the light off darkens the screen', async ({ game }) => {
  await bedtime(game);
  await game.press('light');
  await game.frames(100);
  expect((await game.save()).dark).toBe(true);
  expect(await game.text('mood')).toBe('Zzz...');
  expect(await dimness(game)).toBeGreaterThan(80);
});

test('wakes up by itself in the morning, and the buttons come back', async ({ game }) => {
  await bedtime(game);
  await game.press('light');
  await game.jump(12 * 60);   // 8 am
  await game.frames(70);
  expect((await game.save()).asleep).toBeNull();
  await game.frames(5);
  expect(await game.text('mood')).toBe('Good morning! I slept so well.');
  await game.frames(100);
  expect(await game.disabled('feed')).toBe(false);
  expect(await dimness(game)).toBe(0);
});

test('the light can be switched off any time; it stays up until its bedtime', async ({ game }) => {
  await game.hatch('bun', 'plum', 'child');   // 11 am, bedtime 8 pm
  await game.press('light');
  await game.frames(100);
  expect((await game.save()).dark).toBe(true);
  expect(await dimness(game)).toBeGreaterThan(80);
  // still awake, and still plays and eats in the dark
  expect((await game.save()).asleep).toBeNull();
  expect(await game.disabled('feed')).toBe(false);
  await game.press('light');
  await game.frames(200);   // (it fades back)
  expect(await dimness(game)).toBe(0);
});

test('looks sleepy just before bedtime', async ({ game }) => {
  await game.hatch('bun', 'plum', 'child');
  await game.jump(8 * 60 + 40);   // 7:40 pm
  await game.frames(70);
  await game.setStats({ hunger: 100, happy: 100, energy: 60 });
  await game.frames(70);
  expect(await game.text('mood')).toBe('Yawn... almost bedtime.');
});

test('cleaning around it does not wake it', async ({ game }) => {
  await game.hatch();
  await game.press('admin-spoil');
  await game.setStats({ hunger: 80, energy: 40 });
  await game.press('admin-bed');
  await game.frames(80);
  await game.press('clean');
  await game.frames(300);
  const s = await game.save();
  expect(s.asleep).not.toBeNull();
  expect(s.leftovers).toHaveLength(0);
  expect(await game.disabled('clean')).toBe(false);
});

test('tired out by a game: finishes it, then takes a nap', async ({ game }) => {
  await game.hatch();
  await game.setStats({ hunger: 80, energy: 25 });
  await game.startGame('hop');
  for (let i = 0; i < 1400 && await game.disabled('play'); i += 20) {
    await game.frames(20);
    if (await game.disabled('play')) expect((await game.save()).asleep, 'not during the game').toBeNull();
  }
  await game.frames(200);
  expect((await game.save()).asleep).toMatchObject({ passedOut: false, wakeAt: null });
  expect(await game.text('mood')).toBe('Time for a nap...');
  await game.frames(150);
  expect(await game.text('mood')).toBe('Zzz... (napping)');
});

test('reopening the page while it sleeps: already lying in the dark', async ({ game }) => {
  await game.hatch('bun', 'plum', 'child');
  await game.press('admin-bed');
  await game.frames(100);
  await game.press('light');
  await game.frames(10);
  await game.open('?variant=bun&color=plum');
  expect(await dimness(game)).toBeGreaterThan(80);
  expect((await game.save()).dark).toBe(true);
});
