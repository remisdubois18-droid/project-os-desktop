/**
 * Phrases de l'onglet « Lissage » (BAO-26, étape 4). Les règles viennent du noyau (`core/leveling/messages.ts`) ; ici, l'écran seul.
 */
import { formatDateFr } from '../../../core/domain/dates';

export const TITLE = 'Lisser la charge';
export const INTRO =
  'Le lissage cherche, pour chaque période en surcharge de l’onglet « Charge », des éléments à repousser pour que la charge de chaque personne tienne dans sa capacité du projet. Il ne fait que proposer : cochez ce que vous acceptez, puis appliquez en une seule action, qu’un « Annuler » défait.';
export const PROPOSE = 'Proposer un lissage';
export const APPLY = 'Appliquer les propositions cochées';
export const WORKING = 'Enregistrement…';
export const IN_MARGINS_TITLE = 'Dans les marges';
export const END_TITLE = 'Repoussent la fin du projet (décochées : à vous de choisir)';
export const REMAINING_TITLE = 'Surcharges qui restent';
export const COL_APPLY = 'Appliquer';
export const COL_ITEM = 'Élément';
export const COL_BEFORE = 'Avant';
export const COL_AFTER = 'Après';
export const COL_REASON = 'Raison';
export const COL_MARGIN = 'Marge';
export const NONE_FOUND = 'Aucune proposition : aucun élément ne peut être repoussé sans créer une autre surcharge.';
export const LINKS_UNREAD = 'Les dépendances ne sont pas lues pour votre compte : aucun lissage n’est proposé (les tâches qui suivent ne seraient pas vérifiées).';
export const STALE = 'La charge ou les éléments ont changé depuis la proposition : proposez un nouveau lissage.';
export const NOTHING_CHECKED = 'Cochez au moins une proposition.';
export const AFTER_APPLY = 'La charge est recalculée dans l’onglet « Charge ».';

export const span = (s: { start: string; end: string }): string => (s.start === s.end ? `le ${formatDateFr(s.start)}` : `du ${formatDateFr(s.start)} au ${formatDateFr(s.end)}`);
export const workdays = (n: number): string => `${n} ${n > 1 ? 'jours' : 'jour'} de travail`;
export const followersText = (list: readonly { ref: string; after: { start: string; end: string } }[]): string =>
  `Repousse aussi : ${list.map((f) => `${f.ref} (${span(f.after)})`).join(', ')}.`;
export const followerMention = (ref: string, mention: string): string => `${ref} : ${mention}`;
export const checkLabel = (ref: string): string => `Appliquer la proposition pour ${ref}`;
export const applied = (refs: readonly string[]): string =>
  `${refs.length} ${refs.length > 1 ? 'éléments repoussés' : 'élément repoussé'} : ${refs.join(', ')}. ${AFTER_APPLY}`;
export const changedSince = (ref: string): string => `${ref} a changé depuis la proposition : rien n’est écrit. Proposez un nouveau lissage.`;
/**
 * Phrase quand le compte ne peut rien appliquer (D-274, m3 et m4) : aucune proposition n'est calculée ni montrée. `permission` : droit
 * `items.update` lu sans trace ; « partiel » ne suffit pas (rien n'est proposé sur un élément que le compte ne peut pas modifier, D-267).
 */
export const readOnlySentence = (copy: boolean, writable: boolean, permission: 'yes' | 'partial' | 'no'): string =>
  copy
    ? 'Copie partielle : le lissage ne propose rien.'
    : !writable
      ? 'Ce projet n’est pas modifiable : le lissage ne propose rien.'
      : permission === 'partial'
        ? 'Votre compte ne peut modifier que certains éléments de ce projet : le lissage ne propose rien.'
        : 'Votre compte ne peut pas modifier les éléments de ce projet : le lissage ne propose rien.';
