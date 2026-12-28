/**
 * EXEMPLE du suivi des achats jusqu'au paiement, des réceptions et du matériel remis (D-773 à D-777), modifiable dans le Studio : statuts
 * de la commande et de la facture, lignes de commande, réceptions, matériel. Aucune règle propre à une organisation : ni délai de
 * paiement, ni taux de retenue, ni montant à partir duquel un accord est demandé.
 */
import type { ProcurementConfig, ProcurementPieceTypeConfig } from '../contracts/api/procurement';
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';

/** Statuts de départ encore reconnus : ceux de l'exemple d'avant. Leurs clés sont gardées, un projet en cours s'y retrouve. */
const OLD_PIECE_STATES = ['en_preparation', 'en_cours', 'close', 'annulee'];
export const OLD_PIECE_WORKFLOW = 'cycle_piece_achat';

export const RECOMMENDED_ORDER_WORKFLOW: WorkflowDef = {
  key: 'cycle_commande',
  label: 'Cycle de la commande',
  initial: 'en_preparation',
  states: [
    { key: 'en_preparation', label: 'En préparation', category: 'todo' },
    { key: 'accord_demande', label: 'Accord demandé', category: 'todo', description: 'La commande attend l’accord de la personne qui décide.' },
    { key: 'accordee', label: 'Accordée', category: 'todo', description: 'L’accord est donné : la commande peut partir.' },
    { key: 'en_cours', label: 'Commandée', category: 'active' },
    { key: 'close', label: 'Close', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['en_preparation'], to: 'accord_demande', label: 'Demander l’accord', conditions: [{ op: 'filled', field: 'montant', message: 'Écrivez le montant de la commande.' }] },
    { from: ['accord_demande'], to: 'accordee', label: 'Donner l’accord', set: [{ field: 'accord_par', to: 'me' }, { field: 'accord_le', to: 'today' }] },
    { from: ['accord_demande', 'accordee'], to: 'en_preparation', label: 'Renvoyer en préparation', commentRequired: true, set: [{ field: 'accord_par', to: 'clear' }, { field: 'accord_le', to: 'clear' }] },
    { from: ['accordee'], to: 'en_cours', label: 'Passer la commande', set: [{ field: 'date_piece', to: 'today', onlyIfEmpty: true }] },
    { from: ['en_cours'], to: 'close', label: 'Clore' },
    { from: ['close'], to: 'en_cours', label: 'Rouvrir', commentRequired: true },
    { from: ['en_preparation', 'accord_demande', 'accordee', 'en_cours'], to: 'annulee', label: 'Annuler', commentRequired: true },
    { from: ['annulee'], to: 'en_preparation', label: 'Reprendre', set: [{ field: 'accord_par', to: 'clear' }, { field: 'accord_le', to: 'clear' }] },
  ],
};

export const RECOMMENDED_INVOICE_WORKFLOW: WorkflowDef = {
  key: 'cycle_facture',
  label: 'Cycle de la facture',
  initial: 'en_preparation',
  states: [
    { key: 'en_preparation', label: 'Reçue', category: 'todo' },
    { key: 'en_cours', label: 'En vérification', category: 'active', description: 'Une personne compare la facture à la commande et à ce qui a été reçu.' },
    { key: 'bon_a_payer', label: 'Bon à payer', category: 'active', description: 'La facture est vérifiée : elle peut être payée.' },
    { key: 'contestee', label: 'Contestée', category: 'active', blocked: true, description: 'Le paiement attend une réponse du fournisseur.' },
    { key: 'close', label: 'Payée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['en_preparation'], to: 'en_cours', label: 'Vérifier' },
    {
      from: ['en_preparation', 'en_cours', 'contestee'],
      to: 'bon_a_payer',
      label: 'Bon à payer',
      conditions: [{ op: 'filled', field: 'montant', message: 'Écrivez le montant de la facture.' }],
      set: [{ field: 'bon_a_payer_par', to: 'me' }, { field: 'bon_a_payer_le', to: 'today' }],
    },
    { from: ['en_preparation', 'en_cours', 'bon_a_payer'], to: 'contestee', label: 'Contester', commentRequired: true, set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }] },
    { from: ['bon_a_payer', 'contestee'], to: 'en_cours', label: 'Reprendre la vérification', commentRequired: true, set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }] },
    { from: ['bon_a_payer'], to: 'close', label: 'Payer', ask: [{ field: 'date_paiement', required: true }] },
    { from: ['close'], to: 'bon_a_payer', label: 'Annuler le paiement', commentRequired: true, set: [{ field: 'date_paiement', to: 'clear' }] },
    { from: ['en_preparation', 'en_cours', 'bon_a_payer', 'contestee'], to: 'annulee', label: 'Annuler la facture', commentRequired: true },
    { from: ['annulee'], to: 'en_preparation', label: 'Reprendre', set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }] },
  ],
};

export const RECOMMENDED_ORDER_LINE_WORKFLOW: WorkflowDef = {
  key: 'cycle_ligne_commande',
  label: 'Cycle d’une ligne de commande',
  initial: 'a_recevoir',
  states: [
    { key: 'a_recevoir', label: 'À recevoir', category: 'todo' },
    { key: 'soldee', label: 'Soldée', category: 'done', description: 'Tout est reçu, ou le reste n’est plus attendu.' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_recevoir'], to: 'soldee', label: 'Solder' },
    { from: ['a_recevoir', 'soldee'], to: 'annulee', label: 'Annuler la ligne' },
    { from: ['soldee', 'annulee'], to: 'a_recevoir', label: 'Rouvrir' },
  ],
};

export const RECOMMENDED_RECEIPT_WORKFLOW: WorkflowDef = {
  key: 'cycle_reception',
  label: 'Cycle d’une réception',
  initial: 'a_controler',
  states: [
    { key: 'a_controler', label: 'À contrôler', category: 'todo' },
    { key: 'controlee', label: 'Contrôlée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_controler'], to: 'controlee', label: 'Marquer contrôlée' },
    { from: ['a_controler', 'controlee'], to: 'annulee', label: 'Annuler la réception' },
    { from: ['controlee', 'annulee'], to: 'a_controler', label: 'Remettre à contrôler' },
  ],
};

export const RECOMMENDED_EQUIPMENT_WORKFLOW: WorkflowDef = {
  key: 'cycle_materiel',
  label: 'Cycle du matériel',
  initial: 'en_stock',
  states: [
    { key: 'en_stock', label: 'En stock', category: 'todo' },
    { key: 'remis', label: 'Remis', category: 'done' },
    { key: 'retire', label: 'Retiré', category: 'cancelled' },
  ],
  transitions: [
    {
      from: ['en_stock'],
      to: 'remis',
      label: 'Remettre',
      ask: [{ field: 'remis_a' }, { field: 'lieu' }],
      conditions: [{ op: 'any', conditions: [{ op: 'filled', field: 'remis_a' }, { op: 'filled', field: 'lieu' }], message: 'Dites à qui, ou dans quel lieu, le matériel est remis.' }],
      set: [{ field: 'date_remise', to: 'today', onlyIfEmpty: true }],
    },
    { from: ['remis'], to: 'en_stock', label: 'Reprendre en stock', set: [{ field: 'remis_a', to: 'clear' }, { field: 'lieu', to: 'clear' }, { field: 'date_remise', to: 'clear' }] },
    { from: ['en_stock', 'remis'], to: 'retire', label: 'Retirer', commentRequired: true },
    { from: ['retire'], to: 'en_stock', label: 'Remettre en stock' },
  ],
};

/** Champs ajoutés à la commande et à la facture de l'exemple (D-773 à D-775). */
export const ORDER_FOLLOW_UP_FIELDS: FieldDef[] = [
  { key: 'accord_par', label: 'Accord donné par', type: 'person', description: 'Rempli par « Donner l’accord ».' },
  { key: 'accord_le', label: 'Accord donné le', type: 'date' },
];

export function invoiceFollowUpFields(amountField: string): FieldDef[] {
  const zero = (field: string) => ({ op: 'coalesce' as const, args: [{ field }, { value: 0 }] });
  return [
    { key: 'numero_facture', label: 'Numéro de facture', type: 'text' },
    { key: 'date_echeance', label: 'Échéance de paiement', type: 'date', description: 'Dernier jour pour payer. Passée, elle donne une alerte tant que la facture n’est pas payée.' },
    { key: 'acompte_deduit', label: 'Acompte à déduire', type: 'number', min: 0, description: 'Somme déjà demandée par une facture d’acompte, inscrite à part. Exemple : 3 000 sur une facture finale de 10 000.' },
    { key: 'penalites', label: 'Pénalités', type: 'number', min: 0, description: 'Somme retirée de la facture, par exemple pour un retard.' },
    { key: 'retenue_garantie', label: 'Retenue de garantie', type: 'number', min: 0, description: 'Somme gardée, puis rendue au fournisseur à la date convenue. Exemple : 500 sur une facture de 10 000.' },
    { key: 'retenue_a_liberer_le', label: 'Retenue à rendre le', type: 'date' },
    { key: 'retenue_liberee_le', label: 'Retenue rendue le', type: 'date' },
    {
      key: 'net_a_payer',
      label: 'Net à payer',
      type: 'number',
      description: 'Calculé : montant moins acompte, pénalités et retenue de garantie.',
      formula: { op: 'sub', args: [{ field: amountField }, { op: 'add', args: [zero('acompte_deduit'), zero('penalites'), zero('retenue_garantie')] }] },
    },
    { key: 'bon_a_payer_par', label: 'Bon à payer donné par', type: 'person', description: 'Rempli par « Bon à payer ».' },
    { key: 'bon_a_payer_le', label: 'Bon à payer donné le', type: 'date' },
  ];
}

export const ORDER_FOLLOW_UP_CONFIG: Partial<ProcurementPieceTypeConfig> = { pendingStates: ['en_preparation', 'accord_demande', 'accordee'] };
export const INVOICE_FOLLOW_UP_CONFIG: Partial<ProcurementPieceTypeConfig> = {
  approvedStates: ['bon_a_payer', 'close'],
  dueField: 'date_echeance',
  depositField: 'acompte_deduit',
  penaltyField: 'penalites',
  retentionField: 'retenue_garantie',
  retentionDueField: 'retenue_a_liberer_le',
  retentionReleasedField: 'retenue_liberee_le',
};

export function orderLineType(orderType: string, key = 'ligne_commande'): ObjectTypeDef {
  return {
    key,
    label: 'Ligne de commande',
    pluralLabel: 'Lignes de commande',
    refPrefix: 'LC',
    titleLabel: 'Article',
    description: 'Un article commandé : quantité, prix et date de livraison attendue. Le reste à livrer se calcule à partir des réceptions.',
    traits: [],
    workflow: RECOMMENDED_ORDER_LINE_WORKFLOW.key,
    fields: [
      { key: 'commande', label: 'Commande', type: 'reference', refType: orderType, required: true },
      { key: 'quantite', label: 'Quantité', type: 'number', min: 0, required: true },
      { key: 'prix_unitaire', label: 'Prix unitaire', type: 'number', min: 0 },
      { key: 'montant_ligne', label: 'Montant de la ligne', type: 'number', description: 'Calculé : quantité × prix unitaire.', formula: { op: 'round', arg: { op: 'mul', args: [{ field: 'quantite' }, { field: 'prix_unitaire' }] }, digits: 2 } },
      { key: 'date_attendue', label: 'Livraison attendue le', type: 'date' },
    ],
    roles: { date: 'date_attendue' },
  };
}

export function receiptType(orderType: string, key = 'reception'): ObjectTypeDef {
  return {
    key,
    label: 'Réception',
    pluralLabel: 'Réceptions',
    refPrefix: 'RC',
    titleLabel: 'Livraison',
    description: 'Une livraison reçue, avec son bon. Une commande peut en avoir plusieurs.',
    traits: [],
    workflow: RECOMMENDED_RECEIPT_WORKFLOW.key,
    fields: [
      { key: 'commande', label: 'Commande', type: 'reference', refType: orderType, required: true },
      { key: 'date_reception', label: 'Reçu le', type: 'date', required: true },
      { key: 'bon_livraison', label: 'Numéro du bon de livraison', type: 'text' },
      { key: 'fichier_bon', label: 'Bon de livraison', type: 'file' },
      { key: 'recu_par', label: 'Reçu par', type: 'person' },
    ],
    roles: { date: 'date_reception' },
  };
}

export function receiptLineType(receipt = 'reception', line = 'ligne_commande', key = 'ligne_reception'): ObjectTypeDef {
  return {
    key,
    label: 'Ligne de réception',
    pluralLabel: 'Lignes de réception',
    refPrefix: 'LR',
    titleLabel: 'Article',
    description: 'Ce qui est arrivé pour un article commandé, et ce qui a été refusé.',
    traits: [],
    fields: [
      { key: 'reception', label: 'Réception', type: 'reference', refType: receipt, required: true },
      { key: 'ligne_commande', label: 'Ligne de commande', type: 'reference', refType: line, required: true },
      { key: 'quantite_livree', label: 'Quantité livrée', type: 'number', min: 0, required: true },
      { key: 'quantite_refusee', label: 'Dont refusée', type: 'number', min: 0 },
      { key: 'motif_refus', label: 'Motif du refus', type: 'text' },
    ],
    rules: [
      {
        key: 'refus_dans_le_livre',
        condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: 'quantite_refusee' } }, { op: 'lte', field: 'quantite_refusee', otherField: 'quantite_livree' }] },
        severity: 'error',
        message: 'La quantité refusée ne peut pas dépasser la quantité livrée.',
      },
    ],
  };
}

export function equipmentType(line: string | null = 'ligne_commande', key = 'materiel'): ObjectTypeDef {
  return {
    key,
    label: 'Matériel',
    pluralLabel: 'Matériel remis',
    refPrefix: 'MT',
    titleLabel: 'Matériel',
    description: 'Un matériel reçu : son numéro de série, sa garantie, la personne ou le lieu où il est remis, et l’ancien à reprendre.',
    traits: [],
    workflow: RECOMMENDED_EQUIPMENT_WORKFLOW.key,
    fields: [
      { key: 'numero_serie', label: 'Numéro de série', type: 'text' },
      { key: 'quantite', label: 'Quantité', type: 'number', min: 0, description: 'Vide : un seul. À remplir pour un lot sans numéros de série.' },
      ...(line ? [{ key: 'ligne_commande', label: 'Ligne de commande', type: 'reference' as const, refType: line }] : []),
      { key: 'remis_a', label: 'Remis à', type: 'person' },
      { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment B, bureau 12 ».' },
      { key: 'date_remise', label: 'Remis le', type: 'date' },
      { key: 'fin_garantie', label: 'Fin de garantie', type: 'date' },
      { key: 'ancien_materiel', label: 'Ancien matériel à reprendre', type: 'text', description: 'Exemple : « Écran, numéro 4471 ».' },
      { key: 'ancien_repris_le', label: 'Ancien matériel repris le', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'longtext' },
    ],
    roles: { date: 'date_remise', description: 'notes' },
  };
}

export const RECEIPTS_CONFIG: Pick<ProcurementConfig, 'orderLines' | 'receipts' | 'receiptLines' | 'equipment'> = {
  orderLines: [{ typeKey: 'ligne_commande', orderField: 'commande', quantityField: 'quantite', unitPriceField: 'prix_unitaire', expectedField: 'date_attendue' }],
  receipts: [{ typeKey: 'reception', orderField: 'commande', dateField: 'date_reception', noteField: 'bon_livraison', fileField: 'fichier_bon', personField: 'recu_par' }],
  receiptLines: [{ typeKey: 'ligne_reception', receiptField: 'reception', orderLineField: 'ligne_commande', deliveredField: 'quantite_livree', refusedField: 'quantite_refusee', reasonField: 'motif_refus' }],
  equipment: [
    {
      typeKey: 'materiel',
      serialField: 'numero_serie',
      orderLineField: 'ligne_commande',
      quantityField: 'quantite',
      holderField: 'remis_a',
      placeField: 'lieu',
      handoverField: 'date_remise',
      warrantyField: 'fin_garantie',
      oldField: 'ancien_materiel',
      oldReturnedField: 'ancien_repris_le',
    },
  ],
};

/** Préfixe libre : celui proposé, sinon suivi d'un chiffre (2, 3…). */
export function freePrefix(def: MethodDefinition, prefix: string): string {
  const used = new Set(def.objectTypes.map((t) => t.refPrefix));
  if (!used.has(prefix)) return prefix;
  for (let n = 2; n < 100; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
  return prefix;
}

/** Ajoute à `out` (déjà copié) les types et statuts absents ; un élément de même clé n'est jamais remplacé. */
export function addMissing(out: MethodDefinition, types: readonly ObjectTypeDef[], workflows: readonly WorkflowDef[]): void {
  for (const t of types) if (!out.objectTypes.some((x) => x.key === t.key)) out.objectTypes.push({ ...structuredClone(t), refPrefix: freePrefix(out, t.refPrefix) });
  for (const w of workflows) if (!out.workflows.some((x) => x.key === w.key)) out.workflows.push(structuredClone(w));
}

/**
 * Clé du type à désigner. Un type de même clé qui a déjà tous ces champs est repris ; un type étranger qui porte la même clé reste intact, et
 * l'ajout prend une clé libre (`reception_2`…).
 */
function ensureType(out: MethodDefinition, key: string, make: (key: string) => ObjectTypeDef, workflow?: WorkflowDef): string {
  for (let n = 1; ; n++) {
    const candidate = make(n === 1 ? key : `${key}_${n}`);
    const own = out.objectTypes.find((t) => t.key === candidate.key);
    if (own && !candidate.fields.every((f) => own.fields.some((x) => x.key === f.key && x.type === f.type && x.refType === f.refType))) continue;
    addMissing(out, [candidate], workflow ? [workflow] : []);
    return candidate.key;
  }
}

const blockOf = (def: MethodDefinition): ProcurementConfig | undefined => def.modules?.procurement as ProcurementConfig | undefined;

/** La méthode suit déjà les réceptions (lignes de commande et livraisons) et le matériel remis. */
export const hasReceipts = (c: ProcurementConfig | null | undefined): boolean => (c?.receiptLines ?? []).length > 0 && (c?.equipment ?? []).length > 0;

/**
 * Réceptions et matériel remis (D-776, D-777), ajoutés à une méthode qui suit déjà ses commandes. Rend la définition telle quelle sans
 * bloc `modules.procurement` ou sans type de commande.
 */
export function withRecommendedReceipts(def: MethodDefinition): MethodDefinition {
  const order = blockOf(def)?.pieces?.find((p) => p.kind === 'order');
  if (!order) return def;
  const out = structuredClone(def);
  const block = structuredClone(blockOf(out)!);
  const recommended = structuredClone(RECEIPTS_CONFIG);
  if ((block.receiptLines ?? []).length === 0) {
    // Des lignes ou des réceptions déjà réglées par la méthode restent les siennes.
    if ((block.orderLines ?? []).length === 0) {
      block.orderLines = [{ ...recommended.orderLines![0]!, typeKey: ensureType(out, 'ligne_commande', (key) => orderLineType(order.typeKey, key), RECOMMENDED_ORDER_LINE_WORKFLOW) }];
    }
    if ((block.receipts ?? []).length === 0) {
      block.receipts = [{ ...recommended.receipts![0]!, typeKey: ensureType(out, 'reception', (key) => receiptType(order.typeKey, key), RECOMMENDED_RECEIPT_WORKFLOW) }];
    }
    const [receipt, line] = [block.receipts![0]!.typeKey, block.orderLines![0]!.typeKey];
    block.receiptLines = [{ ...recommended.receiptLines![0]!, typeKey: ensureType(out, 'ligne_reception', (key) => receiptLineType(receipt, line, key)) }];
  }
  if ((block.equipment ?? []).length === 0) {
    const line = block.orderLines?.[0]?.typeKey ?? null;
    const cfg = { ...recommended.equipment![0]!, typeKey: ensureType(out, 'materiel', (key) => equipmentType(line, key), RECOMMENDED_EQUIPMENT_WORKFLOW) };
    if (!line) delete cfg.orderLineField;
    block.equipment = [cfg];
  }
  out.modules = { ...out.modules, procurement: block };
  return out;
}

/** La méthode suit déjà l'accord avant commande et l'échéance des factures. */
export const hasPayments = (c: ProcurementConfig | null | undefined): boolean => {
  const of = (kind: string) => (c?.pieces ?? []).filter((p) => p.kind === kind);
  return of('invoice').every((p) => p.dueField && p.approvedStates) && of('order').every((p) => p.pendingStates);
};

/**
 * Suivi jusqu'au paiement (D-773 à D-775), ajouté aux commandes et aux factures d'une méthode. Les statuts ne changent que pour un type
 * resté sur ceux de l'exemple d'avant ; sinon les champs s'ajoutent, et la méthode garde ses statuts, à régler dans le Studio.
 */
export function withRecommendedPayments(def: MethodDefinition): MethodDefinition {
  if (!blockOf(def)?.pieces?.some((p) => p.kind !== 'quote')) return def;
  const out = structuredClone(def);
  const block = structuredClone(blockOf(out)!);
  for (const p of block.pieces ?? []) {
    const type = out.objectTypes.find((t) => t.key === p.typeKey);
    if (!type || p.kind === 'quote') continue;
    const order = p.kind === 'order';
    if (order ? p.pendingStates : p.dueField && p.approvedStates) continue;
    const old = out.workflows.find((w) => w.key === type.workflow);
    const stock = old?.key === OLD_PIECE_WORKFLOW && !old.transitions && old.states.map((s) => s.key).join() === OLD_PIECE_STATES.join() && p.amountField === 'montant' && (order ? p.dateField === 'date_piece' : p.paymentDateField === 'date_paiement');
    const fields = order ? ORDER_FOLLOW_UP_FIELDS : invoiceFollowUpFields(p.amountField);
    for (const f of fields) if (!type.fields.some((x) => x.key === f.key)) type.fields.push(structuredClone(f));
    const extra: Partial<ProcurementPieceTypeConfig> = structuredClone(order ? ORDER_FOLLOW_UP_CONFIG : INVOICE_FOLLOW_UP_CONFIG);
    if (stock) {
      const next = order ? RECOMMENDED_ORDER_WORKFLOW : RECOMMENDED_INVOICE_WORKFLOW;
      addMissing(out, [], [next]);
      type.workflow = next.key;
    } else {
      delete extra.pendingStates;
      delete extra.approvedStates;
    }
    if (!order) type.roles = { ...type.roles, ...(type.roles?.due ? {} : { due: 'date_echeance' }) };
    Object.assign(p, { ...extra, ...p });
  }
  out.modules = { ...out.modules, procurement: block };
  return out;
}
