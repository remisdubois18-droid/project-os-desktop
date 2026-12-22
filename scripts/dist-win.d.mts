// Types de dist-win.mjs (utilisés par les tests TypeScript, MC26-COORD-P-13).
import type { rmSync } from 'node:fs';

/** Résultat d'un processus lancé (forme de `spawnSync`) : accepté seulement avec un statut 0 sans `error` ni `signal` (issue #8). */
export interface DistWinRunResult {
  status: number | null;
  error?: unknown;
  signal?: string | null;
}

export interface DistWinEffects {
  run: (cmd: string, args: string[], env?: NodeJS.ProcessEnv) => DistWinRunResult;
  probe: (cmd: string, args: string[]) => DistWinRunResult;
  rm: typeof rmSync;
  /** Copie de la liste des composants livrés à côté de l'installateur (EFC-06). */
  copy: (from: string, to: string) => void;
  readFile: (path: string) => string;
  error: (message: string) => void;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
}

export declare const UNPACKED: 'release/win-unpacked';
/**
 * Séquence de `npm run dist:win` : version de package.json contrôlée (forme, version déjà remise), construction,
 * suppression du dossier dépaqueté et de l'installateur précédents (electron-builder refusé si un retrait résiste),
 * electron-builder, inspection ; installateur retiré à toute sortie non nulle après le début d'electron-builder (PKG-1).
 * Échec fermé (issue #8) : exception d'un effet, résultat avec `error` ou `signal`, retrait refusé ; code d'échec entier
 * positif rendu tel quel (code NTSTATUS d'un plantage sous Windows compris), 1 sinon.
 */
export declare function distWin(fx: DistWinEffects): number;
