/**
 * Exécuteur Vitest du profil « lent » (option `runner` posée par `config-essais.mts`, jamais hors de ce profil) :
 * l'exécuteur ordinaire de Vitest, dont seule la préparation du contexte d'un essai change.
 *
 * Les API reçues dans le contexte d'un essai — `({ expect }) => expect.poll(…, { timeout })`,
 * `({ onTestFinished, onTestFailed }) => onTestFinished(fn, délai)` — sont d'autres objets que celles qu'importe le
 * fichier d'essai (majorées par `vitest-echelle.ts`) : leurs délais écrits sont majorés ici, de la même façon. Sans délai
 * écrit, elles lisent le défaut de la configuration, déjà majoré.
 *
 * `expect` du contexte est créé à la demande par Vitest (accesseur posé par `extendTaskContext`). Le créer d'avance
 * changerait le décompte des assertions : Vitest le lit sur l'`expect` du contexte dès que celui-ci existe, et un
 * `expect.assertions(n)` posé sur l'`expect` importé ne serait plus contrôlé. On intercepte donc la pose de l'accesseur
 * pour majorer `poll` à sa première lecture par l'essai, sans jamais créer l'objet plus tôt.
 */
import { TestRunner } from 'vitest';
import { envelopper, envelopperPoll } from './echelle-delais.mjs';

const lue = Number(process.env.POS_TEST_ECHELLE);
const ECHELLE = Number.isFinite(lue) && lue > 1 ? lue : 1;

type Contexte = Parameters<TestRunner['extendTaskContext']>[0];
type AvecPoll = { poll: (actual: never, options?: never) => unknown };

export default class RunnerEchelle extends TestRunner {
  override extendTaskContext(context: Contexte): Contexte {
    if (!(ECHELLE > 1)) return super.extendTaskContext(context);
    // Propriétés ordinaires posées par Vitest avant cet appel (en lecture seule dans ses types, modifiables en fait :
    // Vitest les remplace lui-même le temps des crochets de fin d'essai).
    Object.assign(context, {
      onTestFailed: envelopper(context.onTestFailed, ECHELLE),
      onTestFinished: envelopper(context.onTestFinished, ECHELLE),
    });
    const pose = new Proxy(context, {
      defineProperty(cible, cle, descripteur) {
        const lire = descripteur.get;
        // Toute autre propriété, ou une pose qui exigerait de rester non configurable : transmise telle quelle (sans
        // majoration : `profil-essais.test.ts` le verrait).
        if (cle !== 'expect' || typeof lire !== 'function' || descripteur.configurable === false) return Reflect.defineProperty(cible, cle, descripteur);
        return Reflect.defineProperty(cible, cle, {
          ...descripteur,
          // Configurable : l'invariant des `Proxy` interdit sinon de poser un accesseur autre que celui que Vitest a demandé.
          configurable: true,
          get(this: unknown) {
            const e = lire.call(this) as AvecPoll;
            e.poll = envelopperPoll(e.poll, ECHELLE);
            return e;
          },
        });
      },
    });
    const rendu = super.extendTaskContext(pose);
    // Le contexte réel (clé des signaux d'abandon de Vitest), jamais l'intermédiaire de pose.
    return rendu === pose ? context : rendu;
  }
}
