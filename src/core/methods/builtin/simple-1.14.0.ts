/**
 * Méthode fournie « simple », version 1.14.0. Ne jamais modifier ce fichier une fois diffusé : des espaces existants
 * contiendront cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Version figée précédente : 1.13.0 (`simple-1.13.0.ts`).
 * 1.14.0 = 1.13.0 + champs du type « Document » qui portent les rubriques des modèles fournis « Procès-verbal de mise en production »
 * et « Dossier d’exploitation » (audit du 2026-12-21, STU-08 : la méthode remplissait 2 rubriques sur 8 du procès-verbal et 4 sur
 * 16 du dossier). Rangés dans deux sections **repliées** de la fiche d'un document (rien de plus à l'ouverture d'un document
 * ordinaire) ; tous facultatifs, aucun seuil, aucune règle. Les champs sont nommés comme les emplacements des modèles : « Créer ce
 * livrable » les relie seul, et « Générer un document » les propose à la saisie. Renvoi du cadrage au bouton « Créer un livrable
 * (note de cadrage…) » (NOV-01). Aucun type, état, vue ni champ existant ne change ni ne disparaît : passage sans perte.
 */
import type { MethodDefinition } from '../../contracts/method';

export const simpleMethod_1_14_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.simple',
  version: '1.14.0',
  name: 'Méthode simple',
  description:
    'Pour démarrer vite, sans phase imposée. Dans le menu du projet, huit espaces : Tableau de bord (tableau de bord, points d’avancement) ; Tâches (actions en liste, en Kanban et au calendrier) ; Planning ; Risques et décisions (RAID : risques, hypothèses, problèmes, dépendances ; registre des décisions) ; Réunions et communication (réunions, parties prenantes, plan de communication) ; Budget et achats (lignes prévues, commandées, payées) ; Documents (documents, mises en production avec check-list de bascule et période de garantie) ; Fiche projet (avec le cadrage, repris par la note de cadrage).',
  projectFields: [
    { key: 'objectifs', label: 'Objectifs', type: 'longtext', description: 'Ce que le projet doit atteindre. Exemple : « réduire de moitié le délai de traitement des demandes ».' },
    { key: 'chef_projet', label: 'Responsable du projet', type: 'person' },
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
        description: 'Repris par la note de cadrage : espace « Documents », « Créer un livrable (note de cadrage…) ».',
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
        {
          key: 'duree',
          label: 'Durée (jours calendaires)',
          type: 'number',
          description: 'Calculée : de la date de début à l’échéance incluses.',
          formula: { op: 'add', args: [{ op: 'days_between', from: { field: 'debut' }, to: { field: 'echeance' } }, { value: 1 }] },
        },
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
        {
          key: 'responsable_si_en_cours',
          severity: 'warning',
          message: 'Une action en cours ou bloquée devrait avoir un responsable.',
          condition: {
            op: 'any',
            conditions: [{ op: 'not', condition: { op: 'in', field: 'state', values: ['en_cours', 'bloquee'] } }, { op: 'filled', field: 'responsable' }],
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
        // STU-08 : rubriques du procès-verbal de mise en production (modèle fourni), nommées comme ses emplacements.
        { key: 'objet', label: 'Objet', type: 'text', description: 'Ce qui est mis en production. Exemple : « nouveau portail des demandes ».' },
        { key: 'version_livree', label: 'Version mise en production', type: 'text' },
        { key: 'fenetre', label: 'Fenêtre de mise en production', type: 'text', description: 'Exemple : « samedi 8 h – 12 h ».' },
        { key: 'participants', label: 'Participants', type: 'longtext', description: 'Personnes présentes à la décision de mise en production.' },
        { key: 'retour_arriere', label: 'Retour arrière prévu', type: 'longtext', description: 'Comment revenir à la situation d’avant, et à partir de quand on le décide.' },
        { key: 'reserves', label: 'Réserves', type: 'longtext', description: 'Points acceptés avec réserve, à lever après la mise en production.' },
        // STU-08 : rubriques du dossier d'exploitation (modèle fourni), nommées comme ses emplacements.
        { key: 'service', label: 'Service remis', type: 'longtext', description: 'Le service remis au support, en quelques lignes.' },
        { key: 'date_mise_en_service', label: 'Mise en service', type: 'date' },
        { key: 'responsable_service', label: 'Responsable du service', type: 'person' },
        { key: 'contacts', label: 'Contacts', type: 'longtext', description: 'Qui appeler, pour quoi (support, fournisseur, astreinte).' },
        { key: 'exploitation', label: 'Exploitation courante', type: 'longtext', description: 'Tâches régulières : démarrages, contrôles, purges.' },
        { key: 'supervision', label: 'Supervision', type: 'longtext' },
        { key: 'sauvegardes', label: 'Sauvegardes', type: 'longtext' },
        { key: 'reprise', label: 'Reprise après incident', type: 'longtext' },
        { key: 'remis_a', label: 'Remis à', type: 'text', description: 'Équipe ou personne du support qui reçoit le dossier.' },
        { key: 'date_remise', label: 'Date de remise', type: 'date' },
      ],
      form: {
        sections: [
          { key: 'document', label: 'Le document', fields: ['redacteur', 'echeance', 'description'] },
          {
            key: 'pv_mep',
            label: 'Procès-verbal de mise en production',
            description: 'À remplir seulement pour ce procès-verbal : repris par le modèle fourni.',
            fields: ['objet', 'version_livree', 'fenetre', 'participants', 'retour_arriere', 'reserves'],
            collapsed: true,
          },
          {
            key: 'dossier_exploitation',
            label: 'Dossier d’exploitation',
            description: 'À remplir seulement pour ce dossier : repris par le modèle fourni.',
            fields: ['service', 'date_mise_en_service', 'responsable_service', 'contacts', 'exploitation', 'supervision', 'sauvegardes', 'reprise', 'remis_a', 'date_remise'],
            collapsed: true,
          },
        ],
      },
      roles: { assignee: 'redacteur', due: 'echeance', description: 'description' },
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
    // Budget générique (audit du 2026-12-16, FUN-N17, choix du propriétaire du 2026-12-17) : lignes avec prévu, commandé, payé ; aucun seuil.
    {
      key: 'ligne_budgetaire',
      label: 'Ligne budgétaire',
      pluralLabel: 'Lignes budgétaires',
      refPrefix: 'B',
      titleLabel: 'Objet de la dépense',
      description: 'Dépense prévue, commandée puis payée. Exemple : « achat de licences ».',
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
        { key: 'montant_prevu', label: 'Montant prévu', type: 'number', min: 0, description: 'Somme prévue pour cette dépense, avant toute commande. Exemple : « 1 500 ».' },
        {
          key: 'montant_engage',
          label: 'Montant commandé',
          type: 'number',
          min: 0,
          description: 'Somme commandée, déjà payée comprise. Exemple : bon de commande de 1 200 € signé, dont 400 € déjà payés : 1 200 €.',
        },
        { key: 'montant_realise', label: 'Montant payé', type: 'number', min: 0, description: 'Somme réellement payée. Exemple : facture de 1 200 € réglée.' },
        { key: 'fournisseur', label: 'Fournisseur', type: 'text', description: 'Qui fournit le bien ou le service. Exemple : « Bureautique du Centre ».' },
        { key: 'date_commande', label: 'Date de commande', type: 'date', description: 'Date où la commande est passée. Exemple : « 12/10/2026 ».' },
        { key: 'responsable_depense', label: 'Suivie par', type: 'person', description: 'Personne qui suit la dépense. Exemple : la personne qui a demandé l’achat.' },
        { key: 'description', label: 'Description', type: 'longtext', description: 'Précision sur la dépense. Exemple : « licences du logiciel de dessin pour l’équipe ».' },
      ],
      roles: { date: 'date_commande', description: 'description' },
    },
  ],
  workflows: [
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
        { from: ['demande'], to: 'commandee', label: 'Commander', conditions: [{ op: 'filled', field: 'montant_engage', message: 'Renseignez le montant commandé.' }] },
        { from: ['commandee'], to: 'payee', label: 'Payer', conditions: [{ op: 'filled', field: 'montant_realise', message: 'Renseignez le montant payé.' }] },
        { from: ['demande', 'commandee'], to: 'annulee', label: 'Annuler la dépense', commentRequired: true },
        { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
      ],
    },
  ],
  phases: [],
  views: [
    {
      key: 'actions',
      label: 'Actions',
      kind: 'list',
      typeKeys: ['action'],
      columns: ['ref', 'title', 'state', 'responsable', 'priorite', 'echeance'],
    },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['action', 'mise_en_production'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['action', 'reunion', 'mise_en_production'] },
    {
      key: 'decisions',
      label: 'Décisions',
      kind: 'list',
      typeKeys: ['decision'],
      columns: ['ref', 'title', 'state', 'decideur', 'date_decision'],
    },
    {
      key: 'reunions',
      label: 'Registre des réunions',
      kind: 'list',
      typeKeys: ['reunion'],
      columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'],
    },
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
    // FUN-01 (audit du 2026-12-11) : registre des risques, échelles et seuils d'EXEMPLE, modifiables (accord du propriétaire
    // du 2026-12-11, qui lève pour cette méthode la réserve de Q-STU-3).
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
      raci: { activityTypes: ['action'] },
      plan: { typeKey: 'communication_prevue', audienceField: 'destinataire', communicationField: 'communication' },
    },
    // Budget générique (FUN-N17) : prévu, commandé, payé, par catégorie, enveloppe = « Budget envisagé » de la fiche ; aucun seuil d'alerte.
    finance: {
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
        envelopeField: 'enveloppe_budgetaire',
      },
    },
  },
};
