# Pixel Slime

A tiny virtual pet in the spirit of the classic handhelds. Hatch an egg, name what comes out, and keep it fed, happy, rested and clean. It keeps living while you're away, and it grows up into one of five kinds of slime, but you won't know which until it does.

**[▶ Play it here](https://acookro.github.io/pixel-slime/)** (works on phones too)

<p align="center"><img src="docs/demo.gif" alt="Hatching an egg, naming the slime Pip, feeding it a candy, checking its status, and Pip growing up into a Drop" width="428"></p>

Every baby is the same little blob. Grown up, it could be any of these:

<p align="center"><img src="docs/lineup.png" alt="The five kinds of slime as adults: Mochi, Drop, Bun, Bumpy and Humps" width="752"></p>

## How to play

- **Feed:** berries fill it up; candy cheers it up (in moderation). It's a slime, so it doesn't chew: it oozes over the food and absorbs it whole (though it still opens its mouth, out of habit).
- **Play:** two mini-games, *Hop over* (tap to jump the beach balls) and *Catch* (hold left or right to catch stars and dodge pebbles).
- **Sleep:** it goes to bed by itself in the evening and wakes up at 8 in the morning (and naps if playing wears it out). Turn the **Light** off when you go to bed, and it sleeps better.
- **Clean:** poop, spoiled food and the old egg shell make it unhappy, and a messy room makes it sick.
- **Pet it:** tap the slime and it squishes happily. Not too much, though.
- **Status:** check its hunger, happiness, energy and tidiness on the screen.
- **Medicine** (in the Feed menu): for when it's sick, from too much mess or too many sweets.

Time passes even when the page is closed. A newborn needs you a lot for its first hour; after that, checking in every few hours is enough. It grows from a baby to a child, a teen and an adult over three days.

## Features

- **Everything is drawn in code:** no image files. Every sprite is a few strings of pixels, and the bodies are built row by row from a shape function, so they squish, lean and breathe at any size.
- **Five kinds, each with its own growth:** shapes, faces and features develop at every life stage (Bun's sprout grows leaves, Bumpy gets bumpier, Humps' lobes grow taller), and the kind is a surprise until the first birthday.
- **A living pet:** hunger, happiness and energy drop at different rates at each age. Time away is played forward in pieces, so it falls asleep, wakes up, passes out, grows up, digests and gets sick at the right moments even when nobody's watching.
- **Fair mini-games:** ball and star speeds are worked out from each slime's size, so every slime at every age can get a perfect score.
- **A handheld toy look:** the screen colour you pick themes the whole device.

## Development

Vite and TypeScript with no framework: one 64 × 64 canvas scaled up with crisp pixels, a `requestAnimationFrame` loop, and a small DOM UI around it.

```sh
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (Vitest): time, life stages, sleep, mess, sickness
npm run test:e2e     # browser tests (Playwright) against a production build,
                     # including pixel snapshots of every piece of art
npm run typecheck
```

Handy for testing:

- **URL options:** `?reset` starts over, `?variant=drop` and `?color=teal` choose what hatches, `?speed=60` makes time run 60 times faster.
- **Admin tools:** a panel for setting stats, ages and messes, plus a gallery of every asset drawn by the real game code. They're always on with `npm run dev`; on the live site, tap the **PIXEL SLIME** logo 5 times to unlock them.

Every push to `master` is typechecked, unit tested, built and published to GitHub Pages by GitHub Actions.

### Project layout

```
src/
  main.ts       boot, game loop, input
  state.ts      saving, time passing, stats, life stages
  config.ts     all the tunable numbers
  draw.ts       pixels, sprites, body shapes, shading, faces
  slimes.ts     the shared baby and the five kinds
  pet.ts        movement, actions and drawing the slime
  egg.ts        the egg, its cracks and hatching
  food.ts, mess.ts, sick.ts, sleep.ts, grow.ts, petting.ts
  play.ts, hop.ts, catch.ts       the mini-games
  status.ts, font.ts              the Status page and its pixel font
  ui.ts, icons.ts, admin.ts       buttons, menu, admin tools and gallery
tests/
  unit/         rules, with a fake clock
  e2e/          playing the real game in a browser, with a controlled clock
```
