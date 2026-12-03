// Time passing: stats drop at each life stage's own rates, and it grows up.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state } from '../../src/state.ts';
import { hatchedPet, advance, said } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

describe('stats over time', () => {
  it.each([
    // stage, age (min), drop per minute: hunger, happy, energy
    ['baby', 0, 3.0, 1.5, 1.6],
    ['child', 120, 2.0, 1.2, 1.1],
    ['teen', 1000, 1.75, 1.1, 0.95],
    ['adult', 3000, 1.5, 1.0, 0.8]
  ])('%s: drops at its own rates', (stage, age, hunger, happy, energy) => {
    hatchedPet(age);
    expect(state.stage).toBe(stage);
    advance(10);
    expect(state.hunger).toBeCloseTo(100 - hunger * 10);
    expect(state.happy).toBeCloseTo(100 - happy * 10);
    expect(state.energy).toBeCloseTo(100 - energy * 10);
  });

  it('uses each stage\'s rates for its share of the time across a birthday', () => {
    hatchedPet(50);
    advance(20);   // 10 min as a baby, then 10 as a child
    expect(state.hunger).toBeCloseTo(100 - 3.0 * 10 - 2.0 * 10);
    expect(state.happy).toBeCloseTo(100 - 1.5 * 10 - 1.2 * 10);
    expect(state.energy).toBeCloseTo(100 - 1.6 * 10 - 1.1 * 10);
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

  it('becomes a teen at 12 hours', () => {
    hatchedPet(12 * 60 - 1);
    advance(2);
    expect(state.stage).toBe('teen');
    expect(said()).toBe('Your Mochi grew bigger!');
  });

  it('becomes an adult at 36 hours', () => {
    hatchedPet(36 * 60 - 1);
    advance(2);
    expect(state.stage).toBe('adult');
    expect(said()).toBe('Your Mochi is all grown up!');
  });
});
