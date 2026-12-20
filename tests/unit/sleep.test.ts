// Sleep: going to bed by itself on the clock, waking in the morning, naps,
// the light, penalties and passing out, including all of it happening while
// the page is closed. (The tests start at 9 am unless they say otherwise.)
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state, wakeUp, nearBedtime, currentMood } from '../../src/state.ts';
import { pet } from '../../src/pet.ts';
import { hatchedPet, advance, said, dayTime, HOUR } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

const CHILD = 120, TEEN = 2000, ADULT = 5000;   // minutes old
// A child a minute before its 8 pm bedtime
const childBeforeBed = (overrides = {}) => hatchedPet(CHILD, overrides, dayTime(19, 59));

describe('bedtime', () => {
  it.each([
    ['child', 20, CHILD],
    ['teen', 21, TEEN],
    ['adult', 22, ADULT]
  ])('a %s goes to bed by itself at %i:00', (_, bed, age) => {
    hatchedPet(age);
    advance((bed - 9) * HOUR - 1);
    expect(state.asleep).toBeNull();
    advance(1);
    expect(state.asleep).toMatchObject({ since: dayTime(bed), wakeAt: dayTime(8 + 24), passedOut: false });
    expect(said()).toBe('Time for bed. Good night!');
  });

  it('a baby only naps: it has no bedtime', () => {
    hatchedPet(0, {}, dayTime(21));
    expect(state.bedtimeAt).toBeNull();
    advance(30);
    expect(state.asleep).toBeNull();
  });

  it('looks sleepy in the half hour before bedtime', () => {
    hatchedPet(CHILD, {}, dayTime(19, 29));
    expect(nearBedtime()).toBe(false);
    expect(currentMood()).toBe('happy');
    advance(2);
    expect(nearBedtime()).toBe(true);
    expect(currentMood()).toBe('sleepy');
  });

  it('finishes what it is doing first', () => {
    childBeforeBed();
    pet.action = { kind: 'cheer', t0: 0 };
    advance(2);
    expect(state.asleep).toBeNull();
    pet.action = null;
    advance(0.01);
    expect(state.asleep?.wakeAt).toBe(dayTime(8 + 24));
  });

  it('growing into a child at night: straight to bed', () => {
    hatchedPet(59, {}, dayTime(22));
    advance(2);
    expect(state.stage).toBe('child');
    expect(state.asleep?.wakeAt).toBe(dayTime(8 + 24));
  });
});

describe('the night', () => {
  it('sleeps until 8 am, refilling energy; hunger and boredom drain slowly', () => {
    childBeforeBed();
    advance(1);
    advance(12 * HOUR - 1);
    expect(state.asleep).not.toBeNull();
    advance(1);
    expect(state.asleep).toBeNull();
    expect(said()).toBe('Good morning!');
    expect(state.energy).toBe(100);
    // 1 minute awake, then 12 hours asleep at 0.15 of the rate
    expect(state.hunger).toBeCloseTo(100 - 0.55 - 0.55 * 0.15 * 12 * HOUR);
    expect(state.happy).toBeCloseTo(100 - 0.4 - 0.4 * 0.15 * 12 * HOUR);
    // and goes to bed again this evening
    expect(state.bedtimeAt).toBe(dayTime(20 + 24));
  });

  it('a whole day with the page closed: awake, asleep, and up again', () => {
    hatchedPet(ADULT);
    advance(24 * HOUR);
    expect(state.asleep).toBeNull();
    expect(state.bedtimeAt).toBe(dayTime(22 + 24));
    // up an hour since 8 am, after a full night's sleep
    expect(state.energy).toBeCloseTo(100 - 0.07 * HOUR);
  });

  it('a night in the dark makes it happier (+5)', () => {
    childBeforeBed({ happy: 80 });
    advance(1);
    state.dark = true;   // turned off at any point in the night
    advance(12 * HOUR);
    expect(said()).toBe('Good morning! I slept so well.');
    expect(state.happy).toBeCloseTo(80 - 0.4 - 0.4 * 0.15 * 12 * HOUR + 5);
  });

  it('going to bed hungry costs happiness when it wakes up', () => {
    childBeforeBed({ hunger: 40, happy: 80 });
    advance(1);
    state.dark = true;
    advance(12 * HOUR);
    expect(said()).toBe('My tummy rumbled all night...');
    // -15 for going to bed hungry, +5 for the dark
    expect(state.happy).toBeCloseTo(80 - 0.4 - 0.4 * 0.15 * 12 * HOUR - 15 + 5);
  });

  it('woken up in the night (admin), it stays up until tomorrow evening', () => {
    childBeforeBed();
    advance(1);
    expect(wakeUp(Date.now(), true)).toBe(false);
    expect(said()).toBe('Good morning!');
    expect(state.bedtimeAt).toBe(dayTime(20 + 24));
    advance(60);
    expect(state.asleep).toBeNull();
  });
});

describe('the light', () => {
  it('switched off early, it stays up until its bedtime, then sleeps in the dark', () => {
    hatchedPet(CHILD, { happy: 80 }, dayTime(18));   // bedtime 8 pm
    state.dark = true;
    advance(2 * HOUR - 1);
    expect(state.asleep).toBeNull();
    state.hunger = 100;   // fed before bed
    advance(1);
    expect(state.asleep?.wakeAt).toBe(dayTime(8 + 24));
    advance(12 * HOUR);
    expect(said()).toBe('Good morning! I slept so well.');
    // and the light comes back on in the morning
    expect(state.dark).toBe(false);
  });

  it('a nap does not count as a night in the dark', () => {
    hatchedPet(CHILD, { energy: 21, happy: 80 });
    state.dark = true;
    advance(20);   // naps at 20
    advance(60);   // rested
    expect(said()).toBe('What a nice nap!');
    expect(state.dark).toBe(true);
  });
});

describe('naps', () => {
  it('naps by itself when tired, and wakes up when rested', () => {
    hatchedPet(CHILD, { energy: 25, hunger: 30 });
    advance(50);   // 25 down to 20 at 0.1 a minute
    expect(state.asleep).toMatchObject({ wakeAt: null, passedOut: false });
    expect(said()).toBe('Time for a nap...');
    advance(80 / 1.5 + 1);   // back to full at 1.5 a minute
    expect(state.asleep).toBeNull();
    // a nap isn't bedtime: no tummy rumbling, however hungry
    expect(said()).toBe('What a nice nap!');
  });

  it('napping at bedtime, it sleeps on through the night', () => {
    hatchedPet(CHILD, { energy: 22 }, dayTime(19));
    advance(20);
    expect(state.asleep?.wakeAt).toBeNull();
    advance(41);
    expect(state.asleep?.wakeAt).toBe(dayTime(8 + 24));
  });
});

describe('passing out (energy at 0: only through the admin tools now)', () => {
  it('passes out, and wakes up rested but unhappy (-30)', () => {
    hatchedPet(CHILD, { energy: 0, happy: 80 });
    advance(0.01);
    expect(state.asleep?.passedOut).toBe(true);
    expect(said()).toBe('It passed out from exhaustion!');
    advance(100 / 1.5 + 1);
    expect(state.asleep).toBeNull();
    expect(said()).toBe('Ugh... I passed out. I feel awful.');
    expect(state.happy).toBeLessThan(80 - 30);
  });
});
