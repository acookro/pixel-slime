// Petting: a little happiness per pet, limited per hour; too many taps in a
// row annoy it.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { PET } from '../../src/config.ts';
import { state, session } from '../../src/state.ts';
import { stroke } from '../../src/petting.ts';
import { hatchedPet, T0 } from './helpers.ts';

afterEach(() => { vi.useRealTimers(); });

const ADULT = 3000;   // minutes old
const fresh = () => { hatchedPet(ADULT, { happy: 50 }); session.strokes = []; };
// Pets spaced out enough not to annoy it
const slowly = (n: number, from = T0) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(stroke(from + i * PET.annoyMs));
  return out;
};

describe('petting', () => {
  it('makes it a little happier', () => {
    fresh();
    expect(stroke(T0)).toBe('happy');
    expect(state.happy).toBe(50 + PET.happy);
  });

  it(`helps for ${PET.perHour} pets an hour, then it just enjoys it`, () => {
    fresh();
    const results = slowly(PET.perHour + 2);
    expect(results.filter(r => r === 'happy')).toHaveLength(PET.perHour);
    expect(results.slice(PET.perHour)).toEqual(['enough', 'enough']);
    expect(state.happy).toBe(50 + PET.happy * PET.perHour);
  });

  it('helps again an hour after the first pets', () => {
    fresh();
    slowly(PET.perHour);
    expect(stroke(T0 + 3600000)).toBe('happy');
  });

  it(`gets annoyed by more than ${PET.annoyAfter} taps in a row`, () => {
    fresh();
    const results = [];
    for (let i = 0; i <= PET.annoyAfter; i++) results.push(stroke(T0 + i * 200));
    expect(results.at(-1)).toBe('annoyed');
    expect(results.slice(0, -1)).not.toContain('annoyed');
    // it got the happiness from the first few, then lost some
    expect(state.happy).toBe(50 + PET.happy * PET.annoyAfter + PET.annoyHappy);
    // and it starts counting again afterwards
    expect(stroke(T0 + 2000)).not.toBe('annoyed');
  });

  it('does not mind taps spread out over time', () => {
    fresh();
    expect(slowly(20)).not.toContain('annoyed');
  });
});
