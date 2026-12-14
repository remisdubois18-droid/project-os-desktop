/**
 * Construction de la configuration Vitest à partir du profil d'exécution (`profil-essais.mts`). `vitest.config.mts` ne
 * fait que l'appeler ; les configurations de vérification de ce dossier l'appellent de même avec leurs propres fichiers,
 * pour éprouver exactement la configuration livrée.
 */
import { configDefaults, type ViteUserConfig } from 'vitest/config';
import type { ProfilEssais } from './profil-essais.mjs';

/** Fichiers d'essai de la suite (chemins relatifs à la racine) : la liste d'avant le profil, à l'identique. */
export const INCLUDE: readonly string[] = ['tests/unit/**/*.test.ts', 'tests/unit-web/**/*.test.ts', 'tests/integration/**/*.test.ts'];

/**
 * Essais du profil lui-même (`profil-essais.test.ts`) : hors de la suite, pour que la configuration hors Windows reste
 * strictement celle d'avant. Lancés par `tests/helpers/vitest.profil-essais.config.mts`.
 */
export const INCLUDE_PROFIL: readonly string[] = ['tests/helpers/**/*.test.ts'];

/**
 * Suite rapide (US-024, `npm run test:rapide`, quelques minutes) : noyau et interface (`tests/unit`, `tests/unit-web`) sauf
 * les fichiers de robustesse les plus longs, plus les essais d'API des parcours principaux (espace, méthodes, projets,
 * documents, réunions, risques, budget, portefeuille, décisions, recherche, personnes, corbeille, coffre, sauvegarde).
 * Elle ne remplace pas la suite complète (`npm test`), seule preuve avant fusion.
 */
export const INCLUDE_RAPIDE: readonly string[] = [
  'tests/unit/**/*.test.ts',
  'tests/unit-web/**/*.test.ts',
  ...[
    'workspace', 'workspace-lock', 'methods', 'studio', 'project-migration', 'documents', 'documents-dossier-accueil',
    'meetings', 'meetings-merge', 'risks', 'finance', 'portfolio', 'demandes-programmes-arbitrages', 'registre-decisions',
    'recherche-plein-texte', 'd319-fiches-personnes', 'res-pers-personnes', 'a4-corbeille', 'a5-projet-corbeille-api',
    'assistant-ia-actions', 'history-amont', 'vault', 'backup-restore-dossier-cree', 'backup-export-clair', 'sm17-creation-projet',
  ].map((nom) => `tests/integration/${nom}.test.ts`),
];

/**
 * Hors de la suite rapide, gardés dans la suite complète : chacun dure de 11 s à 90 s seul (mesure du 2026-12-14, 4 cœurs).
 * `formats-matrix` relance lui-même les fichiers de preuve des formats dans un Vitest imbriqué ; les fichiers du coffre et
 * du chiffrement des sauvegardes paient chacun plusieurs dérivations scrypt volontairement coûteuses (le parcours du
 * coffre reste dans la suite rapide par `tests/integration/vault.test.ts`).
 */
export const EXCLURE_RAPIDE: readonly string[] = [
  'tests/unit/formats-matrix.test.ts',
  'tests/unit/formats-robustesse-7.test.ts',
  'tests/unit/formats-robustesse-8.test.ts',
  'tests/unit/controle-chevauchements-portee.test.ts',
  'tests/unit/appvault.test.ts',
  'tests/unit/backup-posenc.test.ts',
  'tests/unit/vault-migration.test.ts',
  'tests/unit/vault-throttle.test.ts',
  'tests/unit/corr-audit-47-nom-piece.test.ts',
];

/** Exécuteur du profil lent (API du contexte d'un essai), chemin relatif à la racine. */
export const RUNNER_LENT = 'tests/helpers/runner-echelle.ts';

export interface OptionsConfig {
  /** Dossier du dépôt : repère de `tests/helpers/vitest-echelle.ts`. */
  racine: string;
  /** Fichiers d'essai ; la suite complète par défaut. */
  include?: readonly string[];
  /** Fichiers écartés en plus des exclusions par défaut de Vitest ; aucun par défaut (configuration inchangée). */
  exclude?: readonly string[];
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
    ...(options.exclude === undefined ? {} : { exclude: [...configDefaults.exclude, ...options.exclude] }),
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
