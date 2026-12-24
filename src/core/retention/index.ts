/**
 * Règle de conservation des projets clôturés ou archivés (FDP-09, options A et B, D-469) — noyau pur : échéance, annonce, second
 * rappel, moment où un projet peut partir, phrases. Proposition suivie : `docs/exploitation/RGPD.md`. Valeurs : `rules.ts`.
 *
 * Garde-fou premier : **rien ne s'efface tant que la personne n'a pas choisi une durée puis activé l'effacement**. Sans règle, rien n'est
 * calculé ; en « annoncer seulement », les projets arrivés à échéance sont montrés et rien ne part seul.
 */
import { addDays, formatDateFr, isIsoDate } from '../domain/dates';
import { plural } from '../domain/text';
import { RETENTION_RULES } from './rules';

export { RETENTION_RULES } from './rules';

/** `announce` : montrer seulement ; `erase` : effacer à l'échéance, après annonce et second rappel. */
export type RetentionMode = 'announce' | 'erase';

/** Annonce d'un effacement, gardée par projet. Une date de clôture changée (projet rouvert puis reclôturé) la rend caduque. */
export interface RetentionNotice {
  closedOn: string;
  announcedOn: string;
  eraseOn: string;
  remindedOn: string | null;
}

export interface RetentionHold {
  reason: string;
  at: string;
  by: string;
}

/** Pourquoi un projet clôturé n'est pas compté : prêté ou rendu (il n'est pas à vous), gelé, partagé (il partirait chez tous),
 * plus ouvert à la personne (sa copie ne se change ni ne s'efface), clôture sans date connue. */
export type RetentionBlock = 'lent' | 'held' | 'shared' | 'no_access' | 'no_date' | null;

export interface RetentionCandidate {
  closedOn: string | null;
  lent: boolean;
  /** Partagé avec une équipe : l'effacer ici l'effacerait chez tous. Compté dès que le partage s'arrête. `no_access` : la personne n'y a plus accès. */
  shared?: 'shared' | 'no_access' | null;
  held: boolean;
}

/** Jour de l'échéance : la clôture plus la durée, en années de calendrier (29 février : 1er mars, jamais plus tôt). */
export function dueOn(closedOn: string, years: number): string {
  const year = String(Number(closedOn.slice(0, 4)) + years).padStart(4, '0');
  const sameDay = year + closedOn.slice(4);
  return isIsoDate(sameDay) ? sameDay : `${year}-03-01`;
}

export function blockOf(c: RetentionCandidate): RetentionBlock {
  return c.lent ? 'lent' : c.held ? 'held' : c.shared ? c.shared : c.closedOn === null ? 'no_date' : null;
}

/** Vrai si le projet a dépassé la durée et que rien ne le retient. */
export function isDue(c: RetentionCandidate, years: number, today: string): boolean {
  return blockOf(c) === null && today >= dueOn(c.closedOn!, years);
}

/**
 * L'annonce après un passage, le jour `today`. Un projet qui n'est plus concerné (rouvert, gelé, prêté, durée allongée) perd la sienne :
 * s'il le redevient, tout le délai recommence. Une annonce ou un rappel daté du futur (horloge avancée puis remise à l'heure) recommence. Le second rappel est noté quand
 * l'écran l'a **montré** (`withReminder`), jamais par le passage du jour : l'application restée fermée ou réduite n'efface rien.
 */
export function nextNotice(c: RetentionCandidate, years: number, notice: RetentionNotice | null, today: string): RetentionNotice | null {
  if (!isDue(c, years, today)) return null;
  if (notice === null || notice.closedOn !== c.closedOn || notice.announcedOn > today || (notice.remindedOn !== null && notice.remindedOn > today)) {
    return { closedOn: c.closedOn!, announcedOn: today, eraseOn: addDays(today, RETENTION_RULES.noticeDays), remindedOn: null };
  }
  return notice;
}

/** Rappel des derniers jours à montrer : il laisse **toujours** `reminderDays` jours, même vu après la date annoncée. */
export function reminderDue(notice: RetentionNotice | null, today: string): boolean {
  return notice !== null && notice.remindedOn === null && today >= addDays(notice.eraseOn, -RETENTION_RULES.reminderDays);
}

/** Jour réel de l'effacement : celui de l'annonce, ou `reminderDays` jours après aujourd'hui si le rappel n'a pas encore été montré. */
export function effectiveEraseOn(notice: RetentionNotice, today: string): string {
  const least = addDays(today, RETENTION_RULES.reminderDays);
  return reminderDue(notice, today) && notice.eraseOn < least ? least : notice.eraseOn;
}

export function withReminder(notice: RetentionNotice, today: string): RetentionNotice {
  return { ...notice, eraseOn: effectiveEraseOn(notice, today), remindedOn: today };
}

/** Vrai si l'effacement annoncé peut avoir lieu : délai écoulé, et second rappel fait depuis assez longtemps. */
export function mayErase(notice: RetentionNotice | null, today: string): boolean {
  return notice !== null && notice.remindedOn !== null && today >= notice.eraseOn && today >= addDays(notice.remindedOn, RETENTION_RULES.reminderDays);
}

/** Vrai si une copie gardée par la sauvegarde programmée peut vivre plus longtemps que la durée choisie. `keep` nul : tout est gardé. */
export function copiesOutliveRule(schedule: { keep: number | null; rhythm: 'daily' | 'weekly' }, years: number): boolean {
  return schedule.keep === null || schedule.keep * (schedule.rhythm === 'daily' ? 1 : 7) > years * 365;
}

/* ------------------------------------------------------------------ phrases */

export const years = (n: number): string => plural(n, 'an', 'ans');
export const ruleSentence = (n: number): string => `règle de conservation : projets clos, ${years(n)}`;

/** Bandeau et ligne de « Mon travail » : « 3 projets seront effacés à partir du 20/01/2027 ». */
export function announcedSentence(eraseDates: readonly string[]): string {
  const first = [...eraseDates].sort()[0]!;
  const same = eraseDates.every((d) => d === first);
  return `${plural(eraseDates.length, 'projet clos sera effacé', 'projets clos seront effacés')} ${same ? 'le' : 'à partir du'} ${formatDateFr(first)}`;
}
export const dueSentence = (n: number): string => `${plural(n, 'projet clos a dépassé', 'projets clos ont dépassé')} la durée de conservation choisie`;
