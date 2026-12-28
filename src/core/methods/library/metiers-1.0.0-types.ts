/**
 * Types d’éléments communs aux méthodes par type de projet (D-809) : achat de matériel, déploiement, travaux, événement,
 * accompagnement d’un changement. Mêmes contenus que les exemples du Studio et que la « Méthode par phases » 1.16.0, écrits ici en toutes
 * lettres. FIGÉ à la remise de la 0.10.5 avec ces méthodes en 1.0.0 : une version suivante recopie ce fichier au lieu de le changer.
 */
import type { ObjectTypeDef } from '../../contracts/method';

export const TYPE_ACTION: ObjectTypeDef = {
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
      options: [{ key: 'basse', label: 'Basse' }, { key: 'normale', label: 'Normale' }, { key: 'haute', label: 'Haute' }],
    },
    { key: 'debut', label: 'Début', type: 'date' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    {
      key: 'charge',
      label: 'Charge (j)',
      type: 'number',
      min: 0,
      description: 'Travail estimé, en jours. Exemple : « 0,5 ». Facultatif : sert à la charge des personnes.',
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
  ],
};

export const TYPE_DECISION: ObjectTypeDef = {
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
    { key: 'date_limite', label: 'À décider avant le', type: 'date', description: 'Date après laquelle l’absence de décision gêne le projet.' },
    { key: 'motif', label: 'Pourquoi', type: 'longtext', description: 'Raison du choix. Exemple : « seule solution prête avant l’ouverture ».' },
    { key: 'options_etudiees', label: 'Options étudiées', type: 'longtext', description: 'Une option par ligne, avec ses avantages et ses inconvénients.' },
    { key: 'consequences', label: 'Conséquences', type: 'longtext', description: 'Ce que la décision change pour le projet.' },
    { key: 'personnes_consultees', label: 'Personnes consultées', type: 'text', description: 'Personnes ou équipes dont l’avis a été demandé.' },
    { key: 'date_revue', label: 'À relire le', type: 'date', description: 'Date où l’on vérifie que la décision tient toujours.' },
  ],
  form: {
    sections: [
      {
        key: 'decision',
        label: 'La décision',
        fields: ['description', 'decideur', 'date_limite', 'date_decision', 'motif'],
      },
      { key: 'etude', label: 'Options, conséquences et suite', fields: ['options_etudiees', 'consequences', 'personnes_consultees', 'date_revue'], collapsed: true },
    ],
  },
  roles: { date: 'date_decision', due: 'date_limite', assignee: 'decideur', description: 'description' },
};

export const TYPE_REUNION: ObjectTypeDef = {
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
};

export const TYPE_RISQUE: ObjectTypeDef = {
  key: 'risque',
  label: 'Risque',
  pluralLabel: 'Risques',
  refPrefix: 'RQ',
  description: 'Événement incertain qui pourrait affecter le projet (par exemple, un retard de livraison). Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.',
  traits: ['risk'],
  workflow: 'risque',
  fields: [
    {
      key: 'nature',
      label: 'Menace ou opportunité',
      type: 'enum',
      description: 'Une menace gêne le projet si elle arrive ; une opportunité l’aide. Exemple : une remise possible est une opportunité.',
      options: [{ key: 'menace', label: 'Menace' }, { key: 'opportunite', label: 'Opportunité' }],
      defaultValue: 'menace',
    },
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
      options: [{ key: 'faible', label: 'Faible' }, { key: 'modere', label: 'Modéré' }, { key: 'fort', label: 'Fort' }, { key: 'critique', label: 'Critique' }],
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
        { key: 'exploiter', label: 'Exploiter (opportunité)' },
        { key: 'ameliorer', label: 'Améliorer (opportunité)' },
        { key: 'partager', label: 'Partager (opportunité)' },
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
    {
      key: 'famille',
      label: 'Famille',
      type: 'enum',
      description: 'Sujet du risque, pour voir où ils se concentrent. Exemple : « Fournisseur » pour un retard de livraison.',
      options: [
        { key: 'planning', label: 'Planning' },
        { key: 'technique', label: 'Technique' },
        { key: 'budget', label: 'Budget' },
        { key: 'fournisseur', label: 'Fournisseur' },
        { key: 'personnes', label: 'Personnes' },
        { key: 'juridique', label: 'Juridique' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    { key: 'cause', label: 'Cause', type: 'longtext', description: 'Ce qui peut faire arriver le risque. Exemple : « un seul fournisseur connaît ce matériau ».' },
    {
      key: 'signe_avant_coureur',
      label: 'Signe avant-coureur',
      type: 'text',
      description: 'Ce qui annonce que le risque arrive. Exemple : « livraison repoussée une première fois ».',
    },
    { key: 'date_probable', label: 'Date probable', type: 'date', description: 'Moment où le risque peut arriver. Exemple : la date de livraison prévue.' },
    {
      key: 'cout_si_arrive',
      label: 'Coût ou gain si le risque arrive',
      type: 'number',
      min: 0,
      description: 'Dépense en plus pour une menace, économie pour une opportunité. Exemple : « 5 000 ».',
    },
    {
      key: 'delai_si_arrive',
      label: 'Délai si le risque arrive (jours)',
      type: 'number',
      min: 0,
      description: 'Jours perdus pour une menace, gagnés pour une opportunité. Exemple : « 10 ».',
    },
    {
      key: 'cout_traitement',
      label: 'Coût du traitement',
      type: 'number',
      min: 0,
      description: 'Ce que coûte le plan de traitement. Exemple : « 800 » pour une livraison accélérée.',
    },
    {
      key: 'probabilite_apres',
      label: 'Probabilité après traitement',
      type: 'enum',
      description: 'Chance qui reste une fois le plan de traitement appliqué.',
      options: [
        { key: 'rare', label: 'Rare' },
        { key: 'possible', label: 'Possible' },
        { key: 'probable', label: 'Probable' },
        { key: 'quasi_certain', label: 'Quasi certain' },
      ],
    },
    {
      key: 'impact_apres',
      label: 'Impact après traitement',
      type: 'enum',
      description: 'Effet qui reste une fois le plan de traitement appliqué.',
      options: [{ key: 'faible', label: 'Faible' }, { key: 'modere', label: 'Modéré' }, { key: 'fort', label: 'Fort' }, { key: 'critique', label: 'Critique' }],
    },
    {
      key: 'cout_apres',
      label: 'Coût ou gain après traitement',
      type: 'number',
      min: 0,
      description: 'Coût qui resterait si le risque arrivait quand même. Vide : le même qu’avant.',
    },
    { key: 'prochaine_revue', label: 'Prochaine revue', type: 'date', description: 'Date où ce risque sera relu.' },
    { key: 'derniere_revue', label: 'Dernière revue', type: 'date' },
  ],
  form: {
    sections: [
      {
        key: 'risque',
        label: 'Le risque',
        fields: ['nature', 'description', 'probabilite', 'impact', 'criticite', 'proprietaire'],
      },
      {
        key: 'traitement',
        label: 'Le traitement',
        fields: ['strategie', 'plan_traitement', 'echeance_traitement'],
      },
      {
        key: 'cout',
        label: 'Coût et délai',
        description: 'Pour calculer la réserve d’argent conseillée.',
        fields: ['cout_si_arrive', 'delai_si_arrive', 'cout_traitement'],
        collapsed: true,
      },
      { key: 'apres', label: 'Après traitement', fields: ['probabilite_apres', 'impact_apres', 'cout_apres'], collapsed: true },
      {
        key: 'precisions',
        label: 'Précisions et revue',
        fields: ['famille', 'cause', 'signe_avant_coureur', 'date_probable', 'prochaine_revue', 'derniere_revue'],
        collapsed: true,
      },
    ],
  },
  roles: { assignee: 'proprietaire', due: 'echeance_traitement', description: 'description' },
  rules: [
    {
      key: 'plan_si_en_traitement',
      severity: 'warning',
      message: 'Un risque en traitement devrait avoir un plan de traitement.',
      condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'eq', field: 'state', value: 'en_traitement' } }, { op: 'filled', field: 'plan_traitement' }] },
    },
  ],
};

export const TYPE_LIGNE_BUDGETAIRE: ObjectTypeDef = {
  key: 'ligne_budgetaire',
  label: 'Ligne budgétaire',
  pluralLabel: 'Lignes budgétaires',
  refPrefix: 'B',
  titleLabel: 'Objet de la dépense',
  description: 'Dépense prévue, commandée puis payée. Exemple : « achat de licences ». Valeurs d’exemple, modifiables dans Méthodes ; aucune n’est une règle de votre organisation.',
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
        { key: 'reserve', label: 'Réserve pour imprévus' },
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
    {
      key: 'date_prevue',
      label: 'Paiement prévu le',
      type: 'date',
      description: 'Date où la dépense devrait être payée : elle place la ligne sur la courbe des dépenses.',
    },
    {
      key: 'nature',
      label: 'Nature',
      type: 'enum',
      description: 'Achat durable ou dépense courante. Exemple : « Investissement » pour un serveur.',
      options: [{ key: 'investissement', label: 'Investissement' }, { key: 'fonctionnement', label: 'Fonctionnement' }],
    },
    { key: 'quantite', label: 'Quantité', type: 'number', min: 0, description: 'Exemple : « 12 » licences.' },
    { key: 'prix_unitaire', label: 'Prix unitaire', type: 'number', min: 0, description: 'Avec la quantité, il donne le montant prévu quand celui-ci est vide.' },
    { key: 'montant_devis', label: 'Montant du devis', type: 'number', min: 0, description: 'Montant du devis retenu, avant la commande.' },
    {
      key: 'cout_final_estime',
      label: 'Coût final estimé',
      type: 'number',
      min: 0,
      description: 'À remplir si vous pensez que la dépense finira à un autre montant que prévu.',
    },
  ],
  form: {
    sections: [
      {
        key: 'depense',
        label: 'La dépense',
        fields: ['categorie', 'montant_prevu', 'montant_engage', 'montant_realise', 'date_prevue', 'fournisseur', 'date_commande', 'responsable_depense', 'description'],
      },
      { key: 'detail', label: 'Détail du montant', fields: ['nature', 'quantite', 'prix_unitaire', 'montant_devis', 'cout_final_estime'], collapsed: true },
    ],
  },
  roles: { date: 'date_commande', description: 'description' },
};

export const TYPE_VIREMENT: ObjectTypeDef = {
  key: 'virement',
  label: 'Virement',
  pluralLabel: 'Virements',
  refPrefix: 'VB',
  titleLabel: 'Motif du virement',
  description: 'Somme déplacée d’une ligne du budget vers une autre. Exemple : « licences moins chères que prévu ».',
  traits: [],
  workflow: 'virement',
  fields: [
    {
      key: 'ligne_origine',
      label: 'Ligne d’origine',
      type: 'reference',
      refType: 'ligne_budgetaire',
      required: true,
      description: 'Ligne dont le montant prévu baisse.',
    },
    { key: 'ligne_arrivee', label: 'Ligne d’arrivée', type: 'reference', refType: 'ligne_budgetaire', required: true, description: 'Ligne dont le montant prévu monte.' },
    { key: 'montant', label: 'Montant', type: 'number', min: 0, required: true, description: 'Somme déplacée. Exemple : « 500 ».' },
    { key: 'date_virement', label: 'Date', type: 'date' },
    { key: 'decideur', label: 'Décidé par', type: 'person' },
  ],
  roles: { date: 'date_virement', assignee: 'decideur' },
};

export const TYPE_RESERVE: ObjectTypeDef = {
  key: 'reserve',
  label: 'Réserve',
  pluralLabel: 'Réserves',
  refPrefix: 'RS',
  description: 'Réserve émise à une validation, suivie jusqu’à sa levée. La personne et l’échéance sont portées par l’action qui la lève.',
  traits: [],
  workflow: 'reserve',
  fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
  roles: { description: 'description' },
};

export const TYPE_FOURNISSEUR: ObjectTypeDef = {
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

export const TYPE_MARCHE: ObjectTypeDef = {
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
      options: [{ key: 'procedure_1', label: 'Procédure 1' }, { key: 'procedure_2', label: 'Procédure 2' }, { key: 'procedure_3', label: 'Procédure 3' }],
    },
    {
      key: 'montant_initial',
      label: 'Montant initial',
      type: 'number',
      min: 0,
      description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.',
    },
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
    { key: 'responsable', label: 'Responsable', type: 'person' },
  ],
  roles: { start: 'date_debut', due: 'date_fin', assignee: 'responsable' },
};

export const TYPE_AVENANT: ObjectTypeDef = {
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
    {
      key: 'montant',
      label: 'Montant',
      type: 'number',
      description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.',
    },
    { key: 'date_avenant', label: 'Date', type: 'date' },
  ],
  roles: { date: 'date_avenant' },
};

export const TYPE_DEVIS: ObjectTypeDef = {
  key: 'devis',
  label: 'Devis',
  pluralLabel: 'Devis',
  refPrefix: 'DV',
  traits: [],
  workflow: 'cycle_piece_achat',
  fields: [
    { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
    {
      key: 'fournisseur',
      label: 'Fournisseur',
      type: 'reference',
      refType: 'fournisseur',
      description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.',
    },
    {
      key: 'montant',
      label: 'Montant',
      type: 'number',
      min: 0,
      description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.',
    },
    { key: 'date_piece', label: 'Date', type: 'date' },
    { key: 'motif_choix', label: 'Motif du choix', type: 'longtext', description: 'Pourquoi cette offre est retenue ou écartée.' },
  ],
  roles: { date: 'date_piece' },
};

export const TYPE_COMMANDE: ObjectTypeDef = {
  key: 'commande',
  label: 'Commande',
  pluralLabel: 'Commandes',
  refPrefix: 'BC',
  traits: [],
  workflow: 'cycle_commande',
  fields: [
    { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
    { key: 'devis', label: 'Devis suivi', type: 'reference', refType: 'devis', description: 'Devis que cette commande accepte.' },
    {
      key: 'fournisseur',
      label: 'Fournisseur',
      type: 'reference',
      refType: 'fournisseur',
      description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.',
    },
    {
      key: 'montant',
      label: 'Montant',
      type: 'number',
      min: 0,
      description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.',
    },
    { key: 'date_piece', label: 'Date', type: 'date' },
    {
      key: 'ligne_budgetaire',
      label: 'Ligne budgétaire',
      type: 'reference',
      refType: 'ligne_budgetaire',
      description: 'Ligne du budget du projet que cette pièce commande ou facture. Ses montants saisis ne sont jamais remplacés.',
    },
    { key: 'accord_par', label: 'Accord donné par', type: 'person', description: 'Rempli par « Donner l’accord ».' },
    { key: 'accord_le', label: 'Accord donné le', type: 'date' },
  ],
  roles: { date: 'date_piece' },
};

export const TYPE_FACTURE: ObjectTypeDef = {
  key: 'facture',
  label: 'Facture',
  pluralLabel: 'Factures',
  refPrefix: 'FA',
  traits: [],
  workflow: 'cycle_facture',
  fields: [
    { key: 'marche', label: 'Marché ou contrat', type: 'reference', refType: 'marche', description: 'Marché ou contrat auquel la pièce se rattache.' },
    { key: 'commande', label: 'Commande facturée', type: 'reference', refType: 'commande', description: 'Commande que cette facture règle.' },
    {
      key: 'fournisseur',
      label: 'Fournisseur',
      type: 'reference',
      refType: 'fournisseur',
      description: 'Fournisseur concerné, choisi parmi les fournisseurs du projet.',
    },
    {
      key: 'montant',
      label: 'Montant',
      type: 'number',
      min: 0,
      description: 'Saisissez le montant tel que votre organisation le suit (HT ou TTC) : le logiciel ne convertit rien.',
    },
    { key: 'date_piece', label: 'Date', type: 'date' },
    { key: 'date_paiement', label: 'Date de paiement', type: 'date', description: 'Date à laquelle la facture a été payée. Écrivez-la une fois la facture payée.' },
    {
      key: 'ligne_budgetaire',
      label: 'Ligne budgétaire',
      type: 'reference',
      refType: 'ligne_budgetaire',
      description: 'Ligne du budget du projet que cette pièce commande ou facture. Ses montants saisis ne sont jamais remplacés.',
    },
    { key: 'numero_facture', label: 'Numéro de facture', type: 'text' },
    {
      key: 'date_echeance',
      label: 'Échéance de paiement',
      type: 'date',
      description: 'Dernier jour pour payer. Passée, elle donne une alerte tant que la facture n’est pas payée.',
    },
    {
      key: 'acompte_deduit',
      label: 'Acompte à déduire',
      type: 'number',
      min: 0,
      description: 'Somme déjà demandée par une facture d’acompte, inscrite à part. Exemple : 3 000 sur une facture finale de 10 000.',
    },
    { key: 'penalites', label: 'Pénalités', type: 'number', min: 0, description: 'Somme retirée de la facture, par exemple pour un retard.' },
    {
      key: 'retenue_garantie',
      label: 'Retenue de garantie',
      type: 'number',
      min: 0,
      description: 'Somme gardée, puis rendue au fournisseur à la date convenue. Exemple : 500 sur une facture de 10 000.',
    },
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
  ],
  roles: { date: 'date_piece', due: 'date_echeance' },
};

export const TYPE_LIGNE_COMMANDE: ObjectTypeDef = {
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
};

export const TYPE_RECEPTION: ObjectTypeDef = {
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
};

export const TYPE_LIGNE_RECEPTION: ObjectTypeDef = {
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
      condition: {
        op: 'any',
        conditions: [{ op: 'not', condition: { op: 'filled', field: 'quantite_refusee' } }, { op: 'lte', field: 'quantite_refusee', otherField: 'quantite_livree' }],
      },
      severity: 'error',
      message: 'La quantité refusée ne peut pas dépasser la quantité livrée.',
    },
  ],
};

export const TYPE_MATERIEL: ObjectTypeDef = {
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
};

export const TYPE_SUITE: ObjectTypeDef = {
  key: 'suite',
  label: 'Suite',
  pluralLabel: 'Suites',
  refPrefix: 'SU',
  titleLabel: 'À suivre',
  description: 'Ce qui reste à surveiller une fois le projet clôturé : une garantie, un contrat, une réserve, un résultat à mesurer.',
  traits: [],
  fields: [
    {
      key: 'nature',
      label: 'Nature',
      type: 'enum',
      options: [
        { key: 'garantie', label: 'Garantie' },
        { key: 'contrat', label: 'Contrat' },
        { key: 'reserve', label: 'Réserve' },
        { key: 'somme', label: 'Somme à rendre' },
        { key: 'preuve', label: 'Preuve à renouveler' },
        { key: 'resultat', label: 'Résultat à mesurer' },
        { key: 'autre', label: 'Autre' },
      ],
    },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'suivi_par', label: 'Responsable', type: 'person' },
    { key: 'detail', label: 'Détail', type: 'longtext' },
    {
      key: 'attendu',
      label: 'Résultat attendu',
      type: 'text',
      description: 'Exemple : « Délai de traitement réduit de moitié ».',
      visibleWhen: { op: 'eq', field: 'nature', value: 'resultat' },
    },
    { key: 'constate', label: 'Ce qui a été constaté', type: 'longtext' },
  ],
  roles: { due: 'echeance', assignee: 'suivi_par', description: 'detail' },
  workflow: 'cycle_suite',
};

export const TYPE_VAGUE_DEPLOIEMENT: ObjectTypeDef = {
  key: 'vague_deploiement',
  label: 'Vague',
  pluralLabel: 'Vagues',
  refPrefix: 'V',
  titleLabel: 'Nom',
  description: 'Un groupe de lignes déployées ensemble, entre deux dates.',
  traits: [],
  workflow: 'cycle_vague',
  fields: [
    { key: 'debut', label: 'Début', type: 'date' },
    { key: 'fin', label: 'Fin', type: 'date' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'notes', label: 'Notes', type: 'longtext' },
  ],
  roles: { start: 'debut', due: 'fin', assignee: 'responsable', description: 'notes' },
};

export const TYPE_FORMATION: ObjectTypeDef = {
  key: 'formation',
  label: 'Formation',
  pluralLabel: 'Formations',
  refPrefix: 'FM',
  titleLabel: 'Nom de la formation',
  description: 'Ce que des personnes doivent savoir faire : un outil, un geste, une règle de sécurité.',
  traits: [],
  fields: [
    { key: 'objectif', label: 'Objectif', type: 'longtext' },
    { key: 'duree', label: 'Durée', type: 'text', description: 'Par exemple : une demi-journée.' },
    { key: 'places', label: 'Places par session', type: 'number', min: 0, max: 100000, description: 'Sert aux sessions qui n’en disent rien. Vide : sans limite.' },
    { key: 'validite_mois', label: 'À refaire après (mois)', type: 'number', min: 1, max: 600, description: 'Vide : la formation ne se refait pas.' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
  ],
  roles: { assignee: 'responsable', description: 'objectif' },
};

export const TYPE_SESSION_FORMATION: ObjectTypeDef = {
  key: 'session_formation',
  label: 'Session de formation',
  pluralLabel: 'Sessions de formation',
  refPrefix: 'SF',
  description: 'Une date, un lieu et un nombre de places.',
  traits: [],
  fields: [
    { key: 'formation', label: 'Formation', type: 'reference', refType: 'formation', required: true },
    { key: 'date_session', label: 'Date', type: 'date' },
    { key: 'dernier_jour', label: 'Dernier jour', type: 'date', description: 'Si la session dure plusieurs jours.' },
    { key: 'horaires', label: 'Horaires', type: 'text' },
    { key: 'lieu', label: 'Lieu', type: 'text' },
    { key: 'places', label: 'Places', type: 'number', min: 0, max: 100000 },
    { key: 'formateur', label: 'Qui forme', type: 'person' },
  ],
  roles: { date: 'date_session', assignee: 'formateur' },
  workflow: 'cycle_session',
};

export const TYPE_INSCRIPTION: ObjectTypeDef = {
  key: 'inscription',
  label: 'Inscription',
  pluralLabel: 'Inscriptions',
  refPrefix: 'IN',
  description: 'Une personne et la formation qu’elle doit suivre. Sans session, elle attend une place.',
  traits: [],
  fields: [
    { key: 'personne', label: 'Personne', type: 'person', required: true },
    { key: 'formation', label: 'Formation', type: 'reference', refType: 'formation', required: true },
    { key: 'session', label: 'Session', type: 'reference', refType: 'session_formation' },
    { key: 'formee_le', label: 'Formation suivie le', type: 'date' },
  ],
  workflow: 'cycle_inscription',
};

export const TYPE_PARTIE_PRENANTE: ObjectTypeDef = {
  key: 'partie_prenante',
  label: 'Partie prenante',
  pluralLabel: 'Parties prenantes',
  refPrefix: 'PP',
  titleLabel: 'Personne ou groupe',
  description: 'Personne ou groupe concerné par le projet, avec son influence et son intérêt. Configuration d’exemple, modifiable dans Méthodes. L’influence et l’intérêt sont des appréciations sur des personnes : n’écrivez que ce qui sert le projet.',
  traits: [],
  workflow: 'partie_prenante',
  fields: [
    {
      key: 'personne',
      label: 'Personne',
      type: 'person',
      description: 'La personne, choisie dans la liste des personnes. Laissez vide pour un groupe (exemple : « Riverains »).',
    },
    {
      key: 'influence',
      label: 'Influence',
      type: 'enum',
      description: 'Capacité à peser sur le projet. Exemple : « Forte » pour la personne qui valide le budget.',
      options: [{ key: 'faible', label: 'Faible' }, { key: 'moyenne', label: 'Moyenne' }, { key: 'forte', label: 'Forte' }],
    },
    {
      key: 'interet',
      label: 'Intérêt',
      type: 'enum',
      description: 'Attention portée au projet. Exemple : « Fort » pour un futur utilisateur quotidien.',
      options: [{ key: 'faible', label: 'Faible' }, { key: 'moyen', label: 'Moyen' }, { key: 'fort', label: 'Fort' }],
    },
    {
      key: 'attentes',
      label: 'Attentes',
      type: 'longtext',
      description: 'Ce que la personne ou le groupe attend du projet. Exemple : « être consulté avant chaque jalon ».',
    },
    { key: 'communication', label: 'Façon de l’associer', type: 'longtext', description: 'Exemple : « point mensuel », « informé à chaque jalon ».' },
  ],
  roles: { description: 'attentes' },
};

export const TYPE_COMMUNICATION_PREVUE: ObjectTypeDef = {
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
    {
      key: 'communication',
      label: 'Communication',
      type: 'text',
      description: 'Titre d’une communication du projet (rubrique « Communications »), à copier le moment venu.',
    },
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
};
