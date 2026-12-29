/** Exemple modifiable de l'espace « Formations » (D-801) : types neutres, aucune règle d'une organisation. */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { addExampleType, endAfterStart } from '../studio/example-type';
import { TRAINING_MODULE_ID, type TrainingConfig } from './config';

const SESSION_FLOW: WorkflowDef = {
  key: 'cycle_session',
  label: 'Suivi d’une session',
  initial: 'prevue',
  states: [
    { key: 'prevue', label: 'Prévue', category: 'todo' },
    { key: 'confirmee', label: 'Confirmée', category: 'active' },
    { key: 'faite', label: 'Faite', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};
const REGISTRATION_FLOW: WorkflowDef = {
  key: 'cycle_inscription',
  label: 'Suivi d’une inscription',
  initial: 'inscrite',
  states: [
    { key: 'inscrite', label: 'Inscrite', category: 'todo' },
    { key: 'absence', label: 'Absence', category: 'active' },
    { key: 'suivie', label: 'Formation suivie', category: 'done' },
    { key: 'annulee', label: 'Annulée', category: 'cancelled' },
  ],
};

const courseType = (): ObjectTypeDef => ({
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
});
const sessionType = (course: string): ObjectTypeDef => ({
  key: 'session_formation',
  label: 'Session de formation',
  pluralLabel: 'Sessions de formation',
  refPrefix: 'SF',
  description: 'Une date, un lieu et un nombre de places.',
  traits: [],
  fields: [
    { key: 'formation', label: 'Formation', type: 'reference', refType: course, required: true },
    { key: 'date_session', label: 'Date', type: 'date' },
    { key: 'dernier_jour', label: 'Dernier jour', type: 'date', description: 'Si la session dure plusieurs jours.' },
    { key: 'horaires', label: 'Horaires', type: 'text' },
    { key: 'lieu', label: 'Lieu', type: 'text' },
    { key: 'places', label: 'Places', type: 'number', min: 0, max: 100000 },
    { key: 'formateur', label: 'Qui forme', type: 'person' },
  ],
  roles: { date: 'date_session', assignee: 'formateur' },
  rules: [endAfterStart('date_session', 'dernier_jour', 'Le dernier jour de la session ne peut pas précéder sa date.')],
});
const registrationType = (course: string, session: string): ObjectTypeDef => ({
  key: 'inscription',
  label: 'Inscription',
  pluralLabel: 'Inscriptions',
  refPrefix: 'IN',
  description: 'Une personne et la formation qu’elle doit suivre. Sans session, elle attend une place.',
  traits: [],
  fields: [
    { key: 'personne', label: 'Personne', type: 'person', required: true },
    { key: 'formation', label: 'Formation', type: 'reference', refType: course, required: true },
    { key: 'session', label: 'Session', type: 'reference', refType: session },
    { key: 'courriel', label: 'Courriel', type: 'text', format: 'email', description: 'Pour la convocation. Vide : l’adresse se saisit au moment de l’envoi.' },
    { key: 'convoquee_le', label: 'Convocation envoyée le', type: 'date' },
    { key: 'formee_le', label: 'Formation suivie le', type: 'date' },
  ],
});

/** Ajoute l'exemple à une copie de la définition ; un bloc existant est gardé tel quel, aucun type n'est remplacé. */
export function withRecommendedTraining(def: MethodDefinition): MethodDefinition {
  if (def.modules?.[TRAINING_MODULE_ID] !== undefined) return def;
  const out: MethodDefinition = structuredClone(def);
  const course = addExampleType(out, courseType());
  const session = addExampleType(out, sessionType(course), SESSION_FLOW);
  const registration = addExampleType(out, registrationType(course, session), REGISTRATION_FLOW);
  const block: TrainingConfig = {
    courses: { typeKey: course, validityMonthsField: 'validite_mois', seatsField: 'places' },
    sessions: { typeKey: session, courseField: 'formation', dateField: 'date_session', endField: 'dernier_jour', seatsField: 'places', placeField: 'lieu', trainerField: 'formateur', hoursField: 'horaires' },
    registrations: { typeKey: registration, courseField: 'formation', sessionField: 'session', personField: 'personne', trainedOnField: 'formee_le', emailField: 'courriel', calledField: 'convoquee_le', registeredState: 'inscrite', trainedState: 'suivie', absentState: 'absence' },
  };
  out.modules = { ...(out.modules ?? {}), [TRAINING_MODULE_ID]: block };
  return out;
}
