// Types de dist-linux.mjs (utilisés par les tests TypeScript, MC26-COORD-P-13).
import type { rmSync } from 'node:fs';

export interface DistLinuxEffects {
  run: (cmd: string, args: string[]) => { status: number | null };
  rm: typeof rmSync;
}

export declare const OUT: 'release/linux-unpacked';
/** Séquence de `npm run dist:linux` : construction, suppression du dossier dépaqueté, electron-builder, inspection. */
export declare function distLinux(argv: string[], fx: DistLinuxEffects): number;
