// The slimes. Every baby is the same small round blob (BABY), so what it
// will grow into stays a surprise; from the child stage on, each kind has its
// own body shape and two faces: a child face (also the teen's) and a more
// expressive adult face (eyebrows, extra sparkle, blinking).
import type { StageKey } from './config.ts';
import { sprite, type Sprite } from './draw.ts';

export type Mood = 'happy' | 'sad' | 'sleepy';
export type Mouth = 'open' | 'shut';

// noBlink: eyes that are already closed (like ^ ^), so it doesn't blink them
interface EyeSpec { s: Sprite; gap: number; dy?: number; noBlink?: boolean }
// Eyebrows: the sprite is for the left eye; the right one is mirrored
interface BrowSpec { s: Sprite; gap: number; dy: number }
export interface FaceSpec {
  eyes: Record<Mood, EyeSpec>;
  blush: { s: Sprite; gap: number; dy: number };
  mouth: Record<Mood, Sprite>;
  eat: Record<Mouth, Sprite>;    // mouth while eating
  mouthDy: number;
  eyeAt?: number;                // overrides the variant's eyeAt (a small baby face can sit higher)
  brows?: Partial<Record<Mood, BrowSpec>>;
  blink?: EyeSpec;               // closed eyes, for blinking
}

// A round bump on top of a body. x: its centre, from the body's centre, as
// a fraction of the half-width; y: its centre's height above the ground, as
// a fraction of the height; r: its radius, as a fraction of the half-width.
export interface Bump { x: number; y: number; r: number }

export interface Variant {
  name: string;
  h: number;             // adult height (to the top of any bumps)
  half: number;          // adult half-width
  eyeAt: number;         // eye row, as a fraction of the body's height
  shineAt: number;       // shine row, as a fraction of the body's height
  frac: (t: number) => number;   // body width at t (0 = top, 1 = bottom)
  face: FaceSpec;        // the child's and teen's face (and the adult's, if it has no `adult`)
  adult?: FaceSpec;      // the adult's own, more expressive face
  // Bumps on top, for each grown-up stage (the body under them is only
  // baseH of the full height)
  bumps?: Partial<Record<StageKey, Bump[]>>;
  baseH?: number;
  // Extra decoration drawn behind the body
  extra?: (cx: number, top: number, lean: number, stage: StageKey) => void;
}

// Baby mouths are shared by all three slimes
const BABY_MOUTH: Record<Mood, Sprite> = { happy: ['#.#', '.#.'], sad: ['.#.', '#.#'], sleepy: ['#'] };
// Eating mouths: wide open before a bite, a flat line when it chomps shut
const BABY_EAT: Record<Mouth, Sprite> = { open: ['###', '###'], shut: ['###'] };

export type VariantKey = 'mochi' | 'drop' | 'bun' | 'bumpy';
export const VARIANTS: Record<VariantKey, Variant> = {

  // Mochi: short, wide and soft, with wide-set round eyes and a cat mouth
  mochi: {
    name: 'Mochi',
    h: 18, half: 15, eyeAt: 0.36, shineAt: 0.2,
    frac: t => Math.pow(Math.sqrt(Math.max(0, 1 - (1 - t) ** 2)), 0.6)
               * (t > 0.85 ? 1 - 0.12 * ((t - 0.85) / 0.15) ** 2 : 1),
    face: {
      eyes: {
        happy:  { s: ['.##.', '#o##', '####', '####', '.##.'], gap: 5 },
        sad:    { s: ['.##.', '#o##', '####', '####', '.##.'], gap: 5 },
        sleepy: { s: ['####'], gap: 5, dy: 3 }
      },
      blush: { s: ['m.m', '.m.'], gap: 10, dy: 5 },
      mouth: { happy: ['#.#.#', '.#.#.'], sad: ['.###.', '#...#'], sleepy: ['..#..', '.#.#.', '..#..'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['.###.'] },
      mouthDy: 4
    },
    adult: {
      eyes: {
        happy:  { s: ['.##.', '#oo#', '#o##', '###o', '.##.'], gap: 5 },   // two sparkles
        sad:    { s: ['.##.', '####', '#o##', '#oo#', '.##.'], gap: 5 },   // teary: shine low
        sleepy: { s: ['####', '.##.'], gap: 5, dy: 2 }                     // heavy lids
      },
      blink: { s: ['####'], gap: 5, dy: 2 },
      brows: { sad: { s: ['..##', '##..'], gap: 5, dy: -3 } },
      blush: { s: ['m.m', '.m.'], gap: 10, dy: 5 },
      // happy: Mochi's cat mouth, opened up
      mouth: { happy: ['#.#.#', '#m#m#', '.#.#.'], sad: ['.###.', '#...#'], sleepy: ['..#..', '.#.#.', '..#..'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['.###.'] },
      mouthDy: 4
    }
  },

  // Drop: a tall teardrop with a pointed tip, tall oval eyes and a small mouth
  drop: {
    name: 'Drop',
    h: 26, half: 11, eyeAt: 0.55, shineAt: 0.4,
    frac: t => {
      const upper = Math.pow(Math.min(1, t / 0.6), 0.85);
      const b = Math.max(0, (t - 0.6) / 0.45);
      return upper * Math.sqrt(Math.max(0, 1 - b * b));
    },
    face: {
      eyes: {
        happy:  { s: ['o#', '##', '##', '##'], gap: 4 },
        sad:    { s: ['o#', '##', '##', '##'], gap: 4 },
        sleepy: { s: ['##'], gap: 4, dy: 3 }
      },
      blush: { s: ['mm'], gap: 7, dy: 4 },
      mouth: { happy: ['#.#', '.#.'], sad: ['.#.', '#.#'], sleepy: ['.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['###'] },
      mouthDy: 5
    },
    adult: {
      eyes: {
        happy:  { s: ['o#', '##', '##', '#o'], gap: 4 },   // two sparkles
        sad:    { s: ['##', '##', 'o#', '##'], gap: 4 },   // teary: shine low
        sleepy: { s: ['###', '.#.'], gap: 4, dy: 2 }        // heavy lid over a small pupil
      },
      blink: { s: ['##'], gap: 4, dy: 2 },
      brows: { sad: { s: ['..#', '##.'], gap: 4, dy: -3 } },
      blush: { s: ['mm'], gap: 7, dy: 4 },
      mouth: { happy: ['#...#', '.###.'], sad: ['.###.', '#...#'], sleepy: ['.#.', '#.#', '.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['###'] },
      mouthDy: 5
    }
  },

  // Bun: a round ball with a sprout on top, ^ ^ eyes when happy
  bun: {
    name: 'Bun',
    h: 22, half: 12, eyeAt: 0.45, shineAt: 0.2,
    frac: t => {
      const d = t < 0.5 ? (0.5 - t) / 0.5 : (t - 0.5) / 0.58;
      return Math.sqrt(Math.max(0, 1 - d * d));
    },
    face: {
      eyes: {
        happy:  { s: ['..#..', '.#.#.', '#...#'], gap: 4 },
        sad:    { s: ['.##.', '#o##', '####', '.##.'], gap: 5 },
        sleepy: { s: ['#...#', '.###.'], gap: 4, dy: 1 }
      },
      blush: { s: ['m.m', '.m.'], gap: 8, dy: 4 },
      mouth: { happy: ['###', '.#.'], sad: ['.#.', '#.#'], sleepy: ['.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['###'] },
      mouthDy: 4
    },
    adult: {
      eyes: {
        happy:  { s: ['..#..', '.#.#.', '#...#'], gap: 4, noBlink: true },   // ^ ^
        sad:    { s: ['.##.', '####', '#oo#', '.##.'], gap: 5 },              // teary: shine low
        sleepy: { s: ['#####', '.###.'], gap: 4, dy: 1 }                      // heavy lids
      },
      blink: { s: ['####'], gap: 5, dy: 2 },
      brows: { sad: { s: ['..##', '##..'], gap: 5, dy: -3 } },
      blush: { s: ['m.m', '.m.'], gap: 8, dy: 4 },
      mouth: { happy: ['#...#', '#mmm#', '.###.'], sad: ['.###.', '#...#'], sleepy: ['.#.', '#.#', '.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['###'] },
      mouthDy: 4
    },
    // The sprout sits on top of the head and sways with the lean. It grows
    // with the slime: two tiny leaves on a child, a pair on a stem on a teen,
    // then two pairs.
    extra(cx, top, lean, stage) {
      const x = cx + Math.round(lean);
      if (stage === 'child') sprite(['m.m', '.#.'], x - 1, top - 2);
      else if (stage === 'teen') sprite(['##.##', 'mm#mm', '..#..', '..#..'], x - 2, top - 4);
      else sprite(['##.##', 'mm#mm', '..#..', '##.##', 'mm#mm', '..#..', '..#..'], x - 2, top - 7);
    }
  },

  // Bumpy: a soft, low cloud that gets bumpier as it grows (3 bumps, then
  // 4, then 5), with small oval eyes and a wide smile
  bumpy: {
    name: 'Bumpy',
    h: 22, half: 14, eyeAt: 0.52, shineAt: 0.3, baseH: 0.55,
    // The body under the bumps: a low dome with soft, upright sides
    frac: t => {
      const d = ((1 - t) * 14.5 - 7) / 7.5;
      return Math.pow(Math.max(0, 1 - d * d), 0.3);
    },
    bumps: {
      child: [{ x: -0.52, y: 0.56, r: 0.38 }, { x: 0.05, y: 0.7, r: 0.4 }, { x: 0.58, y: 0.54, r: 0.33 }],
      teen:  [{ x: -0.58, y: 0.54, r: 0.3 }, { x: -0.2, y: 0.68, r: 0.34 }, { x: 0.25, y: 0.7, r: 0.34 },
              { x: 0.62, y: 0.54, r: 0.27 }],
      adult: [{ x: -0.66, y: 0.52, r: 0.25 }, { x: -0.36, y: 0.65, r: 0.3 }, { x: 0.03, y: 0.74, r: 0.33 },
              { x: 0.42, y: 0.66, r: 0.29 }, { x: 0.7, y: 0.52, r: 0.22 }]
    },
    face: {
      eyes: {
        happy:  { s: ['.##.', '#o##', '####', '.##.'], gap: 5 },
        sad:    { s: ['.##.', '####', '#o##', '.##.'], gap: 5 },
        sleepy: { s: ['####'], gap: 5, dy: 2 }
      },
      blush: { s: ['mm'], gap: 9, dy: 4 },
      mouth: { happy: ['#...#', '.###.'], sad: ['.###.', '#...#'], sleepy: ['.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['.###.'] },
      mouthDy: 5
    },
    adult: {
      eyes: {
        happy:  { s: ['.##.', '#o##', '##o#', '.##.'], gap: 5 },   // two sparkles
        sad:    { s: ['.##.', '####', '#oo#', '.##.'], gap: 5 },   // teary: shine low
        sleepy: { s: ['####', '.##.'], gap: 5, dy: 2 }             // heavy lids
      },
      blink: { s: ['####'], gap: 5, dy: 2 },
      brows: { sad: { s: ['..##', '##..'], gap: 5, dy: -3 } },
      blush: { s: ['mm'], gap: 9, dy: 4 },
      mouth: { happy: ['#####', '#mmm#', '.###.'], sad: ['.###.', '#...#'], sleepy: ['.#.', '#.#', '.#.'] },
      eat: { open: ['#####', '##m##', '.###.'], shut: ['.###.'] },
      mouthDy: 5
    }
  }
};

// Every baby: a small round blob with a simple face, the same for all kinds
const BABY_FACE: FaceSpec = {
  eyes: {
    happy:  { s: ['o#', '##'], gap: 3 },
    sad:    { s: ['o#', '##'], gap: 3 },
    sleepy: { s: ['##'], gap: 3, dy: 1 }
  },
  blush: { s: ['m'], gap: 5, dy: 2 },
  mouth: BABY_MOUTH,
  eat: BABY_EAT,
  mouthDy: 2
};
export const BABY: Variant = {
  name: 'Slime',
  h: 20, half: 11.5, eyeAt: 0.33, shineAt: 0.25,
  // Round on top, a little flatter where it sits
  frac: t => {
    const d = t < 0.55 ? (0.55 - t) / 0.6 : (t - 0.55) / 0.62;
    return Math.sqrt(Math.max(0, 1 - d * d));
  },
  face: BABY_FACE
};

// The body to draw for a kind at a life stage
export const shapeOf = (variant: VariantKey, stage: StageKey): Variant =>
  stage === 'baby' ? BABY : VARIANTS[variant];

// What to call it: just a slime until its kind shows, at the child stage
export const kindName = (variant: VariantKey, stage: StageKey) => shapeOf(variant, stage).name;
