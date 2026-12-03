import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Built to ./dist, then shipped one level up (see package.json "build").
// Relative base so the experiment works from any sub-path on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
});
