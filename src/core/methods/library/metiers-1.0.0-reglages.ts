/**
 * Réglages de rubriques communs aux méthodes par type de projet (D-809) : achat de matériel, déploiement, travaux, événement,
 * accompagnement d’un changement. Mêmes contenus que les exemples du Studio et que la « Méthode par phases » 1.16.0, écrits ici en toutes
 * lettres. FIGÉ à la remise de la 0.10.5 avec ces méthodes en 1.0.0 : une version suivante recopie ce fichier au lieu de le changer.
 */

export const REGLAGE_RISKS = {
  types: [
    {
      typeKey: 'risque',
      probabilityField: 'probabilite',
      impactField: 'impact',
      scoreField: 'criticite',
      treatmentFields: ['strategie', 'plan_traitement', 'echeance_traitement'],
      ownerField: 'proprietaire',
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
};

export const REGLAGE_RAID = {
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
  decisions: [{ typeKey: 'decision', reasonField: 'motif', reviewField: 'date_revue', optionsField: 'options_etudiees', consequencesField: 'consequences' }],
};

export const REGLAGE_FINANCE = {
  workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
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
};

export const REGLAGE_PROCUREMENT = {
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
    {
      typeKey: 'devis',
      kind: 'quote',
      amountField: 'montant',
      contractField: 'marche',
      supplierField: 'fournisseur',
      dateField: 'date_piece',
      choiceReasonField: 'motif_choix',
    },
    {
      typeKey: 'commande',
      kind: 'order',
      amountField: 'montant',
      contractField: 'marche',
      supplierField: 'fournisseur',
      dateField: 'date_piece',
      budgetLineField: 'ligne_budgetaire',
      quoteField: 'devis',
      pendingStates: ['en_preparation', 'accord_demande', 'accordee'],
    },
    {
      typeKey: 'facture',
      kind: 'invoice',
      amountField: 'montant',
      contractField: 'marche',
      supplierField: 'fournisseur',
      dateField: 'date_piece',
      budgetLineField: 'ligne_budgetaire',
      orderField: 'commande',
      paymentDateField: 'date_paiement',
      approvedStates: ['bon_a_payer', 'close'],
      dueField: 'date_echeance',
      depositField: 'acompte_deduit',
      penaltyField: 'penalites',
      retentionField: 'retenue_garantie',
      retentionDueField: 'retenue_a_liberer_le',
      retentionReleasedField: 'retenue_liberee_le',
    },
  ],
  suppliers: [{ typeKey: 'fournisseur' }],
  thresholds: [],
  orderLines: [{ typeKey: 'ligne_commande', orderField: 'commande', quantityField: 'quantite', unitPriceField: 'prix_unitaire', expectedField: 'date_attendue' }],
  receipts: [
    { typeKey: 'reception', orderField: 'commande', dateField: 'date_reception', noteField: 'bon_livraison', fileField: 'fichier_bon', personField: 'recu_par' },
  ],
  receiptLines: [
    {
      typeKey: 'ligne_reception',
      receiptField: 'reception',
      orderLineField: 'ligne_commande',
      deliveredField: 'quantite_livree',
      refusedField: 'quantite_refusee',
      reasonField: 'motif_refus',
    },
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

export const REGLAGE_TRAINING = {
  courses: { typeKey: 'formation', validityMonthsField: 'validite_mois', seatsField: 'places' },
  sessions: {
    typeKey: 'session_formation',
    courseField: 'formation',
    dateField: 'date_session',
    endField: 'dernier_jour',
    seatsField: 'places',
    placeField: 'lieu',
    trainerField: 'formateur',
  },
  registrations: {
    typeKey: 'inscription',
    courseField: 'formation',
    sessionField: 'session',
    personField: 'personne',
    trainedOnField: 'formee_le',
    registeredState: 'inscrite',
    trainedState: 'suivie',
    absentState: 'absence',
  },
};

export const REGLAGE_STAKEHOLDERS = {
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
};
