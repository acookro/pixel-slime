// Tunable numbers. Change the game's pacing here.

// Dev-only URL options (not shown in the game):
//   ?reset            start over with a fresh egg
//   ?variant=bun      force what hatches (mochi, drop, bun, bumpy, humps)
//   ?color=teal       force the colour (moss, mint, lime, teal, sage, plum, rose, lilac)
//   ?speed=60         make time pass faster (60 = one minute per second)
export const params = new URLSearchParams(location.search);
export const SPEED = Number(params.get('speed')) || 1;

// ---- Screen ----------------------------------------------------------------
export const GRID = 64;
export const GROUND = 52;          // row the pet and egg sit on
export const WALK_SPEED = 0.012;   // grid cells per millisecond

// ---- Egg -------------------------------------------------------------------
export const TAPS_TO_HATCH = 5;
export const NAME_MAX = 10;         // longest name you can give it
// Newborns come out hungry
export const HATCH_STATS = { hunger: 20, happy: 70, energy: 80 };

// ---- Stats and life stages ---------------------------------------------------
export type StatKey = 'hunger' | 'happy' | 'energy';
export type StageKey = 'baby' | 'child' | 'teen' | 'adult';
export interface Stage {
  key: StageKey;
  name: string;
  scale: number;                       // drawing size
  until: number;                       // age in minutes when the next stage starts
  decay: Record<StatKey, number>;      // how much each stat drops per minute
  foodFill: number;                    // multiplies how much hunger food fills
  sleepRegen: number;                  // energy regained per minute while asleep
  // Bedtime and waking hour on the real (local) clock, or null: it only
  // naps when it's tired (a baby)
  night: [bed: number, wake: number] | null;
}

// Paced like the classic handhelds: a baby needs a lot of attention for
// its first hour, then a check-in every few hours is enough (an adult
// empties its tummy in about 5 hours). Energy drains slowly through the day
// so it's ready for bed in the evening; playing tires it out faster.
// Younger slimes get hungry and bored faster, but food fills them up more,
// and they go to bed earlier.
export const STAGES: Stage[] = [
  { key: 'baby',  name: 'Baby',  scale: 0.5, until: 60,
    decay: { hunger: 3.0, happy: 1.5, energy: 1.6 }, foodFill: 1.5, sleepRegen: 4, night: null },
  { key: 'child', name: 'Child', scale: 0.8, until: 60 * 24,
    decay: { hunger: 0.55, happy: 0.4, energy: 0.1 }, foodFill: 1.2, sleepRegen: 1.5, night: [20, 8] },
  { key: 'teen',  name: 'Teen',  scale: 0.9, until: 60 * 72,
    decay: { hunger: 0.42, happy: 0.32, energy: 0.085 }, foodFill: 1.1, sleepRegen: 1.25, night: [21, 8] },
  { key: 'adult', name: 'Adult', scale: 1.0, until: Infinity,
    decay: { hunger: 0.33, happy: 0.25, energy: 0.07 }, foodFill: 1.0, sleepRegen: 1, night: [22, 8] }
];

// Play, "hop over": balls roll in one at a time and the player taps to make
// the slime hop over them.
export const HOP = {
  balls: 5,
  happyBase: 5,          // happiness for playing at all
  happyPerHop: 3,        // plus this per ball cleared (5/5 = +20)
  energy: -10,           // playing is tiring
  cheerAt: 3,            // clears needed for a happy hop at the end
  hopHeight: 14,         // pixels
  hopMs: 1100,           // how long a hop lasts
  // How much leeway the player gets to time each hop, in ms. Starts at
  // the first value and shrinks by the second for each ball. Ball speed is
  // worked out from this and the slime's width, so every slime is equally
  // hard. Babies get extra leeway.
  windowMs: [320, 45],
  babyExtraMs: 100,
  ballGapMs: 500         // pause between balls
};

// Play, "catch": stars and pebbles fall one at a time, and the player holds
// the left or right side of the screen to slide under the stars and out
// from under the pebbles.
export const CATCH = {
  items: 10,
  stars: 7,              // the rest are pebbles
  happyBase: 6,          // happiness for playing at all
  happyPerStar: 2,       // plus this per star caught (7/7 = +20)
  pebbleHappy: -3,       // each pebble that lands on it
  energy: -10,           // playing is tiring
  cheerAt: 5,            // stars needed for a happy hop at the end
  moveSpeed: 0.04,       // how fast it slides, pixels per ms
  // Leeway on top of the time it needs to cross its whole range, in ms.
  // Starts at the first value and shrinks by the second for each item. Fall
  // speed is worked out from this and the slime's range, so every slime is
  // equally hard. Babies get extra leeway.
  leewayMs: [900, 70],
  babyExtraMs: 250,
  gapMs: 400             // pause between items
};

// Sleep. It goes to bed by itself at its stage's bedtime (night in STAGES)
// and wakes up in the morning, and naps when it's tired. Energy refills
// while asleep at each stage's sleepRegen rate.
export const SLEEP = {
  napBelow: 20,          // naps when its energy drops to this
  sleepyBeforeMin: 30,   // looks sleepy this long before bedtime
  hungryBelow: 50,       // went to bed this hungry: wakes up unhappy
  hungryHappy: -15,      // happiness lost for going to bed hungry
  lightGraceMin: 15,     // the light left on longer than this in a night...
  lightHappy: -15,       // ...costs this much happiness when it wakes up
  drainFactor: 0.15,     // hunger, boredom and mess drain at this fraction while asleep
  passOutHappy: -30,     // happiness lost when it wakes up after passing out
  grumpyMs: 4000,        // how long the grumpy face lasts after waking
  zEveryMs: 1400         // how often a Z floats up
};
export const CLEAN_HAPPY = 5;      // bonus for cleaning up an actual mess

// Petting: tapping the slime. A small happiness boost, limited per hour so
// Play stays the main source of fun. Too many taps in a row annoy it.
export const PET = {
  happy: 2,              // happiness per pet...
  perHour: 5,            // ...for this many pets an hour (then it just enjoys it)
  annoyAfter: 5,         // more taps than this within annoyMs annoy it
  annoyMs: 5000,
  annoyHappy: -3,        // happiness lost when it's annoyed
  squishMs: 600,         // how long the squish-and-wobble lasts
  reach: 1               // pixels of leeway around the body for a tap
};

// ---- Food ------------------------------------------------------------------
export const FULL_AT = 90;           // won't eat when hunger is this full
export const AUTO_EAT_BELOW = 60;    // eats leftover food on its own when this hungry
export const SPOIL_MIN = 180;        // leftover food spoils after this many minutes

// ---- Mess ------------------------------------------------------------------
export const POOP_EVERY = 100;       // a poop for every this much hunger its food restores
export const POOP_MIN = [20, 40];    // it shows up this many minutes after the meal that filled it
export const MAX_MESS = 6;           // no more poops once there's this much on screen
// tidy = 100 - these per mess item. Poop costs depend on the poop's size
// (the life stage it was made at), so a small baby poop costs less.
export const TIDY_PER_POOP: Record<StageKey, number> = { baby: 20, child: 28, teen: 32, adult: 35 };
export const TIDY_PER_SPOILED = 25;
// Extra happiness lost per minute for each mess item on screen. Poop is
// yuckier than spoiled food, and bigger poops are worse.
export const POOP_UNHAPPY_PER_MIN: Record<StageKey, number> = { baby: 0.1, child: 0.15, teen: 0.17, adult: 0.2 };
export const SPOILED_UNHAPPY_PER_MIN = 0.12;
// The egg shell left behind after hatching: clutter, not as yucky as poop
export const TIDY_PER_SHELL = 15;
export const SHELL_UNHAPPY_PER_MIN = 0.06;

// ---- Sickness ----------------------------------------------------------------
// Germs build up (per minute) from the mess on screen and fade when it's
// clean; at 100 it gets sick. One adult poop: sick in about 6 hours.
// Eating the treatLimit-th candy within treatWindowMin gives it a tummy ache.
// Sick, it loses happiness faster and won't play; left untreated for
// severeAfterMin it gets very sick and needs severeDoses of medicine.
export const SICK = {
  germsPerPoop: { baby: 0.14, child: 0.19, teen: 0.23, adult: 0.28 } as Record<StageKey, number>,
  germsPerSpoiled: 0.2,
  germsPerShell: 0.08,
  germFade: 0.5,
  treatLimit: 4,
  treatWindowMin: 60,
  happyPerMin: 0.3,        // extra happiness lost per minute while sick
  severeHappyPerMin: 0.6,  // ...and while very sick
  severeAfterMin: 360,
  severeDoses: 2,
  walkSpeed: 0.5           // walks this much slower (and wanders less)
};
