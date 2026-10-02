// Types de dist-win.mjs (utilisés par les tests TypeScript, MC26-COORD-P-13).
import type { rmSync } from 'node:fs';

export interface DistWinEffects {
  run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => { status: number | null };
  probe: (cmd: string, args: string[]) => { status: number | null };
  rm: typeof rmSync;
  readFile: (path: string) => string;
  error: (message: string) => void;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
}

export declare const UNPACKED: 'release/win-unpacked';
/** Séquence de `npm run dist:win` : construction, suppression du dossier dépaqueté, electron-builder, inspection, retrait de l'installateur refusé. */
export declare function distWin(fx: DistWinEffects): number;
