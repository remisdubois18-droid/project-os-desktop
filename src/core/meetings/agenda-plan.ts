/**
 * Ordre du jour chronométré (D-565) : durée prévue, intervenant et but de chaque point, et ce qu'il est devenu en séance.
 * Règles pures, partagées par la partie locale, l'écran, le compte rendu et le texte à envoyer.
 */
import { clockLabel, type AgendaOutcome, type AgendaPoint, type AgendaPurpose, type MeetingHours } from '../contracts/api/meetings';

export const AGENDA_PURPOSE_LABELS: Readonly<Record<AgendaPurpose, string>> = { inform: 'Informer', discuss: 'Discuter', decide: 'Décider' };
export const AGENDA_OUTCOME_LABELS: Readonly<Record<AgendaOutcome, string>> = { done: 'Traité', postponed: 'Reporté' };

type Planned = Pick<AgendaPoint, 'durationMin' | 'presenter' | 'purpose' | 'outcome'>;

/** « 45 min », « 1 h », « 1 h 30 ». */
export function minutesLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const rest = m % 60;
  return rest === 0 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${String(rest).padStart(2, '0')}`;
}

const toMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number): string => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Durée de la réunion d'après ses heures ; `null` : journée entière. */
export const meetingMinutes = (hours: Pick<MeetingHours, 'start' | 'end'> | null | undefined): number | null => (hours ? toMinutes(hours.end) - toMinutes(hours.start) : null);

export interface AgendaTotals {
  /** Somme des durées prévues. */
  planned: number;
  /** Points sans durée. */
  without: number;
  /** Durée de la réunion, si elle a des heures. */
  meeting: number | null;
  /** Minutes prévues au-delà de la réunion (0 : tout tient, ou réunion sans heures). */
  over: number;
}

export function agendaTotals(points: readonly Planned[], hours: Pick<MeetingHours, 'start' | 'end'> | null | undefined): AgendaTotals {
  const planned = points.reduce((n, p) => n + (p.durationMin ?? 0), 0);
  const meeting = meetingMinutes(hours);
  return { planned, without: points.filter((p) => !p.durationMin).length, meeting, over: meeting === null ? 0 : Math.max(0, planned - meeting) };
}

/**
 * Heure prévue de chaque point. Elle n'est donnée que tant que tous les points précédents ont une durée : au-delà, ce serait une
 * heure inventée (`null`).
 */
export function plannedStarts(points: readonly Planned[], hours: Pick<MeetingHours, 'start'> | null | undefined): (string | null)[] {
  let at: number | null = hours ? toMinutes(hours.start) : null;
  return points.map((p) => {
    const start = at;
    at = at === null || !p.durationMin ? null : at + p.durationMin;
    return start === null || start >= 24 * 60 ? null : toTime(start);
  });
}

/** « 15 min, Décider, Camille Martin » ; vide sans rien de prévu. */
export function agendaPlanWords(p: Planned): string {
  return [p.durationMin ? minutesLabel(p.durationMin) : null, p.purpose ? AGENDA_PURPOSE_LABELS[p.purpose] : null, p.presenter?.trim() || null].filter(Boolean).join(', ');
}

/** Ligne d'un point dans le compte rendu : sans durée, but, intervenant ni report, la ligne d'avant (titre seul). */
export function agendaMinutesLine(p: Planned & Pick<AgendaPoint, 'title'>, index: number): string {
  const words = agendaPlanWords(p);
  return `${index + 1}. ${p.title}${words ? ` (${words})` : ''}${p.outcome === 'postponed' ? ' — point reporté' : ''}`;
}

/** Temps d'un point en séance : restant (négatif : dépassé), et ce qu'il faut en montrer. */
export interface PointClock {
  /** Secondes restantes ; `null` : aucun temps prévu, l'horloge compte seulement. */
  remaining: number | null;
  /** `soon` : moins d'un cinquième du temps (une minute au moins) ; `over` : temps dépassé. */
  tone: 'none' | 'ok' | 'soon' | 'over';
}

export function pointClock(durationMin: number | null | undefined, elapsedSeconds: number): PointClock {
  if (!durationMin) return { remaining: null, tone: 'none' };
  const total = durationMin * 60;
  const remaining = total - Math.max(0, Math.floor(elapsedSeconds));
  if (remaining < 0) return { remaining, tone: 'over' };
  return { remaining, tone: remaining <= Math.max(60, total / 5) && remaining < total ? 'soon' : 'ok' };
}

/** Points à reprendre d'une réunion : reportés, puis non traités si la séance a coché au moins un point (sinon rien n'est su). */
export function unhandledPoints<T extends Pick<AgendaPoint, 'outcome'>>(points: readonly T[]): T[] {
  const marked = points.some((p) => p.outcome);
  return marked ? points.filter((p) => p.outcome !== 'done') : [];
}

export interface AgendaTextInput {
  title: string;
  /** Date et heures déjà en mots (« mardi 12 janvier 2027, de 10:00 à 11:00 »). */
  when: string | null;
  place: string | null;
  points: readonly AgendaPoint[];
  hours: Pick<MeetingHours, 'start' | 'end'> | null | undefined;
}

/** Ordre du jour en texte simple, à coller dans un message. Ni notes, ni lien privé : seulement ce qui est prévu. */
export function agendaText(input: AgendaTextInput): string {
  const starts = plannedStarts(input.points, input.hours);
  const totals = agendaTotals(input.points, input.hours);
  const head = [`Ordre du jour : ${input.title}`, input.when, input.place].filter(Boolean);
  const lines = input.points.map((p, i) => {
    const words = agendaPlanWords(p);
    return `${i + 1}. ${starts[i] ? `${clockLabel(starts[i]!)} ` : ''}${p.title}${words ? ` (${words})` : ''}`;
  });
  return [...head, '', ...(lines.length ? lines : ['Aucun point pour l’instant.']), ...(totals.planned ? ['', `Durée prévue : ${minutesLabel(totals.planned)}`] : [])].join('\n');
}
