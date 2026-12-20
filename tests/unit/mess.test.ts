// Mess: Tidy, the extra happiness drain, digestion while away, and old saves.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state, initState, randomSpots, fallAsleep } from '../../src/state.ts';
import { tidiness, messUnhappiness, catchUpDigestion, digest } from '../../src/mess.ts';
import { hatchedPet, advance, T0 } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

const poop = (size: 'baby' | 'child' | 'adult', x = 32) => ({ x, at: T0, size });
const spoiled = { food: 'berry' as const, x: 20, at: T0 - 181 * 60000 };   // spoils after 3 hours
const ADULT = 5000;   // minutes old
const fresh = { food: 'berry' as const, x: 20, at: T0 };

describe('Tidy', () => {
  it.each([
    ['a baby poop', [poop('baby')], [], 80],
    ['a child poop', [poop('child')], [], 72],
    ['an adult poop', [poop('adult')], [], 65],
    ['spoiled food', [], [spoiled], 75],
    ['fresh food', [], [fresh], 100],
    ['a lot of mess', [poop('adult'), poop('adult'), poop('adult')], [spoiled], 0]
  ])('%s', (_, poops, leftovers, tidy) => {
    hatchedPet(0, { poops, leftovers });
    expect(tidiness()).toBe(tidy);
  });

  it('the egg shell left from hatching costs 15', () => {
    hatchedPet(0, { shells: [{ x: 32, at: T0 }] });
    expect(tidiness()).toBe(85);
  });
});

describe('egg spots', () => {
  it('are three different colours', () => {
    for (let i = 0; i < 20; i++) expect(new Set(randomSpots()).size).toBe(3);
  });
});

describe('mess makes it unhappy faster', () => {
  it('poop drains by size, spoiled food 0.12', () => {
    hatchedPet(0, { poops: [poop('baby'), poop('child'), poop('adult')], leftovers: [spoiled, fresh] });
    expect(messUnhappiness()).toBeCloseTo(0.1 + 0.15 + 0.2 + 0.12);
  });

  it('the egg shell drains 0.06', () => {
    hatchedPet(0, { shells: [{ x: 32, at: T0 }] });
    expect(messUnhappiness()).toBeCloseTo(0.06);
  });

  it('on top of the normal drop', () => {
    hatchedPet(ADULT, { poops: [poop('adult')] });
    advance(10);
    expect(state.happy).toBeCloseTo(100 - (0.25 + 0.2) * 10);
  });

  it('asleep, it hardly notices (like the normal drop)', () => {
    hatchedPet(ADULT, { poops: [poop('adult')], energy: 50 });   // (a nap ends when it's rested)
    fallAsleep(T0, 'nap');
    advance(10);
    expect(state.happy).toBeCloseTo(100 - (0.25 + 0.2) * 0.15 * 10);
  });
});

describe('digesting: a poop for every 100 hunger its food restores', () => {
  it('a few berries in a row make one poop, 20-40 minutes later', () => {
    hatchedPet(ADULT);
    digest(30); digest(30); digest(30);       // three adult berries
    expect(state.digest).toHaveLength(0);
    expect(state.digestion).toBe(90);
    digest(30);                                // the fourth tips it over
    expect(state.digest).toHaveLength(1);
    expect(state.digestion).toBe(20);
    expect(state.digest[0] - T0).toBeGreaterThanOrEqual(20 * 60000);
    expect(state.digest[0] - T0).toBeLessThanOrEqual(40 * 60000);
  });

  it('a candy barely counts', () => {
    hatchedPet(ADULT);
    for (let i = 0; i < 3; i++) digest(5);
    expect(state.digest).toHaveLength(0);
    expect(state.digestion).toBe(15);
  });

  it('a big catch-up can make more than one', () => {
    hatchedPet(0);
    digest(250);
    expect(state.digest).toHaveLength(2);
    expect(state.digestion).toBe(50);
  });
});

describe('meals digested while the page was closed', () => {
  it('turn into poops of the current size; later ones wait', () => {
    hatchedPet(120, { digest: [T0 - 1000, T0 - 500, T0 + 60000] });
    catchUpDigestion();
    expect(state.poops.map(p => p.size)).toEqual(['child', 'child']);
    expect(state.digest).toEqual([T0 + 60000]);
  });

  it('wait while it is asleep (it poops when it wakes up)', () => {
    hatchedPet(120, { digest: [T0 - 1000] });
    fallAsleep(T0, 'nap');
    catchUpDigestion();
    expect(state.poops).toHaveLength(0);
    expect(state.digest).toHaveLength(1);
  });

  it('stop at 6 messes', () => {
    hatchedPet(0, { poops: [1, 2, 3, 4, 5].map(i => poop('baby', i * 10)), digest: [T0 - 3, T0 - 2, T0 - 1] });
    catchUpDigestion();
    expect(state.poops).toHaveLength(6);
    expect(state.digest).toHaveLength(0);
  });
});

describe('loading an older save', () => {
  it('treats poops without a size as adult, and it as awake', () => {
    localStorage.setItem('pixel-slime-v5', JSON.stringify({
      phase: 'pet', taps: 5, variant: 'bun', color: 'teal', stage: 'child', bornAt: T0,
      leftovers: [], poops: [{ x: 10, at: T0 }], digest: [],
      hunger: 50, happy: 50, energy: 50, lastSeen: T0
    }));
    initState();
    expect(state.poops[0].size).toBe('adult');
    expect(state.asleep).toBeNull();
  });
});
