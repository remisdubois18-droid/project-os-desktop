/**
 * Méthode fournie « par phases » 1.16.0 : réserves suivies sur place et visites (D-791, D-792). Mêmes champs et mêmes statuts que l'exemple du
 * Studio (`core/visits/recommended.ts`), écrits ici en toutes lettres : une version remise ne change plus.
 */
import type { FieldDef, ObjectTypeDef, WorkflowDef } from '../../contracts/method';

/** Ajoutés au type « Réserve » : qui la lève, où elle est et pour quand. */
export const RESERVE_CHAMPS: FieldDef[] = [
  { key: 'entreprise', label: 'Entreprise', type: 'reference', refType: 'fournisseur', description: 'Celle qui doit lever la réserve.' },
  { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment A, salle 12 ».' },
  { key: 'suivi_par', label: 'Responsable', type: 'person', description: 'Personne du projet qui suit la réserve.' },
  { key: 'echeance', label: 'À lever avant le', type: 'date' },
  { key: 'photos', label: 'Photos', type: 'file' },
  { key: 'visite', label: 'Vue à la visite', type: 'reference', refType: 'visite' },
  { key: 'plan', label: 'Plan', type: 'reference', refType: 'document', description: 'Document PDF ou image où la réserve est placée.' },
  { key: 'endroit_plan', label: 'Endroit sur le plan', type: 'text', description: 'Rempli par « Placer sur le plan… », dans « Réserves et visites ».' },
  { key: 'levee_le', label: 'Levée le', type: 'date', description: 'Rempli par « Lever… ».' },
];

export const VISITE_TYPE: ObjectTypeDef = {
  key: 'visite',
  label: 'Visite',
  pluralLabel: 'Visites',
  refPrefix: 'VI',
  titleLabel: 'Objet de la visite',
  description: 'Visite sur place : une date, des personnes, des constats et les réserves vues ce jour-là.',
  traits: [],
  roles: { due: 'date_visite', assignee: 'menee_par', description: 'constats' },
  workflow: 'cycle_visite',
  fields: [
    { key: 'date_visite', label: 'Date de la visite', type: 'date' },
    { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment A, premier étage ».' },
    { key: 'menee_par', label: 'Menée par', type: 'person' },
    { key: 'presents', label: 'Personnes présentes', type: 'people' },
    { key: 'constats', label: 'Constats', type: 'longtext', description: 'Ce qui a été vu, hors réserves. Repris dans le compte rendu.' },
    { key: 'photos', label: 'Photos', type: 'file' },
  ],
};

export const VISITE_STATUTS: WorkflowDef = {
  key: 'cycle_visite',
  label: 'Suivi des visites',
  initial: 'prevue',
  states: [
    { key: 'prevue', label: 'Prévue', category: 'todo' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

/** Bloc `modules.visits`. */
export const VISITES_REGLAGE = {
  reserves: { typeKey: 'reserve', companyField: 'entreprise', placeField: 'lieu', planField: 'plan', spotField: 'endroit_plan', photosField: 'photos', visitField: 'visite', liftedField: 'levee_le' },
  visits: { typeKey: 'visite', dateField: 'date_visite', placeField: 'lieu', peopleField: 'presents', notesField: 'constats', photosField: 'photos' },
};
