/**
 * Configuration RECOMMANDÉE du module Risques, proposée à la coordination pour la méthode fournie
 * `builtin.simple` (nouvelle version). Ce ne sont que des EXEMPLES génériques et modifiables dans le Studio :
 * échelles à quatre niveaux, criticité = probabilité × impact, seuils de niveau indicatifs. Aucune règle
 * propre à une organisation (en particulier aucune règle Exempleville) n'est codée ici.
 */
import type { RisksConfig } from '../contracts/api/risks';
import type { MethodDefinition, ObjectTypeDef, ViewDef, WorkflowDef } from '../contracts/method';

export const RECOMMENDED_RISK_TYPE: ObjectTypeDef = {
  key: 'risque',
  label: 'Risque',
  pluralLabel: 'Risques',
  refPrefix: 'RQ',
  description: 'Événement incertain qui pourrait affecter le projet. Exemple de configuration, modifiable dans le Studio.',
  traits: ['risk'],
  workflow: 'risque',
  fields: [
    { key: 'description', label: 'Description', type: 'longtext' },
    {
      key: 'probabilite',
      label: 'Probabilité',
      type: 'enum',
      description: 'Échelle d’exemple, de la plus faible à la plus forte.',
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
      description: 'Échelle d’exemple, du plus faible au plus fort.',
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
      description: 'Calculée : rang de la probabilité × rang de l’impact (1 à 16).',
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
      options: [
        { key: 'reduire', label: 'Réduire' },
        { key: 'eviter', label: 'Éviter' },
        { key: 'transferer', label: 'Transférer' },
        { key: 'accepter', label: 'Accepter' },
      ],
    },
    { key: 'plan_traitement', label: 'Plan de traitement', type: 'longtext' },
    { key: 'proprietaire', label: 'Propriétaire', type: 'person' },
    { key: 'echeance_traitement', label: 'Échéance du traitement', type: 'date' },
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

export const RECOMMENDED_RISK_VIEW: ViewDef = {
  key: 'risques',
  label: 'Liste des risques',
  kind: 'list',
  typeKeys: ['risque'],
  columns: ['ref', 'title', 'state', 'probabilite', 'impact', 'criticite', 'proprietaire'],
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
 * Ajoute la configuration recommandée à une définition (copie) : type, workflow, vue et bloc de module.
 * Les éléments dont la clé existe déjà ne sont pas remplacés.
 */
export function withRecommendedRisks(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.objectTypes.some((t) => t.key === RECOMMENDED_RISK_TYPE.key)) out.objectTypes.push(structuredClone(RECOMMENDED_RISK_TYPE));
  if (!out.workflows.some((w) => w.key === RECOMMENDED_RISK_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_RISK_WORKFLOW));
  if (!out.views.some((v) => v.key === RECOMMENDED_RISK_VIEW.key)) out.views.push(structuredClone(RECOMMENDED_RISK_VIEW));
  out.modules = { ...(out.modules ?? {}) };
  if (out.modules.risks === undefined) out.modules.risks = structuredClone(RECOMMENDED_RISKS_BLOCK);
  return out;
}
