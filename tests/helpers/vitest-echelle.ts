/**
 * Substitut de `vitest` pour les fichiers d'essai sous le profil « lent » (voir `profil-essais.mts`) : la configuration
 * (`config-essais.mts`) redirige vers ce module tout `import … from 'vitest'` d'un fichier du dépôt. Il ré-exporte
 * Vitest à l'identique, sauf les points d'entrée qui portent un délai écrit dans l'essai, majoré ici par l'échelle du
 * poste (`POS_TEST_ECHELLE`, posée par la configuration) :
 *   - `it`, `test`, `describe`, `suite` et leurs modificateurs (`.skip`, `.each`, `.for`, `.concurrent`, `.extend`…) ;
 *   - les crochets `beforeAll`, `afterAll`, `beforeEach`, `afterEach`, `aroundAll`, `aroundEach`, `onTestFinished`, `onTestFailed` ;
 *   - les attentes `expect.poll`, `vi.waitFor` et `vi.waitUntil` (modifiées en place, une seule fois par processus).
 * Les mêmes API reçues dans le contexte d'un essai (`({ expect, onTestFinished }) => …`) sont majorées par
 * `runner-echelle.ts`. Non couvert : un appel direct à la fonction interne `it.fn` / `describe.fn` (voir `envelopper`).
 * Aucun essai n'est modifié, aucune assertion n'est affaiblie : seul le plafond de temps d'un essai, d'un crochet ou d'une
 * attente grandit ; un essai qui réussit ou échoue par ses assertions le fait à l'identique. Hors profil « lent », ce
 * module n'est jamais chargé.
 */
import * as vitest from 'vitest';
import { envelopper, envelopperPoll, majorerAttente } from './echelle-delais.mjs';

export * from 'vitest';

const lue = Number(process.env.POS_TEST_ECHELLE);
const ECHELLE = Number.isFinite(lue) && lue > 1 ? lue : 1;

export const it = envelopper(vitest.it, ECHELLE);
export const test = envelopper(vitest.test, ECHELLE);
export const describe = envelopper(vitest.describe, ECHELLE);
export const suite = envelopper(vitest.suite, ECHELLE);
export const beforeAll = envelopper(vitest.beforeAll, ECHELLE);
export const afterAll = envelopper(vitest.afterAll, ECHELLE);
export const beforeEach = envelopper(vitest.beforeEach, ECHELLE);
export const afterEach = envelopper(vitest.afterEach, ECHELLE);
export const aroundAll = envelopper(vitest.aroundAll, ECHELLE);
export const aroundEach = envelopper(vitest.aroundEach, ECHELLE);
export const onTestFinished = envelopper(vitest.onTestFinished, ECHELLE);
export const onTestFailed = envelopper(vitest.onTestFailed, ECHELLE);

// Attentes : objets partagés par tous les fichiers du processus, modifiés une seule fois.
const MARQUE = Symbol.for('project-os.echelle-delais.attentes');
const partage = vitest.vi as unknown as Record<symbol, unknown>;
if (ECHELLE > 1 && partage[MARQUE] === undefined) {
  partage[MARQUE] = ECHELLE;
  const { expect, vi } = vitest;
  expect.poll = envelopperPoll(expect.poll, ECHELLE);
  const waitFor = vi.waitFor;
  vi.waitFor = ((callback: never, options?: never) => waitFor(callback, majorerAttente(options, ECHELLE, 1_000) as never)) as typeof waitFor;
  const waitUntil = vi.waitUntil;
  vi.waitUntil = ((callback: never, options?: never) => waitUntil(callback, majorerAttente(options, ECHELLE, 1_000) as never)) as typeof waitUntil;
}
