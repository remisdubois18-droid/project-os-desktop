/**
 * Textes du choix de plusieurs cartes du tableau Kanban (T5a, UC-16, UC-37) : français clair, sans jargon interne ; une seule source.
 * « Choisir » (et non « sélectionner »). Déplacer, Étiqueter et Archiver s'appliquent à toutes les cartes choisies ou à aucune ;
 * Copier crée les cartes une par une. Aucune action ne change l'étape d'une carte (D-66). Un nom de colonne est cité en entier ou
 * coupé par `cutColumnName` (idempotent), jamais tronqué à la main ; la référence d'une carte est citée en entier.
 */
import { cutColumnName } from '../../../../core/domain/board';
import { COPY_MAX_CARDS } from '../../../../core/domain/board-selection';
import { plural } from '../../../components/text';

/** Groupe nominal sans nombre (« la carte choisie », « les cartes choisies ») : `plural` écrit toujours le nombre devant. */
const chosen = (n: number): string => (n === 1 ? 'la carte choisie' : 'les cartes choisies');
const cardsOf = (n: number): string => (n === 1 ? 'la carte' : 'les cartes');

// ---- Entrées de menu
export const SELECT_BOARD_ENTRY = 'Choisir des cartes';
export const SELECT_COLUMN_ENTRY = 'Choisir toutes les cartes de cette colonne';

// ---- Mode et barre
export const SELECT_HELP =
  'Choisissez des cartes, puis une action. Déplacer, Étiqueter et Archiver s’appliquent à toutes les cartes choisies ou à aucune. Copier crée les cartes une par une.';
export const BAR_NAME = 'Cartes choisies';
export const selectedCount = (n: number): string => plural(n, 'carte choisie', 'cartes choisies', 'Aucune carte choisie');
export const BAR_MOVE = 'Déplacer vers…';
export const BAR_LABEL = 'Étiqueter…';
export const BAR_ARCHIVE = 'Archiver';
export const BAR_COPY = 'Copier';
export const BAR_CLEAR = 'Tout désélectionner';
export const BAR_DONE = 'Terminer';
export const BAR_NEEDS_ONE = 'Choisissez au moins une carte.';
export const cardChoiceName = (ref: string, title: string): string => `Choisir ${ref} : ${title}`;

// ---- Annonces
export const SELECT_ON = 'Mode « Choisir des cartes » : Espace choisit une carte, Échap termine.';
export const SELECT_OFF = 'Mode « Choisir des cartes » terminé.';
export const noLongerShown = (n: number): string =>
  n === 1 ? '1 carte n’est plus affichée : elle n’est plus choisie.' : `${n} cartes ne sont plus affichées : elles ne sont plus choisies.`;
export const columnChosen = (n: number, column: string): string => `${plural(n, 'carte choisie', 'cartes choisies')} dans « ${cutColumnName(column)} ».`;
export const NOTHING_TO_CHOOSE = 'Aucune carte affichée dans cette colonne.';

// ---- Déplacer vers…
export const moveTitle = (n: number): string => `Déplacer ${chosen(n)}`;
export const MOVE_FIELD = 'Colonne d’arrivée';
export const MOVE_HELP = 'Les cartes arrivent à la fin de la colonne, dans l’ordre du tableau. Elles gardent leur statut.';
export const MOVE_CANCEL = 'Annuler';
export const moveConfirm = (n: number): string => `Déplacer ${cardsOf(n)}`;
export const MOVE_NO_DESTINATION = 'Aucune colonne d’arrivée n’est disponible.';
export const moveLimit = (column: string, count: number, limit: number): string =>
  `La colonne « ${cutColumnName(column)} » aura ${plural(count, 'carte', 'cartes')} pour une limite de ${limit} : le déplacement reste possible.`;
export const cardsMoved = (n: number, column: string): string => `${plural(n, 'carte déplacée', 'cartes déplacées')} dans « ${cutColumnName(column)} ».`;
export const moveFailed = (message: string): string => `Les cartes n’ont pas été déplacées. ${message}`;
export const MOVE_NONE_CHANGED = 'Les cartes sont déjà à cette place.';

// ---- Étiqueter…
export const labelTitle = (n: number): string => `Étiqueter ${chosen(n)}`;
export const LABEL_FIELD = 'Étiquette';
export const LABEL_HELP = 'Une seule étiquette à la fois, posée ou enlevée sur toutes les cartes choisies.';
export const LABEL_POSE = 'Poser';
export const LABEL_REMOVE = 'Enlever';
export const LABEL_CANCEL = 'Annuler';
export const LABEL_NONE = 'Ce projet n’a pas encore d’étiquette : créez-en dans « Étiquettes… » du menu du tableau.';
export const labelPosed = (n: number, name: string): string => `Étiquette « ${name} » posée sur ${plural(n, 'carte', 'cartes')}.`;
export const labelRemoved = (n: number, name: string): string => `Étiquette « ${name} » enlevée de ${plural(n, 'carte', 'cartes')}.`;
export const labelUnchanged = (name: string, attached: boolean): string => (attached ? `L’étiquette « ${name} » était déjà posée sur toutes les cartes.` : `L’étiquette « ${name} » n’était posée sur aucune carte.`);
export const labelFailed = (message: string): string => `L’étiquette n’a pas été modifiée. ${message}`;

// ---- Annuler (barre de message)
export const UNDO = 'Annuler';
export const CLOSE_MESSAGE = 'Fermer ce message';
export const undoMoveName = (n: number): string => `Annuler le déplacement de ${cardsOf(n)}`;
export const undoLabelName = (n: number, name: string, attached: boolean): string => `Annuler : ${attached ? 'enlever' : 'remettre'} l’étiquette « ${name} » sur ${cardsOf(n)}`;
export const undone = (): string => 'Opération annulée.';
export const undoFailed = (message: string): string => `L’opération n’a pas été annulée. ${message}`;

// ---- Archiver
export const undoArchiveName = (n: number): string => `Annuler l’archivage ${n === 1 ? 'de la carte' : `des ${n} cartes`}`;
export const archivedMany = (n: number): string => `${plural(n, 'carte archivée', 'cartes archivées')}.`;

// ---- Copier
export const COPY_TOO_MANY = `Copiez ${COPY_MAX_CARDS} cartes au plus à la fois : choisissez-en moins, puis recommencez.`;
export const copyLimit = (parts: { column: string; count: number; limit: number }[]): string =>
  `${parts.map((p) => `La colonne « ${cutColumnName(p.column)} » aura ${plural(p.count, 'carte', 'cartes')} pour une limite de ${p.limit}.`).join(' ')} Copier quand même ?`;
export const COPY_KEEP = 'Copier quand même';
export const COPY_CANCEL = 'Annuler';
export const copyTitle = (n: number): string => `Copier ${chosen(n)}`;
export const copyDone = (done: number, total: number): string => `${plural(done, 'carte copiée', 'cartes copiées')} sur ${total}.`;
export const copyStopped = (done: number, total: number, failedRef: string, reason: string): string =>
  `${plural(done, 'carte copiée', 'cartes copiées')} sur ${total} : la carte ${failedRef} n’a pas pu être copiée (${reason}) ; les suivantes ne sont pas faites.`;
export const copiedIncomplete = (n: number): string => `${plural(n, 'carte copiée est incomplète', 'cartes copiées sont incomplètes')} (étiquettes ou cases non reprises).`;
export const copiesHidden = (n: number): string => `${plural(n, 'carte copiée est masquée', 'cartes copiées sont masquées')} par le filtre actuel.`;
export const COPYING = 'Création des cartes en cours…';
export const copiedMessage = (done: number, total: number): string => copyDone(done, total);
