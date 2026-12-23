/**
 * Méthode fournie « par phases », version 1.9.0. Ne jamais modifier ce fichier une fois diffusé : des espaces existants
 * contiendront cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Version figée précédente : 1.8.0 (`phases-1.8.0.ts`).
 * 1.9.0 = 1.8.0 + raccords métier de l'audit du 2026-12-16 (chantier F3) :
 * - FUN-N19 : bloc `modules.changes` qui désigne les champs d'impact (délai en jours, coût) des demandes de changement : les impacts
 *   approuvés sont cumulés dans la rubrique « Changements » sans passer par le Studio ;
 * - FUN-N21 : le champ libre « Participants » de la réunion est retiré : la liste des participants est celle de la réunion (préparation
 *   et tenue), une seule saisie ;
 * - FUN-N27 : contrôles « fin après début » sur la fiche du projet (`projectRules`), la mise en production (bascule, garantie), le
 *   marché et la campagne de recette, au même niveau que l'échéance d'une action.
 * Passage de la 1.8.0 : le texte saisi dans « Participants » d'une réunion n'est pas repris (perte annoncée par l'écran de changement
 * de version). Aucune règle propre à une organisation.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };

export const phasesMethod_1_9_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.phases',
  version: '1.9.0',
  name: 'Méthode par phases',
  description:
    'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine. Dans le menu du projet, Piloter : étapes et jalons, planning, références, marchés et achats (marchés, devis, commandes, factures) ; Gouverner : fiche du projet (avec le cadrage : contexte, besoin, périmètre, contraintes…, repris par la note de cadrage), RAID (risques, hypothèses, problèmes, dépendances), registre des décisions, parties prenantes (registre, carte, plan de communication), réunions, recette (cas de test, campagnes, anomalies, réserves) ; Produire : livrables, actions, changements, mises en production avec check-list de bascule et période de garantie, documents.',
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
        description: 'Repris par la note de cadrage : rubrique « Documents » (Produire), « Créer un livrable… ».',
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
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'campagne', label: 'Campagne de recette', type: 'reference', refType: 'campagne', description: 'La campagne de recette qui a émis la réserve, s’il y en a une.' },
      ],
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
      description: 'Ce que le projet tient pour vrai sans l’avoir encore vérifié (par exemple, « les données de l’ancien outil sont reprenables »). Invalidée, elle se transforme en risque depuis la rubrique « RAID ».',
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
      rules: [
        {
          key: 'fin_bascule_apres_debut',
          severity: 'error',
          message: 'La fin de la bascule ne peut pas précéder la date de bascule.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'gte', field: 'fin', otherField: 'debut' },
            ],
          },
        },
        {
          key: 'garantie_apres_bascule',
          severity: 'error',
          message: 'La fin de la période de garantie ne peut pas précéder la date de bascule.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'fin_garantie' } },
              { op: 'gte', field: 'fin_garantie', otherField: 'debut' },
            ],
          },
        },
        {
          key: 'garantie_apres_fin_bascule',
          severity: 'error',
          message: 'La fin de la période de garantie ne peut pas précéder la fin de la bascule.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'not', condition: { op: 'filled', field: 'fin_garantie' } },
              { op: 'gte', field: 'fin_garantie', otherField: 'fin' },
            ],
          },
        },
      ],
    },
    {
      key: 'partie_prenante',
      label: 'Partie prenante',
      pluralLabel: 'Parties prenantes',
      refPrefix: 'PP',
      titleLabel: 'Personne ou groupe',
      description:
        'Personne ou groupe concerné par le projet, avec son influence et son intérêt. Configuration d’exemple, modifiable dans Méthodes. L’influence et l’intérêt sont des appréciations sur des personnes : n’écrivez que ce qui sert le projet.',
      traits: [],
      workflow: 'partie_prenante',
      fields: [
        { key: 'personne', label: 'Personne', type: 'person', description: 'La personne, choisie dans la liste des personnes. Laissez vide pour un groupe (exemple : « Riverains »).' },
        {
          key: 'influence',
          label: 'Influence',
          type: 'enum',
          description: 'Capacité à peser sur le projet. Exemple : « Forte » pour la personne qui valide le budget.',
          options: [
            { key: 'faible', label: 'Faible' },
            { key: 'moyenne', label: 'Moyenne' },
            { key: 'forte', label: 'Forte' },
          ],
        },
        {
          key: 'interet',
          label: 'Intérêt',
          type: 'enum',
          description: 'Attention portée au projet. Exemple : « Fort » pour un futur utilisateur quotidien.',
          options: [
            { key: 'faible', label: 'Faible' },
            { key: 'moyen', label: 'Moyen' },
            { key: 'fort', label: 'Fort' },
          ],
        },
        { key: 'attentes', label: 'Attentes', type: 'longtext', description: 'Ce que la personne ou le groupe attend du projet. Exemple : « être consulté avant chaque jalon ».' },
        { key: 'communication', label: 'Façon de l’associer', type: 'longtext', description: 'Exemple : « point mensuel », « informé à chaque jalon ».' },
      ],
      roles: { description: 'attentes' },
    },
    {
      key: 'communication_prevue',
      label: 'Communication prévue',
      pluralLabel: 'Plan de communication',
      refPrefix: 'CP',
      titleLabel: 'Objet de la communication',
      description: 'Communication à faire à une partie prenante, avec une échéance. Configuration d’exemple, modifiable dans Méthodes. L’application n’envoie rien.',
      traits: [],
      workflow: 'communication_prevue',
      fields: [
        { key: 'destinataire', label: 'Destinataire', type: 'reference', refType: 'partie_prenante', description: 'La partie prenante à qui la communication s’adresse.' },
        { key: 'communication', label: 'Communication', type: 'text', description: 'Titre d’une communication du projet (rubrique « Communications »), à copier le moment venu.' },
        { key: 'echeance', label: 'Échéance', type: 'date', description: 'Date à laquelle la communication doit être faite. Elle apparaît dans les rappels.' },
        {
          key: 'frequence',
          label: 'Fréquence',
          type: 'enum',
          description: 'Information seulement : aucune ligne n’est répétée automatiquement.',
          options: [
            { key: 'ponctuelle', label: 'Ponctuelle' },
            { key: 'hebdomadaire', label: 'Chaque semaine' },
            { key: 'mensuelle', label: 'Chaque mois' },
            { key: 'a_chaque_jalon', label: 'À chaque jalon' },
          ],
        },
        { key: 'porteur', label: 'Responsable', type: 'person', description: 'Personne qui fait la communication.' },
      ],
      roles: { due: 'echeance', assignee: 'porteur' },
    },
    {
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
    },
    {
      key: 'marche',
      label: 'Marché ou contrat',
      pluralLabel: 'Marchés et contrats',
      refPrefix: 'MC',
      titleLabel: 'Objet du marché',
      description: 'Marché ou contrat suivi dans le projet : montants, avenants, plafond, échéance et préavis. Exemple modifiable.',
      traits: [],
      workflow: 'cycle_marche',
      fields: [
        { key: 'numero', label: 'Numéro', type: 'text', description: 'Numéro du marché ou du contrat.' },
        { key: 'titulaire', label: 'Fournisseur', type: 'reference', refType: 'fournisseur', description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.' },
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
        { key: 'montant_initial', label: 'Montant initial', type: 'number', min: 0, description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.' },
        { key: 'plafond', label: 'Plafond', type: 'number', min: 0, description: 'Montant maximum des commandes, s’il existe. Vide : le montant actuel sert de plafond.' },
        { key: 'date_debut', label: 'Date de début', type: 'date' },
        { key: 'date_fin', label: 'Date de fin', type: 'date' },
        { key: 'preavis_jours', label: 'Préavis (jours)', type: 'number', min: 0, description: 'Nombre de jours du calendrier avant la fin pour dénoncer ou reconduire.' },
        {
          key: 'date_limite_preavis',
          label: 'Date limite de préavis',
          type: 'date',
          description: 'Calculée : date de fin − préavis.',
          formula: { op: 'add_days', date: { field: 'date_fin' }, days: { op: 'mul', args: [{ field: 'preavis_jours' }, { value: -1 }] } },
        },
        { key: 'gestionnaire', label: 'Responsable', type: 'person', description: 'Personne qui suit le marché.' },
      ],
      roles: { start: 'date_debut', due: 'date_fin', assignee: 'gestionnaire' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La date de fin du marché ne peut pas précéder sa date de début.',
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
    },
    {
      key: 'avenant',
      label: 'Avenant',
      pluralLabel: 'Avenants',
      refPrefix: 'AV',
      titleLabel: 'Objet de l’avenant',
      description: 'Modification d’un marché. Montant négatif pour une moins-value.',
      traits: [],
      workflow: 'cycle_piece_achat',
      fields: [
        { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', required: true, description: 'Marché ou contrat auquel la pièce se rattache.' },
        { key: 'montant', label: 'Montant', type: 'number', description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.' },
        { key: 'date_avenant', label: 'Date', type: 'date' },
      ],
      roles: { date: 'date_avenant' },
    },
    {
      key: 'devis',
      label: 'Devis',
      pluralLabel: 'Devis',
      refPrefix: 'DV',
      traits: [],
      workflow: 'cycle_piece_achat',
      fields: [
        { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
        { key: 'fournisseur', label: 'Fournisseur', type: 'reference', refType: 'fournisseur', description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.' },
        { key: 'montant', label: 'Montant', type: 'number', min: 0, description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.' },
        { key: 'date_piece', label: 'Date', type: 'date' },
      ],
      roles: { date: 'date_piece' },
    },
    {
      key: 'commande',
      label: 'Commande',
      pluralLabel: 'Commandes',
      refPrefix: 'BC',
      traits: [],
      workflow: 'cycle_piece_achat',
      fields: [
        { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
        { key: 'devis', label: 'Devis suivi', type: 'reference', refType: 'devis', description: 'Devis que cette commande accepte.' },
        { key: 'fournisseur', label: 'Fournisseur', type: 'reference', refType: 'fournisseur', description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.' },
        { key: 'montant', label: 'Montant', type: 'number', min: 0, description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.' },
        { key: 'date_piece', label: 'Date', type: 'date' },
      ],
      roles: { date: 'date_piece' },
    },
    {
      key: 'facture',
      label: 'Facture',
      pluralLabel: 'Factures',
      refPrefix: 'FA',
      traits: [],
      workflow: 'cycle_piece_achat',
      fields: [
        { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
        { key: 'commande', label: 'Commande facturée', type: 'reference', refType: 'commande', description: 'Commande que cette facture règle.' },
        { key: 'fournisseur', label: 'Fournisseur', type: 'reference', refType: 'fournisseur', description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.' },
        { key: 'montant', label: 'Montant', type: 'number', min: 0, description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.' },
        { key: 'date_piece', label: 'Date', type: 'date' },
        { key: 'date_paiement', label: 'Date de paiement', type: 'date', description: 'Date à laquelle la facture a été payée. Écrivez-la une fois la facture payée.' },
      ],
      roles: { date: 'date_piece' },
    },
    // Recette (audit US-026, FUN-01) : cas de test, campagnes, exécutions et anomalies ; la réserve existante se relie à sa campagne.
    {
      key: 'cas_de_test',
      label: 'Cas de test',
      pluralLabel: 'Cas de test',
      refPrefix: 'CT',
      titleLabel: 'Ce qui est vérifié',
      description: 'Vérification à faire pendant la recette : le scénario et le résultat attendu. Son résultat se note à chaque exécution, dans une campagne.',
      traits: [],
      workflow: 'cas_de_test',
      fields: [
        { key: 'scenario', label: 'Scénario', type: 'longtext', description: 'Les étapes à suivre. Exemple : « créer une demande, la valider, vérifier le courriel reçu ».' },
        { key: 'resultat_attendu', label: 'Résultat attendu', type: 'longtext' },
        { key: 'livrable', label: 'Livrable vérifié', type: 'reference', refType: 'livrable', description: 'Le livrable que ce cas de test vérifie, s’il y en a un.' },
      ],
      roles: { description: 'scenario' },
    },
    {
      key: 'campagne',
      label: 'Campagne de recette',
      pluralLabel: 'Campagnes de recette',
      refPrefix: 'CA',
      titleLabel: 'Objet de la campagne',
      description: 'Période pendant laquelle une série de cas de test est exécutée, par exemple sur une version livrée. Elle aboutit au procès-verbal de recette.',
      traits: [],
      workflow: 'campagne',
      fields: [
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'fin', label: 'Fin', type: 'date' },
        { key: 'perimetre', label: 'Périmètre', type: 'longtext', description: 'Ce qui est recetté : version, fonctions, sites.' },
      ],
      roles: { start: 'debut', due: 'fin', description: 'perimetre' },
      rules: [
        {
          key: 'fin_apres_debut',
          severity: 'error',
          message: 'La fin de la campagne ne peut pas précéder son début.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'filled', field: 'debut' } },
              { op: 'not', condition: { op: 'filled', field: 'fin' } },
              { op: 'gte', field: 'fin', otherField: 'debut' },
            ],
          },
        },
      ],
    },
    {
      key: 'execution',
      label: 'Exécution',
      pluralLabel: 'Exécutions',
      refPrefix: 'EX',
      description: 'Passage d’un cas de test dans une campagne, avec le résultat obtenu.',
      traits: [],
      workflow: 'execution',
      fields: [
        { key: 'cas_de_test', label: 'Cas de test', type: 'reference', refType: 'cas_de_test', required: true },
        { key: 'campagne', label: 'Campagne', type: 'reference', refType: 'campagne', required: true },
        { key: 'resultat_obtenu', label: 'Résultat obtenu', type: 'longtext' },
        { key: 'testeur', label: 'Testeur', type: 'person' },
      ],
      roles: { description: 'resultat_obtenu' },
    },
    {
      key: 'anomalie',
      label: 'Anomalie',
      pluralLabel: 'Anomalies',
      refPrefix: 'AN',
      description: 'Écart constaté pendant une exécution, suivi jusqu’à sa correction.',
      traits: [],
      workflow: 'anomalie',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        { key: 'execution', label: 'Exécution', type: 'reference', refType: 'execution', description: 'L’exécution pendant laquelle l’écart a été constaté.' },
        {
          key: 'gravite',
          label: 'Gravité',
          type: 'enum',
          defaultValue: 'mineure',
          options: [
            { key: 'bloquante', label: 'Bloquante' },
            { key: 'majeure', label: 'Majeure' },
            { key: 'mineure', label: 'Mineure' },
          ],
        },
        { key: 'correcteur', label: 'Correcteur', type: 'person' },
      ],
      roles: { assignee: 'correcteur', priority: 'gravite', description: 'description' },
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
    {
      key: 'registre_marches',
      label: 'Registre des marchés',
      kind: 'list',
      typeKeys: ['marche'],
      columns: ['ref', 'title', 'state', 'numero', 'titulaire', 'montant_initial', 'plafond', 'date_fin', 'date_limite_preavis'],
    },
  ],
  modules: {
    // Audit du 2026-12-16, FUN-N19 : impacts des demandes de changement comptés (délai en jours de travail, coût).
    changes: { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] },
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
    // Recette complète (audit US-026, FUN-01) : cas de test, campagnes, exécutions, anomalies et réserves ; le procès-verbal de
    // recette se génère depuis une campagne.
    quality: {
      tests: { typeKey: 'cas_de_test', passedStates: ['valide'], failedStates: [] },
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
    // Audit US-026 (FUN-01) : marchés et achats d’exemple (procédures neutres, aucun seuil), sans budget relié.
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
        { typeKey: 'devis', kind: 'quote', amountField: 'montant', contractField: 'marche', supplierField: 'fournisseur', dateField: 'date_piece' },
        { typeKey: 'commande', kind: 'order', amountField: 'montant', contractField: 'marche', supplierField: 'fournisseur', dateField: 'date_piece', quoteField: 'devis' },
        {
          typeKey: 'facture',
          kind: 'invoice',
          amountField: 'montant',
          contractField: 'marche',
          supplierField: 'fournisseur',
          dateField: 'date_piece',
          orderField: 'commande',
          paymentDateField: 'date_paiement',
        },
      ],
      suppliers: [{ typeKey: 'fournisseur' }],
      thresholds: [],
    },
  },
};
