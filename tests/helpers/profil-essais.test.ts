/**
 * Profil d'exécution de la suite (`profil-essais.mts`, `config-essais.mts`, `echelle-delais.mts`, `vitest-echelle.ts`,
 * `runner-echelle.ts`) : hors Windows la configuration reste celle d'avant ; sous Windows (ou sur demande), les délais —
 * y compris ceux écrits dans les essais — sont majorés, sans qu'aucune assertion soit affaiblie.
 *
 * Hors de la suite (la configuration hors Windows reste strictement celle d'avant) :
 * `npx vitest run --config tests/helpers/vitest.profil-essais.config.mts`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { INCLUDE_PROFIL, RUNNER_LENT, construireConfig, greffonEchelle } from './config-essais.mjs';
import { PLAFOND_MAJORE_MS, envelopper, envelopperPoll, majorer, majorerArguments, majorerAttente } from './echelle-delais.mjs';
import { DELAIS, ECHELLE_LENT, nomProfil, profilEssais, type Machine } from './profil-essais.mjs';

const RACINE = join(__dirname, '..', '..');
const GIO = 1024 ** 3;
const machine = (plateforme: NodeJS.Platform, extra: Partial<Machine> = {}): Machine => ({ plateforme, coeurs: 4, memoire: 16 * GIO, env: {}, ...extra });

/**
 * Configuration d'avant le profil (`vitest.config.mts` au commit 0608cca2), écrite en dur : la référence de « strictement
 * inchangé ». Ne jamais la dériver des constantes du profil.
 */
function configHistorique(plateforme: NodeJS.Platform) {
  return {
    test: {
      include: ['tests/unit/**/*.test.ts', 'tests/unit-web/**/*.test.ts', 'tests/integration/**/*.test.ts'],
      setupFiles: ['tests/setup-tmpdir.ts'],
      environment: 'node',
      pool: 'forks',
      maxWorkers: plateforme === 'win32' ? 4 : undefined,
      testTimeout: 20_000,
      execArgv: ['--disable-warning=ExperimentalWarning', '--expose-gc'],
    },
  };
}

describe('profil normal (hors Windows) : configuration d’avant, strictement', () => {
  for (const plateforme of ['linux', 'darwin'] as const) {
    it(`${plateforme} : ni échelle, ni limite de processus, ni délai de crochet`, () => {
      expect(profilEssais(machine(plateforme))).toStrictEqual({
        nom: 'normal',
        echelle: 1,
        maxWorkers: undefined,
        testTimeout: 20_000,
        hookTimeout: undefined,
        teardownTimeout: undefined,
        pollTimeout: undefined,
      });
    });

    it(`${plateforme} : la configuration construite est la configuration d’avant écrite en dur (fichiers compris)`, () => {
      expect(construireConfig(profilEssais(machine(plateforme)), { racine: RACINE })).toStrictEqual(configHistorique(plateforme));
    });
  }

  it('les essais du profil restent hors de la suite', () => {
    const { include } = construireConfig(profilEssais(machine('linux')), { racine: RACINE }).test as { include: string[] };
    expect(include.some((motif) => motif.startsWith('tests/helpers'))).toBe(false);
    expect(INCLUDE_PROFIL).toEqual(['tests/helpers/**/*.test.ts']);
  });

  it('jamais plus laxiste hors profil lent : échelle et nombre de processus demandés sont sans effet', () => {
    const profil = profilEssais(machine('linux', { env: { POS_TEST_ECHELLE: '10', POS_TEST_WORKERS: '1' } }));
    expect(profil).toMatchObject({ nom: 'normal', echelle: 1, maxWorkers: undefined, testTimeout: 20_000 });
  });

  it('Windows avec POS_TEST_PROFIL=normal : la configuration Windows d’avant (4 processus), écrite en dur', () => {
    const profil = profilEssais(machine('win32', { env: { POS_TEST_PROFIL: 'normal' } }));
    expect(construireConfig(profil, { racine: RACINE })).toStrictEqual(configHistorique('win32'));
  });
});

describe('profil lent (Windows, ou POS_TEST_PROFIL=lent)', () => {
  it('Windows hébergé (4 cœurs, 16 Gio) : échelle 6, 4 processus comme avant, délais majorés', () => {
    expect(nomProfil(machine('win32'))).toBe('lent');
    expect(profilEssais(machine('win32'))).toStrictEqual({
      nom: 'lent',
      echelle: ECHELLE_LENT,
      maxWorkers: 4,
      testTimeout: DELAIS.test * ECHELLE_LENT,
      hookTimeout: DELAIS.crochet * ECHELLE_LENT,
      teardownTimeout: DELAIS.arret * ECHELLE_LENT,
      pollTimeout: DELAIS.attente * ECHELLE_LENT,
    });
  });

  it('le parallélisme suit les cœurs, la mémoire (2 Gio par processus) et le plafond historique de 4', () => {
    const lent = (coeurs: number, memoire: number) => profilEssais(machine('win32', { coeurs, memoire })).maxWorkers;
    expect(lent(2, 16 * GIO)).toBe(2);
    expect(lent(1, 16 * GIO)).toBe(1);
    expect(lent(16, 64 * GIO)).toBe(4);
    expect(lent(8, 4 * GIO)).toBe(2);
    expect(lent(8, 1 * GIO)).toBe(1);
  });

  it('Linux avec POS_TEST_PROFIL=lent émule Windows (même profil que Windows, jamais le contraire par défaut)', () => {
    expect(profilEssais(machine('linux', { env: { POS_TEST_PROFIL: 'lent' } }))).toStrictEqual(profilEssais(machine('win32')));
  });

  it('réglages explicites : échelle et nombre de processus', () => {
    expect(profilEssais(machine('win32', { env: { POS_TEST_ECHELLE: '3' } }))).toMatchObject({ echelle: 3, testTimeout: 60_000, hookTimeout: 30_000, pollTimeout: 3_000 });
    expect(profilEssais(machine('win32', { env: { POS_TEST_WORKERS: '2' } }))).toMatchObject({ maxWorkers: 2 });
    expect(profilEssais(machine('win32', { env: { POS_TEST_ECHELLE: '1' } }))).toMatchObject({ echelle: 1, testTimeout: 20_000 });
  });

  it('une échelle démesurée ne dépasse jamais le plafond pour les délais de la configuration', () => {
    expect(profilEssais(machine('win32', { env: { POS_TEST_ECHELLE: '1000' } }))).toMatchObject({
      testTimeout: PLAFOND_MAJORE_MS,
      hookTimeout: PLAFOND_MAJORE_MS,
      teardownTimeout: PLAFOND_MAJORE_MS,
      pollTimeout: PLAFOND_MAJORE_MS,
    });
  });

  it('Vitest imbriqué de formats-matrix (FORMATS_PROOF_REPORT) : 2 processus au plus', () => {
    expect(profilEssais(machine('win32', { coeurs: 16, env: { FORMATS_PROOF_REPORT: 'x.json' } }))).toMatchObject({ maxWorkers: 2 });
    expect(profilEssais(machine('win32', { coeurs: 1, env: { FORMATS_PROOF_REPORT: 'x.json' } }))).toMatchObject({ maxWorkers: 1 });
    expect(profilEssais(machine('linux', { env: { FORMATS_PROOF_REPORT: 'x.json' } }))).toMatchObject({ nom: 'normal', maxWorkers: undefined });
  });

  it('un réglage invalide est refusé en français, jamais ignoré', () => {
    const avec = (env: Record<string, string>) => () => profilEssais(machine('win32', { env }));
    expect(avec({ POS_TEST_ECHELLE: '0.5' })).toThrow(/POS_TEST_ECHELLE doit être un nombre supérieur ou égal à 1/);
    expect(avec({ POS_TEST_ECHELLE: 'beaucoup' })).toThrow(/POS_TEST_ECHELLE/);
    expect(avec({ POS_TEST_WORKERS: '0' })).toThrow(/POS_TEST_WORKERS doit être un entier/);
    expect(avec({ POS_TEST_WORKERS: '2.5' })).toThrow(/POS_TEST_WORKERS doit être un entier/);
    expect(avec({ POS_TEST_PROFIL: 'rapide' })).toThrow(/POS_TEST_PROFIL vaut « normal » ou « lent »/);
  });
});

describe('configuration du profil lent', () => {
  const config = construireConfig(profilEssais(machine('win32')), { racine: RACINE });

  it('la configuration d’avant (mêmes fichiers), avec les délais majorés, l’échelle transmise, l’exécuteur et le greffon', () => {
    const historique = configHistorique('win32').test;
    expect(config.test).toStrictEqual({
      ...historique,
      testTimeout: 120_000,
      hookTimeout: 60_000,
      teardownTimeout: 60_000,
      expect: { poll: { timeout: 6_000 } },
      runner: 'tests/helpers/runner-echelle.ts',
      env: { POS_TEST_ECHELLE: '6' },
    });
    expect(RUNNER_LENT).toBe('tests/helpers/runner-echelle.ts');
    expect(existsSync(join(RACINE, RUNNER_LENT))).toBe(true);
    expect(config.plugins).toHaveLength(1);
  });
});

describe('greffon : seuls les fichiers du dépôt reçoivent le substitut de vitest', () => {
  const racine = 'C:\\depot\\project-os';
  const resolveId = greffonEchelle(racine).resolveId;
  const substitut = 'C:/depot/project-os/tests/helpers/vitest-echelle.ts';

  it('un essai, une aide ou un fichier de préparation du dépôt : substitut (séparateurs et casse de lecteur indifférents)', () => {
    expect(resolveId('vitest', 'C:/depot/project-os/tests/unit/x.test.ts')).toBe(substitut);
    expect(resolveId('vitest', 'c:\\depot\\project-os\\tests\\setup-tmpdir.ts')).toBe(substitut);
    expect(resolveId('vitest', 'C:/depot/project-os/tests/helpers/backend.ts')).toBe(substitut);
  });

  it('le substitut, node_modules, un importateur inconnu ou hors du dépôt, une autre source : vrai module', () => {
    expect(resolveId('vitest', substitut)).toBeNull();
    expect(resolveId('vitest', 'c:/DEPOT/project-os/tests/helpers/VITEST-echelle.ts')).toBeNull();
    expect(resolveId('vitest', 'C:/depot/project-os/node_modules/x/index.js')).toBeNull();
    expect(resolveId('vitest', undefined)).toBeNull();
    expect(resolveId('vitest', 'C:/ailleurs/tests/unit/x.test.ts')).toBeNull();
    expect(resolveId('vitest/config', 'C:/depot/project-os/tests/unit/x.test.ts')).toBeNull();
    expect(resolveId('node:fs', 'C:/depot/project-os/tests/unit/x.test.ts')).toBeNull();
  });
});

describe('plafond des délais majorés', () => {
  /** `timeout-minutes` de l'étape Vitest de la recette Windows, lu dans le workflow. */
  function minutesEtapeVitest(): number {
    const lignes = readFileSync(join(RACINE, '.github', 'workflows', 'recette-windows.yml'), 'utf8').split(/\r?\n/);
    const debut = lignes.findIndex((l) => /^\s*- name: Unit and integration tests\s*$/.test(l));
    if (debut < 0) throw new Error('Étape « Unit and integration tests » introuvable dans recette-windows.yml : mettre à jour cette vérification.');
    for (const ligne of lignes.slice(debut + 1)) {
      if (/^\s*- name:/.test(ligne)) break;
      const m = /^\s*timeout-minutes:\s*(\d+)\s*$/.exec(ligne);
      if (m) return Number(m[1]);
    }
    throw new Error('L’étape « Unit and integration tests » de recette-windows.yml n’a pas de timeout-minutes.');
  }

  // Calcul seul : la durée de base de l'étape (57 à 67 min mesurées sous le profil lent) n'est pas comptée, donc cet
  // essai n'assure pas que l'étape finisse après un blocage (voir PLAFOND_MAJORE_MS, echelle-delais.mts).
  it('10 minutes : deux plafonds restent sous le délai de l’étape Vitest de la recette Windows (calcul seul, durée de base non comptée)', () => {
    expect(PLAFOND_MAJORE_MS).toBe(10 * 60_000);
    const etapeMs = minutesEtapeVitest() * 60_000;
    expect(2 * PLAFOND_MAJORE_MS, `plafond ${PLAFOND_MAJORE_MS} ms, étape ${etapeMs} ms`).toBeLessThan(etapeMs);
  });
});

describe('majoration des délais écrits', () => {
  it('majorer : délai × échelle ; nul, infini et échelle 1 inchangés ; plafonné sans jamais réduire', () => {
    expect(majorer(20_000, 6)).toBe(120_000);
    expect(majorer(1_000, 2.5)).toBe(2_500);
    expect(majorer(333, 1.5)).toBe(500);
    expect(majorer(0, 6)).toBe(0);
    expect(majorer(Number.POSITIVE_INFINITY, 6)).toBe(Number.POSITIVE_INFINITY);
    expect(majorer(20_000, 1)).toBe(20_000);
    expect(majorer(20_000, 0.5)).toBe(20_000);
    expect(majorer(120_000, 6)).toBe(PLAFOND_MAJORE_MS);
    expect(majorer(300_000, 6)).toBe(PLAFOND_MAJORE_MS);
    expect(majorer(PLAFOND_MAJORE_MS, 6)).toBe(PLAFOND_MAJORE_MS);
    expect(majorer(900_000, 6)).toBe(900_000);
  });

  it('majorerArguments : formes de Vitest (délai en position 1 ou 2, options, bloc, crochet) ; sans fonction, rien n’est touché', () => {
    const fn = () => undefined;
    expect(majorerArguments(['nom', fn, 20_000], 6)).toEqual(['nom', fn, 120_000]);
    expect(majorerArguments(['nom', { timeout: 60_000, retry: 1 }, fn], 6)).toEqual(['nom', { timeout: 360_000, retry: 1 }, fn]);
    expect(majorerArguments([fn, 30_000], 6)).toEqual([fn, 180_000]);
    expect(majorerArguments(['nom', fn], 6)).toEqual(['nom', fn]);
    expect(majorerArguments(['nom', { retry: 2 }, fn], 6)).toEqual(['nom', { retry: 2 }, fn]);
    // Appels de modificateurs qui n'enregistrent rien : jamais touchés.
    expect(majorerArguments([true], 6)).toEqual([true]);
    expect(majorerArguments([[1, 2, 3]], 6)).toEqual([[1, 2, 3]]);
    expect(majorerArguments([[[fn, 2]]], 6)).toEqual([[[fn, 2]]]);
    expect(majorerArguments([{ timeout: 5 }], 6)).toEqual([{ timeout: 5 }]);
    expect(majorerArguments(['nom', fn, 20_000], 1)).toEqual(['nom', fn, 20_000]);
  });

  it('majorerArguments : un gabarit littéral (`each`) et un appel de plus de trois arguments gardent leurs données', () => {
    const fn = () => 7;
    const gabarit = (chaines: TemplateStringsArray, ...valeurs: unknown[]) => [chaines, ...valeurs];
    const args = gabarit`valeur | fonction
      ${2} | ${fn}
      ${30_000} | ${{ timeout: 5 }}`;
    expect(majorerArguments(args, 6)).toEqual(args);
    expect(majorerArguments(['nom', fn, 1, 2_000], 6)).toEqual(['nom', fn, 1, 2_000]);
  });

  it('majorerAttente : délai écrit majoré, défaut majoré seulement quand Vitest le fixe en dur', () => {
    expect(majorerAttente({ timeout: 10_000, interval: 25 }, 6)).toEqual({ timeout: 60_000, interval: 25 });
    expect(majorerAttente(5_000, 6)).toBe(30_000);
    expect(majorerAttente(undefined, 6)).toBeUndefined();
    expect(majorerAttente({ interval: 25 }, 6)).toEqual({ interval: 25 });
    expect(majorerAttente(undefined, 6, 1_000)).toEqual({ timeout: 6_000 });
    expect(majorerAttente({ interval: 25 }, 6, 1_000)).toEqual({ interval: 25, timeout: 6_000 });
  });

  it('envelopperPoll : délai écrit majoré une seule fois, même enveloppé deux fois', () => {
    const vus: unknown[] = [];
    const poll = (_actual: never, options?: never) => void vus.push(options);
    const une = envelopperPoll(poll, 6);
    expect(envelopperPoll(une, 6)).toBe(une);
    une(undefined as never, { timeout: 100, interval: 10 } as never);
    une(undefined as never);
    expect(vus).toEqual([{ timeout: 600, interval: 10 }, undefined]);
    expect(envelopperPoll(poll, 1)).toBe(poll);
  });

  /** Double de l'API de Vitest : fonction à modificateurs, dont l'un lit `this` comme `skipIf`. */
  interface FauxApi {
    (...args: unknown[]): void;
    skip: (...args: unknown[]) => void;
    each: (cas: unknown) => (...args: unknown[]) => void;
    skipIf: (condition: boolean) => (...args: unknown[]) => void;
    extend: () => (...args: unknown[]) => void;
  }
  function fauxVitest() {
    const appels: unknown[][] = [];
    const base = Object.assign((...args: unknown[]) => void appels.push(['it', ...args]), {
      skip: (...args: unknown[]) => void appels.push(['skip', ...args]),
      each: (cas: unknown) => (...args: unknown[]) => void appels.push(['each', cas, ...args]),
      skipIf(this: { skip: unknown }, condition: boolean) {
        return condition ? this.skip : this;
      },
      extend: () => (...args: unknown[]) => void appels.push(['extend', ...args]),
    }) as FauxApi;
    return { appels, base };
  }

  it('envelopper : appel, modificateurs, retours de fonction et récepteur sont majorés une seule fois ; l’original n’est pas touché', () => {
    const { appels, base } = fauxVitest();
    const api = envelopper(base, 6);
    const fn = () => undefined;
    api('a', fn, 1_000);
    api.skip('b', fn, 2_000);
    api.each([1])('c', fn, 3_000);
    api.skipIf(false)('d', fn, 4_000);
    api.skipIf(true)('e', fn, 5_000);
    api.extend()('f', fn, 6_000);
    expect(appels).toEqual([
      ['it', 'a', fn, 6_000],
      ['skip', 'b', fn, 12_000],
      ['each', [1], 'c', fn, 18_000],
      ['it', 'd', fn, 24_000],
      ['skip', 'e', fn, 30_000],
      ['extend', 'f', fn, 36_000],
    ]);
    base('direct', fn, 1_000);
    expect(appels.at(-1)).toEqual(['it', 'direct', fn, 1_000]);
  });

  it('envelopper : une même fonction a toujours la même enveloppe ; l’échelle 1 rend la fonction elle-même', () => {
    const { base } = fauxVitest();
    const api = envelopper(base, 6);
    expect(envelopper(base, 6)).toBe(api);
    expect(api.skip).toBe(api.skip);
    expect(envelopper(base, 1)).toBe(base);
  });

  it('envelopper : une fonction en propriété figée (non configurable, non modifiable) est rendue telle quelle', () => {
    const interne = () => undefined;
    const base = Object.defineProperty(() => undefined, 'fn', { value: interne, enumerable: false });
    const api = envelopper(base, 6);
    expect(Reflect.get(api, 'fn')).toBe(interne);
  });

  it('envelopper sur le vrai Vitest : `it.fn` et `describe.fn` se lisent sans TypeError (invariant des Proxy)', () => {
    for (const vrai of [it, describe]) {
      const api = envelopper(vrai, 6);
      const fn: unknown = Reflect.get(api, 'fn');
      expect(typeof fn).toBe('function');
      expect(fn).toBe(Reflect.get(vrai, 'fn'));
    }
  });
});

describe('substitut et exécuteur : essai de bout en bout dans un Vitest séparé', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'profil-essais-'));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  /** Lance les essais de `fixtures-echelle/` sous un profil donné et rend les titres réussis et échoués. */
  function lancer(nom: string, env: Record<string, string>): { passes: string[]; echoues: string[] } {
    const sortie = join(dossier, `${nom}.json`);
    const propre = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VITEST|POS_TEST_|FORMATS_|UPDATE_FORMATS_)/.test(k)));
    const r = spawnSync(process.execPath, [join(RACINE, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--config', 'tests/helpers/fixtures-echelle/vitest.config.mts', '--reporter=json', `--outputFile=${sortie}`], {
      cwd: RACINE,
      env: { ...propre, ...env },
      encoding: 'utf8',
    });
    if (!existsSync(sortie)) throw new Error(`Exécution des essais de vérification impossible : ${r.stderr ?? r.error}`);
    const json = JSON.parse(readFileSync(sortie, 'utf8')) as { testResults: { assertionResults: { fullName: string; status: string }[] }[] };
    const tous = json.testResults.flatMap((f) => f.assertionResults);
    const titres = (statut: string) => tous.filter((t) => t.status === statut).map((t) => t.fullName);
    return { passes: titres('passed'), echoues: titres('failed') };
  }

  const LENTS = [
    'troisième argument',
    'options { timeout }',
    'it.each 1',
    'it.each 2',
    'it.skipIf',
    'délai hérité du bloc',
    'expect.poll',
    'vi.waitFor',
    'onTestFinished importé',
    'expect.poll du contexte',
    'onTestFinished du contexte',
  ];
  const INTACTS = ['gabarit littéral : données intactes (2)', 'it.fn et describe.fn restent lisibles'];
  const DEFAILLANCES = ['assertion fausse', 'expect.assertions sur l’expect importé'];
  const contenant = (titres: string[]) => titres.map((t) => expect.stringContaining(t));

  it('profil normal : chaque essai lent échoue par dépassement (le contrôle est discriminant) ; le reste à l’identique', () => {
    const { passes, echoues } = lancer('normal', { POS_TEST_PROFIL: 'normal' });
    expect(echoues).toEqual(expect.arrayContaining(contenant([...LENTS, ...DEFAILLANCES])));
    expect(echoues).toHaveLength(LENTS.length + DEFAILLANCES.length);
    expect(passes).toEqual(contenant(INTACTS));
  }, 120_000);

  it('profil lent (échelle 10) : délais écrits, contexte compris, majorés ; données et invariants intacts ; les vraies défaillances échouent toujours', () => {
    const { passes, echoues } = lancer('lent', { POS_TEST_PROFIL: 'lent', POS_TEST_ECHELLE: '10' });
    expect(echoues).toEqual(contenant(DEFAILLANCES));
    expect(passes).toEqual(expect.arrayContaining(contenant([...LENTS, 'exécuté après le crochet', ...INTACTS])));
    expect(passes).toHaveLength(LENTS.length + 1 + INTACTS.length);
  }, 120_000);
});
