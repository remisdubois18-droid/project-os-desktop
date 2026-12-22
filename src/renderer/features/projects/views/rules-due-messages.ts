/**
 * Textes des règles d'échéance (T12c). Mots simples ; chaque phrase est vraie et comparée au comportement par un essai (leçon 8). Dits à l'écran seulement :
 * **rien n'est écrit au Journal quand une règle d'échéance ne peut pas agir** (projet prêté sans accord, pause, lecture seule). Aucun titre de carte.
 */
export const DUE_PAUSED = 'les automatisations sont en pause';
export const DUE_READ_ONLY = 'ce projet ne se modifie pas (clos, archivé, reçu en lecture seule ou rendu depuis ce poste)';
export const DUE_LENT = 'le projet est prêté depuis ce poste, les règles d’échéance reprendront quand il sera rendu';
export const DUE_REFUSED = 'la modification a été refusée';

const cards = (n: number): string => (n === 1 ? '1 carte' : `${n} cartes`);

/** Rien n'a été écrit : une règle d'échéance devait agir sur `n` cartes. */
export const dueBlocked = (n: number, why: string): string => `Règles d’échéance non appliquées sur ${cards(n)} : ${why}.`;
export const dueActed = (n: number): string => (n === 1 ? 'Une règle d’échéance a agi sur 1 carte.' : `Des règles d’échéance ont agi sur ${n} cartes.`);
export const duePartial = (n: number): string => (n === 1 ? '1 règle d’échéance n’a agi qu’en partie.' : `${n} règles d’échéance n’ont agi qu’en partie.`);
export const DUE_CAP = 'Plafond de règles atteint : les cartes restantes seront traitées à une prochaine ouverture de l’application.';
export const dueDenied = (n: number): string => `Règles d’échéance sans effet sur ${cards(n)} : ${DUE_REFUSED}.`;
export const DUE_STOPPED = 'Les règles d’échéance se sont arrêtées : le projet est prêté depuis ce poste.';
/** Les jours de travail ne se lisent pas depuis ce poste : « dans N jours » n'agit pas, au lieu de deviner (PD-4, CAL-d). */
export const DUE_NO_CALENDAR = 'Les règles « dans N jours » n’ont pas agi : les jours de travail ne se lisent pas depuis ce poste.';
