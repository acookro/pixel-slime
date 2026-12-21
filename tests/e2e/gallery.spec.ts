import { test, expect } from './fixtures.ts';

// Visual snapshots: every section of the asset gallery, drawn by the real
// game code, is compared pixel for pixel with the saved picture in
// __snapshots__. After a deliberate art change, look at the new pictures
// and run `npm run test:e2e:update` to save them.
test('every asset looks the way it did', async ({ game, page }) => {
  await game.open('?variant=bun&color=plum&reset');
  await game.press('menu-btn');
  await game.press('open-gallery');

  // One sheet per section: its tiles in rows of 8, on the screen colour
  const sheets = await page.evaluate(() => {
    const COLS = 8, TILE = 64, GAP = 2;
    return [...document.querySelectorAll('#gallery-body h3')].map(h => {
      const tiles = [...h.nextElementSibling!.querySelectorAll('canvas')];
      const rows = Math.ceil(tiles.length / COLS);
      const sheet = document.createElement('canvas');
      sheet.width = COLS * (TILE + GAP) - GAP;
      sheet.height = rows * (TILE + GAP) - GAP;
      const ctx = sheet.getContext('2d')!;
      tiles.forEach((c, i) => {
        const x = (i % COLS) * (TILE + GAP), y = Math.floor(i / COLS) * (TILE + GAP);
        ctx.fillStyle = '#cadc9f';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.drawImage(c, x, y);
      });
      return { title: h.textContent!, png: sheet.toDataURL('image/png').split(',')[1], tiles: tiles.length };
    });
  });

  expect(sheets.map(s => s.title)).toEqual(
    ['Baby (every kind)', 'Mochi', 'Drop', 'Bun', 'Bumpy', 'Humps', 'Pooping', 'Play', 'Sleep', 'Sick', 'Status', 'Icons', 'Colors', 'Egg', 'Food', 'Eating', 'Messiness (Tidy meter)']);
  for (const s of sheets) {
    const name = s.title.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-+$/, '') + '.png';
    expect.soft(Buffer.from(s.png, 'base64'), `${s.title} (${s.tiles} tiles)`).toMatchSnapshot(name);
  }
});
