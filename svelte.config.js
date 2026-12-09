import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// The game is self-contained and runs in the browser after hydration.
const base = process.env.BASE_PATH || '';
if (base && (!base.startsWith('/') || base.endsWith('/'))) {
  throw new Error('BASE_PATH must start with / and have no trailing slash');
}

export default {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ pages: 'build', assets: 'build' }),
    paths: { base }
  }
};
