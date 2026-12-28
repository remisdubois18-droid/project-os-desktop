/**
 * Statuts communs aux méthodes par type de projet (D-809) : achat de matériel, déploiement, travaux, événement,
 * accompagnement d’un changement. Mêmes contenus que les exemples du Studio et que la « Méthode par phases » 1.16.0, écrits ici en toutes
 * lettres. FIGÉ à la remise de la 0.10.5 avec ces méthodes en 1.0.0 : une version suivante recopie ce fichier au lieu de le changer.
 */
import type { WorkflowDef } from '../../contracts/method';

export const STATUTS_ACTION: WorkflowDef = {
  key: 'action',
  label: 'Suivi des actions',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true, maxDays: 5 },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

export const STATUTS_DECISION: WorkflowDef = {
  key: 'decision',
  label: 'Instruction des décisions',
  initial: 'a_instruire',
  states: [
    { key: 'a_instruire', label: 'À instruire', category: 'todo', maxDays: 15 },
    { key: 'prise', label: 'Prise', category: 'done' },
    { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_instruire'], to: 'prise', label: 'Enregistrer la décision', conditions: [{ op: 'filled', field: 'decideur' }, { op: 'filled', field: 'date_decision' }] },
    { from: ['a_instruire'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
    { from: ['prise', 'abandonnee'], to: 'a_instruire', label: 'Rouvrir', commentRequired: true },
  ],
};

export const STATUTS_REUNION: WorkflowDef = {
  key: 'reunion',
  label: 'Cycle des réunions',
  initial: 'planifiee',
  states: [
    { key: 'planifiee', label: 'Planifiée', category: 'todo' },
    { key: 'tenue', label: 'Tenue', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

export const STATUTS_DOCUMENT: WorkflowDef = {
  key: 'document',
  label: 'Suivi des documents',
  initial: 'en_cours',
  states: [{ key: 'en_cours', label: 'En cours', category: 'active' }, { key: 'termine', label: 'Terminé', category: 'done' }],
};

export const STATUTS_RISQUE: WorkflowDef = {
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
    {
      from: ['identifie'],
      to: 'en_traitement',
      label: 'Traiter',
      conditions: [{ op: 'filled', field: 'strategie', message: 'Choisissez une stratégie de traitement.' }],
    },
    { from: ['identifie', 'en_traitement'], to: 'clos', label: 'Clore', commentRequired: true },
    { from: ['identifie'], to: 'ecarte', label: 'Écarter', commentRequired: true },
    { from: ['clos', 'ecarte'], to: 'identifie', label: 'Rouvrir', commentRequired: true },
  ],
};

export const STATUTS_ACHAT: WorkflowDef = {
  key: 'achat',
  label: 'Cycle d’achat',
  initial: 'demande',
  states: [
    { key: 'demande', label: 'Prévue', category: 'todo' },
    { key: 'commandee', label: 'Commandée', category: 'active' },
    { key: 'payee', label: 'Payée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['demande'], to: 'commandee', label: 'Commander' },
    { from: ['commandee'], to: 'payee', label: 'Payer' },
    { from: ['demande', 'commandee'], to: 'annulee', label: 'Annuler la dépense', commentRequired: true },
    { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
  ],
};

export const STATUTS_VIREMENT: WorkflowDef = {
  key: 'virement',
  label: 'Suivi des virements',
  initial: 'propose',
  states: [
    { key: 'propose', label: 'Proposé', category: 'todo' },
    { key: 'valide', label: 'Validé', category: 'done' },
    { key: 'refuse', label: 'Refusé', category: 'cancelled' },
  ],
  transitions: [
    { from: ['propose'], to: 'valide', label: 'Valider' },
    { from: ['propose'], to: 'refuse', label: 'Refuser', commentRequired: true },
    { from: ['valide', 'refuse'], to: 'propose', label: 'Rouvrir', commentRequired: true },
  ],
};

export const STATUTS_RESERVE: WorkflowDef = {
  key: 'reserve',
  label: 'Suivi des réserves',
  initial: 'ouverte',
  states: [
    { key: 'ouverte', label: 'Ouverte', category: 'active' },
    { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
    { key: 'levee', label: 'Levée', category: 'done' },
  ],
};

export const STATUTS_CYCLE_MARCHE: WorkflowDef = {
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

export const STATUTS_CYCLE_PIECE_ACHAT: WorkflowDef = {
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

export const STATUTS_CYCLE_COMMANDE: WorkflowDef = {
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
    {
      from: ['en_preparation'],
      to: 'accord_demande',
      label: 'Demander l’accord',
      conditions: [{ op: 'filled', field: 'montant', message: 'Écrivez le montant de la commande.' }],
    },
    { from: ['accord_demande'], to: 'accordee', label: 'Donner l’accord', set: [{ field: 'accord_par', to: 'me' }, { field: 'accord_le', to: 'today' }] },
    {
      from: ['accord_demande', 'accordee'],
      to: 'en_preparation',
      label: 'Renvoyer en préparation',
      commentRequired: true,
      set: [{ field: 'accord_par', to: 'clear' }, { field: 'accord_le', to: 'clear' }],
    },
    { from: ['accordee'], to: 'en_cours', label: 'Passer la commande', set: [{ field: 'date_piece', to: 'today', onlyIfEmpty: true }] },
    { from: ['en_cours'], to: 'close', label: 'Clore' },
    { from: ['close'], to: 'en_cours', label: 'Rouvrir', commentRequired: true },
    { from: ['en_preparation', 'accord_demande', 'accordee', 'en_cours'], to: 'annulee', label: 'Annuler', commentRequired: true },
    { from: ['annulee'], to: 'en_preparation', label: 'Reprendre', set: [{ field: 'accord_par', to: 'clear' }, { field: 'accord_le', to: 'clear' }] },
  ],
};

export const STATUTS_CYCLE_FACTURE: WorkflowDef = {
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
};

export const STATUTS_CYCLE_LIGNE_COMMANDE: WorkflowDef = {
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

export const STATUTS_CYCLE_RECEPTION: WorkflowDef = {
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

export const STATUTS_CYCLE_MATERIEL: WorkflowDef = {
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
        {
          op: 'any',
          conditions: [{ op: 'filled', field: 'remis_a' }, { op: 'filled', field: 'lieu' }],
          message: 'Dites à qui, ou dans quel lieu, le matériel est remis.',
        },
      ],
      set: [{ field: 'date_remise', to: 'today', onlyIfEmpty: true }],
    },
    {
      from: ['remis'],
      to: 'en_stock',
      label: 'Reprendre en stock',
      set: [{ field: 'remis_a', to: 'clear' }, { field: 'lieu', to: 'clear' }, { field: 'date_remise', to: 'clear' }],
    },
    { from: ['en_stock', 'remis'], to: 'retire', label: 'Retirer', commentRequired: true },
    { from: ['retire'], to: 'en_stock', label: 'Remettre en stock' },
  ],
};

export const STATUTS_CYCLE_SUITE: WorkflowDef = {
  key: 'cycle_suite',
  label: 'Suivi des suites',
  initial: 'a_suivre',
  states: [
    { key: 'a_suivre', label: 'À suivre', category: 'todo' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'sans_suite', label: 'Sans suite', category: 'cancelled' },
  ],
};

export const STATUTS_CYCLE_VAGUE: WorkflowDef = {
  key: 'cycle_vague',
  label: 'Cycle d’une vague',
  initial: 'a_venir',
  states: [
    { key: 'a_venir', label: 'À venir', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

export const STATUTS_CYCLE_DEPLOIEMENT: WorkflowDef = {
  key: 'cycle_deploiement',
  label: 'Cycle d’un déploiement',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'bloque', label: 'Bloqué', category: 'active', blocked: true },
    { key: 'termine', label: 'Terminé', category: 'done' },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
  ],
  transitions: [
    { from: '*', to: 'a_faire', set: [{ field: 'raison_blocage', to: 'clear' }] },
    { from: '*', to: 'en_cours', set: [{ field: 'raison_blocage', to: 'clear' }] },
    { from: '*', to: 'bloque', ask: [{ field: 'raison_blocage', required: true }] },
    { from: '*', to: 'termine', set: [{ field: 'raison_blocage', to: 'clear' }] },
    { from: '*', to: 'abandonne', set: [{ field: 'raison_blocage', to: 'clear' }] },
  ],
};

export const STATUTS_CYCLE_SESSION: WorkflowDef = {
  key: 'cycle_session',
  label: 'Suivi d’une session',
  initial: 'prevue',
  states: [
    { key: 'prevue', label: 'Prévue', category: 'todo' },
    { key: 'confirmee', label: 'Confirmée', category: 'active' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

export const STATUTS_CYCLE_INSCRIPTION: WorkflowDef = {
  key: 'cycle_inscription',
  label: 'Suivi d’une inscription',
  initial: 'inscrite',
  states: [
    { key: 'inscrite', label: 'Inscrite', category: 'todo' },
    { key: 'absence', label: 'Absence', category: 'active' },
    { key: 'suivie', label: 'Formation suivie', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

export const STATUTS_PARTIE_PRENANTE: WorkflowDef = {
  key: 'partie_prenante',
  label: 'Suivi des parties prenantes',
  initial: 'identifiee',
  states: [
    { key: 'identifiee', label: 'Identifiée', category: 'todo' },
    { key: 'associee', label: 'Associée', category: 'active' },
    { key: 'sortie', label: 'Plus concernée', category: 'done' },
  ],
  transitions: [
    { from: ['identifiee'], to: 'associee', label: 'Associer' },
    { from: ['identifiee', 'associee'], to: 'sortie', label: 'Sortir du suivi' },
    { from: ['sortie'], to: 'identifiee', label: 'Reprendre le suivi' },
  ],
};

export const STATUTS_COMMUNICATION_PREVUE: WorkflowDef = {
  key: 'communication_prevue',
  label: 'Suivi du plan de communication',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_faire'], to: 'faite', label: 'Marquer comme faite' },
    { from: ['a_faire'], to: 'annulee', label: 'Annuler' },
    { from: ['faite', 'annulee'], to: 'a_faire', label: 'Rouvrir' },
  ],
};
