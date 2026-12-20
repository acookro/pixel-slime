// Time passing: stats drop at each life stage's own rates, and it grows up.
// (The tests start at 9 am, hours before any bedtime.)
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state } from '../../src/state.ts';
import { hatchedPet, advance, said, HOUR } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

describe('stats over time', () => {
  it.each([
    // stage, age (min), drop per minute: hunger, happy, energy
    ['baby', 0, 3.0, 1.5, 1.6],
    ['child', 120, 0.55, 0.4, 0.1],
    ['teen', 2000, 0.42, 0.32, 0.085],
    ['adult', 5000, 0.33, 0.25, 0.07]
  ])('%s: drops at its own rates', (stage, age, hunger, happy, energy) => {
    hatchedPet(age);
    expect(state.stage).toBe(stage);
    advance(10);
    expect(state.hunger).toBeCloseTo(100 - hunger * 10);
    expect(state.happy).toBeCloseTo(100 - happy * 10);
    expect(state.energy).toBeCloseTo(100 - energy * 10);
  });

  it('an adult goes about 5 hours between meals', () => {
    hatchedPet(5000);
    advance(5 * HOUR);
    expect(state.hunger).toBeCloseTo(1);
  });

  it('uses each stage\'s rates for its share of the time across a birthday', () => {
    hatchedPet(50);
    advance(20);   // 10 min as a baby, then 10 as a child
    expect(state.hunger).toBeCloseTo(100 - 3.0 * 10 - 0.55 * 10);
    expect(state.happy).toBeCloseTo(100 - 1.5 * 10 - 0.4 * 10);
    expect(state.energy).toBeCloseTo(100 - 1.6 * 10 - 0.1 * 10);
  });

  it('never goes below 0 or above 100', () => {
    hatchedPet(0, { hunger: 5 });
    advance(10);
    expect(state.hunger).toBe(0);
  });
});

describe('growing up', () => {
  it('becomes a child at 60 minutes', () => {
    hatchedPet(59);
    advance(2);
    expect(state.stage).toBe('child');
    expect(said()).toBe("It's a Mochi!");   // its kind shows for the first time
  });

  it('becomes a teen at 1 day', () => {
    hatchedPet(24 * HOUR - 1);
    advance(2);
    expect(state.stage).toBe('teen');
    expect(said()).toBe('Your Mochi grew bigger!');
  });

  it('becomes an adult at 3 days', () => {
    hatchedPet(72 * HOUR - 1);
    advance(2);
    expect(state.stage).toBe('adult');
    expect(said()).toBe('Your Mochi is all grown up!');
  });
});
