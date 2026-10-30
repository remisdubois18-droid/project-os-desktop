/**
 * Textes des étiquettes du tableau Kanban (D2a) : français clair, sans jargon interne ; fonctions pures, essayées sans écran.
 * Les pluriels passent par `plural` de l'interface (celui du noyau), jamais une copie locale.
 */
import { plural } from '../../../components/text';

/* ------------------------------------------------------------------------------------------------ Carte */
export const LABELS_BUTTON = 'Étiquettes';
export const LABELS_BUTTON_EDIT = 'Modifier les étiquettes';
/** Nom accessible du bouton : cite la carte. */
export const labelsButtonName = (ref: string, hasLabels: boolean): string => (hasLabels ? `${LABELS_BUTTON_EDIT} de ${ref}` : `${LABELS_BUTTON} de ${ref}`);
/** Groupe de pastilles annoncé aux technologies d'assistance. */
export const chipsGroupName = (names: readonly string[]): string => `Étiquettes : ${names.join(', ')}`;

/** Compte sans le droit de lire les étiquettes du projet entier : on ne lui montre ni pastille ni commande. */
export const LABELS_LIMITED = 'Les étiquettes de ce projet ne vous sont pas montrées.';

/* ------------------------------------------------------------------------------------------------ Fenêtre */
export const labelsDialogTitle = (ref: string): string => `${ref} — Étiquettes`;
/** Fenêtre ouverte depuis le menu du tableau, sans carte (TL2) : on gère les étiquettes, on n'en pose pas. */
export const LABELS_PROJECT_TITLE = 'Étiquettes du projet';
export const LABELS_PICK_FROM_CARD = 'Pour poser une étiquette, ouvrez les étiquettes depuis une carte.';
export const LABELS_LIST_TITLE = 'Étiquettes du projet';
export const LABELS_NONE = 'Ce projet n’a pas encore d’étiquette. Créez-en une ci-dessous.';
export const LABELS_CLOSE = 'Fermer';

export const NEW_LABEL = 'Nouvelle étiquette';
export const NEW_LABEL_FIELD = 'Nom de l’étiquette';
export const COLOR_GROUP = 'Couleur';
export const createAndAttach = (ref: string): string => `Créer et poser sur ${ref}`;
export const CREATE_ONLY = 'Créer l’étiquette';

export const LABEL_EDIT = 'Modifier';
export const LABEL_REMOVE = 'Retirer l’étiquette…';
export const LABEL_SAVE = 'Enregistrer';
export const LABEL_CANCEL = 'Annuler';
export const editTitle = (name: string): string => `Modifier l’étiquette « ${name} »`;

export const removeAsk = (name: string, cards: number): string =>
  cards === 0
    ? `Retirer l’étiquette « ${name} » ? Elle n’est posée sur aucune carte.`
    : `Retirer l’étiquette « ${name} » ? Elle est posée sur ${plural(cards, 'carte', 'cartes')} : elle sera enlevée ${cards === 1 ? 'de cette carte' : 'de ces cartes'}. Les cartes ne sont pas modifiées.`;
export const REMOVE_CONFIRM = 'Retirer l’étiquette';

/** Annonces de la zone d'état du tableau. */
export const attachedAnnounce = (ref: string, name: string): string => `L’étiquette « ${name} » est posée sur ${ref}.`;
export const detachedAnnounce = (ref: string, name: string): string => `L’étiquette « ${name} » est enlevée de ${ref}.`;
