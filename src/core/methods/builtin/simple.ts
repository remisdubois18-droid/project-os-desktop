/**
 * Méthode fournie « simple » : actions, décisions et réunions, sans phase imposée.
 * Exemple générique de produit (aucune règle Exempleville). Modifiable par copie dans le Studio.
 * Toute modification doit incrémenter `version` : une version publiée est immuable. Avant de modifier,
 * figer la version courante dans `simple-<version>.ts` et l'ajouter au catalogue.
 *
 * 1.1.0 : l'état « Bloquée » des actions signale un blocage (remonté par le cockpit).
 * 1.2.0 : durée calculée des actions ; contrôle « échéance ≥ début » ; alerte « action en cours sans responsable ».
 * 1.3.0 : la vue liste des réunions devient « Registre des réunions » (l'onglet « Réunions » est celui du module).
 */
import type { MethodDefinition } from '../../contracts/method';

export const simpleMethod: MethodDefinition = {
  format: 'project-os/method',
  formatVersion: 1,
  key: 'builtin.simple',
  version: '1.3.0',
  name: 'Méthode simple',
  description:
    'Pour démarrer vite : actions suivies en liste, Kanban, planning et calendrier ; registre des décisions ; réunions. Aucune phase imposée.',
  projectFields: [
    { key: 'objectif', label: 'Objectif', type: 'longtext' },
    { key: 'responsable', label: 'Responsable du projet', type: 'person' },
    { key: 'date_debut', label: 'Date de début', type: 'date' },
    { key: 'date_fin', label: 'Date de fin prévue', type: 'date' },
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
        { key: 'participants', label: 'Participants', type: 'longtext' },
        { key: 'description', label: 'Description', type: 'longtext' },
      ],
      roles: { date: 'date_reunion', description: 'description' },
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
};
