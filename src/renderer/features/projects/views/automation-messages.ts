/**
 * Phrases des boutons du Kanban (T11a) : une seule source. Mots simples (jamais « règle », « déclencheur », « événement », « script »,
 * « identifiant », « réplication », « quota ») ; pluriels par `plural`. Chaque promesse décrit ce que le code fait : un commentaire ajouté ne
 * s'annule pas tout seul, les écritures d'un bouton portent le nom de la personne, rien ne se fait application fermée.
 */
import { plural } from '../../../components/text';
import type { ButtonRunResult } from './automation-run';
import type { UndoResult } from './automation-undo';

export const AUTOMATIONS_ENTRY = 'Boutons et cartes qui se répètent…';
export const AUTOMATIONS_TITLE = 'Boutons et cartes qui se répètent';
export const AUTOMATIONS_CLOSE = 'Fermer';
export const AUTOMATIONS_HELP = 'Un bouton enchaîne quelques gestes que vous feriez à la main. Il ne change jamais le statut d’une carte ni l’avancement du projet, et il agit seulement quand vous cliquez dessus, sur ce poste. Les gestes portent votre nom. Rien ne se fait application fermée.';
export const AUTOMATIONS_LOADING = 'Chargement des boutons…';
export const AUTOMATIONS_FAILED = 'Les boutons n’ont pas pu être lus. Rouvrez la fenêtre.';
export const AUTOMATIONS_READ_ONLY = 'Ce projet ne se modifie pas : les boutons se lisent, ils ne s’appuient pas.';
export const BUTTONS_BOARD = 'Boutons du tableau';
export const BUTTONS_NONE = 'Aucun bouton pour l’instant.';
export const BUTTON_NEW = 'Nouveau bouton';
export const BUTTON_NEW_CARD = 'Nouveau bouton de carte';
export const BUTTON_NEW_BOARD = 'Nouveau bouton de tableau';
export const BUTTON_PRESS = 'Appuyer';
export const BUTTON_EDIT = 'Modifier';
export const BUTTON_SET_ASIDE = 'Mettre de côté';
export const BUTTON_RESTORE = 'Remettre en service';
export const BUTTON_PAUSE = 'Mettre en pause';
export const BUTTON_RESUME = 'Reprendre le bouton';
export const BUTTON_ILLEGIBLE = 'Illisible';
/** Bouton grisé d'un projet clos, archivé ou rendu. */
export const BUTTON_READ_ONLY = 'Ce projet ne se modifie pas : le bouton ne s’appuie pas.';
export const BUTTON_ILLEGIBLE_HELP = 'Ce bouton est illisible : mettez-le de côté et recréez-le.';
export const BUTTONS_ASIDE = 'Boutons mis de côté';
/** Une seule phrase pour la pause du projet : ici, dans la fenêtre des règles et dans la rubrique « Automatismes ». */
export const PROJECT_PAUSE = 'Mettre les automatismes en pause';
export const PROJECT_RESUME = 'Reprendre les automatismes';
export const PROJECT_PAUSED_NOTE = 'Les automatismes du projet sont en pause. Un bouton reste utilisable : c’est vous qui cliquez dessus.';
export const RUNS_TITLE = 'Exécutions récentes';
export const RUNS_NONE = 'Aucune exécution pour l’instant.';
export const RUN_UNDO = 'Annuler cette exécution';
export const RUN_UNDO_NOW = 'Annuler';
export const RUN_INTERRUPTED = 'Interrompue';
export const RUN_RESUME = 'Reprendre';
export const RUN_LEAVE = 'Laisser';
export const RUN_ELSEWHERE = 'En cours chez un autre poste';
export const RUN_CLOSE = 'Fermer le message';

export const PREVIEW_TITLE = 'Avant d’appuyer';
export const PREVIEW_APPLY = 'Appliquer';
export const PREVIEW_NOTHING = 'Ne rien faire';
export const PREVIEW_ARCHIVE_NOTE = 'Ce bouton archive des cartes : elles quittent le tableau mais restent restaurables. « Appliquer » vaut confirmation.';
export const PREVIEW_COMMENT_NOTE = 'Un commentaire ajouté ne s’annule pas tout seul.';
export const PREVIEW_EMPTY = 'Rien à faire.';
export const previewTitle = (name: string): string => `${PREVIEW_TITLE} : ${name}`;
export const previewWill = (n: number): string => `${plural(n, 'carte sera modifiée', 'cartes seront modifiées')}`;
export const previewNot = (n: number): string => `${plural(n, 'carte ne sera pas touchée', 'cartes ne seront pas touchées')}`;
export const previewOverflow = (n: number, cap: number): string => `${cap} cartes au plus sont touchées d’un seul appui : ${plural(n, 'carte reste', 'cartes restent')} pour un second appui.`;
export const previewCreates = (n: number): string => `${plural(n, 'carte sera créée', 'cartes seront créées')}`;

export const EDITOR_TITLE_NEW = 'Nouveau bouton';
export const EDITOR_TITLE_EDIT = 'Modifier le bouton';
export const EDITOR_NAME = 'Nom du bouton';
export const EDITOR_AIM = 'Ce que vise le bouton';
export const EDITOR_AIM_COLUMN = 'Les cartes d’une colonne';
export const EDITOR_AIM_DONE = 'Les cartes terminées d’une colonne';
export const EDITOR_AIM_NEW = 'Une carte neuve faite d’un modèle de carte';
export const EDITOR_COLUMN = 'Colonne';
export const EDITOR_TEMPLATE = 'Modèle de carte';
export const EDITOR_STEPS = 'Gestes (dans l’ordre)';
export const EDITOR_ADD_STEP = 'Ajouter un geste';
export const EDITOR_REMOVE_STEP = 'Retirer ce geste';
export const EDITOR_SAVE = 'Enregistrer';
export const EDITOR_CANCEL = 'Annuler';
export const EDITOR_NO_STEP = 'Aucun geste pour l’instant. Choisissez-en un dans le menu.';
export const EDITOR_HELP = 'Un geste se choisit dans un menu : aucun texte ne s’exécute. Un bouton ne change jamais le statut d’une carte.';
export const STEP_NAMES = {
  move: 'Déplacer dans une colonne',
  done: 'Cocher « Terminé » ou décocher',
  label: 'Poser ou retirer une étiquette',
  due: 'Mettre l’échéance à « dans N jours de travail »',
  assignee: 'Mettre le responsable',
  archive: 'Archiver la carte',
  comment: 'Ajouter un commentaire fixe',
} as const;
export const STEP_DONE_ON = 'Cocher « Terminé »';
export const STEP_DONE_OFF = 'Décocher « Terminé »';
export const STEP_LABEL_ADD = 'Poser';
export const STEP_LABEL_REMOVE = 'Retirer';
export const STEP_LABEL_NAME = 'Nom exact de l’étiquette';
export const STEP_DAYS = 'Nombre de jours de travail (0 à 365)';
export const STEP_DUE_CLEAR = 'Retirer l’échéance';
export const STEP_WHO = 'Responsable';
export const STEP_WHO_ME = 'Moi';
export const STEP_WHO_NONE = 'Personne';
export const STEP_WHO_PERSON = 'Une personne nommée';
export const STEP_PERSON_NAME = 'Nom de la personne';
export const STEP_COMMENT_TEXT = 'Texte du commentaire (2 000 signes au plus)';

export const CARD_SECTION = 'Boutons';
export const CARD_NONE = 'Aucun bouton pour cet élément.';
export const CARD_ARCHIVED_NOTE = 'Cette carte est archivée : restaurez-la avant d’utiliser un bouton.';
export const CARD_MANAGE = 'Gérer les boutons du tableau…';

/** Phrase de bouton grisé : gardée en `aria-describedby`. */
export const greyed = (sentence: string): string => sentence;

export function describeSteps(names: readonly string[]): string {
  return names.join(' · ');
}

export function runDone(button: string, r: ButtonRunResult): string {
  const base = r.created > 0 ? `${button} : ${plural(r.created, 'carte créée', 'cartes créées')}` : `${button} : ${plural(r.touched, 'carte modifiée', 'cartes modifiées')}`;
  // Échéance : l'origine des jours comptés, « tombe un jour non travaillé », l'échéance non posée et sa raison (CAL-f).
  const said = r.notes && r.notes.length > 0 ? ` ${r.notes.join(' ')}` : '';
  if (r.failures.length === 0) return `${base}.${said}`;
  const first = r.failures[0]!;
  return `${base}, mais ${first.ref ? `${first.ref} : ` : ''}${first.message}${first.message.endsWith('.') ? '' : '.'} L’exécution est notée « en partie ».${said}`;
}

export function runRefused(button: string, why: string): string {
  return `${button} : ${why}${why.endsWith('.') ? '' : '.'} Rien n’a été fait.`;
}

export function undoSentence(button: string, u: UndoResult): string {
  const parts = [`${button} : ${plural(u.restored, 'carte remise comme avant', 'cartes remises comme avant')}.`];
  if (u.kept.length > 0) parts.push(`Non annulé : ${u.kept.map((k) => `${k.ref} (${k.why})`).join(', ')}.`);
  if (u.commentsLeft > 0) parts.push(`${plural(u.commentsLeft, 'commentaire reste', 'commentaires restent')} : un commentaire ne s’annule pas tout seul.`);
  if (u.failure) parts.push(u.failure);
  return parts.join(' ');
}

export function runLine(button: string, status: string, who: string, when: string): string {
  const s = status === 'done' ? 'faite' : status === 'partial' ? 'faite en partie' : status === 'undone' ? 'annulée' : status === 'partly_undone' ? 'annulée en partie' : RUN_INTERRUPTED.toLowerCase();
  return `${button} · ${s} · ${who} · ${when}`;
}
