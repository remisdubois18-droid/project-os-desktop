/**
 * Exemple modifiable de l'espace « Réserves et visites » (D-791) : types neutres, aucune règle d'une organisation. Le type de réserve déjà
 * réglé dans la recette est repris, avec les champs qui lui manquent ; aucun élément existant n'est remplacé.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { resolveProcurementConfig } from '../procurement/config';
import { resolveQualityConfig } from '../quality/config';
import { addExampleType, addMissingFields } from '../studio/example-type';
import { VISITS_MODULE_ID, type VisitsConfig } from './config';

const RESERVE_FLOW: WorkflowDef = {
  key: 'cycle_reserve',
  label: 'Suivi des réserves',
  initial: 'ouverte',
  states: [
    { key: 'ouverte', label: 'Ouverte', category: 'active' },
    { key: 'bloquante', label: 'Bloquante', category: 'active', color: '#b45309', blocked: true },
    { key: 'levee', label: 'Levée', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};
const VISIT_FLOW: WorkflowDef = {
  key: 'cycle_visite',
  label: 'Suivi des visites',
  initial: 'prevue',
  states: [
    { key: 'prevue', label: 'Prévue', category: 'todo' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

const reserveType = (): ObjectTypeDef => ({
  key: 'reserve',
  label: 'Réserve',
  pluralLabel: 'Réserves',
  refPrefix: 'RS',
  description: 'Défaut ou manque constaté, à corriger avant une date.',
  traits: [],
  fields: [{ key: 'description', label: 'Description', type: 'longtext' }],
  roles: { description: 'description' },
});

const visitType = (): ObjectTypeDef => ({
  key: 'visite',
  label: 'Visite',
  pluralLabel: 'Visites',
  refPrefix: 'VI',
  titleLabel: 'Objet de la visite',
  description: 'Visite sur place : une date, des personnes, des constats et les réserves vues ce jour-là.',
  traits: [],
  fields: [
    { key: 'date_visite', label: 'Date de la visite', type: 'date' },
    { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment A, premier étage ».' },
    { key: 'menee_par', label: 'Menée par', type: 'person' },
    { key: 'presents', label: 'Personnes présentes', type: 'people' },
    { key: 'constats', label: 'Constats', type: 'longtext', description: 'Ce qui a été vu, hors réserves. Repris dans le compte rendu.' },
    { key: 'photos', label: 'Photos', type: 'file' },
  ],
  roles: { due: 'date_visite', assignee: 'menee_par', description: 'constats' },
});

/** Champs d'une réserve suivie sur place. L'entreprise désigne un fournisseur du projet si la méthode en a ; sinon, son nom s'écrit. */
const reserveFields = (supplier: string | undefined, document: string | undefined, visit: string): FieldDef[] => [
  { key: 'entreprise', label: 'Entreprise', ...(supplier ? { type: 'reference', refType: supplier } : { type: 'text' }), description: 'Celle qui doit lever la réserve.' },
  { key: 'lieu', label: 'Lieu', type: 'text', description: 'Exemple : « Bâtiment A, salle 12 ».' },
  { key: 'suivi_par', label: 'Responsable', type: 'person', description: 'Personne du projet qui suit la réserve.' },
  { key: 'echeance', label: 'À lever avant le', type: 'date' },
  { key: 'photos', label: 'Photos', type: 'file' },
  { key: 'visite', label: 'Vue à la visite', type: 'reference', refType: visit },
  ...(document
    ? [
        { key: 'plan', label: 'Plan', type: 'reference', refType: document, description: 'Document PDF ou image où la réserve est placée.' } as const,
        { key: 'endroit_plan', label: 'Endroit sur le plan', type: 'text', description: 'Rempli par « Placer sur le plan… », dans « Réserves et visites ».' } as const,
      ]
    : []),
  { key: 'levee_le', label: 'Levée le', type: 'date', description: 'Rempli par « Lever… ».' },
];

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel. */
export function withRecommendedVisits(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[VISITS_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const known = resolveQualityConfig(out).config?.reserves?.typeKey;
  const typeKey = out.objectTypes.find((t) => t.key === known)?.key ?? addExampleType(out, reserveType(), RESERVE_FLOW);
  const visitKey = addExampleType(out, visitType(), VISIT_FLOW);
  const type = out.objectTypes.find((t) => t.key === typeKey)!;
  const supplier = resolveProcurementConfig(out).config?.suppliers?.[0]?.typeKey;
  const document = out.objectTypes.find((t) => t.traits.includes('document'))?.key;
  const roles = type.roles ?? {};
  const has = { suivi_par: roles.assignee, echeance: roles.due } as Record<string, string | undefined>;
  const keys = addMissingFields(type, reserveFields(supplier, document, visitKey).filter((f) => !has[f.key]));
  type.roles = { ...roles, due: roles.due ?? keys.get('echeance')!, assignee: roles.assignee ?? keys.get('suivi_par')! };
  const at = (key: string) => keys.get(key)!;
  const block: VisitsConfig = {
    reserves: {
      typeKey,
      companyField: at('entreprise'),
      placeField: at('lieu'),
      ...(document ? { planField: at('plan'), spotField: at('endroit_plan') } : {}),
      photosField: at('photos'),
      visitField: at('visite'),
      liftedField: at('levee_le'),
    },
    visits: { typeKey: visitKey, dateField: 'date_visite', placeField: 'lieu', peopleField: 'presents', notesField: 'constats', photosField: 'photos' },
  };
  out.modules = { ...(out.modules ?? {}), [VISITS_MODULE_ID]: block };
  return out;
}
