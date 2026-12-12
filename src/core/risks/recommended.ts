/**
 * Configuration d'EXEMPLE du module Risques. Recopiée en littéral dans la Méthode simple 1.7.0 et la Méthode par phases 1.5.0
 * (audit du 2026-12-11, FUN-01, accord du propriétaire) ; s'applique aussi sur demande (Studio : « Partir de l'exemple recommandé »). Échelles à quatre niveaux,
 * criticité = probabilité × impact, seuils de niveau indicatifs, tous modifiables. Aucune règle propre à une
 * organisation n'est codée ici.
 */
import type { RisksConfig } from '../contracts/api/risks';
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';

export const RECOMMENDED_RISK_TYPE: ObjectTypeDef = {
  key: 'risque',
  label: 'Risque',
  pluralLabel: 'Risques',
  refPrefix: 'RQ',
  description: 'Événement incertain qui pourrait affecter le projet (par exemple, un retard de livraison). Configuration d’exemple, modifiable dans Méthodes.',
  traits: ['risk'],
  workflow: 'risque',
  fields: [
    {
      key: 'description',
      label: 'Description',
      type: 'longtext',
      description: 'Ce qui pourrait arriver et sa conséquence. Exemple : « retard de livraison d’un matériau, qui bloque la pose ».',
    },
    {
      key: 'probabilite',
      label: 'Probabilité',
      type: 'enum',
      description: 'Chance que le risque arrive. Exemple : « Possible » pour un retard déjà arrivé sur un autre projet.',
      options: [
        { key: 'rare', label: 'Rare' },
        { key: 'possible', label: 'Possible' },
        { key: 'probable', label: 'Probable' },
        { key: 'quasi_certain', label: 'Quasi certain' },
      ],
    },
    {
      key: 'impact',
      label: 'Impact',
      type: 'enum',
      description: 'Effet sur le projet si le risque arrive. Exemple : « Fort » si le retard bloque d’autres travaux.',
      options: [
        { key: 'faible', label: 'Faible' },
        { key: 'modere', label: 'Modéré' },
        { key: 'fort', label: 'Fort' },
        { key: 'critique', label: 'Critique' },
      ],
    },
    {
      key: 'criticite',
      label: 'Criticité',
      type: 'number',
      description: 'Calculée : rang de la probabilité × rang de l’impact (1 à 16). Exemple : Possible (2) × Fort (3) = 6.',
      formula: {
        op: 'mul',
        args: [
          { op: 'lookup', field: 'probabilite', table: { rare: 1, possible: 2, probable: 3, quasi_certain: 4 } },
          { op: 'lookup', field: 'impact', table: { faible: 1, modere: 2, fort: 3, critique: 4 } },
        ],
      },
    },
    {
      key: 'strategie',
      label: 'Stratégie de traitement',
      type: 'enum',
      description: 'Façon de traiter le risque. Exemple : « Réduire » si vous pouvez commander le matériau plus tôt.',
      options: [
        { key: 'reduire', label: 'Réduire' },
        { key: 'eviter', label: 'Éviter' },
        { key: 'transferer', label: 'Transférer' },
        { key: 'accepter', label: 'Accepter' },
      ],
    },
    {
      key: 'plan_traitement',
      label: 'Plan de traitement',
      type: 'longtext',
      description: 'Actions concrètes pour appliquer la stratégie. Exemple : « commander le matériau deux semaines plus tôt ».',
    },
    { key: 'proprietaire', label: 'Propriétaire', type: 'person', description: 'Personne qui suit le risque. Exemple : « Alex Durand ».' },
    { key: 'echeance_traitement', label: 'Échéance du traitement', type: 'date', description: 'Date limite pour traiter le risque. Exemple : « 05/11/2026 ».' },
  ],
  roles: { assignee: 'proprietaire', due: 'echeance_traitement', description: 'description' },
  rules: [
    {
      key: 'plan_si_en_traitement',
      severity: 'warning',
      message: 'Un risque en traitement devrait avoir un plan de traitement.',
      condition: {
        op: 'any',
        conditions: [{ op: 'not', condition: { op: 'eq', field: 'state', value: 'en_traitement' } }, { op: 'filled', field: 'plan_traitement' }],
      },
    },
  ],
};

export const RECOMMENDED_RISK_WORKFLOW: WorkflowDef = {
  key: 'risque',
  label: 'Suivi des risques',
  initial: 'identifie',
  states: [
    { key: 'identifie', label: 'Identifié', category: 'todo' },
    { key: 'en_traitement', label: 'En traitement', category: 'active' },
    { key: 'clos', label: 'Clos', category: 'done' },
    { key: 'ecarte', label: 'Écarté', category: 'cancelled' },
  ],
  transitions: [
    { from: ['identifie'], to: 'en_traitement', label: 'Traiter', conditions: [{ op: 'filled', field: 'strategie', message: 'Choisissez une stratégie de traitement.' }] },
    { from: ['identifie', 'en_traitement'], to: 'clos', label: 'Clore', commentRequired: true },
    { from: ['identifie'], to: 'ecarte', label: 'Écarter', commentRequired: true },
    { from: ['clos', 'ecarte'], to: 'identifie', label: 'Rouvrir', commentRequired: true },
  ],
};

/** Bloc `modules.risks` recommandé. Seuils indicatifs pour une criticité de 1 à 16. */
export const RECOMMENDED_RISKS_BLOCK: RisksConfig = {
  types: [
    {
      typeKey: 'risque',
      probabilityField: 'probabilite',
      impactField: 'impact',
      scoreField: 'criticite',
      treatmentFields: ['strategie', 'plan_traitement', 'echeance_traitement'],
      ownerField: 'proprietaire',
    },
  ],
  levels: [
    { key: 'faible', label: 'Faible', min: 1, color: '#15803d' },
    { key: 'moyen', label: 'Moyen', min: 4, color: '#ca8a04' },
    { key: 'eleve', label: 'Élevé', min: 8, color: '#ea580c' },
    { key: 'critique', label: 'Critique', min: 12, color: '#b91c1c' },
  ],
};

/**
 * Ajoute la configuration recommandée à une définition (copie) : type, workflow et bloc de module. Aucune vue
 * n'est ajoutée : l'onglet « Risques » du module est le registre (pas de doublon d'onglet, cf. demande C-1).
 * Les éléments dont la clé existe déjà ne sont pas remplacés.
 */
export function withRecommendedRisks(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.objectTypes.some((t) => t.key === RECOMMENDED_RISK_TYPE.key)) out.objectTypes.push(structuredClone(RECOMMENDED_RISK_TYPE));
  if (!out.workflows.some((w) => w.key === RECOMMENDED_RISK_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_RISK_WORKFLOW));
  out.modules = { ...(out.modules ?? {}) };
  if (out.modules.risks === undefined) out.modules.risks = structuredClone(RECOMMENDED_RISKS_BLOCK);
  return out;
}
