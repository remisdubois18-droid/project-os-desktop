/**
 * Textes de la fenêtre « Règles automatiques » (T12a/T12b). Mots simples (glossaire d'A1) : jamais « déclencheur », « événement », « workflow », « trigger ».
 * Chaque promesse faite à la personne est vraie et comparée au comportement par un essai (leçon 8). « Règles automatiques » : jamais « règles » seul.
 */
import type { RuleRunRecord, RuleRunStatus } from '../../../../core/contracts/api/rules';
import { RULE_CAP_DEFAULT, RULE_CAP_MAX, RULE_CAP_MIN, RULE_ACTIONS_MAX, RULE_CONDITIONS_MAX } from '../../../../core/domain/automation-rules';
import { SKIP_TEXT } from '../../../../core/domain/automation-rule-text';

export const RULES_ENTRY = 'Règles automatiques…';
export const RULES_ENTRY_PAUSED = 'Règles automatiques (en pause)…';
export const RULES_TITLE = 'Règles automatiques';
export const RULES_CLOSE = 'Fermer';
export const RULES_LOADING = 'Chargement des règles automatiques…';
export const RULES_FAILED = 'Les règles automatiques n’ont pas pu être lues. Fermez la fenêtre et réessayez.';
/** Tableau dont toutes les cartes ont un statut : aucune règle n'y agit (D-603), la fenêtre mène aux automatismes du projet. */
export const RULES_NOT_HERE = 'Ces règles valent pour les cartes sans statut. Toutes les cartes de ce tableau en ont un : utilisez les automatismes.';
export const RULES_OPEN_FLOWS = 'Ouvrir les automatismes';
/** Tableau qui mêle les deux. */
export const RULES_SOME_CARDS = 'Ces règles n’agissent que sur les cartes sans statut. Pour les autres, utilisez les automatismes.';
export const RULES_READ_ONLY = 'Vous pouvez lire les règles automatiques de ce tableau, pas les changer.';
export const RULES_NONE = 'Aucune règle automatique pour l’instant. Exemple : « Quand une carte arrive dans « Fait », alors la cocher « Terminé » ».';

/** Ce que fait et ne fait pas une règle : chaque phrase est vraie (essai de textes). */
export const RULES_HELP = [
  'Une règle agit toute seule quand vous faites un geste sur ce tableau : ranger une carte, en ajouter une, poser une étiquette ou cocher « Terminé ». Une règle d’échéance agit, elle, quand vous ouvrez l’application.',
  'Une règle peut ranger la carte, poser ou enlever une étiquette, la cocher « Terminé », ajouter un commentaire ou l’archiver. Elle ne change jamais l’échéance, le responsable ni le statut.',
  'Ce que fait une règle ne réveille pas une autre règle.',
  'Une règle d’échéance agit une seule fois par carte et par échéance : si l’échéance de la carte change, elle peut agir de nouveau. Elle ne touche jamais l’échéance elle-même.',
  'Une règle « dans N jours de travail ou moins » agit aussi après l’échéance, une seule fois, si elle existait déjà avant l’échéance : une règle créée ensuite n’agit pas sur les cartes déjà en retard.',
  'Rien ne tourne quand l’application est fermée, et rien ne part de cet ordinateur.',
  'Copier, coller, restaurer, trier, choisir plusieurs cartes à la fois, ou appuyer sur un bouton ne réveille aucune règle.',
] as const;
export const capHelp = (cap: number): string => `Au plus ${cap} actions de règles par heure et par projet.`;

export const PAUSE_ON = 'Mettre en pause les automatisations';
export const PAUSE_OFF = 'Reprendre les automatisations';
export const PAUSE_NOTE = 'En pause, aucune règle n’agit. C’est la même pause que dans la fenêtre « Automatisations » : elle arrête aussi les cartes qui se répètent. Les boutons restent utilisables.';
export const PAUSED_NOW = 'Les automatisations sont en pause : aucune règle n’agit.';
export const RESUMED_NOW = 'Les automatisations ont repris.';
export const PAUSE_FAILED = 'La pause n’a pas pu être changée.';

export const RULE_ADD = 'Ajouter une règle';
export const RULE_EDIT = 'Modifier';
export const RULE_DISABLE = 'Désactiver';
export const RULE_ENABLE = 'Activer';
export const RULE_SET_ASIDE = 'Mettre de côté';
export const RULE_RESTORE = 'Remettre en service';
export const RULE_STATE: Record<'active' | 'disabled' | 'fix' | 'aside' | 'idle', string> = { active: 'Active', disabled: 'Désactivée', fix: 'À corriger', aside: 'Mise de côté', idle: 'Sans effet ici' };
export const RULE_FIX_HELP = 'Cette règle cite une colonne ou une étiquette qui n’existe plus (ou elle est illisible) : elle n’agit pas. Modifiez-la pour la corriger.';
export const RULES_ASIDE_TITLE = 'Règles mises de côté';
export const RULE_UNNAMED = 'Règle sans nom';
export const RULE_SAVE_FAILED = 'La règle n’a pas pu être enregistrée.';

export const RUNS_TITLE = 'Dernières exécutions';
export const RUNS_NONE = 'Aucune règle n’a encore agi.';
const STATUS_TEXT: Record<RuleRunStatus, string> = { started: 'interrompue', done: 'a agi', partial: 'n’a agi qu’en partie', skipped: 'n’a pas pu agir' };
export function runLine(r: RuleRunRecord): string {
  const who = r.ruleName !== '' ? `« ${r.ruleName} »` : RULE_UNNAMED;
  const why = r.reason !== null ? ` : ${SKIP_TEXT[r.reason]}` : '';
  return `${who} ${STATUS_TEXT[r.status]}${why}`;
}

export const CAP_TITLE = 'Plafond par heure';
export const CAP_LABEL = 'Actions de règles par heure';
export const capHint = (): string => `De ${RULE_CAP_MIN} à ${RULE_CAP_MAX} (au départ ${RULE_CAP_DEFAULT}). Une heure glissante, pour ce projet.`;
export const CAP_SAVE = 'Régler le plafond';
export const CAP_SAVED = 'Le plafond est réglé.';
export const CAP_FAILED = 'Le plafond n’a pas pu être réglé.';
export const capInvalid = (): string => `Le plafond va de ${RULE_CAP_MIN} à ${RULE_CAP_MAX} actions par heure.`;
export const usedLine = (used: number, cap: number): string => `${used} sur ${cap} actions depuis une heure.`;
export const skippedLine = (n: number): string => (n === 0 ? 'Aucune règle sautée depuis une heure.' : n === 1 ? '1 règle sautée depuis une heure.' : `${n} règles sautées depuis une heure.`);
export const CAP_REACHED = 'Plafond atteint : les règles reprennent dans l’heure qui suit.';
export const SKIPPED_TITLE = 'Règles sautées';
export const SKIPPED_NONE = 'Aucune règle sautée récemment.';

/* Éditeur */
export const EDITOR_NEW = 'Nouvelle règle automatique';
export const EDITOR_EDIT = 'Modifier la règle automatique';
export const EDITOR_NAME = 'Nom (facultatif)';
export const EDITOR_WHEN = 'Quand…';
export const EDITOR_ONLY = 'Seulement si… (facultatif)';
export const EDITOR_THEN = 'Alors…';
export const EDITOR_COLUMN = 'Colonne';
export const EDITOR_LABEL = 'Étiquette';
export const EDITOR_COMMENT = 'Texte du commentaire';
export const EDITOR_ADD_ONLY = 'Ajouter une condition';
export const EDITOR_ADD_THEN = 'Ajouter une action';
export const EDITOR_REMOVE = 'Retirer';
export const EDITOR_SAVE = 'Enregistrer';
export const EDITOR_CANCEL = 'Annuler';
export const EDITOR_PICK = '— Choisir —';
export const EDITOR_DAYS = 'Nombre de jours';
export const DUE_EDITOR_NOTE = 'Cette règle agit quand vous ouvrez l’application, une fois par carte et par échéance. « Dans N jours » compte les jours de travail de la personne responsable de la carte, sinon ceux de l’équipe. Elle ne touche pas aux cartes sans échéance, ni à celles qui suivent des étapes.';
export const EDITOR_LIMITS = `Une règle pose ${RULE_CONDITIONS_MAX} conditions et fait ${RULE_ACTIONS_MAX} actions au plus.`;
export const EDITOR_NEEDS = 'Complétez la règle : chaque choix doit être renseigné.';
