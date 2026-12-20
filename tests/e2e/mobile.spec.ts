import { test, expect } from './fixtures.ts';

// On a phone, tapping and holding the screen to play mustn't select or
// highlight anything, open a long-press menu, scroll or zoom the page.
test('tapping and holding the toy does not select, highlight, scroll or zoom', async ({ game, page }) => {
  await game.hatch();
  const style = (sel: string) => page.locator(sel).evaluate(el => {
    const s = getComputedStyle(el);
    return { select: s.userSelect || s.webkitUserSelect, touch: s.touchAction };
  });
  expect(await style('.device')).toEqual({ select: 'none', touch: 'manipulation' });
  expect(await style('#screen')).toEqual({ select: 'none', touch: 'none' });
  expect(await style('.bubble')).toMatchObject({ select: 'none' });
  // ...but its name can still be typed and selected
  expect((await style('#name-form input')).select).toBe('text');
  // A long press on the screen opens no menu
  const prevented = await page.locator('#screen').evaluate(el => {
    const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(prevented).toBe(true);
});
