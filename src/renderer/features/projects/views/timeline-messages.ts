/** Textes du Planning (T8, UC-16) : échelle du temps et regroupement. Mots simples ; le mot « couloir » n'est jamais écrit à l'écran. */
import { plural } from '../../../components/text';
import type { CardGroupBy } from '../../../../core/domain/card-groups';
import type { TimelineScale } from '../../../../core/domain/timeline-scale';
import type { ColumnsUnavailable } from './board-columns-view';

export const SCALE_GROUP = 'Échelle du temps';
export const GROUP_GROUP = 'Regrouper par';

export const SCALE_LABELS: Readonly<Record<TimelineScale, string>> = { auto: 'Automatique', day: 'Par jour', week: 'Par semaine', month: 'Par mois' };
export const GROUP_LABELS: Readonly<Record<CardGroupBy, string>> = { none: 'Aucun regroupement', assignee: 'Responsable', label: 'Étiquette', column: 'Colonne' };

export const SCALE_TOO_FINE = 'Cette échelle est trop fine pour une durée aussi longue.';
export const LABELS_UNREAD = 'Votre compte ne lit pas les étiquettes de ce projet.';
export const COLUMNS_UNREAD = 'Votre compte ne lit pas les colonnes du tableau.';
export const NO_ASSIGNEE = 'Les éléments de cette vue n’ont pas de responsable.';
export const MANY_LABELS_NOTE = 'Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes.';

const COLUMNS_REASONS: Record<ColumnsUnavailable, string> = {
  none: 'Ce projet n’a pas de tableau pour ces éléments.',
  several: 'Ce projet a plusieurs tableaux : choisissez le regroupement dans le tableau.',
  mixed: 'Les éléments de cette vue n’ont pas un tableau commun.',
};
export const columnsReason = (why: ColumnsUnavailable): string => COLUMNS_REASONS[why];

/** Dates trop éloignées pour être dessinées (même « Par mois » dépasse le plafond). */
export function notDrawn(count: number): string {
  return `${plural(count, 'élément daté trop loin n’est pas dessiné', 'éléments datés trop loin ne sont pas dessinés')}. ${count > 1 ? 'Ils restent comptés' : 'Il reste compté'} et exporté${count > 1 ? 's' : ''}.`;
}

const GROUP_PREFIX: Record<Exclude<CardGroupBy, 'none'>, string> = { assignee: 'Responsable', label: 'Étiquette', column: 'Colonne' };
const GROUP_NONE: Record<Exclude<CardGroupBy, 'none'>, string> = { assignee: 'Sans responsable', label: 'Sans étiquette', column: 'Dans aucune colonne' };

/** Titre d'un groupe : « Responsable : Marie · 4 éléments », « Sans responsable · 2 éléments ». */
export function groupTitle(by: Exclude<CardGroupBy, 'none'>, name: string | null, count: number): string {
  const head = name === null ? GROUP_NONE[by] : `${GROUP_PREFIX[by]} : ${name}`;
  return `${head} · ${plural(count, 'élément', 'éléments')}`;
}

export const announceScale = (scale: TimelineScale): string => `Échelle du temps : ${SCALE_LABELS[scale].toLowerCase()}.`;
export const announceGroup = (by: CardGroupBy): string => (by === 'none' ? 'Aucun regroupement.' : `Regroupé par ${GROUP_LABELS[by].toLowerCase()}.`);
