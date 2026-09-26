/**
 * Méthode fournie « simple », version 1.4.0 — FIGÉE. Ne jamais modifier ce fichier : des espaces
 * existants contiennent cette version (empreinte vérifiée par tests/unit/builtin-frozen.test.ts).
 * Définition autonome, matérialisée depuis la composition « 1.3.0 + configurations recommandées Risques et Finance ».
 */
import type { MethodDefinition } from '../../contracts/method';

export const simpleMethod_1_4_0: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.simple',
  version: '1.4.0',
  name: 'Méthode simple',
  description: 'Pour démarrer vite : actions suivies en liste, Kanban, planning et calendrier ; décisions ; réunions ; risques, budget et charge (échelles et seuils d’exemple, modifiables). Aucune phase imposée.',
  projectFields: [
    { key: 'objectif', label: 'Objectif', type: 'longtext' },
    { key: 'responsable', label: 'Responsable du projet', type: 'person' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
    {
      key: 'enveloppe_budgetaire',
      label: 'Enveloppe budgétaire',
      type: 'number',
      min: 0,
      description: 'Montant total alloué au projet (exemple).',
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
          options: [{ key: 'basse', label: 'Basse' }, { key: 'normale', label: 'Normale' }, { key: 'haute', label: 'Haute' }],
        },
        { key: 'debut', label: 'Début', type: 'date' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
        {
          key: 'duree',
          label: 'Durée (jours calendaires)',
          type: 'number',
          description: 'Calculée : de la date de début à l’échéance incluses.',
          formula: {
            op: 'add',
            args: [{ op: 'days_between', from: { field: 'debut' }, to: { field: 'echeance' } }, { value: 1 }],
          },
        },
        {
          key: 'charge',
          label: 'Charge (j)',
          type: 'number',
          min: 0,
          description: 'Charge estimée en jours, répartie entre la date de début et l’échéance.',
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
            conditions: [
              { op: 'not', condition: { op: 'in', field: 'state', values: ['en_cours', 'bloquee'] } },
              { op: 'filled', field: 'responsable' },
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
      key: 'ligne_budgetaire',
      label: 'Ligne budgétaire',
      pluralLabel: 'Lignes budgétaires',
      refPrefix: 'B',
      titleLabel: 'Objet de la dépense',
      description: 'Dépense prévue, engagée puis réalisée ; son cycle d’achat est le workflow du type. Exemple modifiable.',
      traits: ['cost'],
      workflow: 'achat',
      fields: [
        {
          key: 'categorie',
          label: 'Catégorie',
          type: 'enum',
          options: [
            { key: 'materiel', label: 'Matériel' },
            { key: 'logiciel', label: 'Logiciel' },
            { key: 'prestation', label: 'Prestation' },
            { key: 'interne', label: 'Moyens internes' },
            { key: 'autre', label: 'Autre' },
          ],
        },
        { key: 'montant_prevu', label: 'Montant prévu', type: 'number', min: 0 },
        { key: 'montant_engage', label: 'Montant engagé', type: 'number', min: 0 },
        { key: 'montant_realise', label: 'Montant réalisé', type: 'number', min: 0 },
        {
          key: 'reste_a_engager',
          label: 'Reste à engager',
          type: 'number',
          description: 'Calculé : montant prévu − montant engagé.',
          formula: {
            op: 'sub',
            args: [{ field: 'montant_prevu' }, { op: 'coalesce', args: [{ field: 'montant_engage' }, { value: 0 }] }],
          },
        },
        { key: 'fournisseur', label: 'Fournisseur', type: 'text' },
        { key: 'date_commande', label: 'Date de commande', type: 'date' },
        { key: 'responsable', label: 'Responsable', type: 'person' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_commande', assignee: 'responsable', description: 'description' },
    },
    {
      key: 'risque',
      label: 'Risque',
      pluralLabel: 'Risques',
      refPrefix: 'RQ',
      description: 'Événement incertain qui pourrait affecter le projet. Exemple de configuration, modifiable dans le Studio.',
      traits: ['risk'],
      workflow: 'risque',
      fields: [
        { key: 'description', label: 'Description', type: 'longtext' },
        {
          key: 'probabilite',
          label: 'Probabilité',
          type: 'enum',
          description: 'Échelle d’exemple, de la plus faible à la plus forte.',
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
          description: 'Échelle d’exemple, du plus faible au plus fort.',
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
          description: 'Calculée : rang de la probabilité × rang de l’impact (1 à 16).',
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
          options: [
            { key: 'reduire', label: 'Réduire' },
            { key: 'eviter', label: 'Éviter' },
            { key: 'transferer', label: 'Transférer' },
            { key: 'accepter', label: 'Accepter' },
          ],
        },
        { key: 'plan_traitement', label: 'Plan de traitement', type: 'longtext' },
        { key: 'proprietaire', label: 'Propriétaire', type: 'person' },
        { key: 'echeance_traitement', label: 'Échéance du traitement', type: 'date' },
      ],
      roles: { assignee: 'proprietaire', due: 'echeance_traitement', description: 'description' },
      rules: [
        {
          key: 'plan_si_en_traitement',
          severity: 'warning',
          message: 'Un risque en traitement devrait avoir un plan de traitement.',
          condition: {
            op: 'any',
            conditions: [
              { op: 'not', condition: { op: 'eq', field: 'state', value: 'en_traitement' } },
              { op: 'filled', field: 'plan_traitement' },
            ],
          },
        },
      ],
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
          conditions: [{ op: 'filled', field: 'decideur' }, { op: 'filled', field: 'date_decision' }],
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
      key: 'achat',
      label: 'Cycle d’achat',
      initial: 'demande',
      states: [
        { key: 'demande', label: 'Demandée', category: 'todo' },
        { key: 'commandee', label: 'Commandée', category: 'active' },
        { key: 'receptionnee', label: 'Réceptionnée', category: 'active' },
        { key: 'payee', label: 'Payée', category: 'done' },
        { key: 'annulee', label: 'Annulée', category: 'cancelled' },
      ],
      transitions: [
        {
          from: ['demande'],
          to: 'commandee',
          label: 'Commander',
          conditions: [{ op: 'filled', field: 'montant_engage', message: 'Renseignez le montant engagé.' }],
        },
        { from: ['commandee'], to: 'receptionnee', label: 'Réceptionner' },
        {
          from: ['receptionnee'],
          to: 'payee',
          label: 'Payer',
          conditions: [{ op: 'filled', field: 'montant_realise', message: 'Renseignez le montant réalisé.' }],
        },
        {
          from: ['demande', 'commandee', 'receptionnee'],
          to: 'annulee',
          label: 'Annuler l’achat',
          commentRequired: true,
        },
        { from: ['annulee'], to: 'demande', label: 'Rouvrir', commentRequired: true },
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
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['action', 'reunion'] },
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
  ],
  modules: {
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
        warningRatio: 0.9,
        envelopeField: 'enveloppe_budgetaire',
      },
      workload: { types: [{ typeKey: 'action', loadField: 'charge' }], period: 'week', unit: 'j' },
    },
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
