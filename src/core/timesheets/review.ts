/**
 * Visa des temps, au choix par projet (BAO-4, relance D-264 étape R-c ; D-264 question 3 : « laisser le choix et avoir les deux
 * possibilité : Pas de validation et visa (laisser le chef de projet paramétré le temps du visa , hebdo, semestriel ...) » ; D-265
 * question 19 : « Oui, refus avec motif » ; question 20 : « Compté tout de suite (Recommandé) ») — règles pures, sans base ni horloge.
 *
 * - **Périodes** : semaine du lundi au dimanche (la semaine de la grille), mois, trimestre et semestre civils.
 * - **États** d'une (personne, période) : ouverte (en cours ou à venir), à viser (finie, au moins un temps), visée, refusée ; une
 *   période finie sans aucun temps n'a rien à viser (`empty`, proposition appliquée en attendant).
 * - **Verrou** : un jour est verrouillé par un visa **posé** qui le couvre, selon les bornes de ce visa, quel que soit le réglage de
 *   période courant (m13) ; un refus ne verrouille pas.
 * - Un temps non visé est **compté tout de suite** partout : rien ici ne filtre un calcul ; seul « dont N non visés » le dit.
 */
import { weekOf } from '../domain/calendar-weeks';
import { formatDateFr, toIsoDate } from '../domain/dates';
import { cleanNote } from './note';

export const REVIEW_MODES = ['none', 'visa'] as const;
export type ReviewMode = (typeof REVIEW_MODES)[number];
export const REVIEW_PERIODS = ['week', 'month', 'quarter', 'semester'] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];
/** État d'une (personne, période) rendu au viseur. */
export type ReviewState = 'open' | 'to_review' | 'approved' | 'refused';

/** Réglage par défaut d'un projet sans réglage : aucun projet existant ne change. */
export const DEFAULT_REVIEW = { mode: 'none' as ReviewMode, period: 'week' as ReviewPeriod };

/** Adjectif de la période, dit à l'écran et au Journal. */
export const REVIEW_PERIOD_LABELS: Record<ReviewPeriod, string> = { week: 'hebdomadaire', month: 'mensuelle', quarter: 'trimestrielle', semester: 'semestrielle' };

/** Le réglage en une phrase : « Pas de validation », « Visa du chef de projet, période mensuelle ». */
export function reviewSettingText(mode: ReviewMode, period: ReviewPeriod): string {
  return mode === 'none' ? 'Pas de validation' : `Visa du chef de projet, période ${REVIEW_PERIOD_LABELS[period]}`;
}

export interface PeriodRange {
  start: string;
  end: string;
}

const pad = (n: number): string => String(n).padStart(2, '0');
const lastDay = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Bornes (incluses) de la période du réglage qui contient `day` (AAAA-MM-JJ). */
export function periodBounds(period: ReviewPeriod, day: string): PeriodRange {
  if (period === 'week') {
    const days = weekOf(day).days;
    return { start: days[0]!, end: days[6]! };
  }
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const span = period === 'month' ? 1 : period === 'quarter' ? 3 : 6;
  const first = Math.floor((m - 1) / span) * span + 1;
  const last = first + span - 1;
  return { start: `${y}-${pad(first)}-01`, end: `${y}-${pad(last)}-${pad(lastDay(y, last))}` };
}

/** Deux périodes se chevauchent-elles (bornes incluses) ? */
export function overlaps(a: PeriodRange, b: PeriodRange): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** Un visa posé (ou un refus) d'une personne sur une période. */
export interface VisaLine extends PeriodRange {
  state: 'approved' | 'refused';
  /** Des temps de la période ont changé sans que l'auteur du visa le sache (D-539) : il ne vaut plus, jusqu'à ce qu'il soit posé de nouveau. */
  changed?: boolean;
}

/**
 * État d'une (personne, période) au jour `today` : l'état posé l'emporte (visée, refusée) ; sinon ouverte tant que la période n'est pas
 * finie (fin à aujourd'hui ou après) ; finie, à viser avec au moins un temps, `empty` sans aucun temps.
 */
export function reviewState(p: PeriodRange, today: string, entries: number, visa: (Partial<PeriodRange> & Pick<VisaLine, 'state'>) | null): ReviewState | 'empty' {
  if (visa) return visa.state;
  if (p.end >= today) return 'open';
  return entries > 0 ? 'to_review' : 'empty';
}

/** Le visa posé qui verrouille `day`, s'il y en a un (selon ses bornes, quel que soit le réglage courant : m13). Ni un refus, ni un visa dont les temps ont changé depuis ne verrouille. */
export function lockingVisa<V extends VisaLine>(day: string, visas: readonly V[]): V | null {
  return visas.find((v) => v.state === 'approved' && v.changed !== true && v.start <= day && day <= v.end) ?? null;
}

/** Motif d'un refus rogné ; vide après rognage : `null` (refusé : le motif est obligatoire). Mêmes bornes que la note : une ligne, 500 caractères. */
export function cleanReason(reason: string): string | null {
  return cleanNote(reason);
}

const day = (at: string): string => formatDateFr(toIsoDate(new Date(at)));

/** Phrase du verrou, dite par le refus d'une saisie et à l'écran. */
export function lockMessage(approvedAt: string, approvedBy: string): string {
  return `Période visée le ${day(approvedAt)} par ${approvedBy} : demandez le retrait du visa.`;
}

/** Équipe : des temps saisis sur un autre ordinateur sont arrivés après la décision. */
export const changedSinceText = (state: 'approved' | 'refused'): string => `des temps ont changé depuis ce ${state === 'approved' ? 'visa : à viser de nouveau' : 'refus'}`;

/** Trace d'une décision dite au viseur : « visée le 02/12/2026 par Paul », « refusée le … par … ». */
export function decisionText(state: 'approved' | 'refused', at: string, by: string): string {
  return `${state === 'approved' ? 'visée' : 'refusée'} le ${day(at)} par ${by}`;
}

/**
 * « dont N non visés », dans l'unité de la méthode : heures au féminin (« dont 3 h non visées »), toute autre unité au masculin
 * (« dont 1,5 j non visé ») ; pluriel à partir de 2, comme le reste de l'onglet.
 */
export function notReviewedText(n: number, unit: string, format: (n: number) => string): string {
  const feminine = unit.trim().toLowerCase() === 'h';
  return `dont ${format(n)} ${unit} non visé${feminine ? 'e' : ''}${n >= 2 ? 's' : ''}`;
}

/** Journal : la seule ligne de la validation des temps — le changement de réglage, que tout lecteur du projet voit (B2). */
export function reviewEventSummary(mode: ReviewMode, period: ReviewPeriod): string {
  return `Validation des temps : réglage changé (${mode === 'none' ? 'pas de validation' : `visa du chef de projet, période ${REVIEW_PERIOD_LABELS[period]}`})`;
}
