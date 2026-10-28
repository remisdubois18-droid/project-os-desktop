/**
 * Méthodes d'EXEMPLE pour les tests : méthodes fournies + configurations recommandées (non validées) des modules
 * Risques, Finance et Documents, appliquées explicitement. Aucune n'est une méthode fournie : les échelles, seuils,
 * catégories et statuts d'exemple attendent une décision humaine (registre de décisions).
 */
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
// Bases figées (A2-METHODES-DOCUMENT) : les versions courantes ont désormais un type « Document » et un suivi à deux états.
import { blankMethod_1_0_0 as blankMethod, phasesMethod_1_0_0 as phasesMethod, simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRisks } from '../../src/core/risks/recommended';

const named = (def: MethodDefinition, key: string, name: string): MethodDefinition => ({ ...def, key, version: '1.0.0', name });

/** Méthode simple + risques, budget et charge d'exemple. */
export function pilotageSimpleMethod(): MethodDefinition {
  return named(withRecommendedRisks(withRecommendedFinance(simpleMethod)), 'exemple.simple_pilotage', 'Méthode simple — exemple de pilotage');
}

/** Méthode par phases + risques, budget et charge d'exemple. */
export function pilotagePhasesMethod(): MethodDefinition {
  return named(withRecommendedRisks(withRecommendedFinance(phasesMethod)), 'exemple.phases_pilotage', 'Méthode par phases — exemple de pilotage');
}

/** Méthode simple + type « Document » d'exemple. */
export function documentsSimpleMethod(): MethodDefinition {
  return named(withRecommendedDocuments(simpleMethod), 'exemple.simple_documents', 'Méthode simple — exemple documentaire');
}

/** Méthode vierge sans aucune date (ni échéance, ni calendrier) : les dépendances doivent rester gérables (F-7). */
export function sansDatesMethod(): MethodDefinition {
  const base = named(blankMethod, 'exemple.sans_dates', 'Méthode sans dates — essai');
  return {
    ...base,
    objectTypes: base.objectTypes.map((t) => ({
      ...t,
      fields: t.fields.filter((f) => f.type !== 'date'),
      roles: { description: 'description' },
    })),
    views: base.views.filter((v) => v.kind !== 'calendar').map((v) => (v.kind === 'list' ? { ...v, columns: ['ref', 'title', 'state'] } : v)),
  };
}
