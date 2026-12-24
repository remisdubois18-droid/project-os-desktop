/** Textes du Planning (T8, UC-16) : échelle du temps et regroupement. Mots simples ; le mot « couloir » n'est jamais écrit à l'écran. */
import { plural } from '../../../components/text';
import { DEPARTURE_DAYS } from '../../../../core/domain/workday-words';
import type { CardGroupBy, CardGroupKind, TimelineGroupBy } from '../../../../core/domain/card-groups';
import { isPeopleGroup, labelInSentence, withoutField, type PeopleGroupField } from '../../../../core/domain/people-groups';
import { formatDateFr } from '../../../../core/domain/dates';
import type { OffSpan } from '../../../../core/domain/workday-spans';
import type { TimelineScale } from '../../../../core/domain/timeline-scale';
import type { ColumnsUnavailable } from './board-columns-view';

/** Bouton qui ouvre les deux réglages, le même mot que sur le Kanban. */
export const DISPLAY_NAME = 'Affichage';
export const SCALE_GROUP = 'Échelle du temps';
export const GROUP_GROUP = 'Regrouper par';

export const SCALE_LABELS: Readonly<Record<TimelineScale, string>> = { auto: 'Automatique', day: 'Par jour', week: 'Par semaine', month: 'Par mois' };
export const GROUP_LABELS: Readonly<Record<CardGroupBy, string>> = { none: 'Aucun regroupement', assignee: 'Responsable', label: 'Étiquette', column: 'Colonne' };

export const SCALE_TOO_FINE = 'Cette échelle est trop fine pour une durée aussi longue.';
export const LABELS_COPY = 'Cette copie ne montre pas les étiquettes.';
export const COLUMNS_COPY = 'Cette copie ne montre pas les colonnes du tableau.';
export const LABELS_UNREAD = 'Les étiquettes de ce projet n’ont pas pu être lues.';
export const COLUMNS_UNREAD = 'Les colonnes du tableau n’ont pas pu être lues.';
export const NO_ASSIGNEE = 'Les éléments de cette vue n’ont pas de responsable.';
/** Audit du 21/12/2026 (ERG-06) : Planning sans élément daté — ce qu'il faut faire pour y voir un élément. */
export const NOTHING_DATED = 'Ajoutez une action avec une date de début ou une échéance pour la voir ici.';
export const MANY_LABELS_NOTE = 'Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes.';
export const MANY_PEOPLE_NOTE = 'Un élément qui cite plusieurs personnes apparaît dans le groupe de chacune.';

const COLUMNS_REASONS: Record<ColumnsUnavailable, string> = {
  none: 'Possible avec un tableau Kanban ; ce projet n’en a pas.',
  added: 'Les tableaux ajoutés à ce projet ne servent pas à regrouper.',
  partial: 'Le tableau Kanban de ce projet ne montre pas tous les types d’éléments de cette vue.',
  several: 'Ce projet a plusieurs tableaux : choisissez le regroupement dans le tableau.',
  mixed: 'Les éléments de cette vue n’ont pas un tableau commun.',
};
export const columnsReason = (why: ColumnsUnavailable): string => COLUMNS_REASONS[why];

/** Dates trop éloignées pour être dessinées (même « Par mois » dépasse le plafond). */
export function notDrawn(count: number): string {
  return `${plural(count, 'élément daté trop loin n’est pas dessiné', 'éléments datés trop loin ne sont pas dessinés')}. ${count > 1 ? 'Ils restent comptés' : 'Il reste compté'} et exporté${count > 1 ? 's' : ''}.`;
}

const GROUP_PREFIX: Record<CardGroupKind, string> = { assignee: 'Responsable', label: 'Étiquette', column: 'Colonne' };
const GROUP_NONE: Record<CardGroupKind, string> = { assignee: 'Sans responsable', label: 'Sans étiquette', column: 'Dans aucune colonne' };

/** Nom d'un regroupement ; celui d'un champ « Plusieurs personnes » est son libellé (D-613). */
export const groupLabel = (by: TimelineGroupBy, fields: readonly PeopleGroupField[] = []): string => (isPeopleGroup(by) ? (fields.find((f) => f.key === by)?.label ?? 'Personnes') : GROUP_LABELS[by]);

/** Titre d'un groupe : « Responsable : Marie · 4 éléments », « Sans responsable · 2 éléments ». */
export function groupTitle(by: Exclude<TimelineGroupBy, 'none'>, name: string | null, count: number, fields: readonly PeopleGroupField[] = []): string {
  const [prefix, none] = isPeopleGroup(by) ? [groupLabel(by, fields), withoutField(groupLabel(by, fields))] : [GROUP_PREFIX[by], GROUP_NONE[by]];
  const head = name === null ? none : `${prefix} : ${name}`;
  return `${head} · ${plural(count, 'élément', 'éléments')}`;
}

export const announceScale = (scale: TimelineScale): string => `Échelle du temps : ${SCALE_LABELS[scale].toLowerCase()}.`;
export const announceGroup = (by: TimelineGroupBy, fields: readonly PeopleGroupField[] = []): string => (by === 'none' ? 'Aucun regroupement.' : `Regroupé par ${labelInSentence(groupLabel(by, fields))}.`);

/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-h, D-175) */

/** D'où viennent les jours : la personne, le projet porté, l'équipe, ou le départ (rien de réglé). */
export type DaysOrigin = 'person' | 'project' | 'team' | 'default';

export const DAYS_UNREAD = 'Les jours de travail ne se lisent pas depuis ce poste : rien n’est grisé.';
export const PERSONS_FAILED = 'Les jours non travaillés des responsables n’ont pas pu être lus : les barres ne sont pas hachurées.';

/** Phrase sous les réglages : quels jours ont servi en tête et en colonnes, et sur chaque barre. */
export function daysSentence(origin: DaysOrigin): string {
  const rest = origin === 'project' ? 'ceux du projet' : 'ceux de l’équipe';
  if (origin === 'default') return `Jours non travaillés : ceux de l’équipe (${DEPARTURE_DAYS}) en tête et en colonnes. Sur chaque barre : ceux de la personne responsable pendant la période de l’élément, sinon ${rest}.`;
  const head = origin === 'project' ? 'ceux du projet' : 'ceux de l’équipe';
  return `Jours non travaillés : ${head} en tête et en colonnes. Sur chaque barre : ceux de la personne responsable pendant la période de l’élément, sinon ${rest}.`;
}

/** Origine des jours d'une barre, dite dans son titre et son étiquette accessible. `person` : nom noté dans ses jours ; `assignee` : nom écrit comme responsable. */
export function barOrigin(origin: DaysOrigin, person: string | null, assignee: string | null): string {
  if (origin === 'person') return `jours de ${person ?? assignee ?? ''}`;
  if (origin === 'project') return 'jours du projet';
  if (origin === 'default') return DEPARTURE_DAYS;
  return assignee ? `jours de l’équipe (aucun jour noté pour ${assignee})` : 'jours de l’équipe';
}

const PART_WORD: Record<OffSpan['part'], string> = { day: '', am: ' (matin)', pm: ' (après-midi)' };

/** Plages courtes des jours non travaillés d'une barre : au plus cinq, puis « et N autres ». */
export function offList(spans: readonly OffSpan[]): string {
  if (spans.length === 0) return '';
  const one = (s: OffSpan) => `${s.from === s.to ? formatDateFr(s.from) : `du ${formatDateFr(s.from)} au ${formatDateFr(s.to)}`}${PART_WORD[s.part]}`;
  const shown = spans.slice(0, 5).map(one).join(', ');
  const more = spans.length - 5;
  return `jours non travaillés : ${shown}${more > 0 ? ` et ${plural(more, 'autre', 'autres')}` : ''}`;
}
