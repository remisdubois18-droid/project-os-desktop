/**
 * Mandat D-288, tranche x-t-essais (S07-c, S07-d) — méthode d'essai : la méthode « par phases » fournie (1.4.0) avec un type « Jalon »
 * (trait `milestone`, date par le rôle `date`), montré au planning (frise et Gantt). Méthode d'essai seulement : aucune méthode fournie
 * n'est modifiée (aucune méthode fournie n'a de type de trait `milestone`, comme pour `tests/fixtures/bao17/methods.ts`).
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { phasesMethod_1_4_0 } from '../../../src/core/methods/builtin';

export const XT_JALONS_KEY = 'essai.x_t_jalons';

export function methodeJalons(): MethodDefinition {
  const base = phasesMethod_1_4_0;
  return {
    ...base,
    key: XT_JALONS_KEY,
    version: '1.0.0',
    name: 'Méthode par phases avec jalons fournisseurs — essai x-t',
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
    views: base.views.map((v) => (v.key === 'planning' ? { ...v, typeKeys: [...(v.typeKeys ?? []), 'jalon'] } : v)),
  };
}
