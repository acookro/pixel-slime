// Foods, leftovers and spoiling.
import { GROUND, SPOIL_MIN } from './config.ts';
import { C } from './palette.ts';
import { ctx, px, sprite, groundShadow, type Sprite } from './draw.ts';
import { state, minutesSince, type Leftover } from './state.ts';
import { drawStink } from './mess.ts';
import type { Action } from './pet.ts';

// Healthy food fills more and cheers a little; treats fill less and cheer
// more (and too many give it a tummy ache, see sick.ts). Play (+20 happy)
// is still the best way to cheer it up. Medicine cures it, but tastes bad.
// Frames show the food getting smaller with each bite.
export interface Food {
  hunger: number;
  happy: number;
  hearts: number;
  say: string;
  pal: Record<string, string>;
  frames: Sprite[];
  wrapped?: Sprite;      // how it falls (the wrapper pops off when it lands)
}

export type FoodKey = 'berry' | 'candy' | 'medicine';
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
  // A wrapped candy, in a random flavour (see FLAVOURS)
  candy: {
    hunger: 5, happy: 15, hearts: 2, say: 'Sweet! A candy!',
    pal: { c: '#c47a6a', s: '#a8506c', w: '#e6efc4' },
    frames: [
      ['.###.', '#occ#', '#ccs#', '#css#', '.###.'],
      ['.##..', '#oc#.', '#cs#.', '#ss#.', '.##..'],
      ['.#...', '#c#..', '.#...'],
      []
    ],
    // tilted, with a wrapper end fanning out at each corner
    wrapped: ['.##......', '#w#......', '##w###...', '..#occ#..', '..#ccc#..', '..#ccs#..', '...###w##', '......#w#', '......##.']
  },
  // A capsule: cures it (one dose, or two when it's very sick), -5 happy
  medicine: {
    hunger: 0, happy: -5, hearts: 0, say: 'Yuck!',
    pal: { r: '#6f8fb0', w: '#e6efc4' },
    frames: [
      ['.#####.', '#ow#rr#', '#ww#rr#', '.#####.'],
      ['.###...', '#ow#...', '#ww#...', '.###...'],
      ['.#.....', '#w#....', '.#.....'],
      []
    ]
  }
};

// Candy flavours: each candy is a random one (only the colour changes)
export type Flavour = 'cherry' | 'lemon' | 'mint';
export const FLAVOURS: Record<Flavour, Record<string, string>> = {
  cherry: { c: '#c47a6a', s: '#a8506c' },
  lemon:  { c: '#d9b45a', s: '#b08a3a' },
  mint:   { c: '#8fbf9a', s: '#5f8f6a' }
};
export const randomFlavour = (): Flavour => (['cherry', 'lemon', 'mint'] as const)[Math.floor(Math.random() * 3)];
// A food's colours (a candy's depend on its flavour)
export const foodPal = (food: FoodKey, flavour?: Flavour) =>
  flavour ? { ...FOODS[food].pal, ...FLAVOURS[flavour] } : FOODS[food].pal;

// The two wrapper ends of a candy, flying off when it lands
const WRAPPER_ENDS: [Sprite, number, number][] = [
  [['.##', '#w#', '##w'], -1, -1],
  [['w##', '#w#', '##.'], 1, -1]
];
const UNWRAP_MS = 450;

// Spoiled food keeps its shape but turns a murky colour
const SPOILED_PAL: Record<FoodKey, Record<string, string>> = {
  berry:    { r: '#6b6a4a', l: '#4f4f36' },
  candy:    { c: '#8f8a5a', s: '#6b6a4a' },
  medicine: { r: '#6b6a4a', w: '#8f8a5a' }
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
      sprite(frame, x, y, { ...f.pal, ...spoiled, o: spoiled[Object.keys(spoiled)[0]] });
      drawStink(item.x, y - 2, time);
      // A fly buzzing around it
      const ang = time / 140;
      px(Math.round(item.x + 5 * Math.cos(ang)), Math.round(y - 4 + 2 * Math.sin(ang * 1.7)), C.dark);
    } else {
      sprite(frame, x, y, foodPal(item.food, item.flavour));
    }
  }
}

// The food being fed right now: falling (a candy still wrapped), then
// shrinking with each bite. A candy's wrapper pops off when it lands.
export function drawFood(a: Action | null, time: number) {
  if (!a || a.kind !== 'feed') return;
  const f = FOODS[a.food];
  const pal = foodPal(a.food, a.flavour);
  if (f.wrapped && a.unwrapAt === null) {
    const w = f.wrapped[0].length;
    sprite(f.wrapped, a.fx - Math.floor(w / 2), GROUND - f.wrapped.length + Math.round(a.fy), pal);
    return;
  }
  if (f.wrapped && a.unwrapAt !== null && time - a.unwrapAt < UNWRAP_MS) {
    // the two ends fly up and out, and fade
    const p = (time - a.unwrapAt) / UNWRAP_MS;
    ctx.globalAlpha = 1 - p;
    for (const [s, dx, dy] of WRAPPER_ENDS) {
      sprite(s, a.fx - 1 + Math.round(dx * (3 + 8 * p)), GROUND - 8 + Math.round(dy * 10 * p * (1.4 - p)), pal);
    }
    ctx.globalAlpha = 1;
  }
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
  sprite(frame, a.fx - Math.floor(w / 2), y, pal);
}
