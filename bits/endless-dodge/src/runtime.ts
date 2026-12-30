// The slice of the plethora-bit@2 runtime this Bit uses.
export interface Insets { top: number; right: number; bottom: number; left: number }

export interface Ctx {
  width: number; height: number; dpr: number; nativeDpr: number;
  safeArea: Insets; contentSafeArea?: Insets;
  capabilities: Record<string, boolean>;
  createCanvas(o?: object): HTMLCanvasElement;
  createRoot(o?: object): HTMLElement;
  listen(t: EventTarget, name: string, fn: (e: any) => void, o?: object): () => void;
  onResize(fn: () => void, o?: { immediate?: boolean }): () => void;
  onDestroy(fn: () => void): void;
  markVisualReady(reason?: string): void;
  importModule(name: string, version: string): Promise<any>;
  loadFont(family: string, name: string, version: string, o?: object): Promise<unknown>;
  storage: { get(k: string): any; set(k: string, v: unknown): void };
  tune?: { number(id: string): number | undefined };
  music: {
    unlock(): Promise<unknown>;
    play(o: object): unknown;
    stop(o?: object): void;
    setIntensity(v: number, o?: object): void;
    setVolume(v: number, o?: object): void;
    sting(name: string, o?: object): Promise<unknown>;
  };
  platform: {
    ready(): void; start(): void; interact(): void;
    milestone(name: string, p?: object): void; fail(p?: object): void;
    error(p?: object): void; haptic(kind: string): void;
  };
  game: {
    loop(o: {
      maxDeltaMs?: number; update(dtMs: number): void; onResume?(): void;
    }): unknown;
    score(): {
      set(v: number): void; reset(): void;
      submit(channel: string, o?: object): Promise<unknown>;
      rank(channel: string, o?: object): Promise<{ viewerRank: { value: number } | null }>;
    };
  };
}

export type Three = typeof import('three');
