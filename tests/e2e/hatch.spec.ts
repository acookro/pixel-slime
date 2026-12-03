import { test, expect, VARIANTS } from './fixtures.ts';

test('cracks with each tap and hatches on the fifth', async ({ game, page }) => {
  await game.open('?variant=drop&color=rose&reset');
  expect(await game.text('mood')).toBe('Tap the egg to hatch it');
  for (let left = 4; left >= 1; left--) {
    await page.click('#screen');
    await game.frames(5);
    expect(await game.text('mood')).toBe(`Something is moving... (${left})`);
  }
  await page.click('#screen');
  await game.frames(150);
  expect((await game.save()).phase).toBe('pet');
  expect(await game.text('info')).toBe('Rose Slime · Baby');
});

// The egg's outline per row (the same shape maths as egg.ts: 28 rows tall,
// 11 wide each side, top row 24), and its lowest rim row
const EGG_SPAN: Record<number, [number, number]> = {};
for (let r = 0; r < 28; r++) {
  const t = (r + 0.5) / 28;
  const d = t < 0.58 ? (0.58 - t) / 0.58 : (t - 0.58) / 0.42;
  const half = 11 * Math.sqrt(Math.max(0, 1 - d * d));
  if (half >= 0.3) EGG_SPAN[24 + r] = [32 - Math.round(half), 32 + Math.round(half)];
}
const RIM = 24 + 15;
const TEAL = [[0x6f, 0xa8, 0x9a], [0x2f, 0x5f, 0x55]];   // body and shade

for (const variant of VARIANTS) {
  test(`${variant}: the baby stays inside the shell while it pops out`, async ({ game, page }) => {
    await game.open(`?variant=${variant}&color=teal&reset`);
    for (let i = 0; i < 4; i++) { await page.click('#screen'); await game.frames(5); }
    await page.click('#screen');
    // Hatching: 350 ms of shaking, then the shell breaks and stays for 1300 ms
    let outside = 0, seen = 0;
    for (let t = 16; t < 350 + 1300; t += 16) {
      await game.frames(1);
      const s = t - 350;
      if (s < 0) continue;
      const sunk = Math.round(Math.max(0, s - 900) * 0.05);
      const px = await game.pixels();
      for (let y = RIM + sunk; y < 64; y++) for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        if (!TEAL.some(([r, g, b]) => px[i] === r && px[i + 1] === g && px[i + 2] === b)) continue;
        seen++;
        const span = EGG_SPAN[y - sunk];
        if (!span || x < span[0] || x > span[1]) outside++;
      }
    }
    expect(seen, 'baby pixels below the rim were checked').toBeGreaterThan(0);
    expect(outside, 'baby pixels outside the shell').toBe(0);
  });
}
