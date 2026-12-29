/**
 * Méthode fournie « par phases », version 1.17.0. FIGÉE une fois livrée (empreinte vérifiée par tests/unit/builtin-frozen.test.ts). Version
 * figée précédente : 1.16.0 (`phases-1.16.0.ts`), recopiée à ceci près (audit du 2026-12-29, D-870) : le type « Exigence » et ses statuts,
 * le champ facultatif « Exigence vérifiée » du cas de test, et leur place dans la recette, qui montre la matrice de traçabilité dès la
 * première exigence. Aucun champ, état ni vue retiré : passage sans perte.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';
import { ACHATS_CLOTURE, ACHATS_REGLAGES, ACHATS_STATUTS, COMMANDE_REGLAGE, FACTURE_REGLAGE } from './phases-1.16.0-achats';
import { ENSEIGNEMENT_TYPE, ENSEIGNEMENT_VIEW, ENSEIGNEMENT_WORKFLOW } from './enseignements-d804';
import { phasesObjectTypes_1_16_0 } from './phases-1.16.0-elements';
import { DEVIS_REGLAGE } from './phases-1.16.0-offres';
import { VISITE_STATUTS, VISITES_REGLAGE } from './phases-1.16.0-visites';
import { avecExigences, EXIGENCE_STATUTS } from './phases-1.17.0-exigences';
import { SUITE_STATUTS, SUITES_REGLAGE } from './suites-phases-1.16.0-simple-1.18.0';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };

export const phasesMethod_1_17_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.phases',
  version: '1.17.0',
  name: 'Méthode par phases',
  description:
    'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine. Dans le menu du projet, huit volets : Tableau de bord ; Tâches (livrables, actions) ; Planning (planning, étapes et jalons, références) ; Risques et décisions (RAID : risques, hypothèses, problèmes, dépendances ; registre des décisions ; changements) ; Réunions et communication (réunions, parties prenantes : registre, carte, plan de communication) ; Budget et achats (budget : lignes prévues, commandées, payées, reliées aux commandes et factures ; marchés et achats : marchés, devis, commandes et leur accord, réceptions, factures jusqu’au paiement, matériel remis) ; Documents (documents, recette : cas de test, campagnes, anomalies, réserves ; visites et leurs comptes rendus ; mises en production avec check-list de bascule et période de garantie) ; Fiche projet (avec le cadrage : contexte, besoin, périmètre, contraintes…, repris par la note de cadrage, et les suites à garder après la clôture).',
  projectFields: [
    { key: 'objectifs', label: 'Objectifs', type: 'longtext', description: 'Ce que le projet doit atteindre. Exemple : « réduire de moitié le délai de traitement des demandes ».' },
    { key: 'chef_projet', label: 'Chef de projet', type: 'person' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
    { key: 'contexte', label: 'Contexte', type: 'longtext', description: 'Situation de départ et origine de la demande.' },
    { key: 'besoin', label: 'Besoin', type: 'longtext', description: 'Le besoin exprimé, dans les mots de ceux qui le portent.' },
    { key: 'perimetre', label: 'Périmètre', type: 'longtext', description: 'Ce que le projet couvre.' },
    { key: 'exclusions', label: 'Exclusions', type: 'longtext', description: 'Ce que le projet ne couvre pas.' },
    { key: 'parties_prenantes', label: 'Parties prenantes', type: 'longtext', description: 'Personnes et services concernés, et leur rôle.' },
    { key: 'contraintes', label: 'Contraintes', type: 'longtext', description: 'Délais, budget, règles ou moyens imposés.' },
    { key: 'hypotheses', label: 'Hypothèses', type: 'longtext', description: 'Ce qui est tenu pour acquis au moment du cadrage.' },
    { key: 'jalons', label: 'Jalons envisagés', type: 'longtext', description: 'Grandes étapes et dates visées.' },
    { key: 'enveloppe_budgetaire', label: 'Budget envisagé', type: 'number', min: 0 },
    { key: 'moyens', label: 'Moyens', type: 'longtext', description: 'Personnes, compétences, outils et charge estimés.' },
    { key: 'organisation', label: 'Organisation', type: 'longtext', description: 'Qui pilote, qui décide, qui réalise.' },
    { key: 'decisions_attendues', label: 'Décisions attendues', type: 'longtext', description: 'Ce que l’on demande de décider à l’issue du cadrage.' },
    { key: 'criteres_reussite', label: 'Critères de réussite', type: 'longtext', description: 'Comment on saura que le projet a réussi.' },
  ],
  projectForm: {
    sections: [
      { key: 'identite', label: 'Le projet', fields: ['objectifs', 'chef_projet', 'date_debut', 'date_fin'] },
      {
        key: 'cadrage',
        label: 'Cadrage',
        description: 'Repris par la note de cadrage : volet « Documents », « Créer un livrable (note de cadrage…) ».',
        fields: ['contexte', 'besoin', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'enveloppe_budgetaire', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite'],
        collapsed: true,
      },
    ],
  },
  projectRules: [
    {
      key: 'fin_apres_debut',
      severity: 'error',
      message: 'La date de fin prévue ne peut pas précéder la date de début.',
      condition: {
        op: 'any',
        conditions: [
          { op: 'not', condition: { op: 'filled', field: 'date_debut' } },
          { op: 'not', condition: { op: 'filled', field: 'date_fin' } },
          { op: 'gte', field: 'date_fin', otherField: 'date_debut' },
        ],
      },
    },
  ],
  objectTypes: [...avecExigences(phasesObjectTypes_1_16_0), ENSEIGNEMENT_TYPE],
  workflows: [
    ...ACHATS_STATUTS,
    VISITE_STATUTS,
    SUITE_STATUTS,
    EXIGENCE_STATUTS,
    {
      key: 'livrable',
      label: 'Cycle des livrables',
      initial: 'a_produire',
      states: [
        { key: 'a_produire', label: 'À produire', category: 'todo' },
        { key: 'en_redaction', label: 'En rédaction', category: 'active' },
        { key: 'a_valider', label: 'À valider', category: 'active', maxDays: 10 },
        { key: 'valide', label: 'Validé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
    },
    {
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
    },
    {
      key: 'decision',
      label: 'Instruction des décisions',
      initial: 'a_instruire',
      states: [
        { key: 'a_instruire', label: 'À instruire', category: 'todo', maxDays: 15 },
        { key: 'prise', label: 'Prise', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        {
          from: ['a_instruire'],
          to: 'prise',
          label: 'Enregistrer la décision',
          conditions: [
            { op: 'filled', field: 'decideur' },
            { op: 'filled', field: 'date_decision' },
          ],
        },
        { from: ['a_instruire'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
        { from: ['prise', 'abandonnee'], to: 'a_instruire', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'changement',
      label: 'Arbitrage des changements',
      initial: 'demandee',
      states: [
        { key: 'demandee', label: 'Demandée', category: 'todo' },
        { key: 'en_instruction', label: 'En instruction', category: 'active', maxDays: 10 },
        { key: 'approuvee', label: 'Approuvée', category: 'done' },
        { key: 'rejetee', label: 'Rejetée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['demandee'], to: 'en_instruction', label: 'Instruire' },
        {
          from: ['en_instruction'],
          to: 'approuvee',
          label: 'Approuver',
          commentRequired: true,
          conditions: [
            {
              op: 'any',
              message: 'Décrivez au moins un impact (délai, coût ou périmètre) avant l’arbitrage.',
              conditions: [
                { op: 'filled', field: 'impact_delai' },
                { op: 'filled', field: 'impact_cout' },
                { op: 'filled', field: 'impact_perimetre' },
              ],
            },
          ],
        },
        { from: ['demandee', 'en_instruction'], to: 'rejetee', label: 'Rejeter', commentRequired: true },
      ],
    },
    {
      key: 'reunion',
      label: 'Cycle des réunions',
      initial: 'planifiee',
      states: [
        { key: 'planifiee', label: 'Planifiée', category: 'todo' },
        { key: 'tenue', label: 'Tenue', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'document',
      label: 'Suivi des documents',
      initial: 'en_cours',
      states: [
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'termine', label: 'Terminé', category: 'done' },
      ],
    },
    {
      key: 'reserve',
      label: 'Suivi des réserves',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
        { key: 'levee', label: 'Levée', category: 'done' },
      ],
    },
    {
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
    },
    {
      key: 'hypothese',
      label: 'Suivi des hypothèses',
      initial: 'a_verifier',
      states: [
        { key: 'a_verifier', label: 'À vérifier', category: 'todo' },
        { key: 'confirmee', label: 'Confirmée', category: 'done' },
        { key: 'invalidee', label: 'Invalidée', category: 'active', color: '#b45309' },
        { key: 'traitee', label: 'Traitée', category: 'done' },
      ],
      transitions: [
        { from: ['a_verifier'], to: 'confirmee', label: 'Confirmer' },
        { from: ['a_verifier'], to: 'invalidee', label: 'Invalider', commentRequired: true },
        { from: ['invalidee'], to: 'traitee', label: 'Marquer traitée' },
        { from: ['confirmee', 'invalidee', 'traitee'], to: 'a_verifier', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'probleme',
      label: 'Suivi des problèmes',
      initial: 'ouvert',
      states: [
        { key: 'ouvert', label: 'Ouvert', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'resolu', label: 'Résolu', category: 'done' },
        { key: 'annule', label: 'Annulé', category: 'cancelled' },
      ],
      transitions: [
        { from: ['ouvert'], to: 'en_cours', label: 'Prendre en charge' },
        { from: ['ouvert', 'en_cours'], to: 'resolu', label: 'Résoudre' },
        { from: ['ouvert', 'en_cours'], to: 'annule', label: 'Annuler', commentRequired: true },
        { from: ['resolu', 'annule'], to: 'ouvert', label: 'Rouvrir', commentRequired: true },
      ],
    },
    {
      key: 'mise_en_production',
      label: 'Suivi des mises en production',
      initial: 'preparee',
      states: [
        { key: 'preparee', label: 'En préparation', category: 'todo' },
        { key: 'en_bascule', label: 'En bascule', category: 'active' },
        { key: 'en_garantie', label: 'En période de garantie', category: 'active' },
        { key: 'transmise', label: 'Transmise à l’exploitation', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        {
          from: ['preparee'],
          to: 'en_bascule',
          label: 'Lancer la bascule',
          conditions: [
            { op: 'filled', field: 'debut', message: 'Indiquez la date de bascule.' },
            { op: 'filled', field: 'plan_retour_arriere', message: 'Décrivez le plan de retour arrière avant de basculer.' },
          ],
        },
        { from: ['en_bascule'], to: 'preparee', label: 'Revenir en arrière', commentRequired: true },
        { from: ['en_bascule'], to: 'en_garantie', label: 'Bascule réussie', conditions: [{ op: 'filled', field: 'fin_garantie', message: 'Indiquez la fin de la période de garantie.' }] },
        {
          from: ['en_garantie'],
          to: 'transmise',
          label: 'Transmettre à l’exploitation',
          conditions: [{ op: 'filled', field: 'reprise_exploitation', message: 'Indiquez qui reprend le service.' }],
        },
        { from: ['preparee'], to: 'annulee', label: 'Annuler', commentRequired: true },
        { from: ['annulee'], to: 'preparee', label: 'Reprendre', commentRequired: true },
      ],
    },
    {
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
    },
    {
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
    },
    {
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
    },
    {
      key: 'cycle_piece_achat',
      label: 'Cycle d’une pièce d’achat',
      initial: 'en_preparation',
      states: [
        { key: 'en_preparation', label: 'En préparation', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'close', label: 'Close', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'cas_de_test',
      label: 'Suivi des cas de test',
      initial: 'a_preparer',
      states: [
        { key: 'a_preparer', label: 'À préparer', category: 'todo' },
        { key: 'pret', label: 'Prêt', category: 'active' },
        { key: 'valide', label: 'Validé', category: 'done' },
        { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_preparer'], to: 'pret', label: 'Prêt à exécuter', conditions: [{ op: 'filled', field: 'resultat_attendu', message: 'Écrivez le résultat attendu.' }] },
        { from: ['pret'], to: 'valide', label: 'Valider' },
        { from: ['valide', 'abandonne'], to: 'pret', label: 'Reprendre' },
        { from: ['a_preparer', 'pret'], to: 'abandonne', label: 'Abandonner', commentRequired: true },
      ],
    },
    {
      key: 'campagne',
      label: 'Suivi des campagnes de recette',
      initial: 'preparee',
      states: [
        { key: 'preparee', label: 'Préparée', category: 'todo' },
        { key: 'en_cours', label: 'En cours', category: 'active' },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
    },
    {
      key: 'execution',
      label: 'Résultat d’une exécution',
      initial: 'a_executer',
      states: [
        { key: 'a_executer', label: 'À exécuter', category: 'todo' },
        { key: 'en_echec', label: 'En échec', category: 'active', color: '#b91c1c' },
        { key: 'reussie', label: 'Réussie', category: 'done' },
        { key: 'abandonnee', label: 'Abandonnée', category: 'cancelled' },
      ],
      transitions: [
        { from: ['a_executer', 'en_echec'], to: 'reussie', label: 'Réussie' },
        { from: ['a_executer'], to: 'en_echec', label: 'En échec', conditions: [{ op: 'filled', field: 'resultat_obtenu', message: 'Notez le résultat obtenu.' }] },
        { from: ['reussie', 'en_echec'], to: 'a_executer', label: 'Rejouer' },
        { from: ['a_executer', 'en_echec'], to: 'abandonnee', label: 'Abandonner', commentRequired: true },
      ],
    },
    {
      key: 'anomalie',
      label: 'Suivi des anomalies',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'todo' },
        { key: 'en_correction', label: 'En correction', category: 'active' },
        { key: 'corrigee', label: 'Corrigée', category: 'done' },
        { key: 'rejetee', label: 'Rejetée', category: 'cancelled' },
      ],
    },
    // Cycle d'achat des lignes budgétaires (FUN-N17) : exemple modifiable dans le Studio.
    {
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
        // Sans montant exigé : une commande ou une facture reliée à la ligne en porte le montant (pas de double saisie).
        { from: ['demande'], to: 'commandee', label: 'Commander' },
        { from: ['commandee'], to: 'payee', label: 'Payer' },
        { from: ['demande', 'commandee'], to: 'annulee', label: 'Annuler la dépense', commentRequired: true },
        { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
      ],
    },
    // D-571 : un virement ne compte dans le budget qu'une fois validé.
    {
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
    },
    ENSEIGNEMENT_WORKFLOW,
  ],
  phases: [
    {
      key: 'cadrage',
      label: 'Cadrage',
      description: 'Définir les objectifs, le périmètre et l’organisation du projet.',
      deliverableTypes: ['livrable', 'decision'],
      exit: {
        label: 'Validation du cadrage',
        derogable: true,
        checks: [
          { kind: 'min_items', typeKeys: ['livrable'], scope: 'phase', min: 1, condition: done, message: 'Au moins un livrable du cadrage est validé.' },
          { kind: 'all_items', typeKeys: ['livrable'], scope: 'phase', condition: closed, message: 'Tous les livrables du cadrage sont validés ou abandonnés.' },
        ],
      },
    },
    {
      key: 'realisation',
      label: 'Réalisation',
      description: 'Produire les livrables et conduire les actions du projet.',
      deliverableTypes: ['livrable', 'action'],
      exit: {
        label: 'Fin de réalisation',
        derogable: true,
        checks: [
          { kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: closed, message: 'Toutes les actions de la réalisation sont terminées ou annulées.' },
          { kind: 'all_items', typeKeys: ['livrable'], scope: 'phase', condition: closed, message: 'Tous les livrables de la réalisation sont validés ou abandonnés.' },
        ],
      },
    },
    {
      key: 'cloture',
      label: 'Clôture',
      description: 'Réceptionner, faire le bilan et préparer l’archivage.',
      deliverableTypes: ['livrable', 'mise_en_production', 'enseignement'],
      exit: {
        label: 'Validation de la clôture',
        checks: [{ kind: 'all_items', typeKeys: ['livrable'], scope: 'phase', condition: closed, message: 'Les livrables de clôture sont validés ou abandonnés.' }],
      },
    },
  ],
  closure: {
    derogable: true,
    checks: [
      { kind: 'all_items', typeKeys: ['action'], scope: 'project', condition: closed, message: 'Aucune action ne reste ouverte.' },
      { kind: 'all_items', typeKeys: ['decision'], scope: 'project', condition: closed, message: 'Aucune décision ne reste à instruire.' },
      { kind: 'all_items', typeKeys: ['changement'], scope: 'project', condition: closed, message: 'Aucune demande de changement ne reste en cours d’arbitrage.' },
      { kind: 'all_items', typeKeys: ['mise_en_production'], scope: 'project', condition: closed, message: 'Aucune mise en production ne reste en cours.' },
      ...ACHATS_CLOTURE,
    ],
  },
  views: [
    { key: 'livrables', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['livrable', 'action', 'mise_en_production'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['livrable', 'action', 'reunion', 'mise_en_production'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    {
      key: 'changements',
      label: 'Changements',
      kind: 'list',
      typeKeys: ['changement'],
      columns: ['ref', 'title', 'state', 'demandeur', 'impact_delai', 'impact_cout'],
    },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
    {
      key: 'mises_en_production',
      label: 'Mises en production',
      kind: 'list',
      typeKeys: ['mise_en_production'],
      columns: ['ref', 'title', 'state', 'debut', 'fenetre', 'fin_garantie'],
    },
    {
      key: 'registre_marches',
      label: 'Registre des marchés',
      kind: 'list',
      typeKeys: ['marche'],
      columns: ['ref', 'title', 'state', 'numero', 'titulaire', 'montant_initial', 'plafond', 'date_fin', 'date_limite_preavis'],
    },
    ENSEIGNEMENT_VIEW,
  ],
  modules: {
    // D-791 à D-794 : réserves et visites, suites après la clôture.
    visits: VISITES_REGLAGE,
    followups: SUITES_REGLAGE,
    // Audit du 2026-12-16, FUN-N19 : impacts des demandes de changement comptés (délai en jours de travail, coût).
    changes: { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout', urgencyField: 'urgence', dueField: 'reponse_avant', deciderField: 'decideur' }] },
    // D-574 : remise, validation et refus des livrables.
    deliverables: {
      types: [
        {
          typeKey: 'livrable',
          acceptorField: 'valideur',
          criteriaField: 'criteres_validation',
          submittedState: 'a_valider',
          acceptedState: 'valide',
          reworkState: 'en_redaction',
        },
      ],
    },
    // Audit US-035 (FUN-06) : RAID au sens courant — hypothèses (transformables en risque) et problèmes.
    raid: {
      problems: [{ typeKey: 'probleme' }],
      assumptions: [{ typeKey: 'hypothese', invalidState: 'invalidee' }],
      // D-570 : criticité après traitement et revue des risques (écart proposé, toujours modifiable).
      riskReviews: [
        {
          typeKey: 'risque',
          nextReviewField: 'prochaine_revue',
          lastReviewField: 'derniere_revue',
          residualProbabilityField: 'probabilite_apres',
          residualImpactField: 'impact_apres',
          reviewEveryDays: 30,
        },
      ],
      // D-572 : raison, date limite, options étudiées, conséquences et relecture d'une décision.
      decisions: [
        {
          typeKey: 'decision',
          reasonField: 'motif',
          reviewField: 'date_revue',
          optionsField: 'options_etudiees',
          consequencesField: 'consequences',
        },
      ],
    },
    // Audit US-037 (FUN-11) : check-list de bascule proposée sur une mise en production (rien n'est posé tout seul).
    checklists: {
      templates: [
        {
          typeKey: 'mise_en_production',
          lists: [
            {
              title: 'Avant la bascule',
              entries: [
                'Fenêtre de bascule convenue avec les utilisateurs',
                'Utilisateurs prévenus de l’interruption',
                'Sauvegarde faite et relue',
                'Plan de retour arrière écrit et partagé',
                'Accord donné pour basculer',
              ],
            },
            {
              title: 'Bascule',
              entries: ['Service arrêté ou mis en lecture seule', 'Nouvelle version installée', 'Données reprises', 'Vérifications après bascule faites', 'Service rouvert'],
            },
            {
              title: 'Après la bascule',
              entries: [
                'Utilisateurs informés de la remise en service',
                'Anomalies de la période de garantie suivies',
                'Documentation remise à l’exploitation',
                'Reprise par l’exploitation actée',
              ],
            },
          ],
        },
      ],
    },
    // Recette complète (audit US-026, FUN-01) : cas de test, campagnes, exécutions, anomalies et réserves ; le procès-verbal de
    // recette se génère depuis une campagne. Exigences facultatives (D-870) : la matrice paraît dès la première.
    quality: {
      requirements: { typeKey: 'exigence' },
      tests: { typeKey: 'cas_de_test', requirementField: 'exigence', passedStates: ['valide'], failedStates: [] },
      campaigns: { typeKey: 'campagne' },
      executions: { typeKey: 'execution', testField: 'cas_de_test', campaignField: 'campagne', passedStates: ['reussie'], failedStates: ['en_echec'] },
      anomalies: { typeKey: 'anomalie', linkField: 'execution', severityField: 'gravite' },
      reserves: { typeKey: 'reserve', campaignField: 'campagne' },
    },
    // FUN-01 (audit du 2026-12-11) : registre des risques, échelles et seuils d'EXEMPLE (Q-STU-3), modifiables.
    risks: {
      types: [
        {
          typeKey: 'risque',
          probabilityField: 'probabilite',
          impactField: 'impact',
          scoreField: 'criticite',
          treatmentFields: ['strategie', 'plan_traitement', 'echeance_traitement'],
          ownerField: 'proprietaire',
          // D-570 : opportunités, coût probable (chances d'EXEMPLE, modifiables) et réserve conseillée.
          natureField: 'nature',
          opportunityOption: 'opportunite',
          categoryField: 'famille',
          probabilityPercents: { rare: 10, possible: 30, probable: 60, quasi_certain: 90 },
          costField: 'cout_si_arrive',
          delayField: 'delai_si_arrive',
          residualCostField: 'cout_apres',
          treatmentCostField: 'cout_traitement',
          proximityField: 'date_probable',
        },
      ],
      levels: [
        { key: 'faible', label: 'Faible', min: 1, color: '#15803d' },
        { key: 'moyen', label: 'Moyen', min: 4, color: '#ca8a04' },
        { key: 'eleve', label: 'Élevé', min: 8, color: '#ea580c' },
        { key: 'critique', label: 'Critique', min: 12, color: '#b91c1c' },
      ],
    },
    // Audit US-026 (FUN-01) : registre et carte des parties prenantes, matrice RACI et plan de communication d’exemple.
    stakeholders: {
      types: [
        {
          typeKey: 'partie_prenante',
          personField: 'personne',
          influenceField: 'influence',
          interestField: 'interet',
          expectationsField: 'attentes',
          cells: [
            { influence: 'forte', interest: 'fort', label: 'Associer étroitement' },
            { influence: 'forte', interest: 'faible', label: 'Tenir satisfait' },
            { influence: 'faible', interest: 'fort', label: 'Tenir informé' },
            { influence: 'faible', interest: 'faible', label: 'Surveiller' },
          ],
        },
      ],
      raci: { activityTypes: ['livrable', 'action', 'changement'] },
      plan: { typeKey: 'communication_prevue', audienceField: 'destinataire', communicationField: 'communication' },
    },
    // Audit US-026 (FUN-01) : marchés et achats d’exemple (procédures neutres, aucun seuil) ; commandes et factures reliées à une ligne budgétaire (FUN-N17).
    procurement: {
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
      pieces: [
        { typeKey: 'devis', kind: 'quote', amountField: 'montant', contractField: 'marche', supplierField: 'fournisseur', dateField: 'date_piece', ...DEVIS_REGLAGE },
        { typeKey: 'commande', kind: 'order', amountField: 'montant', contractField: 'marche', budgetLineField: 'ligne_budgetaire', supplierField: 'fournisseur', dateField: 'date_piece', quoteField: 'devis', ...COMMANDE_REGLAGE },
        {
          typeKey: 'facture',
          kind: 'invoice',
          amountField: 'montant',
          contractField: 'marche',
          budgetLineField: 'ligne_budgetaire',
          supplierField: 'fournisseur',
          dateField: 'date_piece',
          orderField: 'commande',
          paymentDateField: 'date_paiement',
          ...FACTURE_REGLAGE,
        },
      ],
      suppliers: [{ typeKey: 'fournisseur' }],
      ...ACHATS_REGLAGES,
      thresholds: [],
    },
    // Budget générique (FUN-N17) : prévu, commandé, payé, par catégorie, enveloppe = « Budget envisagé » de la fiche ; aucun seuil d'alerte.
    finance: {
      workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
      budget: {
        types: [
          {
            typeKey: 'ligne_budgetaire',
            plannedField: 'montant_prevu',
            committedField: 'montant_engage',
            actualField: 'montant_realise',
            categoryField: 'categorie',
            // D-571 : nature, devis, coût final estimé, quantité × prix et date de paiement prévue.
            natureField: 'nature',
            quoteAmountField: 'montant_devis',
            forecastField: 'cout_final_estime',
            quantityField: 'quantite',
            unitPriceField: 'prix_unitaire',
            plannedDateField: 'date_prevue',
          },
        ],
        currency: '€',
        envelopeField: 'enveloppe_budgetaire',
        transfers: { typeKey: 'virement', fromField: 'ligne_origine', toField: 'ligne_arrivee', amountField: 'montant' },
        reserveCategories: ['reserve'],
      },
    },
  },
};
