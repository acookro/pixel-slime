# Ideas

A brainstorm for what comes after the first roadmap (port, deploy, sleep, play, sickness: all done by 2026-12-03).
Nothing here is decided unless it says so.

## The problem

Almost everything is upkeep: a number drops and you push it back up. Nothing you do changes what happens later.
The kind is random when the egg is made, care doesn't change what it becomes, and once it's an adult there's nothing left
to aim for. Virtual pets stay interesting because care has visible consequences, there are surprises, and there are things to collect.

## Decided

- **Petting.** Tap the slime to pet it: it squishes and giggles; too much and it gets annoyed. (Done, 2026-12-20.)
- **Slower, Tamagotchi-like timers.** (Done, 2026-12-20: a check-in every few hours; bedtime on the real clock with a Light switch, naps, and longer stages: teen at 1 day, adult at 3 days.)

## Liked, still to discuss

- **Care shapes what it grows into.** A hidden care record (times it got very hungry, was left in mess, got sick, passed out,
  plus what it mostly ate) picks the next form at each growth. For example, a well-kept Drop becomes a shiny "Dewdrop", a neglected one
  a droopy "Puddle", and a candy-fed one turns sparkly and pink. Every growth becomes a surprise you earned.
- **Slimedex.** A book of every kind × form × colour you've raised. Silhouettes for ones not found yet?
  Open question: how it works. It needs the slime to end or split at some point so there's a "next one" (see Legacy).
  The asset gallery already draws every form, so most of the drawing work exists.
- **Things visible inside the slime.** Food (or things it swallowed) floating inside its see-through body while it digests.
  - Tried (2026-12-20): food kept inside while it digests felt creepy and cluttered, so it only shows briefly as it's absorbed and dissolves in a couple of seconds (`absorb.ts`). Absorbing is now the default way it eats; chomping is behind an admin switch until the choice is final. Speckles as a sign of a food-colour streak were rejected (they look like pocks); the colour-change idea (N same-colour meals in a row) is on hold until there's a better way to show progress.
  Open question: does 64×64 leave enough room? (See Resolution.)

## Other ideas

- **Slime-only mechanics**
  - Colour comes from food: blueberries slowly tint it bluer.
  - Splitting instead of laying an egg: a happy adult divides, and you raise the offspring. It inherits a mix of the parent's colour and traits.
  - Absorbing objects it finds (a coin, a key, a leaf). They float inside it and sometimes give an effect.
- **Expeditions.** Send an adult out while you're away. It comes back hours later with finds: foods, decorations, seeds,
  or a letter about what it saw. This fits the offline time catch-up, and turns closing the tab into a plan instead of a risk.
- **Personality traits.** One or two random traits (picky, glutton, lazy, playful, shy) that change its stat rates, reactions and
  favourite mini-game. A favourite food you discover by trying different ones.
- **Making it feel alive**
  - Day and night that follow the real clock (it gets sleepy at night, the sky changes) and seasons (snow, a tiny hat in December).
  - Random visitors: a ladybug it chases, a bird, a gift on the doorstep.
  - Fake attention calls you can choose to ignore (the classic "discipline" mechanic).
  - Attention calls in general: the Tamagotchi beeps and lights an icon when it needs something (hungry, poop, asleep with the light on), and a call ignored for a while is a care mistake. Ours could use a browser notification. Would tie into care shaping its form.
- **A purpose for the mini-games.** Coins to spend on foods, toys, hats and room decorations. High scores. Each kind is best at one game.
- **A gentle ending and a legacy.** (The 1996 Tamagotchi died: a ghost and a gravestone in Japan, an angel in early US versions. Kids were upset, schools banned it. Later versions had it go back to its home planet instead.) After many days the adult "goes off on an adventure". It leaves a keepsake and an egg
  (or its split-off child). A hall of fame records it with its care score.
- **Sharing (no backend).** Put a slime's details into a URL so a friend can visit it, or two slimes can combine into an egg.

Suggested combined loop: care shapes the form → see what it becomes → it splits → raise the next → fill the Slimedex.

## Timing compared with the 1996 Tamagotchi

From memory of the original, not checked against a source. It varied by character and version.

| | Tamagotchi (roughly) | Pixel Slime (before) | Pixel Slime (since 2026-12-20) |
|---|---|---|---|
| Baby | ~1 hour | 1 hour | 1 hour |
| Child | until ~1 day old | until 12 h | until 1 day |
| Teen | until ~3 days old | until 36 h | until 3 days |
| Adult | lives days to a few weeks, depending on care | forever | forever |
| Hunger, adult | a heart every hour or more; hours to empty | 100 → 0 in about 67 min | about 5 h |
| Sleep | once a night, on the real clock | whenever energy runs out (about 2 h awake for an adult) | by itself at night on the real clock, plus naps when tired |
| Poop, adult | every few hours | about once an hour | about every 5 h |
| Neglect | a call ignored for ~15 min counts as a care mistake | no lasting effect yet | no lasting effect yet |

The old pace was much more demanding as an adult (closer to a Tamagotchi baby all the time), and it slept many times a day instead of once a night.
The care-mistake idea (ignored for N minutes) would fit "care shapes the form" directly.

## Resolution: is 64×64 too small?

For scale, the original Tamagotchi screen is 32×16, so we already have 8 times its pixels.
- Going bigger (96 or 128) means the screen has to stay a whole multiple (e.g. 384 px = 4×96, or 128 at 2× / 3×),
  every hand-drawn sprite (faces, food, icons, font) needs redrawing, and all gallery snapshots change.
  The procedural bodies would scale more easily.
- Cheaper options: let adults take up more of the screen, or add a close-up view for some moments.
- Suggestion: first try a few 3–5 px items inside an adult at 64×64 in the gallery, and only change the grid if that really doesn't work.
  The tight grid is part of the charm.
