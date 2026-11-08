/**
 * Phrases des cartes qui se répètent à l'ouverture (T11c). Mots simples : jamais « règle », « déclencheur », « événement », « script »,
 * « identifiant », « réplication », « quota ». Chaque promesse décrit ce que le code fait : une carte est créée **à l'ouverture du tableau**, sur ce
 * poste, jamais application fermée ; au rattrapage UNE seule carte est créée et les autres dates sont dites ; une répétition n'archive jamais ;
 * rien ne se crée sur un projet prêté sans confirmation, clos, archivé ou en pause.
 */
import { formatDateFr } from '../../../../core/domain/dates';
import type { RepeatUnit } from '../../../../core/domain/automation-dates';
import { MISSED_MAX, OPEN_MAX_CARDS_CREATED } from '../../../../core/domain/automation-limits';
import { plural } from '../../../components/text';

export const REPEATS_TITLE = 'Cartes qui se répètent';
export const REPEATS_HELP = 'Une carte faite d’un modèle de carte est créée à l’ouverture du tableau quand sa date est venue, sur ce poste, application ouverte. Rien ne se crée tant que l’application est fermée. Une répétition n’archive jamais rien. Si plusieurs dates ont été manquées, une seule carte est créée et les autres dates sont dites. Les dates des répétitions restent comptées en jours du calendrier ; l’échéance « N jours après » compte les jours de travail.';
export const REPEATS_NONE = 'Aucune carte ne se répète pour l’instant.';
export const REPEAT_NEW = 'Nouvelle carte qui se répète';
export const REPEAT_EDIT = 'Modifier';
export const REPEAT_ASIDE = 'Mettre de côté';
export const REPEAT_RESTORE = 'Remettre en service';
export const REPEAT_PAUSE = 'Mettre en pause';
export const REPEAT_RESUME = 'Reprendre la répétition';
export const REPEATS_ASIDE = 'Répétitions mises de côté';
export const REPEAT_EDITOR_NEW = 'Nouvelle carte qui se répète';
export const REPEAT_EDITOR_EDIT = 'Modifier la répétition';
export const REPEAT_MODEL = 'Modèle de carte';
export const REPEAT_MODEL_NONE = 'Aucun modèle de carte utilisable : enregistrez d’abord un modèle (menu du tableau, Modèles de carte…).';
export const REPEAT_COLUMN = 'Colonne';
export const REPEAT_COLUMN_INTAKE = 'La colonne des cartes nouvelles';
export const REPEAT_EVERY = 'Tous les';
export const REPEAT_FIRST = 'À partir du';
export const REPEAT_DUE = 'Échéance de la carte créée';
export const REPEAT_DUE_NONE = 'Aucune échéance';
export const REPEAT_DUE_SAME = 'Le jour même';
export const REPEAT_DUE_AFTER = 'jours de travail après';
export const REPEAT_SAVE = 'Enregistrer';
export const REPEAT_CANCEL = 'Annuler';
export const REPEAT_ILLEGIBLE = 'Illisible';
export const REPEAT_ILLEGIBLE_HELP = 'Cette répétition est illisible : mettez-la de côté et recréez-la.';
export const REPEAT_NA_MODEL = 'Pas applicable : le modèle de carte n’existe plus ou est mis de côté';
export const REPEAT_NA_COLUMN = 'Pas applicable : la colonne n’existe plus';
export const BANNER_CLOSE = 'Fermer le message';
export const BANNER_UNDO = 'Annuler';
export const BANNER_MISSED_BUTTON = 'Créer aussi les cartes manquées';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const day = (iso: string): string => String(Number(iso.slice(8, 10)));
const month = (iso: string): string => MONTHS[Number(iso.slice(5, 7)) - 1] ?? '';

/**
 * Dates écrites en toutes lettres : « 2, 9 et 16 novembre » (même mois), « 28 septembre, 2 et 9 novembre » (mois différents), l'année seulement
 * quand les dates ne sont pas toutes de la même année (« 28 décembre 2025 et 4 janvier 2026 »). Le mois (et l'année) n'est dit qu'à la dernière date de son groupe.
 */
export function frDates(dates: readonly string[]): string {
  const sameYear = dates.every((d) => d.slice(0, 4) === dates[0]!.slice(0, 4));
  const parts = dates.map((d, i) => {
    const next = dates[i + 1];
    const showMonth = next === undefined || next.slice(0, 7) !== d.slice(0, 7);
    const showYear = !sameYear && (next === undefined || next.slice(0, 4) !== d.slice(0, 4));
    return `${day(d)}${showMonth ? ` ${month(d)}` : ''}${showYear ? ` ${d.slice(0, 4)}` : ''}`;
  });
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

export const everyText = (unit: RepeatUnit, every: number): string =>
  unit === 'day' ? (every === 1 ? 'Chaque jour' : `Tous les ${every} jours`) : unit === 'week' ? (every === 1 ? 'Chaque semaine' : `Toutes les ${every} semaines`) : every === 1 ? 'Chaque mois' : `Tous les ${every} mois`;
export const dueText = (offset: number | null): string => (offset === null ? REPEAT_DUE_NONE : offset === 0 ? `${REPEAT_DUE} : ${REPEAT_DUE_SAME.toLowerCase()}` : `${REPEAT_DUE} : ${plural(offset, 'jour de travail après', 'jours de travail après')}`);
export const repeatLine = (unit: RepeatUnit, every: number, firstOn: string, offset: number | null): string => `${everyText(unit, every)}, à partir du ${formatDateFr(firstOn)} — ${dueText(offset).toLowerCase()}`;

/** Bandeau d'ouverture. */
export const createdAtOpening = (titles: readonly string[]): string =>
  `${plural(titles.length, 'carte a été créée', 'cartes ont été créées')} à l’ouverture : ${titles.join(', ')}.`;
export const missedDates = (dates: readonly string[], older: number): string => {
  const n = dates.length + older;
  return `${plural(n, 'date passée n’a pas donné de carte', 'dates passées n’ont pas donné de carte')} : ${frDates(dates)}${older > 0 ? ` et ${plural(older, 'autre plus ancienne', 'autres plus anciennes')}` : ''}.`;
};
export const missedButtonNote = (n: number): string => `${plural(Math.min(n, MISSED_MAX), 'carte sera créée', 'cartes seront créées')} (${MISSED_MAX} au plus).`;
export const blockedAtOpening = (n: number, why: string): string => `${why} : ${plural(n, 'carte devait être créée, elle ne l’a pas été', 'cartes devaient être créées, elles ne l’ont pas été')}.`;
export const BLOCK_LENT = 'Projet prêté';
export const BLOCK_PAUSED = 'Les automatisations du projet sont en pause';
export const BLOCK_READ_ONLY = 'Ce projet ne se modifie pas';
export const BLOCK_RIGHT = 'Votre compte ne peut pas créer de carte ici';
export const overCap = (n: number): string => `${plural(n, 'répétition attend', 'répétitions attendent')} la prochaine ouverture (${OPEN_MAX_CARDS_CREATED} cartes au plus sont créées à une ouverture).`;
export const notApplicable = (title: string, why: string): string => `${why} (${title}).`;
export const incomplete = (title: string, why: string): string => `La carte « ${title} » a été créée mais incomplète : ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
export const undoneOpening = (n: number): string => `Création annulée : ${plural(n, 'carte est rangée', 'cartes sont rangées')} (archivée${n > 1 ? 's' : ''}, jamais supprimée${n > 1 ? 's' : ''}).`;
export const undoKept = (n: number, why: string): string => `${plural(n, 'carte n’a pas pu être rangée', 'cartes n’ont pas pu être rangées')} : ${why}`;
/** Échéance posée à une carte créée : d'où viennent les jours comptés et, le cas échéant, « tombe un jour non travaillé » (CAL-f, Q4 (a)). */
export const dueSaid = (title: string, due: string, origin: string, nonWorkday: boolean): string => `L’échéance de « ${title} » est le ${formatDateFr(due)} (${origin})${nonWorkday ? ' : elle tombe un jour non travaillé' : ''}.`;
export const missedCreated = (titles: readonly string[]): string => `${plural(titles.length, 'carte manquée a été créée', 'cartes manquées ont été créées')} : ${titles.join(', ')}.`;
