/**
 * Annonce avant l'effacement automatique d'un son ou d'une transcription (D-1441) : rien ne part à la seule date de l'ordinateur. Ce qui va
 * partir est d'abord **montré** à l'écran, puis gardé au moins `RECORDING_NOTICE_DAYS` jours de plus. Une date avancée par erreur se voit donc
 * avant d'effacer, et une annonce datée du futur (date corrigée depuis) ne compte pas. Fonctions pures, jours « AAAA-MM-JJ » du poste.
 */
import type { RetentionNoticeToShow } from '../contracts/api/recordings';
import { addDays, formatDateFr, toIsoDate } from '../domain/dates';
import { plural } from '../domain/text';

/** Délai entre l'annonce montrée et l'effacement. */
export const RECORDING_NOTICE_DAYS = 7;
/** Une annonce réunit ce qui part dans les 30 jours : un bandeau de temps en temps, pas un par réunion. */
const AHEAD_DAYS = 30;

/** Jour où chaque élément a été annoncé à l'écran, par identifiant. */
export type ShownNotices = Readonly<Record<string, string>>;

export interface NoticeItem {
  id: string;
  /** Instant où la durée est atteinte. */
  dueAt: string;
}

const dayOf = (iso: string): string => toIsoDate(new Date(iso));
const later = (a: string, b: string): string => (a > b ? a : b);
/**
 * Jour de l'annonce, si elle compte encore. L'échéance a reculé plus loin que ce qu'une annonce réunit (durée allongée, compte rendu publié
 * depuis) : ce n'est plus cet effacement-là qui a été annoncé, il le sera de nouveau.
 */
const shownOn = (item: NoticeItem, shown: ShownNotices, today: string): string | null => {
  const day = Object.hasOwn(shown, item.id) ? shown[item.id]! : null;
  return day !== null && day <= today && dayOf(item.dueAt) <= addDays(day, AHEAD_DAYS) ? day : null;
};

/** Premier jour où l'élément peut partir, annoncé ce jour-là s'il ne l'est pas encore. */
export const eraseDay = (item: NoticeItem, shown: ShownNotices, today: string): string => later(dayOf(item.dueAt), addDays(shownOn(item, shown, today) ?? today, RECORDING_NOTICE_DAYS));

/**
 * Annoncé depuis assez longtemps pour partir à cette ouverture (sa durée est jugée à part). `before` : jour de l'ouverture précédente, un autre
 * jour. Le délai doit déjà être presque passé ce jour-là : une date en retard, corrigée entre deux ouvertures, ne le fait pas disparaître.
 */
export const noticeServed = (item: NoticeItem, shown: ShownNotices, today: string, before: string | null): boolean => {
  const day = shownOn(item, shown, today);
  return day !== null && before !== null && before < today && addDays(day, RECORDING_NOTICE_DAYS - 1) <= before;
};

/** Ce que l'annonce du jour réunit : rien tant qu'aucun élément nouveau ne part dans la semaine. */
export function toAnnounce<T extends NoticeItem>(items: readonly T[], shown: ShownNotices, today: string): T[] {
  const fresh = items.filter((i) => shownOn(i, shown, today) === null);
  const soon = addDays(today, RECORDING_NOTICE_DAYS);
  return fresh.some((i) => dayOf(i.dueAt) <= soon) ? fresh.filter((i) => dayOf(i.dueAt) <= addDays(today, AHEAD_DAYS)) : [];
}

/** Ce qui part : « 2 sons et 1 transcription ». */
export const noticeCount = (n: Pick<RetentionNoticeToShow, 'sounds' | 'transcripts'>): string =>
  [...(n.sounds > 0 ? [plural(n.sounds, 'son', 'sons')] : []), ...(n.transcripts > 0 ? [plural(n.transcripts, 'transcription', 'transcriptions')] : [])].join(' et ');

/** Quand : une date, ou la première et la dernière. */
export const noticeDates = (n: Pick<RetentionNoticeToShow, 'eraseOn' | 'lastOn'>): string =>
  n.lastOn === n.eraseOn ? `à partir du ${formatDateFr(n.eraseOn)}` : `le premier à partir du ${formatDateFr(n.eraseOn)}, le dernier à partir du ${formatDateFr(n.lastOn)}`;

/** Phrase du bandeau. La date de l'ordinateur est nommée : c'est elle qui peut être fausse. */
export const recordingNoticeSentence = (n: RetentionNoticeToShow): string =>
  `Project OS effacera ${noticeCount(n)} (${plural(n.meetings, 'réunion', 'réunions')}), ${noticeDates(n)}, selon la durée de conservation que vous avez choisie. Pour les garder, changez cette durée ou gelez le projet. Si cette date vous étonne, vérifiez celle de cet ordinateur.`;

/** Annonces encore utiles : élément toujours là, date qui n'est pas dans le futur, échéance qui n'a pas reculé. */
export function keptNotices(items: readonly NoticeItem[], shown: ShownNotices, today: string): ShownNotices {
  return Object.fromEntries(
    items.flatMap((i) => {
      const day = shownOn(i, shown, today);
      return day === null ? [] : [[i.id, day]];
    }),
  );
}

/**
 * Port du module `recordings` pour le gel d'un projet (D-1440) : dégelé, tout ce qui dépasse sa durée est annoncé de nouveau, avec un délai
 * entier. Service interne de la session, hors de l'API ; à appeler dans la transaction du dégel.
 */
export const RECORDING_NOTICES_PORT = 'recordings.notices';

export interface RecordingNotices {
  restart(): void;
}
