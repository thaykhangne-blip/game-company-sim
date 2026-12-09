<script lang="ts">
  import { onMount } from 'svelte';
  import { bootLegacyGame } from '$lib/engine/bootstrap';

  let startupError = $state<string>('');

  onMount(() => {
    // The simulation and its DOM-rendering compatibility layer only run after
    // hydration. Never import main.js during server-side rendering/prerender.
    let active = true;
    bootLegacyGame().catch((error: unknown) => {
      console.error('Gacha Tycoon could not initialize', error);
      if (active) startupError = 'The game could not start. Refresh the page to try again; your saved data has not been cleared.';
    });
    return () => { active = false; };
  });
</script>

<!-- These stable host elements are the compatibility boundary. Retaining
     their IDs preserves existing game UI, global actions, and scroll behavior
     while individual workspaces are incrementally converted to Svelte. -->
<div id="top"></div>
<nav id="nav" aria-label="Game workspace"></nav>
<div id="hint"></div>
<div id="wrap">
  <main id="main" aria-label="Workspace content"></main>
  <aside id="side" hidden><div class="c" id="feed"></div></aside>
</div>
<div id="md" hidden></div>
<div id="advisor-chat-root"></div>

{#if startupError}
  <p role="alert" style="padding: 1rem; color: var(--bad);">{startupError}</p>
{/if}
