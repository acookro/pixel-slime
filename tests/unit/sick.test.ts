// Sickness: germs from mess, too many treats, getting worse, medicine.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { state } from '../../src/state.ts';
import { ateTreat, takeMedicine, germRate, skullSide } from '../../src/sick.ts';
import { hatchedPet, advance, said, T0 } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

const poop = (x: number) => ({ x, at: T0, size: 'adult' as const });
const ADULT = 5000;   // minutes old

describe('germs from mess', () => {
  it('build up by what is on screen, and fade when it is clean', () => {
    hatchedPet(ADULT, { poops: [poop(10), poop(50)] });
    expect(germRate()).toBeCloseTo(0.56);             // 0.28 per adult poop
    hatchedPet(ADULT);
    expect(germRate()).toBeCloseTo(-0.5);
  });

  it('make it sick when they reach 100 (one adult poop: about 6 hours)', () => {
    hatchedPet(ADULT, { poops: [poop(10)] });
    advance(357);
    expect(state.sick).toBeNull();
    expect(state.germs).toBeCloseTo(99.96);
    advance(1);
    expect(state.sick).not.toBeNull();
    expect(state.sick!.cause).toBe('mess');
    expect(said()).toBe("I don't feel well...");
    // it got sick at the right moment (357.14 min in), even mid-piece
    expect(state.sick!.since).toBeCloseTo(T0 + 100 / 0.28 * 60000, -2);
  });

  it('fade away once it is cleaned up', () => {
    hatchedPet(ADULT, { germs: 60 });
    advance(20);
    expect(state.germs).toBeCloseTo(50);
    advance(120);
    expect(state.germs).toBe(0);
  });
});

describe('too many treats', () => {
  it('the 4th candy within an hour gives it a tummy ache', () => {
    hatchedPet(ADULT);
    expect(ateTreat(T0)).toBe(false);
    expect(ateTreat(T0 + 10 * 60000)).toBe(false);
    expect(ateTreat(T0 + 20 * 60000)).toBe(false);
    expect(ateTreat(T0 + 30 * 60000)).toBe(true);
    expect(state.sick!.cause).toBe('treats');
    expect(said()).toBe('My tummy hurts...');
  });

  it('spread out, they are fine', () => {
    hatchedPet(ADULT);
    for (let i = 0; i < 6; i++) expect(ateTreat(T0 + i * 25 * 60000)).toBe(false);
    expect(state.sick).toBeNull();
  });
});

describe('the skull', () => {
  it('stays on its side while it still fits, so shivering cannot flip it', () => {
    expect(skullSide(32, 15, 1)).toBe(1);
    expect(skullSide(44, 15, 1)).toBe(-1);   // no room on the right any more
    expect(skullSide(40, 15, -1)).toBe(-1);  // back where it fits on both: stays left
    expect(skullSide(20, 15, -1)).toBe(1);   // no room on the left
  });
});

describe('being sick', () => {
  const sick = (severe = false) => ({ since: T0, severe, doses: 0, cause: 'mess' as const });

  it('loses happiness faster (0.3 a minute, 0.6 when very sick)', () => {
    hatchedPet(ADULT, { sick: sick() });
    advance(10);
    expect(state.happy).toBeCloseTo(100 - (0.25 + 0.3) * 10);
    hatchedPet(ADULT, { sick: sick(true) });
    advance(10);
    expect(state.happy).toBeCloseTo(100 - (0.25 + 0.6) * 10);
  });

  it('gets very sick after 6 hours untreated', () => {
    hatchedPet(ADULT, { sick: sick() });
    advance(359);
    expect(state.sick!.severe).toBe(false);
    advance(2);
    expect(state.sick!.severe).toBe(true);
  });

  it('one dose of medicine cures it; very sick needs two', () => {
    hatchedPet(ADULT, { sick: sick() });
    expect(takeMedicine()).toBe('cured');
    expect(state.sick).toBeNull();
    hatchedPet(ADULT, { sick: sick(true) });
    expect(takeMedicine()).toBe('more');
    expect(state.sick).not.toBeNull();
    expect(takeMedicine()).toBe('cured');
    expect(state.sick).toBeNull();
  });
});
