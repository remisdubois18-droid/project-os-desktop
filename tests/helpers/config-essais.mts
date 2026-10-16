/**
 * Construction de la configuration Vitest à partir du profil d'exécution (`profil-essais.mts`). `vitest.config.mts` ne
 * fait que l'appeler ; les configurations de vérification de ce dossier l'appellent de même avec leurs propres fichiers,
 * pour éprouver exactement la configuration livrée.
 */
import type { ViteUserConfig } from 'vitest/config';
import type { ProfilEssais } from './profil-essais.mjs';

/** Fichiers d'essai de la suite (chemins relatifs à la racine) : la liste d'avant le profil, à l'identique. */
export const INCLUDE: readonly string[] = ['tests/unit/**/*.test.ts', 'tests/unit-web/**/*.test.ts', 'tests/integration/**/*.test.ts'];

/**
 * Essais du profil lui-même (`profil-essais.test.ts`) : hors de la suite, pour que la configuration hors Windows reste
 * strictement celle d'avant. Lancés par `tests/helpers/vitest.profil-essais.config.mts`.
 */
export const INCLUDE_PROFIL: readonly string[] = ['tests/helpers/**/*.test.ts'];

/** Exécuteur du profil lent (API du contexte d'un essai), chemin relatif à la racine. */
export const RUNNER_LENT = 'tests/helpers/runner-echelle.ts';

export interface OptionsConfig {
  /** Dossier du dépôt : repère de `tests/helpers/vitest-echelle.ts`. */
  racine: string;
  /** Fichiers d'essai ; la suite complète par défaut. */
  include?: readonly string[];
}

const normaliser = (chemin: string): string => chemin.replaceAll('\\', '/').replace(/\/+$/, '');

/**
 * Greffon Vite du profil lent : tout `import … from 'vitest'` d'un fichier du dépôt (essais, aides, préparation,
 * exécuteur) est redirigé vers `tests/helpers/vitest-echelle.ts`, qui majore les délais écrits dans les essais. Les
 * fichiers de `node_modules` et le substitut lui-même gardent le vrai Vitest.
 */
export function greffonEchelle(racine: string) {
  const dossier = normaliser(racine).toLowerCase();
  const substitut = `${normaliser(racine)}/tests/helpers/vitest-echelle.ts`;
  return {
    name: 'project-os:echelle-delais',
    enforce: 'pre' as const,
    resolveId(source: string, importer: string | undefined): string | null {
      if (source !== 'vitest' || importer === undefined) return null;
      const origine = normaliser(importer).toLowerCase();
      if (origine.includes('/node_modules/') || origine === substitut.toLowerCase() || !origine.startsWith(`${dossier}/`)) return null;
      return substitut;
    },
  };
}

export function construireConfig(profil: ProfilEssais, options: OptionsConfig): ViteUserConfig {
  const commun = {
    include: [...(options.include ?? INCLUDE)],
    setupFiles: ['tests/setup-tmpdir.ts'],
    environment: 'node' as const,
    pool: 'forks' as const,
    testTimeout: profil.testTimeout,
    ...(profil.hookTimeout === undefined ? {} : { hookTimeout: profil.hookTimeout }),
    ...(profil.teardownTimeout === undefined ? {} : { teardownTimeout: profil.teardownTimeout }),
    ...(profil.pollTimeout === undefined ? {} : { expect: { poll: { timeout: profil.pollTimeout } } }),
    // Chaque worker écrit dans SQLite avec synchronous FULL. Sur Windows, une concurrence
    // bornée évite de saturer le disque pendant les essais de 500 appels des extensions.
    maxWorkers: profil.maxWorkers,
    // `--expose-gc` : les essais de borne mémoire (CH-100, exports en flux) forcent la collecte entre
    // deux mesures pour lire l'ensemble vivant réel au lieu du déchet non encore recyclé.
    execArgv: ['--disable-warning=ExperimentalWarning', '--expose-gc'],
  };
  if (profil.nom === 'normal') return { test: commun };
  return {
    plugins: [greffonEchelle(options.racine)],
    test: {
      ...commun,
      runner: RUNNER_LENT,
      // `env` est lu par `vitest-echelle.ts` et `runner-echelle.ts` ; il est transmis aussi au Vitest imbriqué de
      // `formats-matrix` (même échelle des deux côtés).
      env: { POS_TEST_ECHELLE: String(profil.echelle) },
    },
  };
}
