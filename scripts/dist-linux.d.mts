// Types de dist-linux.mjs (utilisés par les tests TypeScript, MC26-COORD-P-13).
import type { rmSync } from 'node:fs';

export interface DistLinuxEffects {
  run: (cmd: string, args: string[]) => { status: number | null };
  rm: typeof rmSync;
  /** Environnement lu pour le paquet de recette (`POS_DIST_RECETTE=1`) ; défaut : `process.env`. */
  env?: Record<string, string | undefined>;
}

export declare const OUT: 'release/linux-unpacked';
/** Séquence de `npm run dist:linux` : construction, suppression du dossier dépaqueté, electron-builder, inspection. */
export declare function distLinux(argv: string[], fx: DistLinuxEffects): number;
