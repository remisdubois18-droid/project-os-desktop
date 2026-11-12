/**
 * SM-29 (§33, critère 3) — seuils des fonctions du noyau sur le jeu volumineux du §33 (30 étapes, 200 documents, 100 règles, 50 réunions,
 * plusieurs niveaux de criticité, format 2 : `tests/fixtures/studio-volumineuse.ts`), au facteur ×1 et aux bornes ×3 (ARB-I-19).
 * Mesure : le meilleur de cinq passages après un passage de chauffe (le minimum ne subit pas le bruit d'un poste chargé).
 *
 * SEUILS [P, réversibles] : environ dix fois la mesure du poste de ce lot (Linux, 4 cœurs ; mesures dans la fiche) ; le plan n'en fixe
 * pas d'autre que « 100 ms pour les contrôles » (SM-24, critère 4, repris ici). Ils disent « l'application reste utilisable », pas
 * « rapide » ; un poste plus lent les dépasse sans que la méthode soit en cause : l'échec est un signal, la mesure est consignée.
 * Les gestes de l'écran (ouverture du Studio, de la grosse méthode, d'un projet) sont mesurés dans `sm29-performance.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import { interpretMethod } from '../../src/core/domain/method-reader';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { moveStep } from '../../src/core/studio/editing';
import { methodChecks, milestoneProblems } from '../../src/core/studio/milestone-editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { evaluateScenario } from '../../src/core/studio/trial';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';

function meilleur(f: () => unknown): number {
  f(); // chauffe
  let best = Infinity;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    f();
    best = Math.min(best, performance.now() - t0);
  }
  return best;
}

/** [fonction mesurée, seuil ×1 en ms, seuil ×3 en ms]. */
const SEUILS: [string, number, number][] = [
  ['validation avant publication (validateMethodDefinition)', 500, 1000],
  ['simulateur de la méthode (simulateMethod)', 250, 500],
  ['contrôles « à vérifier » (methodChecks)', 100, 100],
  ['prérequis de jalon (milestoneProblems)', 100, 100],
  ['recalcul des règles de la méthode (evaluateScenario)', 100, 250],
  ['déplacement d’une étape (moveStep)', 50, 50],
  ['lecture de la méthode (interpretMethod)', 50, 50],
];

describe('SM-29 / §33 — le noyau reste utilisable sur la méthode volumineuse', () => {
  for (const [facteur, forme] of [
    [1, { types: 'types', facteur: 1, v2: true }],
    [3, { types: 'types', facteur: 3, modulesPlafonnes: true, v2: true }],
  ] as const) {
    it(`facteur ×${facteur} : chaque fonction sous son seuil`, () => {
      const def = methodeVolumineuse(forme);
      expect(def.phases).toHaveLength(30 * facteur);
      expect(def.deliverables).toHaveLength(200 * facteur);
      expect(def.conditionalRules).toHaveLength(100 * facteur);
      expect(validateMethodDefinition(def).ok).toBe(true);
      const outcome = evaluateScenario(def, {}, 'Projet');
      expect(outcome.steps.length, 'le scénario lit bien la méthode au format 2').toBeGreaterThanOrEqual(30 * facteur);
      const gestes: (() => unknown)[] = [
        () => validateMethodDefinition(def),
        () => simulateMethod(def),
        () => methodChecks(def),
        () => milestoneProblems(def),
        () => evaluateScenario(def, {}, 'Projet'),
        () => moveStep(def, def.phases[10]!.key, 1),
        () => interpretMethod(def),
      ];
      const lignes: string[] = [];
      SEUILS.forEach(([nom, x1, x3], i) => {
        const ms = meilleur(gestes[i]!);
        const seuil = facteur === 1 ? x1 : x3;
        lignes.push(`${nom} : ${ms.toFixed(1)} ms (seuil ${seuil} ms)`);
        expect(ms, `${nom} : ${ms.toFixed(1)} ms pour un seuil de ${seuil} ms`).toBeLessThanOrEqual(seuil);
      });
      process.stderr.write(`\nMESURE noyau ×${facteur}\n  ${lignes.join('\n  ')}\n`);
    });
  }
});
