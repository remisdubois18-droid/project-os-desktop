/**
 * Types et réglage de formation communs des méthodes par type de projet 1.2.0 (D-1114) : ceux d'avant, avec l'adresse de la personne inscrite et le
 * jour de sa convocation. FIGÉS une fois livrés : une évolution est un nouveau fichier.
 */
import type { ObjectTypeDef } from '../../contracts/method';
import { REGLAGE_TRAINING as TRAINING_1_0_0 } from './metiers-1.0.0-reglages';
import { TYPE_INSCRIPTION as INSCRIPTION_1_0_0 } from './metiers-1.0.0-types';

export const TYPE_INSCRIPTION: ObjectTypeDef = {
  ...INSCRIPTION_1_0_0,
  fields: [
    ...INSCRIPTION_1_0_0.fields,
    { key: 'courriel', label: 'Courriel', type: 'text', format: 'email', description: 'Pour la convocation. Vide : l’adresse se saisit au moment de l’envoi.' },
    { key: 'convoquee_le', label: 'Convocation envoyée le', type: 'date' },
  ],
};

export const REGLAGE_TRAINING = {
  ...TRAINING_1_0_0,
  sessions: { ...TRAINING_1_0_0.sessions, hoursField: 'horaires' },
  registrations: { ...TRAINING_1_0_0.registrations, emailField: 'courriel', calledField: 'convoquee_le' },
};
