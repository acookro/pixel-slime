# Pixel Slime

A small virtual-pet game in the spirit of the classic handhelds: an egg hatches into one of five slimes that the player feeds, plays with, puts to sleep and cleans up after. It's a portfolio project, so code quality, clear commits and a good README matter as much as features.

## Stack

- Vite + TypeScript, no framework. The game is a canvas with a `requestAnimationFrame` loop.
- Do not add React unless asked. It may come later for the DOM UI only (menu, admin panel, gallery), never for the game loop.
- Deployed to GitHub Pages (https://acookro.github.io/pixel-slime/) by GitHub Actions (`.github/workflows/deploy.yml`) on every push to master: typecheck, unit tests, build, publish. `vite.config.ts` sets a relative `base: './'` so the build works from that sub-folder and from the root (`vite preview`, used by the browser tests). The browser tests run locally only (their snapshots are made on Windows).
- Run with `npm run dev`. ES modules don't load over `file://`, so the game can't be opened by double-clicking.

## Source of truth

`prototype/index.html` is the original single-file prototype. Use it as the reference for how everything should look and behave. The first job is porting it into modules with **no behavior or visual changes**; check the result side by side in the asset gallery.

Suggested layout:

```
src/
  main.ts        boot, game loop, input wiring
  state.ts       save/load (localStorage), time passing, stats, life stages
  config.ts      tunable numbers (decay rates, timings, thresholds)
  palette.ts     colors, slime colors, backgrounds
  draw.ts        px, sprite, fillShape, bodyRows, shadows, faces
  slimes.ts      the shared baby blob and the kinds: shapes, faces
  egg.ts         egg, cracks, hatching animation
  pet.ts         movement, actions (feed, refuse, clean, ...)
  food.ts        foods, leftovers, spoiling
  absorb.ts      eating: absorbing food whole (the lump, the pull, the food dissolving inside)
  mess.ts        poop, tidiness, stink, sweep
  particles.ts   crumbs, hearts, sparkles
  play.ts        Play: starting a mini-game, score markers, input, rewards
  hop.ts         the "hop over" mini-game
  catch.ts       the "catch" mini-game
  sleep.ts       the Light button, doze / pass-out / wake animations, Z's, screen dimming
  grow.ts        growing up: the size flicker and the celebration
  petting.ts     tapping the slime to pet it
  status.ts      the Status page (hearts per need, on the screen)
  sick.ts        sickness: germs, treats, getting worse, medicine, the skull
  font.ts        a tiny pixel font for words on the screen
  ui.ts          DOM: info/mood text, buttons, menu, theme colours
  icons.ts       pixel icons for the buttons (drawn in code)
  admin.ts       admin panel, sliders, asset gallery
```

## Art rules

- 64×64 pixel grid, scaled up with `image-rendering: pixelated`. One canvas pixel = one art pixel.
- Everything is drawn in code. No image files.
- Sprites are string arrays: `#` outline (#0f380f), `o` shine (#e6efc4), `m` the slime's shade color, `.` transparent. Other letters come from a palette passed to `sprite()`.
- Bodies are built row by row from a width function `frac(t)` (t = 0 at the top, 1 at the bottom), filled with a 1px dark outline. A body can also have round bumps on top (`bumps` per stage, with `baseH` for the body under them); they merge with the body's outline, squish and lean with it. Or two lobes (`lobes` per stage): equal rounded tops side by side, split by a dark line down to the head. `hAt` gives a kind a different height at some stages.
- Faces are placed relative to the body's current height and lean (`eyeAt` and gaps from the center), so they always fit, even mid-squish. A face can set its own `eyeAt` (e.g. so a small face's mouth clears the bottom outline). Bodies have odd widths and are centered on `cx`.
- Muted, slightly dusty retro-handheld palette. New colors must fit it.
- Everything touches the ground: a contact shadow sits directly under the bottom row (no gap).
- Slimes get glossier and rounder as they grow (`LOOK` in `pet.ts`), with the light from the upper left. Baby: flat, a 1-pixel shine. Child: a small highlight on the top-left of its dome, one row of shading along the bottom with a dithered row above it. Teen: a slightly longer highlight and two rows of dithered shading. Adult: a highlight on the upper-left shoulder that curls along the top with a separate glint to its right (kept up on the dome, away from the eyes), two rows of dithered shading plus a line up the lower right side. Shading uses a tone between the body and shade colours, and is worked out from the body's outline so it fits any squish.
- After adding or changing any art, add it to the asset gallery and check it there at every life stage.

## UI

- The page is a handheld toy: a rounded shell (a light tint of the chosen screen colour) around a dark bezel with the screen, a "PIXEL SLIME" label and a menu icon button, a speech bubble pointing up at the screen (its name · stage, and the mood / message line), and chunky pixel buttons with icons below it. The admin panel is plain, outside the shell. Menu → Reset game (with a confirmation) erases the slime and starts over from an egg.
- The screen colour sets the theme through CSS variables (`--page`, `--screen`, `--shell`, `--ink` in `style.css`, set in `applyBackground` in `ui.ts`).
- On phones the toy behaves like a toy, not a web page: tapping or holding it never selects text, flashes a highlight, opens a long-press menu, or scrolls or zooms the page (`.device` and `#screen` in `style.css`; the name box can still be typed in).
- The screen stays a whole multiple of the 64-pixel art: 320 px (5x), or 256 px (4x) on phones narrower than 380 px.
- Button icons are 9 x 9 pixel sprites in `icons.ts` (reusing game art where it fits), shown at 4x; they are in the asset gallery's Icons section.

## Game design (current)

- **Egg:** tap 5 times to hatch. The variant and color are chosen when the egg is made but stay a surprise until it hatches: the egg's three spots are random, different colors. Cracks grow with each tap: an irregular seam spreads out from the middle of the lower egg, a second crack climbs from it to the top, and a few lighter hairlines branch off. On hatching the top breaks along those cracks into two pieces that fly off to either side, leaving a short jagged bottom shell the baby peeks out of (eyes just over the rim). Then it hops out to the right, and the bottom shell stays where it was (drawn behind the slime) until Clean sweeps it away. It counts as mess.
- **Name:** right after it hatches, the bubble asks for a name (up to 10 characters; an unnamed slime keeps asking). Menu → Rename changes it. The bubble shows "Pip · Child"; before it has a name, its colour and kind ("Teal Slime · Baby"). The kind isn't shown day to day: "Pip is a Drop!" reveals it at the first growth, and the Status page's bubble adds colour, kind and age. Messages use the name ("Pip grew bigger!").
- **Slimes:** every baby is the same small round blob (`BABY` in `slimes.ts`, with big 4×4 eyes and no mouth, just a pixel when it eats), called just "Slime", so its kind is a surprise. The kind (chosen when the egg is made) shows when it becomes a child ("It's a Drop!"): Mochi (short and wide, cat mouth), Drop (teardrop), Bun (round, with a sprout that grows with it: two tiny leaves on a child, a pair on a stem on a teen, then two pairs; ^ ^ happy eyes), Bumpy (a soft, low cloud that gets bumpier as it grows: 3 round bumps, then 4, then 5; small round eyes and a wide smile), Humps (a round body whose top rises into two equal, rounded lobes pressed together like an "m", split by a line down to the head; short humps on a child, tall ones on an adult; Mochi's eyes with Drop's smile). Each kind has two faces: a child face (also used, slightly wider set, by the teen) and a more expressive adult face (`adult` in `slimes.ts`): a second sparkle in its eyes and a bigger smile when happy (Mochi's is its cat mouth, opened up), worried eyebrows and teary eyes when sad, heavy half-closed lids when sleepy, and it blinks every few seconds. Asleep, adults close their eyes fully.
- **Colors:** moss, mint, lime, teal, sage, plum, rose, lilac.
- **Life stages:** baby (0.5 scale) until 60 min old, child (0.8) until 1 day, teen (0.9) until 3 days, then adult. Growing up flickers between the old and new sizes (from baby to child, between the blob and its real shape) with a soft flash and a few sparkles, then the new size lands with a brighter flash, a ring of sparkles, two hearts and a happy hop (if it is free). Getting younger (admin tools only) just switches.
- **Pacing:** like the classic handhelds. A baby needs a lot of attention for its first hour; after that a check-in every few hours is enough (an adult goes about 5 hours between meals), and it sleeps through the night on the real clock.
- **Stats** (0–100, higher is better): hunger, happy, energy. They decay per minute at rates that depend on the life stage (hunger / happy / energy): baby 3.0 / 1.5 / 1.6, child 0.55 / 0.4 / 0.1, teen 0.42 / 0.32 / 0.085, adult 0.33 / 0.25 / 0.07. Energy drains slowly through the day, so it's ready for bed in the evening; playing (−10) tires it faster. Time away is split at birthdays, bedtimes, mornings and naps, so each part uses the right rates. The pet hatches hungry (hunger 20).
- **Tidy** isn't stored. It's worked out from what's on screen: 100 − 25 per spoiled food − a cost per poop by its size (baby 20, child 28, teen 32, adult 35) − 15 per egg shell.
- **Mood:** sleepy if energy < 30, sad if tidy < 50, happy if happy ≥ 50 and hunger ≥ 30, otherwise sad.
- **Feed:** opens a food menu that stays open (to feed several times) until Back. Berry (+30 hunger, +5 happy), Candy (+5 / +15; a wrapped candy in a random flavour, cherry, lemon or mint: it lands, its wrapper pops off and flies away, and it eats the bare candy) and Medicine (see Sickness). Food fills hunger more for younger slimes: ×1.5 for a baby, ×1.2 for a child, ×1.1 for a teen. The food drops and the slime walks over with its mouth open out of habit, but it absorbs the food whole through its side (`absorb.ts`): its front edge reaches out and wraps over the food in a lump in its skin (the skin drapes smoothly down to it), holds it, then the rest of the body slides up after it, carried a little past by its weight; the lump goes in with a squash and a heavy jiggle, the open mouth shuts on nothing and it blinks. The food (a berry without its leaf) drifts slowly up to a random spot inside, seen through the jelly, and dissolves in a couple of seconds; nothing stays inside. Then it hops and hearts float up. The old way, three chomps (mouth open, shut, chew), is still there behind an admin switch while it is being decided. Play is the bigger happiness source (up to +20).
- **Play:** opens a menu of mini-games (Hop over, Catch, Back). Both games are worked out so every slime at every age can get a perfect score, and both give up to +20 happy for −10 energy.
  - **Hop over:** the slime moves to the left side, 5 beach balls roll in from the right one at a time (their wedges turn as they roll), and the player taps the screen (or presses Space / Up) to hop over each. A ball that hits it on the ground bonks it (squish, sad face) and bounces off. Markers along the top show cleared / missed balls. Each ball comes faster; ball speed is worked out from the slime's width so every slime is equally hard, and babies get extra leeway. Reward: +5 happy for playing plus +3 per clear (5/5 = +20), −10 energy. 3 or more clears end with a happy hop and hearts.
  - **Catch:** the slime moves to the middle, and 10 items fall one at a time: 7 stars and 3 pebbles, shuffled. Holding the left or right half of the screen (or Left / Right, A / D) slides it that way. It opens its mouth as a star nears and chews when it catches one; a pebble that lands on it bonks it and is knocked away. Stars can fall anywhere they can be caught; pebbles only where they can be dodged (a wide slime can't get out from under the middle). Each item falls faster, with fall speed worked out from the slime's sliding range, and babies get extra leeway. Markers show caught stars / dodged pebbles. Reward: +6 happy plus +2 per star (7/7 = +20), −3 per pebble hit, −10 energy. Catching 5 or more stars ends with a happy hop and hearts.
- **Sleep** (`SLEEP` and each stage's `night` in `config.ts`): like a real pet, it goes to bed by itself; the player can't put it to bed or wake it. Bedtime is on the local clock: child 8 pm, teen 9 pm, adult 10 pm, all waking at 8 am ("Time for bed. Good night!", "Good morning!"). A baby has no bedtime and only naps. In the half hour before bedtime it looks sleepy ("Yawn... almost bedtime."). It finishes whatever it's doing first. If it grows into a stage at night, it goes to bed right away. During the day it naps by itself when its energy drops to 20 ("Time for a nap...", wakes when rested: "What a nice nap!"); a nap that reaches bedtime carries on through the night. Asleep, it settles down flat, breathes slowly and Z's float up. Energy refills (baby 4, child 1.5, teen 1.25, adult 1 per minute), and hunger, boredom and the mess's drain on happiness run at 0.15 of their rate (germs still build up). It won't eat or play (Feed / Play disabled; Clean still works). Poops that come due while it sleeps wait until it wakes up.
  - **The light:** the Sleep button is now a Light switch for the room (a bulb icon: lit, or grey when off). The player can switch it off and on any time, say when they go to bed; the slime doesn't mind the dark and keeps to its own bedtime (awake in the dark, it still eats and plays). Off, the screen goes dark; asleep with the light on, the screen is only a little dim ("Zzz... (the light is on)"). Leaving the light on costs nothing, but a night that ends in the dark makes it +5 happier in the morning ("Good morning! I slept so well."). The light comes back on when it wakes up in the morning (not after a nap).
  - **Going to bed hungry** (hunger below 50 at bedtime): it wakes up unhappy, −15 happy, a sad face and "My tummy rumbled all night..." (the asleep mood text hints "tummy rumbling"). Naps don't count.
- **Passing out:** if energy hits 0 (in practice only through the admin slider now, since it naps at 20) it sways dizzily and flops over asleep on its own (after finishing whatever it's doing), and wakes when rested paying −30 happy, with a sad face. The time catch-up handles bedtime, mornings, naps and passing out while the page is closed, at the right moments.
- **Sickness** (`sick.ts`, numbers in `SICK` in `config.ts`): germs (0–100, hidden) build up per minute from the mess on screen (per poop by size: baby 0.14, child 0.19, teen 0.23, adult 0.28; 0.2 per spoiled food; 0.08 per egg shell; one adult poop makes it sick in about 6 hours) and fade by 0.5 a minute when it's clean. At 100 it gets sick ("I don't feel well..."). The 4th candy within an hour gives it a tummy ache straight away ("My tummy hurts..."). Sick, it looks drab (the body tinted towards olive), with green cheeks, a wavy mouth (none for a baby) and a skull bobbing beside its head; it walks slower, wanders less and shivers now and then; it loses 0.3 extra happiness a minute and won't play (Play disabled). It doesn't get better by itself: after 6 hours it's very sick (0.6 a minute, "I feel really sick...") and needs two doses. Medicine (Feed menu; its icon is a blue syrup bottle with a cross): the bottle appears upside down above it and three drops fall, one at a time, into its open mouth; it gulps each, pulls a face, and the dose works. One dose cures it (−5 happy, "Yuck! ...but I feel better!", sparkles and a hop); very sick needs two. Healthy, it shakes its head ("I'm not sick!") and nothing is poured. Medicine isn't food: no hunger, no poop. The time catch-up handles getting sick and getting worse while the page is closed. The Status page shows a skull and SICK at the bottom.
- **Full** (hunger ≥ 90): the food still drops, the slime shakes its head, and the food stays as a leftover. It eats leftovers on its own when hunger < 60. Leftovers spoil after 3 hours.
- **Poop:** what it eats fills a hidden digestion meter with the hunger the food restored; every 100 makes a poop, due 20–40 min after the meal that tipped it over (`POOP_EVERY`, `POOP_MIN`). A few berries in a row usually make one poop, and a candy barely counts: about one every 5 hours for an adult, more often for a baby. At most 6 messes on screen. When one is due and the slime is free, it walks to a spot with room if needed, squats and strains (sleepy face), the poop plops out right beside it, and it scoots away. Poop comes in four sizes, matching the life stage when it was made (a baby's poop stays small after it grows). Poops that came due while the page was closed appear at random spots on load. Each mess item makes happiness drop faster: +0.12 per minute per spoiled food, per poop by its size (baby 0.1, child 0.15, teen 0.17, adult 0.2), and 0.06 per egg shell.
- **Clean:** a wave sweeps right to left and removes everything it passes.
- **Petting** (`petting.ts`, numbers in `PET` in `config.ts`): tapping the slime (not the empty screen) pets it, when it's free (not busy, asleep or growing up); the cursor is a hand over it. It squishes down and wobbles back up with a happy face, and a heart floats up: +2 happy, for up to 5 pets an hour (after that it still squishes, but no heart and no happiness). More than 5 taps within 5 s annoy it: it shakes its head, "Hey! That tickles!", −3 happy.
- Time keeps passing while the page is closed (stats, growing, spoiling, digestion).
- **Status:** like the handheld originals, the needs aren't on screen all the time. The Status button (a heart) shows them on the device's screen in place of the scene: one row per need, its name in a tiny pixel font (HUNGER, HAPPY, ENERGY, TIDY; `font.ts`) and 5 small hearts, filled in halves (each half is 10). The bubble adds its age. Back, tapping the screen, or any other action closes it; it works even while the pet is busy. There are no meters outside the device.

## Developer tools (keep these working)

- The admin tools (the menu's Admin section and the admin panel) are hidden from players. With `npm run dev` they're always there; on the real site, tapping the PIXEL SLIME logo 5 times within 2 s unlocks them (remembered in the browser), and 5 more taps lock them again. The e2e tests unlock them in `fixtures.ts`.
- URL options: `?reset`, `?variant=mochi|drop|bun|bumpy|humps`, `?color=<name>`, `?speed=60` (time multiplier; it speeds up the stats and ageing, but bedtimes stay on the real clock).
- Menu → Admin → "Show admin controls" toggle (hides the admin panel to show the player's view).
- Admin panel: stat sliders, Poop now, Spoil food, Make sick, Cure, ◀ Edge / Edge ▶ (walks it to that edge and keeps it there for 20 s, to check things near the edge), Bedtime now (to bed for the night; a baby naps) and Wake up (it then stays up until tomorrow's bedtime, with no penalty), and age tools: an age readout (with its next bedtime, or when it wakes up), Baby / Child / Teen / Adult (jump to that stage; only its age changes, not its stats) and "Grow up in 5 s" (to watch growing up happen the normal way). "Eat by chomping (the old way)" switches eating back to chomps (kept in the settings, so it survives a new egg).
- Menu → Admin → View all assets: a gallery that draws every asset with the real drawing code.

## Working style

- Small commits, one feature or refactor each, with clear messages.
- Keep tunable numbers in `config.ts`.
- Verify visual changes in the browser and the asset gallery before calling them done.
- Run the tests before committing, and add tests for new rules and features:
  - `npm test`: unit tests (Vitest, `tests/unit`) for the rules: time passing, life stages, sleep, mess. Fast; they use `hatchedPet()` and `advance()` from `tests/unit/helpers.ts` with a fake clock.
  - `npm run test:e2e`: browser tests (Playwright, `tests/e2e`) that play the real game against a production build on port 4173, with a test-controlled clock (see `tests/e2e/fixtures.ts`). Includes pixel snapshots of every asset gallery section.
  - After a deliberate art change the gallery snapshots fail: look at the new pictures in the report, then run `npm run test:e2e:update` and commit the updated files in `tests/e2e/__snapshots__`.
  - `npm run typecheck` checks the game and the tests.
  - If a test needs a number from `config.ts` (rates, sizes), changing that number means updating the test too.

## Roadmap

1. Port the prototype into modules (no behavior changes).
2. Deploy to GitHub Pages and add a README with a GIF.
3. Sleep: the screen dims, the slime flattens and breathes slowly, Z's float up, and it won't eat or play while asleep. (Done, plus passing out from exhaustion.)
4. Play: a small mini-game. (First version done: hop over.)
5. Consequences: sickness from too many treats or too much mess, plus a Medicine action. (Done.)
6. Petting, and slower timers with sleep on the real clock, like the classic handhelds. (Done.) More ideas in `docs/ideas.md`.
