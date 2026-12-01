// Tunable numbers. Change the game's pacing here.

// Dev-only URL options (not shown in the game):
//   ?reset            start over with a fresh egg
//   ?variant=bun      force what hatches (mochi, drop, bun)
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
// Newborns come out hungry
export const HATCH_STATS = { hunger: 20, happy: 70, energy: 80 };

// ---- Stats and life stages ---------------------------------------------------
export type StatKey = 'hunger' | 'happy' | 'energy';
export type StageKey = 'baby' | 'child' | 'adult';
export interface Stage {
  key: StageKey;
  name: string;
  scale: number;                       // drawing size
  until: number;                       // age in minutes when the next stage starts
  decay: Record<StatKey, number>;      // how much each stat drops per minute
  foodFill: number;                    // multiplies how much hunger food fills
}

// Younger slimes get hungry, bored and tired faster, but food fills them up more
export const STAGES: Stage[] = [
  { key: 'baby',  name: 'Baby',  scale: 0.6, until: 60,
    decay: { hunger: 3.0, happy: 1.5, energy: 1.6 }, foodFill: 1.5 },
  { key: 'child', name: 'Child', scale: 0.8, until: 60 * 24,
    decay: { hunger: 2.0, happy: 1.2, energy: 1.1 }, foodFill: 1.2 },
  { key: 'adult', name: 'Adult', scale: 1.0, until: Infinity,
    decay: { hunger: 1.5, happy: 1.0, energy: 0.8 }, foodFill: 1.0 }
];

// Play: the "hop over" mini-game. Balls roll in one at a time and the
// player taps to make the slime hop over them.
export const PLAY = {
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

// Placeholder until Sleep gets a real mechanic
export const SLEEP = { energy: 40 };
export const CLEAN_HAPPY = 5;      // bonus for cleaning up an actual mess

// ---- Food ------------------------------------------------------------------
export const FULL_AT = 90;           // won't eat when hunger is this full
export const AUTO_EAT_BELOW = 60;    // eats leftover food on its own when this hungry
export const SPOIL_MIN = 45;         // leftover food spoils after this many minutes

// ---- Mess ------------------------------------------------------------------
export const POOP_MIN = [20, 40];    // a poop shows up this many minutes after a meal
export const MAX_MESS = 6;           // no more poops once there's this much on screen
// tidy = 100 - these per mess item. Poop costs depend on the poop's size
// (the life stage it was made at), so a small baby poop costs less.
export const TIDY_PER_POOP: Record<StageKey, number> = { baby: 20, child: 28, adult: 35 };
export const TIDY_PER_SPOILED = 25;
// Extra happiness lost per minute for each mess item on screen. Poop is
// yuckier than spoiled food, and bigger poops are worse.
export const POOP_UNHAPPY_PER_MIN: Record<StageKey, number> = { baby: 0.35, child: 0.5, adult: 0.6 };
export const SPOILED_UNHAPPY_PER_MIN = 0.4;
