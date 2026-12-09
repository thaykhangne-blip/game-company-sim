/**
 * Typed boundary for the existing JavaScript game engine.
 * These are deliberately narrow contracts, not a second serialized save model.
 * The canonical schema remains in src/state.js and src/storage.js.
 */
export interface GameStateSummary {
  d: number;
  cash: number;
  ph: number;
  g: { n: string; [field: string]: unknown } | null;
  sat: number;
  hype: number;
  ui: Record<string, unknown>;
  [field: string]: unknown;
}

export interface LegacyRuntime {
  S: GameStateSummary | undefined;
  speed: number;
  tab: string;
  modalOpen: boolean;
  timer: ReturnType<typeof setInterval> | null;
  saveProtection: unknown;
}

/** Future UI adapters subscribe to changes; do not clone the engine's state. */
export type GameStateListener = (state: Readonly<GameStateSummary>) => void;
