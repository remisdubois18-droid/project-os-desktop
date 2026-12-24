/** Méthode d'essai de D-595 et D-596 : un incident, avec listes liées, champs sous condition et champs demandés à la clôture. */
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../../src/core/contracts/method';

export const CHAMPS_INCIDENT: FieldDef[] = [
  { key: 'domaine', label: 'Domaine', type: 'enum', options: [{ key: 'materiel', label: 'Matériel' }, { key: 'logiciel', label: 'Logiciel' }, { key: 'fax', label: 'Télécopie', retired: true }] },
  { key: 'cause', label: 'Cause', type: 'enum', optionsFrom: 'domaine', options: [{ key: 'panne', label: 'Panne', parents: ['materiel'] }, { key: 'bogue', label: 'Bogue', parents: ['logiciel'] }, { key: 'autre', label: 'Autre' }] },
  { key: 'urgent', label: 'Urgent', type: 'boolean' },
  { key: 'motif_urgence', label: 'Motif de l’urgence', type: 'text', visibleWhen: { op: 'eq', field: 'urgent', value: true }, requiredWhen: { op: 'eq', field: 'domaine', value: 'materiel' } },
  { key: 'cout', label: 'Coût', type: 'number', format: 'amount' },
  { key: 'avis', label: 'Avis', type: 'number', format: 'rating' },
  { key: 'contact', label: 'Contact', type: 'text', format: 'email' },
  { key: 'solution', label: 'Solution', type: 'longtext' },
  { key: 'cloture', label: 'Clos le', type: 'date' },
  { key: 'clos_par', label: 'Clos par', type: 'person' },
];

export const FLUX_INCIDENT: WorkflowDef = {
  key: 'flux',
  label: 'Suivi',
  initial: 'ouvert',
  states: [
    { key: 'ouvert', label: 'Ouvert', category: 'todo' },
    { key: 'resolu', label: 'Résolu', category: 'done' },
  ],
  transitions: [
    {
      from: ['ouvert'],
      to: 'resolu',
      label: 'Résoudre',
      conditions: [{ op: 'filled', field: 'solution', message: 'Dites comment l’incident est résolu.' }],
      ask: [{ field: 'solution', required: true }, { field: 'cout' }],
      set: [{ field: 'cloture', to: 'today', onlyIfEmpty: true }, { field: 'clos_par', to: 'me' }, { field: 'urgent', to: 'value', value: false }],
    },
    { from: ['resolu'], to: 'ouvert', label: 'Rouvrir', set: [{ field: 'cloture', to: 'clear' }] },
  ],
};

export const TYPE_INCIDENT: ObjectTypeDef = { key: 'incident', label: 'Incident', pluralLabel: 'Incidents', refPrefix: 'INC', traits: [], workflow: 'flux', fields: CHAMPS_INCIDENT };

export const methodeIncident = (): MethodDefinition =>
  structuredClone({
    format: 'project-os/method',
    formatVersion: 1,
    key: 'essai.incidents',
    version: '1.0.0',
    name: 'Incidents',
    description: '',
    projectFields: [
      { key: 'budget', label: 'Budget suivi', type: 'boolean' },
      { key: 'montant', label: 'Montant', type: 'number', format: 'amount', visibleWhen: { op: 'eq', field: 'budget', value: true }, requiredWhen: { op: 'eq', field: 'budget', value: true } },
    ],
    objectTypes: [TYPE_INCIDENT],
    workflows: [FLUX_INCIDENT],
    phases: [],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['incident'] }],
  } satisfies MethodDefinition);
