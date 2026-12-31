/**
 * Données personnelles d'un projet qui dure (D-1431) : quatre familles, une durée au choix pour chacune, aucune au départ. Une durée choisie
 * montre ce qui la dépasse ; rien ne s'efface sans une personne qui coche. Noyau pur.
 */
import { isIsoDate } from '../domain/dates';
import { plural } from '../domain/text';

export const OLD_DATA_KINDS = ['guests', 'answers', 'sends', 'assistant'] as const;
export type OldDataKind = (typeof OLD_DATA_KINDS)[number];

/** Durées proposées, en mois. */
export const OLD_DATA_MONTHS = [1, 3, 6, 12, 24, 36] as const;
export type OldDataMonths = (typeof OLD_DATA_MONTHS)[number];

export interface OldDataWords {
  label: string;
  /** Départ de la durée. */
  since: string;
  one: string;
  many: string;
  /** Ce que l'effacement retire, et ce qui reste. */
  gone: string;
}

export const OLD_DATA_WORDS: Readonly<Record<OldDataKind, OldDataWords>> = {
  guests: {
    label: 'Invités d’un événement',
    since: 'après le dernier jour du programme, ou après l’ajout de l’invité s’il est plus tardif',
    one: 'invité',
    many: 'invités',
    gone: 'La fiche de l’invité part, avec ses commentaires, ses pièces et ce que le Journal en disait. Pensez à garder d’abord le nombre de présents.',
  },
  answers: {
    label: 'Réponses aux sondages et aux formulaires',
    since: 'après la clôture du sondage, ou après la réponse si la fiche créée est terminée',
    one: 'réponse',
    many: 'réponses',
    gone: 'Une réponse effacée ne compte plus dans les résultats de son sondage. La fiche créée par un formulaire part en entier.',
  },
  sends: {
    label: 'Courriels et invitations envoyés',
    since: 'après l’envoi',
    one: 'envoi',
    many: 'envois',
    gone: 'Les destinataires et l’objet partent, ici et au Journal. Le message reste dans votre messagerie.',
  },
  assistant: {
    label: 'Questions à l’assistant et ses réponses',
    since: 'après la question',
    one: 'réponse',
    many: 'réponses',
    gone: 'La question et la réponse partent. Restent la date et le service utilisé.',
  },
};

/** Le même jour, `months` mois plus tôt ; dernier jour du mois quand ce jour n'y existe pas. Ce qui date de ce jour ou d'avant a fait son temps. */
export function monthsBefore(today: string, months: number): string {
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const at = y * 12 + (m - 1) - months;
  const [year, month] = [Math.floor(at / 12), at % 12];
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** Vrai si une donnée de ce jour a dépassé la durée ; une date illisible ne la dépasse jamais. */
export const isOld = (on: string | null, cutoff: string): on is string => on !== null && isIsoDate(on) && on <= cutoff;

export const countWords = (kind: OldDataKind, n: number): string => plural(n, OLD_DATA_WORDS[kind].one, OLD_DATA_WORDS[kind].many);

export const monthsText = (n: number): string => (n % 12 === 0 ? plural(n / 12, 'an', 'ans') : plural(n, 'mois', 'mois'));

/** Ligne de « Mon travail » ; `null` : rien à revoir, ou aucune durée choisie. */
export function oldDataSentence(counts: readonly { count: number | null }[]): string | null {
  const n = counts.reduce((sum, c) => sum + (c.count ?? 0), 0);
  return n === 0 ? null : `${plural(n, 'donnée personnelle dépasse', 'données personnelles dépassent')} la durée que vous avez choisie.`;
}
