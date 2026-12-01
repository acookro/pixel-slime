// Shared setup for the unit tests: a hatched pet with a frozen clock.
import { vi } from 'vitest';
import { STAGES } from '../../src/config.ts';
import { setState, newState, applyElapsedTime, session, state, type State } from '../../src/state.ts';
import { pet } from '../../src/pet.ts';

export const T0 = 1_700_000_000_000;

// A hatched Mochi that is ageMin minutes old, with full stats unless
// overridden. The clock is frozen at T0 until advance() moves it.
export function hatchedPet(ageMin = 0, overrides: Partial<State> = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  const stage = STAGES.find(s => ageMin < s.until)!.key;
  setState({
    ...newState(),
    phase: 'pet', variant: 'mochi', color: 'moss', stage,
    bornAt: T0 - ageMin * 60000, lastSeen: T0,
    hunger: 100, happy: 100, energy: 100,
    ...overrides
  });
  pet.action = null;
  session.announce = { text: '', until: 0 };
  session.grow = null;
  session.hatchStart = null;
  return state;
}

// Moves the clock forward and lets the game catch up, like a tick (or
// reopening the page after being away)
export function advance(minutes: number) {
  vi.setSystemTime(Date.now() + minutes * 60000);
  applyElapsedTime();
}

// The last thing the pet said
export const said = () => session.announce.text;
