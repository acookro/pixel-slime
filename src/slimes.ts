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

export interface Variant {
  name: string;
  h: number;             // adult height
  half: number;          // adult half-width
  eyeAt: number;         // eye row, as a fraction of the body's height
  shineAt: number;       // shine row, as a fraction of the body's height
  frac: (t: number) => number;   // body width at t (0 = top, 1 = bottom)
  face: FaceSpec;        // the child's and teen's face (and the adult's, if it has no `adult`)
  adult?: FaceSpec;      // the adult's own, more expressive face
  // Extra decoration drawn behind the body
  extra?: (cx: number, top: number, lean: number, stage: StageKey) => void;
}

// Baby mouths are shared by all three slimes
const BABY_MOUTH: Record<Mood, Sprite> = { happy: ['#.#', '.#.'], sad: ['.#.', '#.#'], sleepy: ['#'] };
// Eating mouths: wide open before a bite, a flat line when it chomps shut
const BABY_EAT: Record<Mouth, Sprite> = { open: ['###', '###'], shut: ['###'] };

export type VariantKey = 'mochi' | 'drop' | 'bun';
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
