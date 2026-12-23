/**
 * Méthode fournie « par phases », version 1.6.0. Ne jamais modifier ce fichier une fois diffusé : des espaces existants
 * contiendront cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Version figée précédente : 1.5.0 (`phases-1.5.0.ts`).
 * 1.6.0 = 1.5.0 + RAID complet et mise en production (audit du 2026-12-11, US-035 FUN-06 et US-037 FUN-11 ; D-335) : types
 * « Hypothèse » (transformable en risque), « Problème » et « Mise en production » (jalon, rangé dans la phase « Clôture »),
 * leurs suivis, la liste « Mises en production », les blocs `modules.raid` (hypothèses, problèmes) et `modules.checklists`
 * (check-list de bascule proposée) ; la clôture du projet demande qu'aucune mise en production ne reste en cours. Planning et
 * calendrier montrent aussi les mises en production ; la description cite l'onglet « RAID » (l'onglet « Risques » y a été
 * fusionné, D-321). Les colonnes du procès-verbal de mise en production (`changement`, `debut`, `fin`) se relient par le nom.
 * Rien d'autre ne change. Aucune règle propre à une organisation.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };

export const phasesMethod_1_6_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.phases',
  version: '1.6.0',
  name: 'Méthode par phases',
  description:
    'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine. La fiche du projet porte le cadrage (contexte, besoin, périmètre, contraintes…), repris par la note de cadrage ; l’onglet « RAID » tient les risques, les hypothèses, les problèmes et les dépendances ; chaque mise en production a sa check-list de bascule et sa période de garantie. Les documents du projet sont rangés dans l’onglet « Documents ».',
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
        description: 'Repris par la note de cadrage (onglet « Documents », « Créer ce livrable »).',
        fields: ['contexte', 'besoin', 'perimetre', 'exclusions', 'parties_prenantes', 'contraintes', 'hypotheses', 'jalons', 'enveloppe_budgetaire', 'moyens', 'organisation', 'decisions_attendues', 'criteres_reussite'],
        collapsed: true,
      },
    ],
  },
  objectTypes: [
    {
      key: 'livrable',
      label: 'Livrable',
      pluralLabel: 'Livrables',
      refPrefix: 'L',
      traits: ['deliverable'],
      workflow: 'livrable',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance', assignee: 'responsable', description: 'description' },
    },
    {
      key: 'action',
      label: 'Action',
      pluralLabel: 'Actions',
      refPrefix: 'A',
      traits: ['action'],
      workflow: 'action',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        {
          key: 'priorite',
          label: 'Priorité',
          type: 'enum',
          defaultValue: 'normale',
          options: [
            { key: 'basse', label: 'Basse' },
            { key: 'normale', label: 'Normale' },
            { key: 'haute', label: 'Haute' },
          ],
        },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', priority: 'priorite', description: 'description' },
      rules: [
        {
          key: 'echeance_apres_debut',
          severity: 'error',
          message: 'L’échéance ne peut pas précéder la date de début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'echeance' } },
              { op: 'gte', field: 'echeance', otherField: 'debut' },
            ],
          },
        },
      ],
    },
    {
      key: 'decision',
      label: 'Décision',
      pluralLabel: 'Décisions',
      refPrefix: 'D',
      traits: ['decision'],
      workflow: 'decision',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'decideur', label: 'Décideur', type: 'person' },
        { key: 'date_decision', label: 'Date de décision', type: 'date' },
      ],
      roles: { date: 'date_decision', assignee: 'decideur', description: 'description' },
    },
    {
      key: 'changement',
      label: 'Demande de changement',
      pluralLabel: 'Demandes de changement',
      refPrefix: 'C',
      traits: ['change'],
      workflow: 'changement',
      fields: [
        { key: 'demandeur', label: 'Demandeur', type: 'person' },
        { key: 'description', label: 'Changement demandé', type: 'longtext' },
        { key: 'justification', label: 'Justification', type: 'longtext' },
        { key: 'impact_delai', label: 'Impact sur le délai (jours)', type: 'number' },
        { key: 'impact_cout', label: 'Impact sur le coût', type: 'number' },
        { key: 'impact_perimetre', label: 'Impact sur le périmètre', type: 'longtext' },
      ],
      roles: { assignee: 'demandeur', description: 'description' },
    },
    {
      key: 'reunion',
      label: 'Réunion',
      pluralLabel: 'Réunions',
      refPrefix: 'R',
      traits: ['meeting'],
      workflow: 'reunion',
      titleLabel: 'Objet',
      fields: [
        { key: 'date_reunion', label: 'Date', type: 'date', required: true },
        { key: 'lieu', label: 'Lieu', type: 'text' },
        { key: 'participants', label: 'Participants', type: 'longtext' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_reunion', description: 'description' },
    },
    {
      key: 'document',
      label: 'Document',
      pluralLabel: 'Documents',
      refPrefix: 'DOC',
      description: 'Un fichier rangé dans le projet, ou un document rempli depuis un modèle ; chaque nouvelle version est gardée.',
      traits: ['document'],
      workflow: 'document',
      fields: [
        { key: 'redacteur', label: 'Rédacteur', type: 'person' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { assignee: 'redacteur', due: 'echeance', description: 'description' },
    },
    {
      key: 'reserve',
      label: 'Réserve',
      pluralLabel: 'Réserves',
      refPrefix: 'RS',
      description: 'Réserve émise à une validation, suivie jusqu’à sa levée. La personne et l’échéance sont portées par l’action qui la lève.',
      traits: [],
      workflow: 'reserve',
      fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
      roles: { description: 'description' },
    },
    {
      key: 'risque',
      label: 'Risque',
      pluralLabel: 'Risques',
      refPrefix: 'RQ',
      description: 'Événement incertain qui pourrait affecter le projet (par exemple, un retard de livraison). Échelles et seuils d’exemple, modifiables dans Méthodes.',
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
        { key: 'proprietaire', label: 'Propriétaire', type: 'person', description: 'Personne qui suit le risque et rend compte de son traitement.' },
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
    },
    {
      key: 'hypothese',
      label: 'Hypothèse',
      pluralLabel: 'Hypothèses',
      refPrefix: 'HYP',
      description: 'Ce que le projet tient pour vrai sans l’avoir encore vérifié (par exemple, « les données de l’ancien outil sont reprenables »). Invalidée, elle se transforme en risque depuis l’onglet « RAID ».',
      traits: [],
      workflow: 'hypothese',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext', description: 'Ce qui est supposé, et sur quoi on s’appuie.' },
        { key: 'consequence', label: 'Conséquence si elle est fausse', type: 'longtext', description: 'Ce qui arriverait au projet si l’hypothèse se révélait fausse.' },
        { key: 'verificateur', label: 'Personne qui vérifie', type: 'person' },
        { key: 'date_verification', label: 'À vérifier avant le', type: 'date' },
      ],
      roles: { assignee: 'verificateur', due: 'date_verification', description: 'description' },
    },
    {
      key: 'probleme',
      label: 'Problème',
      pluralLabel: 'Problèmes',
      refPrefix: 'PB',
      description: 'Difficulté déjà présente qui gêne le projet (par exemple, un matériau livré non conforme).',
      traits: [],
      workflow: 'probleme',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext', description: 'Ce qui se passe et sa conséquence. Exemple : « matériau livré non conforme, la pose est arrêtée ».' },
        { key: 'pilote', label: 'Personne en charge', type: 'person', description: 'Personne qui suit la résolution.' },
        { key: 'echeance', label: 'Échéance', type: 'date', description: 'Date à laquelle le problème devrait être résolu.' },
        { key: 'resolution', label: 'Résolution', type: 'longtext', description: 'Ce qui a été fait pour le résoudre.' },
      ],
      roles: { assignee: 'pilote', due: 'echeance', description: 'description' },
    },
    {
      key: 'mise_en_production',
      label: 'Mise en production',
      pluralLabel: 'Mises en production',
      refPrefix: 'MEP',
      description:
        'Passage en service de ce que livre le projet : date et fenêtre de bascule, plan de retour arrière, vérifications, période de garantie puis reprise par l’exploitation. La fiche propose la check-list de bascule.',
      traits: ['milestone'],
      workflow: 'mise_en_production',
      fields: [
        { key: 'changement', label: 'Ce qui est mis en production', type: 'text', description: 'Exemple : « version 2 du portail des demandes ».' },
        { key: 'debut', label: 'Date de bascule', type: 'date' },
        { key: 'fin', label: 'Fin de la bascule', type: 'date', description: 'Si la bascule dure plusieurs jours.' },
        { key: 'fenetre', label: 'Créneau de bascule', type: 'text', description: 'Moment où le service peut être interrompu. Exemple : « samedi 8 h – 12 h ».' },
        { key: 'responsable_bascule', label: 'Responsable de la bascule', type: 'person' },
        { key: 'plan_retour_arriere', label: 'Plan de retour arrière', type: 'longtext', description: 'Comment revenir à la situation d’avant, et à partir de quand on le décide.' },
        { key: 'verifications', label: 'Vérifications après bascule', type: 'longtext', description: 'Ce que l’on contrôle pour dire que la mise en production a réussi.' },
        { key: 'fin_garantie', label: 'Fin de la période de garantie', type: 'date', description: 'Jusqu’à quand le projet suit de près le service rendu (corrections, accompagnement) avant de le passer à l’exploitation.' },
        { key: 'reprise_exploitation', label: 'Reprise par l’exploitation', type: 'text', description: 'Équipe ou personne qui assure le service ensuite.' },
      ],
      roles: { assignee: 'responsable_bascule', date: 'debut', description: 'verifications' },
    },
  ],
  workflows: [
    {
      key: 'livrable',
      label: 'Cycle des livrables',
      initial: 'a_produire',
      states: [
        { key: 'a_produire', label: 'À produire', category: 'todo' },
        { key: 'en_redaction', label: 'En rédaction', category: 'active' },
        { key: 'a_valider', label: 'À valider', category: 'active' },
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
        { key: 'bloquee', label: 'Bloquée', category: 'active', color: '#b45309', blocked: true },
        { key: 'terminee', label: 'Terminée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
    },
    {
      key: 'decision',
      label: 'Instruction des décisions',
      initial: 'a_instruire',
      states: [
        { key: 'a_instruire', label: 'À instruire', category: 'todo' },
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
        { key: 'en_instruction', label: 'En instruction', category: 'active' },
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
      deliverableTypes: ['livrable', 'mise_en_production'],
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
  ],
  modules: {
    // Audit US-035 (FUN-06) : RAID au sens courant — hypothèses (transformables en risque) et problèmes.
    raid: {
      problems: [{ typeKey: 'probleme' }],
      assumptions: [{ typeKey: 'hypothese', invalidState: 'invalidee' }],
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
    // D-294 : rôle « réserves » seulement (ni exigences, ni cas de test, ni campagnes, ni matrice).
    quality: { reserves: { typeKey: 'reserve' } },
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
        },
      ],
      levels: [
        { key: 'faible', label: 'Faible', min: 1, color: '#15803d' },
        { key: 'moyen', label: 'Moyen', min: 4, color: '#ca8a04' },
        { key: 'eleve', label: 'Élevé', min: 8, color: '#ea580c' },
        { key: 'critique', label: 'Critique', min: 12, color: '#b91c1c' },
      ],
    },
  },
};
