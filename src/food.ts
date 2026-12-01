// Foods, leftovers and spoiling.
import { GROUND, SPOIL_MIN } from './config.ts';
import { C } from './palette.ts';
import { ctx, px, sprite, groundShadow, type Sprite } from './draw.ts';
import { state, minutesSince, type Leftover } from './state.ts';
import { drawStink } from './mess.ts';
import type { Action } from './pet.ts';

// Healthy food fills more and cheers a little; treats fill less and cheer
// more. Play (+20 happy) is still the best way to cheer it up.
// Frames show the food getting smaller with each bite.
export interface Food {
  hunger: number;
  happy: number;
  hearts: number;
  say: string;
  pal: Record<string, string>;
  frames: Sprite[];
}

export type FoodKey = 'berry' | 'cookie';
export const FOODS: Record<FoodKey, Food> = {
  berry: {
    hunger: 30, happy: 5, hearts: 1, say: 'Yum! That hit the spot.',
    pal: { r: '#8a4f7d', l: '#5c7046' },
    frames: [
      ['.ll..', '..#..', '.###.', '#orr#', '#rrr#', '.###.'],
      ['.##..', '#or#.', '#rrr#', '.###.'],
      ['#r#..', '.#...'],
      []
    ]
  },
  cookie: {
    hunger: 12, happy: 12, hearts: 2, say: 'Sweet! A treat!',
    pal: { c: '#c9a26b', k: '#5a3e2b' },
    frames: [
      ['.#####.', '#cckcc#', '#kcccc#', '#ccckc#', '.#####.'],
      ['.####..', '#cckc#.', '#kcc#..', '#ccck#.', '.####..'],
      ['.##....', '#cc#...', '#kc#...', '#cc#...', '.##....'],
      []
    ]
  }
};

// Spoiled food keeps its shape but turns a murky colour
const SPOILED_PAL: Record<FoodKey, Record<string, string>> = {
  berry:  { r: '#6b6a4a', l: '#4f4f36' },
  cookie: { c: '#8f8a5a', k: '#4a4a2a' }
};

export const isSpoiled = (item: Leftover) => minutesSince(item.at) >= SPOIL_MIN;

// Leftover food on the ground, fresh or spoiled
export function drawLeftovers(time: number) {
  for (const item of state.leftovers) {
    const f = FOODS[item.food];
    const frame = f.frames[0];
    const w = frame[0].length;
    const x = item.x - Math.floor(w / 2);
    const y = GROUND - frame.length;
    groundShadow(x, w);
    if (isSpoiled(item)) {
      const spoiled = SPOILED_PAL[item.food];
      sprite(frame, x, y, { ...f.pal, ...spoiled, o: spoiled[Object.keys(f.pal)[0]] });
      drawStink(item.x, y - 2, time);
      // A fly buzzing around it
      const ang = time / 140;
      px(Math.round(item.x + 5 * Math.cos(ang)), Math.round(y - 4 + 2 * Math.sin(ang * 1.7)), C.dark);
    } else {
      sprite(frame, x, y, f.pal);
    }
  }
}

// The food being fed right now: falling, then shrinking with each bite
export function drawFood(a: Action | null) {
  if (!a || a.kind !== 'feed') return;
  const f = FOODS[a.food];
  const frame = f.frames[Math.min(a.bites, f.frames.length - 1)];
  if (!frame.length) return;
  const w = Math.max(...frame.map(r => r.length));
  const y = GROUND - frame.length + Math.round(a.fy);
  if (a.fy > -3) {
    ctx.fillStyle = C.dark;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(a.fx - Math.floor(w / 2), GROUND, w, 1);
    ctx.globalAlpha = 1;
  }
  sprite(frame, a.fx - Math.floor(w / 2), y, f.pal);
}
