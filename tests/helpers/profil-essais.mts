/**
 * Profil d'exécution de la suite Vitest, choisi par `vitest.config.mts`.
 *
 * Deux profils :
 *   - « normal » : la configuration d'avant, strictement inchangée (Linux, macOS ; Windows sur demande) ;
 *   - « lent » : choisi seul sous Windows (`win32`), jamais ailleurs sans demande explicite (`POS_TEST_PROFIL=lent`).
 *
 * Constats (journaux de la recette Windows hébergée, GitHub Actions `windows-2022`, 4 cœurs, run 38751321900,
 * 2026-10-15) : `sync-conflicts` dure 1047 s pour 73 essais (~14 s chacun, ~1 s sous Linux) ; 17 dépassements de
 * « 20000ms », 3 de « 120000ms », 1 de « 180000ms » et 1 crochet de « 10000ms ».
 *
 * Mesuré sous Linux (2026-10-15, sans toucher au produit) :
 *   - scrypt n'y joue pas : aucune dérivation dans `sync-conflicts`, `copies-v2`, `extensions-writes`, `sync-pull-filtre`
 *     (une seule dans `sync-relance-lk3`) ; les dérivations sont dans des fichiers de coffre et de sauvegarde absents des échecs ;
 *   - SQLite tourne en `synchronous = FULL`, journal `DELETE` (`src/backend/db/sqlite.ts`) : `strace` compte 330 `fsync`
 *     pour le premier essai de `sync-conflicts`, 856 pour le plus lourd (E15f).
 *
 * Hypothèse partielle, valable pour `sync-conflicts` seulement : la latence des écritures durables. Injecter 35 ms à
 * chaque `fsync` sous Linux (un processus, aucune charge parallèle) y redonne les durées de Windows (13 à 18 s par essai,
 * 1191 s pour les 73, 1047 s relevées) et la même famille d'échecs sous 20 s (EC-56, MC15-K, MC19-K…). Les 35 ms sont
 * déduits de ces durées, pas mesurés sous Windows. Ce modèle n'explique PAS les autres fichiers : sous la même émulation
 * (relecture indépendante), `sync-relance-lk3` E21 dure 104 s et L20 138 s, sous leurs délais d'origine (120 s, 180 s),
 * alors que Windows les a fait échouer ; `extensions-writes` « épuisement » demande un rapport Windows/Linux d'au moins 28.
 * Pour ces fichiers, la cause (Defender, création de processus, création et suppression des journaux SQLite, disque
 * partagé…) reste ouverte.
 *
 * Hors de portée de ce profil, défaut à traiter dans le produit : `sync-relance-lk3` L20 (LK3-5) échoue sous Windows sur
 * `{ ok: false, …(7) }` au lieu de `{ ok: true, sent: 205 }`. Ce n'est pas le délai de l'essai mais celui du produit :
 * 30 s par requête au point (`pointRequest`, `src/backend/modules/sync/service.ts`), dépassé par l'envoi d'un lot de 200
 * opérations sur un disque lent. Rejoué sous Linux avec ce profil et 150 ms injectés par `fsync` (2026-10-16) : L20
 * échoue à 404 s, sous son délai majoré (600 s), avec la même forme d'échec que sous Windows (`{ ok: false, …(7) }` ; cette forme est commune à tous les échecs de `sync.syncNow` et ne distingue pas, seule, le délai du produit) ; la relecture
 * indépendante a lu le message du produit : « Le point n’a pas répondu à temps : Aucune réponse complète dans le délai de
 * 30 s. ». Aucun réglage d'essai ne le corrige ni ne doit le masquer : L20 restera en échec sous Windows avec ce profil.
 * Renvoyé au chantier sync-timeout (délai, taille de lot : décision humaine).
 *
 * Hypothèse non vérifiable sous Linux : le crochet de 10 s dépassé (`extension-active-content`) viendrait des processus
 * Windows lancés par une création d'espace (`whoami` ; PowerShell et CIM ; `icacls` par dossier : `src/backend/util/acl.ts`),
 * les deux premiers une fois par processus, donc payés par le premier crochet de chaque fichier d'essai.
 *
 * Réponse du profil lent, sans rien affaiblir des vérifications :
 *   - tous les délais de la suite sont multipliés par `echelle` (plafonnés, `PLAFOND_MAJORE_MS`) : ceux de la configuration
 *     (essai, crochet, arrêt, `expect.poll`) et ceux écrits dans les essais (`vitest-echelle.ts`, `runner-echelle.ts`, sans
 *     toucher aux fichiers d'essai) ; seul le plafond de temps grandit, aucune assertion ne change ;
 *   - le nombre de processus vaut min(4, cœurs, mémoire / 2 Gio) : 4 sur le poste hébergé (comme avant), moins sur un poste à moins de 4 cœurs ou de 8 Gio (`POS_TEST_WORKERS` le remplace) ; le Vitest imbriqué de
 *     `formats-matrix` n'en prend que 2 (il tourne déjà dans un processus de la suite).
 * Aucun paramètre de production n'est modifié : ni scrypt (N = 2^17), ni `synchronous`, ni les ACL, ni les délais du produit.
 *
 * Réglages (variables d'environnement, lues à la configuration ; sans effet hors profil lent, sauf `POS_TEST_PROFIL`) :
 *   POS_TEST_PROFIL=normal|lent   force un profil (`normal` sur un Windows rapide ; `lent` pour émuler Windows sous Linux) ;
 *   POS_TEST_ECHELLE=<nombre ≥ 1>   remplace l'échelle des délais (6 par défaut) ;
 *   POS_TEST_WORKERS=<entier ≥ 1>   remplace le nombre de processus.
 * Une valeur invalide arrête la configuration avec un message en français, jamais ignorée.
 *
 * Valider. Sous Windows : `node node_modules/vitest/vitest.mjs run` (aucun réglage). Pour départager latence et charge
 * parallèle, comparer la durée d'un essai de `sync-conflicts` lancé seul (`run tests/integration/sync-conflicts.test.ts -t C4`)
 * à celle du même essai avec trois autres fichiers lourds en même temps (`copies-v2`, `sync-relance-lk3`, `extensions-writes`).
 * Sous Linux, émulation pour `sync-conflicts` : E15f dure ~35 s ainsi, échoue à 20 s sans le profil et passe avec :
 * `POS_TEST_PROFIL=lent strace -f --seccomp-bpf -e trace=fsync -e inject=fsync:delay_enter=35000 -o /dev/null npx vitest run tests/integration/sync-conflicts.test.ts -t E15f`.
 * Essais du profil lui-même : `npx vitest run --config tests/helpers/vitest.profil-essais.config.mts`.
 */
import { availableParallelism, totalmem } from 'node:os';
import { majorer } from './echelle-delais.mjs';

export type NomProfil = 'normal' | 'lent';

/** Machine décrite par ses seules caractéristiques utiles : injectable pour vérifier chaque cas sans la changer. */
export interface Machine {
  plateforme: NodeJS.Platform;
  coeurs: number;
  /** Mémoire vive totale, en octets. */
  memoire: number;
  env: Readonly<Record<string, string | undefined>>;
}

export interface ProfilEssais {
  nom: NomProfil;
  /** Multiplicateur des délais (1 = inchangé). */
  echelle: number;
  /** Nombre de processus ; `undefined` : défaut de Vitest (cœurs - 1). */
  maxWorkers: number | undefined;
  testTimeout: number;
  /** `undefined` : défaut de Vitest (10 s). */
  hookTimeout: number | undefined;
  /** `undefined` : défaut de Vitest (10 s). */
  teardownTimeout: number | undefined;
  /** Délai par défaut de `expect.poll` ; `undefined` : défaut de Vitest (1 s). */
  pollTimeout: number | undefined;
}

/** Délais de la configuration historique et défauts de Vitest 5, point de départ de l'échelle. */
export const DELAIS = { test: 20_000, crochet: 10_000, arret: 10_000, attente: 1_000 } as const;

/**
 * Échelle des délais du profil lent. Choisie sur `sync-conflicts` seulement : sous l'émulation à 35 ms par `fsync`, son
 * essai le plus lent dure 33 s, contre 20 s de délai d'origine et 120 s une fois majoré. Aucune marge n'est démontrée
 * pour les autres fichiers en échec sous Windows (voir l'en-tête) : s'il reste des dépassements de délai d'essai,
 * relancer avec `POS_TEST_ECHELLE` (sans changer le code) ; un échec par délai du produit n'est pas de ce ressort.
 */
export const ECHELLE_LENT = 6;

/** Mémoire réservée à un processus d'essai (Node + produit + une dérivation scrypt de 128 Mio) pour borner le parallélisme. */
const MEMOIRE_PAR_PROCESSUS = 2 * 1024 ** 3;

/** Processus au plus (borne historique du réglage Windows). */
const PROCESSUS_MAX = 4;

/** Processus du Vitest imbriqué de `formats-matrix` (il tourne déjà dans un processus de la suite). */
const PROCESSUS_IMBRIQUE = 2;

export function machineCourante(): Machine {
  return { plateforme: process.platform, coeurs: availableParallelism(), memoire: totalmem(), env: process.env };
}

function nombre(env: Machine['env'], nom: string, minimum: number, entier: boolean): number | undefined {
  const brut = env[nom];
  if (brut === undefined || brut === '') return undefined;
  const valeur = Number(brut);
  if (!Number.isFinite(valeur) || valeur < minimum || (entier && !Number.isInteger(valeur))) {
    throw new Error(`${nom} doit être ${entier ? 'un entier' : 'un nombre'} supérieur ou égal à ${minimum} (reçu « ${brut} »).`);
  }
  return valeur;
}

/** Nom du profil : explicite (`POS_TEST_PROFIL`), sinon « lent » sous Windows seulement. */
export function nomProfil(machine: Machine = machineCourante()): NomProfil {
  const demande = machine.env.POS_TEST_PROFIL;
  if (demande === 'normal' || demande === 'lent') return demande;
  if (demande !== undefined && demande !== '') throw new Error(`POS_TEST_PROFIL vaut « normal » ou « lent » (reçu « ${demande} »).`);
  return machine.plateforme === 'win32' ? 'lent' : 'normal';
}

export function profilEssais(machine: Machine = machineCourante()): ProfilEssais {
  if (nomProfil(machine) === 'normal') {
    // Configuration d'avant, à l'identique : 4 processus au plus sous Windows seulement, défaut de Vitest ailleurs.
    return {
      nom: 'normal',
      echelle: 1,
      maxWorkers: machine.plateforme === 'win32' ? PROCESSUS_MAX : undefined,
      testTimeout: DELAIS.test,
      hookTimeout: undefined,
      teardownTimeout: undefined,
      pollTimeout: undefined,
    };
  }
  const echelle = nombre(machine.env, 'POS_TEST_ECHELLE', 1, false) ?? ECHELLE_LENT;
  const parMemoire = Math.max(1, Math.floor(machine.memoire / MEMOIRE_PAR_PROCESSUS));
  const calcules = Math.max(1, Math.min(PROCESSUS_MAX, machine.coeurs, parMemoire));
  const imbrique = machine.env.FORMATS_PROOF_REPORT !== undefined; // Vitest lancé par `formats-matrix`
  const demandes = nombre(machine.env, 'POS_TEST_WORKERS', 1, true) ?? calcules;
  return {
    nom: 'lent',
    echelle,
    maxWorkers: Math.min(demandes, imbrique ? PROCESSUS_IMBRIQUE : Infinity),
    testTimeout: majorer(DELAIS.test, echelle),
    hookTimeout: majorer(DELAIS.crochet, echelle),
    teardownTimeout: majorer(DELAIS.arret, echelle),
    pollTimeout: majorer(DELAIS.attente, echelle),
  };
}
