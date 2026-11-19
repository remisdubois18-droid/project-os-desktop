/**
 * BAO-17 (D-259) — méthode d'essai : la méthode « par phases » fournie (1.3.0) avec un type « Jalon » (trait
 * `milestone`, date par le rôle `date`). Méthode d'essai seulement : aucune méthode fournie n'est modifiée.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { phasesMethod_1_3_0 } from '../../../src/core/methods/builtin';

export const ROADMAP_METHOD_KEY = 'essai.bao17_jalons';

export function roadmapMethod(): MethodDefinition {
  const base = phasesMethod_1_3_0;
  return {
    ...base,
    key: ROADMAP_METHOD_KEY,
    version: '1.0.0',
    name: 'Méthode par phases avec jalons — essai BAO-17',
    objectTypes: [
      ...base.objectTypes,
      {
        key: 'jalon',
        label: 'Jalon',
        pluralLabel: 'Jalons',
        refPrefix: 'J',
        traits: ['milestone'],
        workflow: 'action',
        fields: [{ key: 'date_jalon', label: 'Date du jalon', type: 'date' }],
        roles: { date: 'date_jalon' },
      },
    ],
  };
}
