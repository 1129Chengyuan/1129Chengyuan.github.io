import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' makes every asset URL relative, so the build works on GitHub Pages
// whatever the repository is called (user site or project site).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1400, // three.js alone is ~700 kB
    // the park (index.html) and the standalone hero diorama (hero.html)
    rollupOptions: { input: { main: 'index.html', hero: 'hero.html' } },
  },
});
