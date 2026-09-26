/**
 * Configuration RECOMMANDÉE du module Finance, proposée à la coordination pour la méthode fournie
 * `builtin.simple` (nouvelle version). EXEMPLES génériques modifiables dans le Studio : catégories, cycle
 * d'achat (demande → commande → réception → paiement), seuil d'alerte de 90 %, charge en jours par semaine.
 * Aucune règle propre à une organisation n'est codée ici.
 */
import type { FinanceConfig } from '../contracts/api/finance';
import type { FieldDef, MethodDefinition, ObjectTypeDef, ViewDef, WorkflowDef } from '../contracts/method';

export const RECOMMENDED_ENVELOPE_FIELD: FieldDef = {
  key: 'enveloppe_budgetaire',
  label: 'Enveloppe budgétaire',
  type: 'number',
  min: 0,
  description: 'Montant total alloué au projet (exemple).',
};

export const RECOMMENDED_BUDGET_TYPE: ObjectTypeDef = {
  key: 'ligne_budgetaire',
  label: 'Ligne budgétaire',
  pluralLabel: 'Lignes budgétaires',
  refPrefix: 'B',
  titleLabel: 'Objet de la dépense',
  description: 'Dépense prévue, engagée puis réalisée ; son cycle d’achat est le workflow du type. Exemple modifiable.',
  traits: ['cost'],
  workflow: 'achat',
  fields: [
    {
      key: 'categorie',
      label: 'Catégorie',
      type: 'enum',
      options: [
        { key: 'materiel', label: 'Matériel' },
        { key: 'logiciel', label: 'Logiciel' },
        { key: 'prestation', label: 'Prestation' },
        { key: 'interne', label: 'Moyens internes' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    { key: 'montant_prevu', label: 'Montant prévu', type: 'number', min: 0 },
    { key: 'montant_engage', label: 'Montant engagé', type: 'number', min: 0 },
    { key: 'montant_realise', label: 'Montant réalisé', type: 'number', min: 0 },
    {
      key: 'reste_a_engager',
      label: 'Reste à engager',
      type: 'number',
      description: 'Calculé : montant prévu − montant engagé.',
      formula: { op: 'sub', args: [{ field: 'montant_prevu' }, { op: 'coalesce', args: [{ field: 'montant_engage' }, { value: 0 }] }] },
    },
    { key: 'fournisseur', label: 'Fournisseur', type: 'text' },
    { key: 'date_commande', label: 'Date de commande', type: 'date' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'description', label: 'Description', type: 'longtext' },
  ],
  roles: { date: 'date_commande', assignee: 'responsable', description: 'description' },
};

export const RECOMMENDED_PURCHASE_WORKFLOW: WorkflowDef = {
  key: 'achat',
  label: 'Cycle d’achat',
  initial: 'demande',
  states: [
    { key: 'demande', label: 'Demandée', category: 'todo' },
    { key: 'commandee', label: 'Commandée', category: 'active' },
    { key: 'receptionnee', label: 'Réceptionnée', category: 'active' },
    { key: 'payee', label: 'Payée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['demande'], to: 'commandee', label: 'Commander', conditions: [{ op: 'filled', field: 'montant_engage', message: 'Renseignez le montant engagé.' }] },
    { from: ['commandee'], to: 'receptionnee', label: 'Réceptionner' },
    { from: ['receptionnee'], to: 'payee', label: 'Payer', conditions: [{ op: 'filled', field: 'montant_realise', message: 'Renseignez le montant réalisé.' }] },
    { from: ['demande', 'commandee', 'receptionnee'], to: 'annulee', label: 'Annuler', commentRequired: true },
    { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
  ],
};

export const RECOMMENDED_BUDGET_VIEW: ViewDef = {
  key: 'lignes_budgetaires',
  label: 'Lignes budgétaires',
  kind: 'list',
  typeKeys: ['ligne_budgetaire'],
  columns: ['ref', 'title', 'state', 'categorie', 'montant_prevu', 'montant_engage', 'montant_realise'],
};

/** Champ de charge ajouté au type portant le trait `action`. */
export const RECOMMENDED_LOAD_FIELD: FieldDef = {
  key: 'charge',
  label: 'Charge (j)',
  type: 'number',
  min: 0,
  description: 'Charge estimée en jours, répartie entre la date de début et l’échéance.',
};

export function recommendedFinanceBlock(actionTypeKey: string | null): FinanceConfig {
  return {
    budget: {
      types: [
        {
          typeKey: 'ligne_budgetaire',
          plannedField: 'montant_prevu',
          committedField: 'montant_engage',
          actualField: 'montant_realise',
          categoryField: 'categorie',
        },
      ],
      currency: '€',
      warningRatio: 0.9,
      envelopeField: 'enveloppe_budgetaire',
    },
    ...(actionTypeKey ? { workload: { types: [{ typeKey: actionTypeKey, loadField: 'charge' }], period: 'week' as const, unit: 'j' } } : {}),
  };
}

/**
 * Ajoute la configuration recommandée à une définition (copie) : champ d'enveloppe, type et workflow des lignes
 * budgétaires, vue, champ de charge sur le premier type de trait `action` et bloc `modules.finance`.
 * Les éléments dont la clé existe déjà ne sont pas remplacés.
 */
export function withRecommendedFinance(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.projectFields.some((f) => f.key === RECOMMENDED_ENVELOPE_FIELD.key)) out.projectFields.push(structuredClone(RECOMMENDED_ENVELOPE_FIELD));
  if (!out.objectTypes.some((t) => t.key === RECOMMENDED_BUDGET_TYPE.key)) out.objectTypes.push(structuredClone(RECOMMENDED_BUDGET_TYPE));
  if (!out.workflows.some((w) => w.key === RECOMMENDED_PURCHASE_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_PURCHASE_WORKFLOW));
  if (!out.views.some((v) => v.key === RECOMMENDED_BUDGET_VIEW.key)) out.views.push(structuredClone(RECOMMENDED_BUDGET_VIEW));
  const action = out.objectTypes.find((t) => t.traits.includes('action'));
  const withLoad = action && (action.roles?.assignee ?? null) !== null && (action.roles?.start || action.roles?.due);
  if (action && withLoad && !action.fields.some((f) => f.key === RECOMMENDED_LOAD_FIELD.key)) action.fields.push(structuredClone(RECOMMENDED_LOAD_FIELD));
  out.modules = { ...(out.modules ?? {}) };
  if (out.modules.finance === undefined) out.modules.finance = recommendedFinanceBlock(withLoad ? action!.key : null);
  return out;
}
