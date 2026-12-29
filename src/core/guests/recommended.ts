/**
 * Exemple modifiable de la rubrique « Invités et programme » (D-1110, D-1112) : types neutres. Les temps forts que la méthode a déjà forment le
 * programme, avec les champs qui leur manquent ; aucun élément existant n'est remplacé.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { addExampleType, addMissingFields } from '../studio/example-type';
import { GUESTS_MODULE_ID, type GuestsConfig } from './config';

const MOMENT_FLOW: WorkflowDef = {
  key: 'cycle_temps_fort',
  label: 'Suivi du programme',
  initial: 'propose',
  states: [
    { key: 'propose', label: 'Proposé', category: 'todo' },
    { key: 'confirme', label: 'Confirmé', category: 'active' },
    { key: 'tenu', label: 'Tenu', category: 'done' },
    { key: 'annule', label: 'Annulé', category: 'cancelled' },
  ],
};
export const GUEST_FLOW: WorkflowDef = {
  key: 'cycle_invite',
  label: 'Suivi des invités',
  initial: 'a_inviter',
  states: [
    { key: 'a_inviter', label: 'À inviter', category: 'todo' },
    { key: 'invitation_envoyee', label: 'Invitation envoyée', category: 'active' },
    { key: 'vient', label: 'Vient', category: 'done' },
    { key: 'ne_vient_pas', label: 'Ne vient pas', category: 'cancelled' },
  ],
};
const MOMENT_FIELDS: FieldDef[] = [
  { key: 'date_temps', label: 'Date', type: 'date' },
  { key: 'horaire', label: 'Horaire', type: 'text', description: 'Exemple : « 14 h – 15 h 30 ».' },
  { key: 'lieu', label: 'Lieu', type: 'text' },
  { key: 'anime_par', label: 'Animé par', type: 'person' },
];

const momentType = (): ObjectTypeDef => ({
  key: 'temps_fort',
  label: 'Temps fort',
  pluralLabel: 'Temps forts',
  refPrefix: 'TF',
  description: 'Un moment du programme : accueil, discours, atelier, repas.',
  traits: [],
  fields: [...structuredClone(MOMENT_FIELDS), { key: 'description', label: 'Contenu', type: 'longtext' }],
  roles: { date: 'date_temps', assignee: 'anime_par', description: 'description' },
});

export const guestType = (moment: string): ObjectTypeDef => ({
  key: 'invite',
  label: 'Invité',
  pluralLabel: 'Invités',
  refPrefix: 'INV',
  description: 'Une personne invitée et sa réponse. Son nom reste dans cette fiche : il n’entre pas dans la liste des personnes. N’écrivez que ce qui sert à l’accueillir.',
  traits: [],
  fields: [
    { key: 'nom', label: 'Nom', type: 'text', required: true },
    { key: 'organisation', label: 'Organisation', type: 'text' },
    { key: 'courriel', label: 'Courriel', type: 'text', format: 'email', description: 'Pour l’invitation. Vide : l’adresse se saisit au moment de l’envoi.' },
    { key: 'accompagnants', label: 'Nombre d’accompagnants', type: 'number', min: 0, max: 1000 },
    { key: 'temps_forts', label: 'Temps du programme', type: 'references', refType: moment, description: 'Vide : tout l’événement.' },
    { key: 'invitation_le', label: 'Invitation envoyée le', type: 'date' },
    { key: 'arrivee', label: 'Arrivée le jour même', type: 'boolean' },
  ],
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel. */
export function withRecommendedGuests(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[GUESTS_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const own = momentTypeOf(out);
  const typeKey = own?.key ?? addExampleType(out, momentType(), MOMENT_FLOW);
  const type = out.objectTypes.find((t) => t.key === typeKey)!;
  const keys = addMissingFields(type, own?.roles?.date ? MOMENT_FIELDS.filter((f) => f.key !== 'date_temps') : MOMENT_FIELDS);
  const guest = addExampleType(out, guestType(typeKey), GUEST_FLOW);
  const block: GuestsConfig = {
    programme: { typeKey, dateField: own?.roles?.date ?? keys.get('date_temps')!, hoursField: keys.get('horaire')!, placeField: keys.get('lieu')!, speakerField: keys.get('anime_par')! },
    guests: {
      typeKey: guest,
      nameField: 'nom',
      organisationField: 'organisation',
      emailField: 'courriel',
      companionsField: 'accompagnants',
      momentsField: 'temps_forts',
      invitedOnField: 'invitation_le',
      presentField: 'arrivee',
      invitedState: 'invitation_envoyee',
      comingState: 'vient',
    },
  };
  out.modules = { ...(out.modules ?? {}), [GUESTS_MODULE_ID]: block };
  return out;
}

/** Temps forts que la méthode a déjà. */
export const momentTypeOf = (def: MethodDefinition): ObjectTypeDef | undefined => def.objectTypes.find((t) => t.key === 'temps_fort');
