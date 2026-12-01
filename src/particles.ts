// Crumbs, hearts and sparkles.
import { GROUND } from './config.ts';
import { px, sprite } from './draw.ts';
import { FOODS, type FoodKey } from './food.ts';

export const HEART = ['.#.#.', '#####', '.###.', '..#..'];
export const HEART_PAL = { '#': '#a8506c' };
export const SPARKLE = ['.o.', 'ooo', '.o.'];
// A sleepy Z, in the light shine colour so it shows on the dimmed screen
export const Z = ['oooo', '..o.', '.o..', 'oooo'];

interface Particle {
  kind: 'crumb' | 'heart' | 'sparkle' | 'z';
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  age: number;          // negative: waiting to appear
  colour?: string;      // crumbs only
}

let particles: Particle[] = [];

export function clearParticles() { particles = []; }

export function spawnCrumbs(food: FoodKey, x: number) {
  spawnBits(Object.values(FOODS[food].pal), x);
}

// A few pixels that pop up and fall back down to the ground
export function spawnBits(colours: string[], x: number) {
  for (let i = 0; i < 3; i++) {
    particles.push({ kind: 'crumb', x, y: GROUND - 3,
      vx: (Math.random() - 0.5) * 0.04, vy: -0.03 - Math.random() * 0.03,
      colour: colours[i % colours.length], life: 600, age: 0 });
  }
}

export function spawnHearts(n: number, x: number, top: number) {
  for (let i = 0; i < n; i++) {
    particles.push({ kind: 'heart', x: x - 2 + (i - (n - 1) / 2) * 7, y: top - 6 - i * 3,
      vx: 0, vy: -0.008, life: 1200, age: -i * 200 });
  }
}

// A ring of sparkles flying out from a point (growing up). n: how many.
// speed: pixels per ms.
export function spawnBurst(x: number, y: number, n: number, speed: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    particles.push({ kind: 'sparkle', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: 650, age: -(i % 2) * 60 });
  }
}

export function spawnSparkles(x: number) {
  for (let i = 0; i < 4; i++) {
    particles.push({ kind: 'sparkle', x: x - 3 + Math.random() * 6, y: GROUND - 2 - Math.random() * 6,
      vx: 0, vy: -0.01, life: 500, age: -i * 60 });
  }
}

// A Z that drifts up and to the right, swaying, above a sleeping slime
export function spawnZ(x: number, y: number) {
  particles.push({ kind: 'z', x, y: y - 4, vx: 0.003, vy: -0.006, life: 2400, age: 0 });
}

export function updateParticles(dt: number) {
  for (const p of particles) {
    p.age += dt;
    if (p.age < 0) continue;
    if (p.kind === 'crumb') {
      p.vy += 0.0004 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y >= GROUND - 1) { p.y = GROUND - 1; p.vx = 0; p.vy = 0; }
    } else {
      p.x += p.vx * dt;     // Z's and burst sparkles drift sideways
      p.y += p.vy * dt;
    }
  }
  particles = particles.filter(p => p.age < p.life);
}

export function drawParticles() {
  for (const p of particles) {
    if (p.age < 0) continue;
    // blink out at the end of their life
    if (p.life - p.age < 250 && Math.floor(p.age / 60) % 2) continue;
    if (p.kind === 'crumb') px(Math.round(p.x), Math.round(p.y), p.colour!);
    else if (p.kind === 'sparkle') sprite(SPARKLE, Math.round(p.x) - 1, Math.round(p.y) - 1);
    else if (p.kind === 'z') sprite(Z, Math.round(p.x + Math.sin(p.age / 350) * 1.5), Math.round(p.y));
    else sprite(HEART, Math.round(p.x), Math.round(p.y), HEART_PAL);
  }
}
