/**
 * Phrases de l'échéance qui se répète (T11b). Mots simples : jamais « règle », « déclencheur », « événement », « script », « identifiant »,
 * « réplication », « quota ». Chaque promesse décrit ce que le code fait : l'occurrence terminée est rangée telle quelle (archive, restaurable,
 * jamais supprimée), une seule carte propre la remplace ; rien ne se fait application fermée ; l'avance se fait quand on coche « Terminé »
 * depuis le tableau, sur ce poste.
 */
import type { Item } from '../../../../core/contracts/entities';
import { formatDateFr } from '../../../../core/domain/dates';
import { nthOf, weekdaysOf, type RepeatUnit } from '../../../../core/domain/automation-dates';
import { NON_WORKDAY_PHRASE } from '../../../../core/domain/automation-steps';
import { isWorkday } from '../../../../core/domain/workdays';
import { plural } from '../../../components/text';
import { assigneeOf, type ButtonContext } from './automation-run';

export const DUE_SECTION = 'Échéance qui se répète';
export const DUE_REPEAT_LABEL = 'Répéter l’échéance';
export const DUE_HELP = 'Quand vous cochez « Terminé » depuis le tableau, cette occurrence est rangée telle quelle (commentaires, cases, informations : vous pouvez la consulter ou la restaurer) et une carte propre la remplace, avec l’échéance suivante. Rien n’est supprimé, et rien ne se fait application fermée. Une échéance « tous les N jours de travail » compte les jours de travail de la personne responsable de la carte suivante (sinon ceux de l’équipe), N jours de travail après l’échéance précédente ; « tous les N jours, semaines ou mois » reste en jours du calendrier. « Changer la façon de compter » fait compter la prochaine échéance autrement, à partir de celle de la carte, qui ne bouge pas.';
export const DUE_EVERY = 'Tous les';
export const DUE_UNIT_DAY = 'jours';
export const DUE_UNIT_WORKDAY = 'jours de travail';
export const DUE_UNIT_WEEK = 'semaines';
export const DUE_UNIT_MONTH = 'mois';
export const DUE_UNIT_LABEL: Record<RepeatUnit, string> = {
  day: DUE_UNIT_DAY, workday: DUE_UNIT_WORKDAY, week: DUE_UNIT_WEEK, weekdays: 'semaines, jours choisis', month: DUE_UNIT_MONTH, monthday: 'mois, un jour de la semaine', year: 'ans',
};
/** Jours de la semaine, le lundi d'abord, et rangs dans le mois (D-564). */
export const WEEKDAY_WORDS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;
export const NTH_WORDS = ['1er', '2e', '3e', '4e', 'dernier'] as const;
export const DUE_SAVE = 'Enregistrer';
export const DUE_STOP = 'Ne plus répéter';
export const DUE_PAUSE = 'Mettre cette répétition en pause';
export const DUE_RESUME = 'Reprendre cette répétition';
export const DUE_PAUSED_NOTE = 'Cette répétition est en pause : cocher « Terminé » n’avance rien.';
export const DUE_PROJECT_PAUSED_NOTE = 'Les automatisations du projet sont en pause : cocher « Terminé » n’avance rien.';
export const DUE_NEEDS_DATE = 'Donnez d’abord une échéance à la carte : la répétition part de cette date.';
export const DUE_NO_DATE = 'L’échéance de la carte est vide ou invalide : l’échéance n’avance pas.';
export const DUE_NOT_ON_BOARD = 'Cette carte n’a pas d’échéance qui se répète sur le tableau.';
export const DUE_ONLY_BOARD = 'L’échéance avance quand vous cochez « Terminé » depuis le tableau, sur ce poste.';
export const DUE_UNDO = 'Annuler';
export const DUE_CLOSE = 'Fermer le message';
export const DUE_PREVIOUS_TITLE = 'Occurrences précédentes';
export const DUE_PREVIOUS_NONE = 'Aucune occurrence rangée pour l’instant.';
export const DUE_PREVIOUS_READ_ONLY = 'Ces occurrences se lisent seulement. Pour en reprendre une, restaurez-la depuis les cartes archivées du tableau.';
export const DUE_PREVIOUS_CLOSE = 'Fermer';
export const DUE_PREVIOUS_OPEN = 'Lire';
export const DUE_PREVIOUS_RESTORED = 'revenue sur le tableau';
export const DUE_PREVIOUS_ARCHIVED = 'rangée';

/** Libellé du lien selon la période : « Mois précédents » pour une répétition mensuelle, « Occurrences précédentes » sinon. */
export const previousLink = (unit: RepeatUnit): string => (unit === 'month' ? 'Mois précédents' : DUE_PREVIOUS_TITLE);
export const previousLinkCount = (unit: RepeatUnit, n: number): string => `${previousLink(unit)} (${n})`;

/** « le lundi et le jeudi », « le 2e mardi » ; '' : la cadence n'a pas de jours à elle. */
const anchorText = (unit: RepeatUnit, anchorDay: number): string => {
  if (unit === 'weekdays') {
    const days = weekdaysOf(anchorDay).map((d) => `le ${WEEKDAY_WORDS[d]}`);
    return days.length <= 1 ? (days[0] ?? '') : `${days.slice(0, -1).join(', ')} et ${days[days.length - 1]}`;
  }
  const nth = unit === 'monthday' ? nthOf(anchorDay) : null;
  return nth ? `le ${NTH_WORDS[nth.nth - 1]} ${WEEKDAY_WORDS[nth.weekday]}` : unit === 'month' ? `le ${anchorDay}` : '';
};
/** La cadence en entier : « Toutes les 2 semaines, le lundi et le jeudi ». */
export const cadenceText = (r: { unit: RepeatUnit; every: number; anchorDay: number }): string => {
  const days = anchorText(r.unit, r.anchorDay);
  return `${dueEveryText(r.unit, r.every)}${days === '' ? '' : r.unit === 'month' ? ` (${days})` : `, ${days}`}`;
};

export const dueEveryText = (unit: RepeatUnit, every: number): string => {
  switch (unit) {
    case 'day':
      return `Tous les ${plural(every, 'jour', 'jours')}`.replace('Tous les 1 jour', 'Chaque jour');
    case 'workday':
      return every === 1 ? 'Chaque jour de travail' : `Tous les ${every} jours de travail`;
    case 'week':
    case 'weekdays':
      return every === 1 ? 'Chaque semaine' : `Toutes les ${every} semaines`;
    case 'month':
    case 'monthday':
      return every === 1 ? 'Chaque mois' : `Tous les ${every} mois`;
    case 'year':
      return every === 1 ? 'Chaque année' : `Tous les ${every} ans`;
  }
};

export const dueSkipped = (n: number): string => (n <= 0 ? '' : ` ${plural(n, 'période passée a été sautée', 'périodes passées ont été sautées')} (la carte était en retard).`);

/** Phrase ajoutée quand la date suivante tombe un jour non travaillé (CAL-h, F3 de CAL-f, D-136 Q4 (a)) : la date n'est jamais déplacée. `origin` : « jours de Claire », « jours de l'équipe »… */
export const dueOffDays = (origin: string): string => `Cette date ${NON_WORKDAY_PHRASE} (${origin}) : elle n’est pas déplacée.`;

/**
 * La phrase « tombe un jour non travaillé » pour la carte suivante, ou `''` (CAL-h, F3, D-164 : l'écran ne devine jamais). Les jours sont ceux de la personne responsable de la carte
 * **créée** (`out.next`, valeur par défaut du champ comprise), sinon de l'équipe. Rien quand la date tombe un jour travaillé, quand les jours ne se lisent pas, hors de 2000 à
 * 2999, sans carte suivante ou sans date : ne lève jamais.
 */
export function dueOffNote(ctx: Pick<ButtonContext, 'def' | 'dueDays'>, next: Item | null, nextDue: string | null): string {
  if (!next || !nextDue || !ctx.dueDays) return '';
  try {
    const found = ctx.dueDays(assigneeOf(ctx as ButtonContext, next));
    if (!found.ok) return '';
    return isWorkday(found.calendar, nextDue) ? '' : dueOffDays(found.origin);
  } catch {
    return '';
  }
}

/** Message après l'avance : où est passée l'occurrence, quelle est la date suivante, « Annuler » reste affiché à côté. */
export const dueAdvanced = (due: string, skipped: number, archived: boolean, offNote = '', counted?: { every: number; origin: string }): string =>
  `${archived ? 'Occurrence rangée telle quelle. ' : ''}Échéance avancée au ${formatDateFr(due)}${counted ? ` (${plural(counted.every, 'jour', 'jours')} de travail après la précédente, ${counted.origin})` : ''}.${dueSkipped(skipped)}${offNote ? ` ${offNote}` : ''}`;
/** La carte propre d'une avance annulée était revenue sur le tableau : aucune autre n'est créée (D-564). */
export const dueReused = (ref: string, archived: boolean): string => `${archived ? 'Occurrence rangée telle quelle. ' : ''}La carte ${ref}, revenue sur le tableau, prend la suite.`;
/** Phrases du geste « Changer la façon de compter… » d'une échéance qui se répète (CAL-l, D-184 QL-3). */
export const dueModeNext = (target: 'workday' | 'calendar', origin: string | null, dueOn: string): string =>
  `La prochaine échéance comptera en ${target === 'workday' ? `jours de travail${origin ? ` (${origin})` : ''}` : 'jours du calendrier'}, à partir de l’échéance de cette carte, le ${formatDateFr(dueOn)}, qui ne bouge pas.`;
export const DUE_MODE_UNREAD_DAYS = 'Les jours de travail n’ont pas pu être lus : l’échéance n’avancera pas tant qu’ils ne se lisent pas.';

export const dueRefused = (why: string): string => `L’échéance n’a pas avancé : ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
export const duePartial = (due: string | null, why: string, archived: boolean, offNote = ''): string =>
  `${due ? `La carte suivante est prête pour le ${formatDateFr(due)}, mais ` : 'L’échéance n’a pas avancé : '}${why.charAt(0).toLowerCase()}${why.slice(1)}${archived ? '' : ' L’occurrence terminée reste sur le tableau : rangez-la à la main.'}${due && offNote ? ` ${offNote}` : ''}`;
export const dueUndone = (restored: number): string => `Avance annulée : ${plural(restored, 'carte est revenue', 'cartes sont revenues')} en arrière.`;
export const dueUndoPartial = (restored: number, kept: string): string => `${dueUndone(restored)} ${kept}`;
export const DUE_UNDO_NEWER = 'Une occurrence plus récente existe : annulez-la d’abord.';
export const dueLentRefused = 'Le projet est prêté et n’a pas été confirmé : l’échéance n’a pas avancé, la carte reste cochée « Terminé ».';
export const DUE_STATUS_INTERRUPTED = 'Échéance interrompue';
export const DUE_RUN_LABEL = 'Échéance qui se répète';
