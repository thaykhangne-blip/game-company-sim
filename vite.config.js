import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import adapter from '@sveltejs/adapter-static';

// Keep an empty base for normal hosting. Set BASE_PATH=/game-company-sim when
// deploying to a GitHub Pages repository subpath; do not include a trailing /.
export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ pages: 'build', assets: 'build' }),
      paths: { base: process.env.BASE_PATH || '' }
    })
  ]
});
