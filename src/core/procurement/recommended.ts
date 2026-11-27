/**
 * Configuration d'EXEMPLE du module Marchés et achats (BAO-10), modifiable dans le Studio : types Marché ou contrat,
 * Avenant, Devis, Commande, Facture, Fournisseur, statuts génériques, et bloc `modules.procurement`.
 * Aucune règle propre à une organisation ni à un droit national : les options de « Procédure » sont neutres, aucun seuil
 * ni ratio n'est saisi (liste de seuils vide), aucun horizon n'est imposé. La méthode les saisit.
 */
import type { ProcurementConfig, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldDef, MethodDefinition, ObjectTypeDef, ViewDef, WorkflowDef } from '../contracts/method';
import { validateFinanceConfig } from '../finance/config';

const MONTANT_AIDE = 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.';

export const RECOMMENDED_CONTRACT_WORKFLOW: WorkflowDef = {
  key: 'cycle_marche',
  label: 'Cycle du marché',
  initial: 'en_preparation',
  states: [
    { key: 'en_preparation', label: 'En préparation', category: 'todo' },
    { key: 'notifie', label: 'Notifié', category: 'active' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'solde', label: 'Soldé', category: 'done' },
    { key: 'annule', label: 'Annulé', category: 'cancelled' },
  ],
};

export const RECOMMENDED_PIECE_WORKFLOW: WorkflowDef = {
  key: 'cycle_piece_achat',
  label: 'Cycle d’une pièce d’achat',
  initial: 'en_preparation',
  states: [
    { key: 'en_preparation', label: 'En préparation', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'close', label: 'Close', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

const supplierField = (key = 'fournisseur'): FieldDef => ({
  key,
  label: 'Fournisseur',
  type: 'reference',
  refType: 'fournisseur',
  description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.',
});
const contractRef = (required = false): FieldDef => ({
  key: 'marche',
  label: 'Marché ou contrat',
  type: 'reference',
  refType: 'marche',
  ...(required ? { required: true } : {}),
  description: 'Marché ou contrat auquel la pièce se rattache.',
});
const amount = (label = 'Montant', min?: number): FieldDef => ({ key: 'montant', label, type: 'number', ...(min !== undefined ? { min } : {}), description: MONTANT_AIDE });
const dateField = (key: string, label: string): FieldDef => ({ key, label, type: 'date' });
const budgetRef = (refType: string): FieldDef => ({
  key: 'ligne_budgetaire',
  label: 'Ligne budgétaire',
  type: 'reference',
  refType,
  description: 'Ligne du budget du projet que cette pièce commande ou facture. Ses montants saisis ne sont jamais remplacés.',
});

export function recommendedSupplierType(): ObjectTypeDef {
  return {
    key: 'fournisseur',
    label: 'Fournisseur',
    pluralLabel: 'Fournisseurs',
    refPrefix: 'FO',
    titleLabel: 'Nom',
    description: 'Entreprise ou personne qui fournit un bien ou un service. Un courriel ou un téléphone saisi en texte n’est pas pseudonymisé par l’export anonymisé.',
    traits: [],
    fields: [
      { key: 'contact', label: 'Contact', type: 'person', description: 'Personne à contacter chez le fournisseur.' },
      { key: 'notes', label: 'Notes', type: 'longtext' },
    ],
    roles: { description: 'notes' },
  };
}

export function recommendedContractType(): ObjectTypeDef {
  return {
    key: 'marche',
    label: 'Marché ou contrat',
    pluralLabel: 'Marchés et contrats',
    refPrefix: 'MC',
    titleLabel: 'Objet du marché',
    description: 'Marché ou contrat suivi dans le projet : montants, avenants, plafond, échéance et préavis. Exemple modifiable.',
    traits: [],
    workflow: RECOMMENDED_CONTRACT_WORKFLOW.key,
    fields: [
      { key: 'numero', label: 'Numéro', type: 'text', description: 'Numéro du marché ou du contrat.' },
      supplierField('titulaire'),
      {
        key: 'procedure',
        label: 'Procédure',
        type: 'enum',
        description: 'Procédure suivie. Options d’exemple neutres : renommez-les selon les règles de votre organisation.',
        options: [
          { key: 'procedure_1', label: 'Procédure 1' },
          { key: 'procedure_2', label: 'Procédure 2' },
          { key: 'procedure_3', label: 'Procédure 3' },
        ],
      },
      { key: 'montant_initial', label: 'Montant initial', type: 'number', min: 0, description: MONTANT_AIDE },
      { key: 'plafond', label: 'Plafond', type: 'number', min: 0, description: 'Montant maximum des commandes, s’il existe. Vide : le montant actuel sert de plafond.' },
      dateField('date_debut', 'Date de début'),
      dateField('date_fin', 'Date de fin'),
      { key: 'preavis_jours', label: 'Préavis (jours)', type: 'number', min: 0, description: 'Nombre de jours du calendrier avant la fin pour dénoncer ou reconduire.' },
      {
        key: 'date_limite_preavis',
        label: 'Date limite de préavis',
        type: 'date',
        description: 'Calculée : date de fin − préavis.',
        formula: { op: 'add_days', date: { field: 'date_fin' }, days: { op: 'mul', args: [{ field: 'preavis_jours' }, { value: -1 }] } },
      },
      { key: 'responsable', label: 'Responsable', type: 'person' },
    ],
    roles: { start: 'date_debut', due: 'date_fin', assignee: 'responsable' },
  };
}

export function recommendedAmendmentType(): ObjectTypeDef {
  return {
    key: 'avenant',
    label: 'Avenant',
    pluralLabel: 'Avenants',
    refPrefix: 'AV',
    titleLabel: 'Objet de l’avenant',
    description: 'Modification d’un marché. Montant négatif pour une moins-value.',
    traits: [],
    workflow: RECOMMENDED_PIECE_WORKFLOW.key,
    fields: [contractRef(true), amount('Montant'), dateField('date_avenant', 'Date')],
    roles: { date: 'date_avenant' },
  };
}

function pieceType(key: string, label: string, plural: string, prefix: string, extra: FieldDef[], budgetType: string | null, dated: FieldDef[] = []): ObjectTypeDef {
  return {
    key,
    label,
    pluralLabel: plural,
    refPrefix: prefix,
    traits: [],
    workflow: RECOMMENDED_PIECE_WORKFLOW.key,
    fields: [contractRef(), ...extra, supplierField(), amount('Montant', 0), dateField('date_piece', 'Date'), ...dated, ...(budgetType ? [budgetRef(budgetType)] : [])],
    roles: { date: 'date_piece' },
  };
}

/** Premier type de ligne budgétaire d'un bloc `modules.finance` valide, sinon `null` (le raccord est alors sans objet). */
export function budgetLineTypeOf(def: MethodDefinition): string | null {
  const block = def.modules?.finance;
  if (block === undefined) return null;
  return validateFinanceConfig(block, def).config?.budget?.types[0]?.typeKey ?? null;
}

export function recommendedProcurementBlock(budgetType: string | null): ProcurementConfig {
  const piece = (typeKey: string, kind: ProcurementPieceTypeConfig['kind'], extra: Partial<ProcurementPieceTypeConfig>): ProcurementPieceTypeConfig => ({
    typeKey,
    kind,
    amountField: 'montant',
    contractField: 'marche',
    supplierField: 'fournisseur',
    dateField: 'date_piece',
    ...(budgetType && kind !== 'quote' ? { budgetLineField: 'ligne_budgetaire' } : {}),
    ...extra,
  });
  return {
    contracts: [
      {
        typeKey: 'marche',
        numberField: 'numero',
        supplierField: 'titulaire',
        initialAmountField: 'montant_initial',
        ceilingField: 'plafond',
        noticeDaysField: 'preavis_jours',
        procedureField: 'procedure',
      },
    ],
    amendments: [{ typeKey: 'avenant', contractField: 'marche', amountField: 'montant', dateField: 'date_avenant' }],
    pieces: [piece('devis', 'quote', {}), piece('commande', 'order', { quoteField: 'devis' }), piece('facture', 'invoice', { orderField: 'commande', paymentDateField: 'date_paiement' })],
    suppliers: [{ typeKey: 'fournisseur' }],
    thresholds: [],
  };
}

export const RECOMMENDED_REGISTER_VIEW: ViewDef = {
  key: 'registre_marches',
  label: 'Registre des marchés',
  kind: 'list',
  typeKeys: ['marche'],
  columns: ['ref', 'title', 'state', 'numero', 'titulaire', 'montant_initial', 'plafond', 'date_fin', 'date_limite_preavis'],
};

/** Préfixe libre : celui proposé, sinon suivi d'un chiffre (2, 3…). */
function freePrefix(def: MethodDefinition, prefix: string): string {
  const used = new Set(def.objectTypes.map((t) => t.refPrefix));
  if (!used.has(prefix)) return prefix;
  for (let n = 2; n < 100; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
  return prefix;
}

/**
 * Ajoute l'exemple à une définition (copie) : types, statuts, vue « Registre des marchés » et bloc `modules.procurement`. Aucun élément de même clé
 * n'est remplacé ; un bloc existant est conservé. Le bloc `modules.finance` n'est jamais ajouté : sans budget, les
 * pièces n'ont pas de champ « Ligne budgétaire ».
 */
export function withRecommendedProcurement(def: MethodDefinition): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  const budgetType = budgetLineTypeOf(out);
  const types = [
    recommendedSupplierType(),
    recommendedContractType(),
    recommendedAmendmentType(),
    pieceType('devis', 'Devis', 'Devis', 'DV', [], null),
    pieceType('commande', 'Commande', 'Commandes', 'BC', [{ key: 'devis', label: 'Devis suivi', type: 'reference', refType: 'devis', description: 'Devis que cette commande accepte.' }], budgetType),
    pieceType('facture', 'Facture', 'Factures', 'FA', [{ key: 'commande', label: 'Commande facturée', type: 'reference', refType: 'commande', description: 'Commande que cette facture règle.' }], budgetType, [
      // Étape 4 (D-270, réponses 3 et 6) : une facture compte dans le payé de l'année de cette date ; vide : non payée.
      { ...dateField('date_paiement', 'Date de paiement'), description: 'Date à laquelle la facture a été payée. Écrivez-la une fois la facture payée.' },
    ]),
  ];
  for (const t of types) {
    if (out.objectTypes.some((x) => x.key === t.key)) continue;
    out.objectTypes.push({ ...t, refPrefix: freePrefix(out, t.refPrefix) });
  }
  for (const w of [RECOMMENDED_CONTRACT_WORKFLOW, RECOMMENDED_PIECE_WORKFLOW]) {
    if (!out.workflows.some((x) => x.key === w.key)) out.workflows.push(structuredClone(w));
  }
  // Registre des marchés : vue liste générique du type (impression et exports des vues existants).
  if (out.objectTypes.find((t) => t.key === 'marche')?.label === 'Marché ou contrat' && !out.views.some((v) => v.key === RECOMMENDED_REGISTER_VIEW.key)) {
    out.views.push(structuredClone(RECOMMENDED_REGISTER_VIEW));
  }
  out.modules = { ...(out.modules ?? {}) };
  if (out.modules.procurement === undefined) out.modules.procurement = recommendedProcurementBlock(budgetType);
  return out;
}
