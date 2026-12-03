// A tiny pixel font for words on the screen: capitals, 5 pixels tall,
// mostly 3 wide, with 1 pixel between letters. Only the letters in use so far.
import { sprite, type Sprite } from './draw.ts';

export const FONT: Record<string, Sprite> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  R: ['##.', '#.#', '##.', '#.#', '#.#'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.']
};

// Draws a word with its top-left corner at (x, y); returns its width
export function drawText(text: string, x: number, y: number) {
  const x0 = x;
  for (const ch of text) {
    const glyph = FONT[ch];
    if (!glyph) throw new Error('No glyph for ' + ch);
    sprite(glyph, x, y);
    x += glyph[0].length + 1;
  }
  return x - x0 - 1;
}
