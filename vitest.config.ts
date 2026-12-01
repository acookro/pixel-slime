import { defineConfig } from 'vitest/config';

// Unit tests: the game's rules, run against the real modules in a
// simulated browser (jsdom), with a fake clock.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts']
  }
});
