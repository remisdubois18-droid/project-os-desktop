/**
 * Méthode fournie « par phases » : exemple générique de cycle de vie (Cadrage → Réalisation → Clôture) avec un
 * jalon de validation humaine à la fin de chaque phase. Aucune règle Exempleville ; modifiable par copie dans le Studio.
 * Définition autonome (aucun import d'une autre méthode) : une version publiée doit rester figée.
 * Version 1.0.0 FIGÉE (empreinte vérifiée par tests/unit/builtin-frozen.test.ts) : toute évolution passe par
 * une nouvelle version, après avoir copié celle-ci dans `phases-1.0.0.ts`.
 */
import type { Condition, MethodDefinition } from '../../contracts/method';

const closed: Condition = { op: 'in', field: 'category', values: ['done', 'cancelled'] };
const done: Condition = { op: 'eq', field: 'category', value: 'done' };

export const phasesMethod: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.phases',
  version: '1.0.0',
  name: 'Méthode par phases',
  description:
    'Projet découpé en phases génériques (Cadrage, Réalisation, Clôture) avec un jalon de validation à la fin de chaque phase : les prérequis sont contrôlés automatiquement, la décision reste humaine.',
  projectFields: [
    { key: 'objectif', label: 'Objectif', type: 'longtext' },
    { key: 'responsable', label: 'Responsable du projet', type: 'person' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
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
        { key: 'participants', label: 'Participants', type: 'longtext' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_reunion', description: 'description' },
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
      deliverableTypes: ['livrable'],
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
    ],
  },
  views: [
    { key: 'livrables', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance'] },
    { key: 'actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'state', 'phase', 'responsable', 'echeance'] },
    { key: 'kanban', label: 'Kanban', kind: 'kanban', typeKeys: ['action'] },
    { key: 'planning', label: 'Planning', kind: 'timeline', typeKeys: ['livrable', 'action'] },
    { key: 'calendrier', label: 'Calendrier', kind: 'calendar', typeKeys: ['livrable', 'action', 'reunion'] },
    { key: 'decisions', label: 'Décisions', kind: 'list', typeKeys: ['decision'], columns: ['ref', 'title', 'state', 'decideur', 'date_decision'] },
    {
      key: 'changements',
      label: 'Changements',
      kind: 'list',
      typeKeys: ['changement'],
      columns: ['ref', 'title', 'state', 'demandeur', 'impact_delai', 'impact_cout'],
    },
    { key: 'reunions', label: 'Registre des réunions', kind: 'list', typeKeys: ['reunion'], columns: ['ref', 'title', 'state', 'date_reunion', 'lieu'] },
  ],
};
