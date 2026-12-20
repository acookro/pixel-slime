// Shared setup for the unit tests: a hatched pet with a frozen clock.
import { vi } from 'vitest';
import { STAGES } from '../../src/config.ts';
import { setState, newState, applyElapsedTime, scheduleBedtime, session, state, type State } from '../../src/state.ts';
import { pet } from '../../src/pet.ts';

// A time of day on the test's first day, on the local clock (bedtimes go
// by the local clock, so tests must not depend on the time zone).
// dayTime(9) is 9 am, dayTime(22, 30) is 10:30 pm, dayTime(8 + 24) is
// 8 am the next day.
export const dayTime = (hour: number, min = 0) => new Date(2023, 10, 14, hour, min).getTime();
// The tests start at 9 in the morning, so the first bedtime is hours away
export const T0 = dayTime(9);
export const HOUR = 60;   // minutes

// A hatched Mochi that is ageMin minutes old, with full stats unless
// overridden. The clock is frozen at `start` (9 am) until advance() moves it.
export function hatchedPet(ageMin = 0, overrides: Partial<State> = {}, start = T0) {
  vi.useFakeTimers();
  vi.setSystemTime(start);
  const stage = STAGES.find(s => ageMin < s.until)!.key;
  setState({
    ...newState(),
    phase: 'pet', variant: 'mochi', color: 'moss', stage,
    bornAt: start - ageMin * 60000, lastSeen: start,
    hunger: 100, happy: 100, energy: 100,
    bedtimeAt: scheduleBedtime(start, stage),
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
