/**
 * Configuration RECOMMANDÉE du module Finance, proposée à la coordination pour la méthode fournie
 * `builtin.simple` (nouvelle version). EXEMPLES génériques modifiables dans le Studio : catégories, cycle
 * d'achat (demande → commande → réception → paiement), seuil d'alerte de 90 %, charge en jours par semaine.
 * Aucune règle propre à une organisation n'est codée ici.
 */
import type { FinanceConfig } from '../contracts/api/finance';
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';

export const RECOMMENDED_ENVELOPE_FIELD: FieldDef = {
  key: 'enveloppe_budgetaire',
  label: 'Enveloppe budgétaire',
  type: 'number',
  min: 0,
  description: 'Budget maximum du projet, toutes dépenses confondues. Exemple : « 50 000 ».',
};

export const RECOMMENDED_BUDGET_TYPE: ObjectTypeDef = {
  key: 'ligne_budgetaire',
  label: 'Ligne budgétaire',
  pluralLabel: 'Lignes budgétaires',
  refPrefix: 'B',
  titleLabel: 'Objet de la dépense',
  description: 'Dépense prévue, engagée puis réalisée. Exemple : « achat de licences ». Son cycle d’achat est celui des statuts du type ; exemple modifiable.',
  traits: ['cost'],
  workflow: 'achat',
  fields: [
    {
      key: 'categorie',
      label: 'Catégorie',
      type: 'enum',
      description: 'Famille de dépense, pour regrouper les lignes. Exemple : « Logiciel » pour un achat de licences.',
      options: [
        { key: 'materiel', label: 'Matériel' },
        { key: 'logiciel', label: 'Logiciel' },
        { key: 'prestation', label: 'Prestation' },
        { key: 'interne', label: 'Moyens internes' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    {
      key: 'nature',
      label: 'Nature',
      type: 'enum',
      description: 'Nature de la dépense, pour la prévision par nature (BAO-8). Exemple modifiable : « Investissement » pour un serveur acheté.',
      options: [
        { key: 'investissement', label: 'Investissement' },
        { key: 'fonctionnement', label: 'Fonctionnement' },
      ],
    },
    { key: 'montant_prevu', label: 'Montant prévu', type: 'number', min: 0, description: 'Somme prévue pour cette dépense, avant toute commande. Exemple : « 1 500 ».' },
    {
      key: 'montant_engage',
      label: 'Montant engagé',
      type: 'number',
      min: 0,
      description: 'Somme commandée, déjà payée comprise. Exemple : bon de commande de 1 200 € signé, dont 400 € déjà payés : 1 200 €.',
    },
    { key: 'montant_realise', label: 'Montant réalisé', type: 'number', min: 0, description: 'Somme réellement payée. Exemple : facture de 1 200 € réglée.' },
    {
      key: 'montant_devis',
      label: 'Montant du devis',
      type: 'number',
      min: 0,
      description: 'Montant du devis reçu, avant toute commande : il sert de coût final estimé tant que rien n’est commandé. Exemple : devis de 9 000 € reçu.',
    },
    {
      key: 'cout_depassement',
      label: 'Coût du dépassement',
      type: 'number',
      min: 0,
      description: 'Si le montant payé dépasse le montant commandé : coût de ce dépassement. Vide, il est calculé (payé − commandé). Exemple : commandé 6 000 €, payé 6 500 € → 500 €.',
    },
    {
      key: 'cause_depassement',
      label: 'Cause du dépassement',
      type: 'longtext',
      description: 'Pourquoi le payé dépasse le commandé. Tant qu’elle est vide, une alerte « dépassement à expliquer » reste affichée. Exemple : « supplément de licences demandé en cours de projet ».',
    },
    {
      key: 'reste_a_engager',
      label: 'Reste à engager',
      type: 'number',
      description: 'Calculé : montant prévu − montant engagé. Exemple : 1 500 € prévus, 1 200 € commandés → 300 € restent à engager.',
      formula: { op: 'sub', args: [{ field: 'montant_prevu' }, { op: 'coalesce', args: [{ field: 'montant_engage' }, { value: 0 }] }] },
    },
    { key: 'fournisseur', label: 'Fournisseur', type: 'text', description: 'Qui fournit le bien ou le service. Exemple : « Fournitures Durand ».' },
    { key: 'date_commande', label: 'Date de commande', type: 'date', description: 'Date où la commande est passée. Exemple : « 12/10/2026 ».' },
    { key: 'responsable', label: 'Responsable', type: 'person', description: 'Personne qui suit la dépense. Exemple : « Alex Durand ».' },
    {
      key: 'description',
      label: 'Description',
      type: 'longtext',
      description: 'Précision sur la dépense. Exemple : « licences du logiciel de dessin pour l’équipe ».',
    },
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
    { from: ['demande', 'commandee', 'receptionnee'], to: 'annulee', label: 'Annuler l’achat', commentRequired: true },
    { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
  ],
};

/** Champ de charge ajouté au type portant le trait `action`. */
export const RECOMMENDED_LOAD_FIELD: FieldDef = {
  key: 'charge',
  label: 'Charge (j)',
  type: 'number',
  min: 0,
  description: 'Durée de travail estimée, en jours, répartie entre la date de début et l’échéance. Exemple : « 3 » pour trois jours.',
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
          natureField: 'nature',
          quoteAmountField: 'montant_devis',
          overrunCostField: 'cout_depassement',
          overrunCauseField: 'cause_depassement',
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
 * budgétaires, champ de charge sur le premier type de trait `action` et bloc `modules.finance`.
 * Les éléments dont la clé existe déjà ne sont pas remplacés. Aucune vue n'est ajoutée : l'onglet « Budget » du
 * module liste les lignes (pas de doublon d'onglet, cf. demande C-1).
 */
export function withRecommendedFinance(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  if (!out.projectFields.some((f) => f.key === RECOMMENDED_ENVELOPE_FIELD.key)) out.projectFields.push(structuredClone(RECOMMENDED_ENVELOPE_FIELD));
  if (!out.objectTypes.some((t) => t.key === RECOMMENDED_BUDGET_TYPE.key)) out.objectTypes.push(structuredClone(RECOMMENDED_BUDGET_TYPE));
  if (!out.workflows.some((w) => w.key === RECOMMENDED_PURCHASE_WORKFLOW.key)) out.workflows.push(structuredClone(RECOMMENDED_PURCHASE_WORKFLOW));
  const action = out.objectTypes.find((t) => t.traits.includes('action'));
  const withLoad = action && (action.roles?.assignee ?? null) !== null && (action.roles?.start || action.roles?.due);
  if (action && withLoad && !action.fields.some((f) => f.key === RECOMMENDED_LOAD_FIELD.key)) action.fields.push(structuredClone(RECOMMENDED_LOAD_FIELD));
  out.modules = { ...(out.modules ?? {}) };
  if (out.modules.finance === undefined) out.modules.finance = recommendedFinanceBlock(withLoad ? action!.key : null);
  return out;
}
