// Sleep: refilling, waking up, penalties, and passing out, including all of
// it happening while the page is closed.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state, fallAsleep, wakeUp } from '../../src/state.ts';
import { pet } from '../../src/pet.ts';
import { hatchedPet, advance, said } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

const bedtime = () => fallAsleep(Date.now(), false);

describe('while asleep', () => {
  it('refills energy, and hunger and boredom drain at half speed', () => {
    hatchedPet(0, { energy: 50, hunger: 80, happy: 80 });
    bedtime();
    advance(5);
    expect(state.energy).toBeCloseTo(50 + 4 * 5);        // baby refills 4/min
    expect(state.hunger).toBeCloseTo(80 - 3.0 * 0.5 * 5);
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 5);
  });

  it('refills at each stage\'s rate', () => {
    hatchedPet(3000, { energy: 50 });
    bedtime();
    advance(4);
    expect(state.energy).toBeCloseTo(50 + 2.5 * 4);      // adult refills 2.5/min
  });
});

describe('waking up', () => {
  it('wakes up by itself when rested, without a penalty', () => {
    hatchedPet(0, { energy: 50, hunger: 80, happy: 80 });
    bedtime();
    advance(13);   // full after 12.5 min, then half a minute awake
    expect(state.asleep).toBeNull();
    expect(said()).toBe('Good morning!');
    expect(state.energy).toBeCloseTo(100 - 1.6 * 0.5);
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 12.5 - 1.5 * 0.5);
  });

  it('is grumpy when woken early while still tired', () => {
    hatchedPet(0, { energy: 30, hunger: 80, happy: 80 });
    bedtime();
    expect(wakeUp(true)).toBe(true);
    expect(state.happy).toBeCloseTo(70);
    expect(said()).toBe('Five more minutes...');
  });

  it('is fine when woken early with enough energy', () => {
    hatchedPet(0, { energy: 70, hunger: 80, happy: 80 });
    bedtime();
    expect(wakeUp(true)).toBe(false);
    expect(state.happy).toBeCloseTo(80);
    expect(said()).toBe('Good morning!');
  });
});

describe('going to bed hungry', () => {
  it('costs happiness when it wakes up', () => {
    hatchedPet(0, { energy: 50, hunger: 40, happy: 80 });
    bedtime();
    advance(13);
    expect(said()).toBe('My tummy rumbled all night...');
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 12.5 - 1.5 * 0.5 - 15);
  });

  it('costs nothing with enough in its tummy', () => {
    hatchedPet(0, { energy: 50, hunger: 60, happy: 80 });
    bedtime();
    advance(13);
    expect(said()).toBe('Good morning!');
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 12.5 - 1.5 * 0.5);
  });
});

describe('passing out', () => {
  it('passes out when energy runs out', () => {
    hatchedPet(0, { energy: 1.6 });
    advance(2);    // empty after 1 min, then asleep for 1 min
    expect(state.asleep?.passedOut).toBe(true);
    expect(state.energy).toBeCloseTo(4);
    expect(said()).toBe('It passed out from exhaustion!');
  });

  it('finishes what it is doing first', () => {
    hatchedPet(0, { energy: 0 });
    pet.action = { kind: 'cheer', t0: 0 };
    advance(1);
    expect(state.asleep).toBeNull();
    pet.action = null;
    advance(0.01);
    expect(state.asleep?.passedOut).toBe(true);
  });

  it('wakes up unhappy (-30)', () => {
    hatchedPet(0, { energy: 0, hunger: 100, happy: 80 });
    advance(26);   // passes out at once, full after 25 min, 1 min awake
    expect(state.asleep).toBeNull();
    expect(said()).toBe('Ugh... I passed out. I feel awful.');
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 25 - 1.5 * 1 - 30);
  });

  it('passing out hungry costs both penalties (-45)', () => {
    hatchedPet(0, { energy: 0, hunger: 30, happy: 80 });
    advance(26);
    expect(state.happy).toBeCloseTo(80 - 1.5 * 0.5 * 25 - 1.5 * 1 - 45);
  });

  it('passes out, sleeps and wakes up while the page is closed', () => {
    hatchedPet(0, { energy: 5, hunger: 100, happy: 100 });
    advance(40);
    // awake until empty, asleep until full, then awake again
    const awake1 = 5 / 1.6, asleep = 100 / 4, awake2 = 40 - awake1 - asleep;
    expect(state.asleep).toBeNull();
    expect(state.energy).toBeCloseTo(100 - 1.6 * awake2);
    expect(state.hunger).toBeCloseTo(100 - 3 * awake1 - 1.5 * asleep - 3 * awake2);
    expect(state.happy).toBeCloseTo(100 - 1.5 * awake1 - 0.75 * asleep - 1.5 * awake2 - 30);
  });
});
