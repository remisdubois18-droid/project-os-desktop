/**
 * Méthode fournie « par phases » 1.16.0 : achats suivis jusqu'au paiement, réceptions et matériel remis (D-773 à D-778). Mêmes champs et mêmes
 * statuts que l'exemple du Studio (`core/procurement/recommended-follow-up.ts`), écrits ici en toutes lettres : une version remise ne change plus.
 * Les clés de statut de la commande et de la facture sont gardées : un projet en cours change de version sans perte.
 */
import type { Condition, FieldDef, ObjectTypeDef, PhaseCheck, WorkflowDef } from '../../contracts/method';

export const COMMANDE_CHAMPS: FieldDef[] = [
  { key: 'accord_par', label: 'Accord donné par', type: 'person', description: 'Rempli par « Donner l’accord ».' },
  { key: 'accord_le', label: 'Accord donné le', type: 'date' },
];

export const FACTURE_CHAMPS: FieldDef[] = [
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
    formula: {
      op: 'sub',
      args: [
        { field: 'montant' },
        {
          op: 'add',
          args: [
            { op: 'coalesce', args: [{ field: 'acompte_deduit' }, { value: 0 }] },
            { op: 'coalesce', args: [{ field: 'penalites' }, { value: 0 }] },
            { op: 'coalesce', args: [{ field: 'retenue_garantie' }, { value: 0 }] },
          ],
        },
      ],
    },
  },
  { key: 'bon_a_payer_par', label: 'Bon à payer donné par', type: 'person', description: 'Rempli par « Bon à payer ».' },
  { key: 'bon_a_payer_le', label: 'Bon à payer donné le', type: 'date' },
];

export const COMMANDE_REGLAGE = { pendingStates: ['en_preparation', 'accord_demande', 'accordee'] };

export const FACTURE_REGLAGE = {
  approvedStates: ['bon_a_payer', 'close'],
  dueField: 'date_echeance',
  depositField: 'acompte_deduit',
  penaltyField: 'penalites',
  retentionField: 'retenue_garantie',
  retentionDueField: 'retenue_a_liberer_le',
  retentionReleasedField: 'retenue_liberee_le',
};

export const ACHATS_REGLAGES = {
  orderLines: [{ typeKey: 'ligne_commande', orderField: 'commande', quantityField: 'quantite', unitPriceField: 'prix_unitaire', expectedField: 'date_attendue' }],
  receipts: [
    { typeKey: 'reception', orderField: 'commande', dateField: 'date_reception', noteField: 'bon_livraison', fileField: 'fichier_bon', personField: 'recu_par' },
  ],
  receiptLines: [
    { typeKey: 'ligne_reception', receiptField: 'reception', orderLineField: 'ligne_commande', deliveredField: 'quantite_livree', refusedField: 'quantite_refusee', reasonField: 'motif_refus' },
  ],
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

export const ACHATS_STATUTS: WorkflowDef[] = [
  {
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
  },
  {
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
      {
        from: ['en_preparation', 'en_cours', 'bon_a_payer'],
        to: 'contestee',
        label: 'Contester',
        commentRequired: true,
        set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }],
      },
      {
        from: ['bon_a_payer', 'contestee'],
        to: 'en_cours',
        label: 'Reprendre la vérification',
        commentRequired: true,
        set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }],
      },
      { from: ['bon_a_payer'], to: 'close', label: 'Payer', ask: [{ field: 'date_paiement', required: true }] },
      { from: ['close'], to: 'bon_a_payer', label: 'Annuler le paiement', commentRequired: true, set: [{ field: 'date_paiement', to: 'clear' }] },
      { from: ['en_preparation', 'en_cours', 'bon_a_payer', 'contestee'], to: 'annulee', label: 'Annuler la facture', commentRequired: true },
      { from: ['annulee'], to: 'en_preparation', label: 'Reprendre', set: [{ field: 'bon_a_payer_par', to: 'clear' }, { field: 'bon_a_payer_le', to: 'clear' }] },
    ],
  },
  {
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
  },
  {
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
  },
  {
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
        conditions: [
          { op: 'any', conditions: [{ op: 'filled', field: 'remis_a' }, { op: 'filled', field: 'lieu' }], message: 'Dites à qui, ou dans quel lieu, le matériel est remis.' },
        ],
        set: [{ field: 'date_remise', to: 'today', onlyIfEmpty: true }],
      },
      { from: ['remis'], to: 'en_stock', label: 'Reprendre en stock', set: [{ field: 'remis_a', to: 'clear' }, { field: 'lieu', to: 'clear' }, { field: 'date_remise', to: 'clear' }] },
      { from: ['en_stock', 'remis'], to: 'retire', label: 'Retirer', commentRequired: true },
      { from: ['retire'], to: 'en_stock', label: 'Remettre en stock' },
    ],
  },
];

export const ACHATS_TYPES: ObjectTypeDef[] = [
  {
    key: 'ligne_commande',
    label: 'Ligne de commande',
    pluralLabel: 'Lignes de commande',
    refPrefix: 'LC',
    titleLabel: 'Article',
    description: 'Un article commandé : quantité, prix et date de livraison attendue. Le reste à livrer se calcule à partir des réceptions.',
    traits: [],
    workflow: 'cycle_ligne_commande',
    fields: [
      { key: 'commande', label: 'Commande', type: 'reference', refType: 'commande', required: true },
      { key: 'quantite', label: 'Quantité', type: 'number', min: 0, required: true },
      { key: 'prix_unitaire', label: 'Prix unitaire', type: 'number', min: 0 },
      {
        key: 'montant_ligne',
        label: 'Montant de la ligne',
        type: 'number',
        description: 'Calculé : quantité × prix unitaire.',
        formula: { op: 'round', arg: { op: 'mul', args: [{ field: 'quantite' }, { field: 'prix_unitaire' }] }, digits: 2 },
      },
      { key: 'date_attendue', label: 'Livraison attendue le', type: 'date' },
    ],
    roles: { date: 'date_attendue' },
  },
  {
    key: 'reception',
    label: 'Réception',
    pluralLabel: 'Réceptions',
    refPrefix: 'RC',
    titleLabel: 'Livraison',
    description: 'Une livraison reçue, avec son bon. Une commande peut en avoir plusieurs.',
    traits: [],
    workflow: 'cycle_reception',
    fields: [
      { key: 'commande', label: 'Commande', type: 'reference', refType: 'commande', required: true },
      { key: 'date_reception', label: 'Reçu le', type: 'date', required: true },
      { key: 'bon_livraison', label: 'Numéro du bon de livraison', type: 'text' },
      { key: 'fichier_bon', label: 'Bon de livraison', type: 'file' },
      { key: 'recu_par', label: 'Reçu par', type: 'person' },
    ],
    roles: { date: 'date_reception' },
  },
  {
    key: 'ligne_reception',
    label: 'Ligne de réception',
    pluralLabel: 'Lignes de réception',
    refPrefix: 'LR',
    titleLabel: 'Article',
    description: 'Ce qui est arrivé pour un article commandé, et ce qui a été refusé.',
    traits: [],
    fields: [
      { key: 'reception', label: 'Réception', type: 'reference', refType: 'reception', required: true },
      { key: 'ligne_commande', label: 'Ligne de commande', type: 'reference', refType: 'ligne_commande', required: true },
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
  },
  {
    key: 'materiel',
    label: 'Matériel',
    pluralLabel: 'Matériel remis',
    refPrefix: 'MT',
    titleLabel: 'Matériel',
    description: 'Un matériel reçu : son numéro de série, sa garantie, la personne ou le lieu où il est remis, et l’ancien à reprendre.',
    traits: [],
    workflow: 'cycle_materiel',
    fields: [
      { key: 'numero_serie', label: 'Numéro de série', type: 'text' },
      { key: 'quantite', label: 'Quantité', type: 'number', min: 0, description: 'Vide : un seul. À remplir pour un lot sans numéros de série.' },
      { key: 'ligne_commande', label: 'Ligne de commande', type: 'reference', refType: 'ligne_commande' },
      { key: 'remis_a', label: 'Remis à', type: 'person' },
      { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment B, bureau 12 ».' },
      { key: 'date_remise', label: 'Remis le', type: 'date' },
      { key: 'fin_garantie', label: 'Fin de garantie', type: 'date' },
      { key: 'ancien_materiel', label: 'Ancien matériel à reprendre', type: 'text', description: 'Exemple : « Écran, numéro 4471 ».' },
      { key: 'ancien_repris_le', label: 'Ancien matériel repris le', type: 'date' },
      { key: 'notes', label: 'Notes', type: 'longtext' },
    ],
    roles: { date: 'date_remise', description: 'notes' },
  },
];

/** Rien n'est oublié à la clôture (D-778) ; comme les autres contrôles, une dérogation motivée reste possible. */
const annulee: Condition = { op: 'in', field: 'category', values: ['cancelled'] };
const terminee: Condition = { op: 'in', field: 'category', values: ['done'] };
export const ACHATS_CLOTURE: PhaseCheck[] = [
  { kind: 'all_items', typeKeys: ['commande'], scope: 'project', condition: { op: 'any', conditions: [terminee, annulee] }, message: 'Aucune commande ne reste ouverte.' },
  {
    kind: 'all_items',
    typeKeys: ['facture'],
    scope: 'project',
    // Payée pour l'écran et le budget : une date de paiement. Le statut seul ne suffit pas, la date seule non plus.
    condition: { op: 'any', conditions: [annulee, { op: 'all', conditions: [terminee, { op: 'filled', field: 'date_paiement' }] }] },
    message: 'Chaque facture est « Payée », avec sa date de paiement, ou annulée.',
  },
];
