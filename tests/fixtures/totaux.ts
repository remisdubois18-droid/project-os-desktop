/** Méthode courte des essais de totaux (D-611) : des lots, des actions qui les désignent, des réserves reliées par un lien. */
import { METHOD_FORMAT, type MethodDefinition } from '../../src/core/contracts/method';

export const methodeTotaux = (): MethodDefinition =>
  ({
    format: METHOD_FORMAT,
    formatVersion: 1,
    description: '',
    key: 'essai.totaux',
    name: 'Essai des totaux',
    version: '1.0.0',
    phases: [],
    projectFields: [],
    workflows: [
      {
        key: 'suivi', label: 'Suivi', initial: 'ouvert',
        states: [
          { key: 'ouvert', label: 'Ouvert', category: 'todo' },
          { key: 'clos', label: 'Clos', category: 'done' },
          { key: 'annule', label: 'Annulé', category: 'cancelled' },
        ],
      },
    ],
    objectTypes: [
      {
        key: 'lot', label: 'Lot', pluralLabel: 'Lots', refPrefix: 'L', traits: [], fields: [],
        rollups: [
          { key: 'budget', label: 'Budget des actions', typeKey: 'action', via: { reference: 'lot' }, op: 'sum', field: 'cout' },
          { key: 'budget_ouvert', label: 'Reste à payer', typeKey: 'action', via: { reference: 'lot' }, op: 'sum', field: 'cout', where: { op: 'neq', field: 'state', value: 'clos' } },
          { key: 'fin', label: 'Dernière échéance', typeKey: 'action', via: { reference: 'lot' }, op: 'max', field: 'echeance' },
          { key: 'fait', label: 'Avancement', typeKey: 'action', via: { reference: 'lot' }, op: 'done' },
          { key: 'reserves', label: 'Réserves', typeKey: 'reserve', via: 'links', op: 'count' },
        ],
      },
      {
        key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], workflow: 'suivi',
        fields: [
          { key: 'lot', label: 'Lot', type: 'reference', refType: 'lot' },
          { key: 'cout', label: 'Coût', type: 'number', format: 'amount', decimals: 2 },
          { key: 'note', label: 'Note', type: 'number', format: 'rating' },
          { key: 'echeance', label: 'Échéance', type: 'date' },
        ],
        rollups: [{ key: 'sous_cout', label: 'Coût des sous-actions', typeKey: 'action', via: 'children', op: 'sum', field: 'cout' }],
      },
      { key: 'reserve', label: 'Réserve', pluralLabel: 'Réserves', refPrefix: 'R', traits: [], fields: [] },
    ],
    views: [{ key: 'lots', label: 'Lots', kind: 'list', typeKeys: ['lot'], columns: ['ref', 'title', 'rollup.budget', 'rollup.fait'], sort: { key: 'rollup.budget', dir: 'desc' } }],
  });
