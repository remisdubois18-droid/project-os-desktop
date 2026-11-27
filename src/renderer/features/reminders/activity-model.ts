/**
 * Textes et itinéraires de « Pour vous » (BAO-21, étape 2), fonctions pures essayées sans écran. Le nombre du bouton « Rappels » et
 * la notification de bureau ne changent pas (Q4, appliqué en attendant) : « Pour vous » a son propre compteur, à côté de « Cartes ».
 */
import { unseenCount, type ActivityLine } from '../../../core/activity';
import { VISA_LABELS } from '../../../core/doc-reviews';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { Route } from '../../shell/navigation';
import type { ActivityLoad } from './activity-data';
import { ACTIVITY_DAYS, ACTIVITY_EVENTS_PER_PROJECT } from './activity-data';

export const ACTIVITY_TITLE = 'Pour vous';
export const ACTIVITY_EMPTY = 'Rien pour vous dans cette période.';
export const ACTIVITY_MARK_ALL = 'Tout marquer comme vu';
export const ACTIVITY_NEW = 'Nouveau';
export const ACTIVITY_HORIZON_NOTE = `Mentions, assignations, commentaires et visas des ${ACTIVITY_DAYS} derniers jours (au plus ${ACTIVITY_EVENTS_PER_PROJECT} derniers changements par projet), calculés depuis l’historique que vous pouvez lire. Rien ne sort du poste ; « vu » est gardé sur ce poste, pour votre compte.`;
export const ACTIVITY_SOLO_NOTE = 'Sur un poste seul, tous les gestes sont les vôtres : « Pour vous » reste normalement vide (sauf projet reçu d’une autre personne).';
export const ACTIVITY_UNIDENTIFIED = 'Choisissez votre compte pour voir ce qui vous concerne.';
export const ACTIVITY_PEOPLE_UNREAD = 'Liste des personnes non lue : les mentions ne sont pas comptées.';
export const ACTIVITY_SEEN_UNREAD = 'Marque « vu » non lue : toutes les lignes sont montrées comme nouvelles.';

/** Compteur du bouton : nombre de lignes non vues ; `0` : ni compteur ni nom accessible ajouté. */
export function activityBadgeCount(load: ActivityLoad | null): number {
  if (!load || !load.identified) return 0;
  return unseenCount(load.result.lines, load.mark);
}

/**
 * « Pour vous » ne se relit que sur un avis qui peut le changer : un élément, un commentaire ou un visa (les seuls genres lus), ou les droits
 * et les comptes (`access_*`, sauf un refus inscrit). Les autres avis (tableau, documents, phases…) ne relancent rien.
 */
export function activityNoticesRelevant(notices: readonly ChangeNotice[]): boolean {
  return notices.some((n) => n.entityKind === 'item' || n.entityKind === 'comment' || n.entityKind === 'document_review' || (n.entityKind.startsWith('access_') && n.entityKind !== 'access_denial'));
}

/** Ajout au nom accessible du bouton (après la phrase actuelle, inchangée). */
export function activityBadgeName(n: number): string {
  return n === 1 ? '1 nouveauté pour vous' : `${n} nouveautés pour vous`;
}

/** Nom accessible complet : la phrase actuelle, puis « ; N nouveautés pour vous » seulement si N > 0. */
export function withActivityName(current: string, n: number): string {
  return n > 0 ? `${current} ; ${activityBadgeName(n)}` : current;
}

export function activitySectionTitle(total: number, unseen: number): string {
  return unseen > 0 ? `${ACTIVITY_TITLE} (${total}, dont ${unseen} ${unseen === 1 ? 'nouveau' : 'nouveaux'})` : `${ACTIVITY_TITLE} (${total})`;
}

/** Ce que dit une ligne, après le titre. */
export function activityLineMeta(line: ActivityLine, when: string): string {
  const by = line.by ?? 'Une personne';
  const version = line.version === undefined ? '' : ` sur la version ${line.version}`;
  const verdict = line.verdict === undefined ? '' : ` : ${VISA_LABELS[line.verdict]}`;
  const what =
    line.kind === 'mention'
      ? `${by} vous a mentionné`
      : line.kind === 'assigned'
        ? `${by} vous a désigné`
        : line.kind === 'visa_request'
          ? `${by} vous demande votre visa${version}`
          : line.kind === 'visa_given'
            ? `${by} a posé son visa${version}${verdict}`
            : line.kind === 'visa_changed'
              ? `${by} a changé son visa${version}${verdict}`
              : `${by} a commenté un élément qui vous désigne`;
  return `${what} · ${line.projectName} · ${when}`;
}

/** Lectures sautées : phrases dites dans la section (jamais une liste vide trompeuse). */
export function activitySkippedMessages(load: ActivityLoad): string[] {
  const out: string[] = [];
  if (load.skipped.list) out.push('Liste des projets non lue : « Pour vous » ne peut pas être calculé.');
  if (load.skipped.projects > 0) out.push(load.skipped.projects === 1 ? 'Historique d’un projet non lu (droit de lecture absent).' : `Historique de ${load.skipped.projects} projets non lu (droit de lecture absent).`);
  if (load.skipped.failed > 0) out.push(load.skipped.failed === 1 ? 'Historique d’un projet non lu (lecture en échec).' : `Historique de ${load.skipped.failed} projets non lu (lecture en échec).`);
  if (load.identified && load.result.mentionsUnread) out.push(ACTIVITY_PEOPLE_UNREAD);
  if (load.identified && load.seenFailed) out.push(ACTIVITY_SEEN_UNREAD);
  return out;
}

/** Itinéraire d'une ligne : la fiche de l'élément, comme une ligne des rappels. */
export function activityRoute(line: ActivityLine): Route {
  return { kind: 'project', projectId: line.projectId, itemId: line.itemId };
}
