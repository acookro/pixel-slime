import { defineConfig } from 'vite';

// The game is published to GitHub Pages at https://acookro.github.io/pixel-slime/.
// A relative base makes the built files work from that sub-folder, and
// from the root too (vite preview, which the browser tests use).
export default defineConfig({
  base: './'
});
