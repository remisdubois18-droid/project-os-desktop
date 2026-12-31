/**
 * Dates à l'écran (ERG-21, charte `docs/ergonomie/CHARTE.md` §7) : une seule écriture, « 22/12/2026 », et « 22/12/2026 14:05 »
 * pour un moment. Seul fichier de l'interface qui met une date en forme avec le navigateur (contrôle :
 * `tests/unit-web/charte-apparence.test.ts`). La forme longue sert au titre d'un jour et à ce qu'un lecteur d'écran prononce.
 */
import { formatDateFr, toIsoDate } from '../../core/domain/dates';

/** « 22/12/2026 » d'une date civile (AAAA-MM-JJ) ; vide si elle est absente ou illisible. */
export const formatDate = formatDateFr;

const instant = (iso: string): Date | null => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** « 22/12/2026 » d'un moment enregistré, au jour de ce poste. */
export function formatDayOf(iso: string): string {
  const d = instant(iso);
  return d ? formatDateFr(toIsoDate(d)) : '';
}

/** « 22/12/2026 14:05 » d'un moment enregistré, à l'heure de ce poste. */
export { formatDateTime } from '../../core/domain/dates';

/** « mercredi 28 octobre 2026 » : titre d'un jour (date civile, sans fuseau). */
export function dayInWords(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** « octobre 2026 » : un mois (AAAA-MM). */
export function monthInWords(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** « jeudi » : nom du jour (date civile). */
export function weekdayOf(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
}

/** « 7 déc. » : repère d'une semaine en tête d'une frise (date civile) ; l'échéance de chaque ligne reste écrite en entier. */
/** « 28 déc. » cette année, « 2 janv. 2027 » une autre année : sans elle, une échéance de janvier tromperait en décembre. */
export const nearDay = (iso: string, today = toIsoDate(new Date())): string => (iso.slice(0, 4) === today.slice(0, 4) ? shortDay(iso) : `${shortDay(iso)} ${iso.slice(0, 4)}`);

export function shortDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** « 5 février », sans année. */
export const dayAndMonth = (month: number, day: number): string =>
  new Date(Date.UTC(2028, month - 1, day)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Au-delà, une date saisie est sans doute une année mal tapée (« 2227 » pour « 2027 »). */
const FAR_YEARS = 20;
/** Années d'ici là quand la date est très lointaine, sinon 0 (D-1321). */
export function farYears(value: unknown, now = new Date()): number {
  const years = typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) ? Number(value.slice(0, 4)) - now.getFullYear() : 0;
  return years > FAR_YEARS ? years : 0;
}
