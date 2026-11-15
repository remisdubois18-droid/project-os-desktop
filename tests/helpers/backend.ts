/** Outils de test : application backend réelle sur un dossier temporaire. */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackendApp, type BackendAppOptions } from '../../src/backend/app/backend-app';
import { removeTreeSync } from '../../src/backend/util/files';

export interface TestEnv {
  root: string;
  settingsDir: string;
  workspacesDir: string;
  makeApp(overrides?: Partial<BackendAppOptions>): BackendApp;
  cleanup(): void;
}

export function testEnv(): TestEnv {
  const root = mkdtempSync(join(tmpdir(), 'pos-test-'));
  const apps: BackendApp[] = [];
  return {
    root,
    settingsDir: join(root, 'settings'),
    workspacesDir: join(root, 'workspaces'),
    makeApp(overrides = {}) {
      const app = new BackendApp({
        settingsDir: join(root, 'settings'),
        appName: 'Project OS',
        appVersion: '0.0.0-test',
        platform: process.platform,
        desktop: false,
        defaultWorkspacesDir: join(root, 'workspaces'),
        defaultUserName: 'Testeur',
        // Harnais seulement : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
        codeRequirement: 'off',
        ...overrides,
      });
      apps.push(app);
      return app;
    },
    cleanup() {
      for (const a of apps) a.dispose();
      // Pas de rmSync : sous le Node d'Electron (Windows, rejeu de la recette), il refuse les fichiers en lecture seule
      // que l'espace contient (magasin, versions). Reprises bornées pour un verrou passager (antivirus, indexation).
      retirerAvecReprises(root);
    },
  };
}

/** Essais de retrait d'un espace d'essai : 4 hors Windows (comportement d'avant) ; 8 sous Windows (D228-PORT-0, verrous plus longs). */
const ESSAIS_RETRAIT: Readonly<Record<'win32' | 'autre', number>> = { win32: 8, autre: 4 };

export interface OptionsRetrait {
  plateforme?: NodeJS.Platform;
  retirer?: (chemin: string) => void;
  /** Pause en millisecondes (blocante) ; injectable pour les essais. */
  attendre?: (ms: number) => void;
}

/**
 * Retire le dossier d'un espace d'essai (`removeTreeSync`, qui lève les attributs de lecture seule), avec des reprises
 * bornées : pause de 100 ms × numéro d'essai. Sous Windows, un verrou passager (antivirus, indexation) sur les fichiers
 * SQLite tout juste fermés dure plus longtemps que les 0,6 s d'avant : huit essais ; ailleurs, quatre (comportement d'avant).
 */
export function retirerAvecReprises(root: string, options: OptionsRetrait = {}): void {
  const max = (options.plateforme ?? process.platform) === 'win32' ? ESSAIS_RETRAIT.win32 : ESSAIS_RETRAIT.autre;
  const retirer = options.retirer ?? removeTreeSync;
  const attendre = options.attendre ?? ((ms: number) => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms));
  for (let attempt = 1; ; attempt++) {
    try {
      retirer(root);
      return;
    } catch (e) {
      if (attempt >= max) throw e;
      attendre(100 * attempt);
    }
  }
}
