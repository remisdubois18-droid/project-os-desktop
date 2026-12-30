/**
 * Textes et itinéraires de « Pour vous » (BAO-21, étape 2), fonctions pures essayées sans écran. Le nombre du bouton « Rappels » et
 * la notification de bureau ne changent pas (Q4, appliqué en attendant) : « Pour vous » a son propre compteur, à côté de « Cartes ».
 */
import { localDay } from '../../../core/domain/dates';
import { pushTo } from '../../../core/domain/grouping';
import type { ActivityLine } from '../../../core/activity';
import { VISA_LABELS } from '../../../core/doc-reviews';
import { ofName } from '../../../core/domain/text';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { Route } from '../../shell/navigation';
import type { ActivityLoad } from './activity-data';
import { ACTIVITY_DAYS, ACTIVITY_EVENTS_PER_PROJECT } from './activity-data';

export const ACTIVITY_TITLE = 'Pour vous';
export const ACTIVITY_EMPTY = 'Rien pour vous dans cette période.';
export const ACTIVITY_MARK_ALL = 'Tout marquer comme vu';
export const ACTIVITY_NEW = 'Nouveau';
export const ACTIVITY_HORIZON_NOTE = `Mentions, assignations, commentaires et visas des ${ACTIVITY_DAYS} derniers jours (au plus ${ACTIVITY_EVENTS_PER_PROJECT} derniers changements par projet), calculés depuis l’historique de vos projets. « Vu » ne vaut que sur cet ordinateur.`;
export const ACTIVITY_SOLO_NOTE = 'Sur un poste seul, tous les gestes sont les vôtres : « Pour vous » reste normalement vide (sauf projet reçu d’une autre personne).';
/** Dans une équipe (D-540). */
export const ACTIVITY_TEAM_NOTE = `Ce que vos collègues vous ont écrit ou confié depuis ${ACTIVITY_DAYS} jours. « Vu » ne vaut que sur cet ordinateur.`;
export const ACTIVITY_UNIDENTIFIED = 'Votre nom n’est pas connu sur ce poste : ce qui vous concerne ne peut pas être montré.';
export const ACTIVITY_PEOPLE_UNREAD = 'Liste des personnes non lue : les mentions ne sont pas comptées.';
export const ACTIVITY_SEEN_UNREAD = 'Marque « vu » non lue : toutes les lignes sont montrées comme nouvelles.';

/** Une ligne de « Pour vous » ; `count` : plusieurs éléments confiés d'un coup, dits ensemble par le plus récent. */
export interface ActivityRow {
  line: ActivityLine;
  count: number;
}

/** Au-delà, les éléments confiés le même jour par une même personne dans un même projet ne font qu'une ligne : un projet qui arrive ne noie pas une mention ; ce qui est nouveau ne se mêle pas à ce qui est vu. */
const ASSIGNED_APART = 3;
export function activityRows(lines: readonly ActivityLine[], mark: number | null = null): ActivityRow[] {
  const groupOf = (l: ActivityLine) => (l.kind === 'assigned' ? JSON.stringify([l.projectId, l.by, localDay(l.at), mark === null || l.seq > mark]) : null);
  const groups = new Map<string, ActivityLine[]>();
  for (const l of lines) {
    const key = groupOf(l);
    if (key !== null) pushTo(groups, key, l);
  }
  const said = new Set<string>();
  return lines.flatMap((line) => {
    const key = groupOf(line);
    const all = key === null ? [] : groups.get(key)!;
    if (all.length <= ASSIGNED_APART) return [{ line, count: 1 }];
    if (said.has(key!)) return [];
    said.add(key!);
    return [{ line: all.reduce((a, b) => (b.seq > a.seq ? b : a)), count: all.length }];
  });
}

/** Compteur du bouton : nombre de lignes non vues ; `0` : ni compteur ni nom accessible ajouté. */
export function activityBadgeCount(load: ActivityLoad | null): number {
  if (!load || !load.identified) return 0;
  return activityRows(load.result.lines, load.mark).filter((r) => load.mark === null || r.line.seq > load.mark).length;
}

/**
 * « Pour vous » ne se relit que sur un avis qui peut le changer : un élément, un commentaire ou un visa (les seuls genres lus). Les autres avis (tableau, documents, phases…) ne relancent rien.
 */
export function activityNoticesRelevant(notices: readonly ChangeNotice[]): boolean {
  return notices.some((n) => n.entityKind === 'item' || n.entityKind === 'comment' || n.entityKind === 'document_review');
}

/**
 * Lignes à annoncer par une notification du poste (D-540) : celles que le chargement précédent n'avait pas encore lues, et que la personne n'a pas
 * vues. `null` avant : premier chargement, rien n'est annoncé.
 */
export function arrivedForYou(before: ActivityLoad | null, now: ActivityLoad): number {
  if (!before || !before.identified || !now.identified || now.team !== true || now.seenFailed) return 0;
  const from = Math.max(before.lastSeq ?? 0, now.mark ?? 0);
  return activityRows(now.result.lines, from).filter((r) => r.line.seq > from).length;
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

/** Ce que dit une ligne, après le titre. La référence dit déjà le projet. */
export function activityLineMeta(line: ActivityLine, when: string): string {
  const by = line.by ?? 'Une personne';
  const version = line.version === undefined ? '' : ` sur la version ${line.version}`;
  const verdict = line.verdict === undefined ? '' : ` : ${VISA_LABELS[line.verdict]}`;
  const what =
    line.kind === 'mention'
      ? `${by} vous a mentionné`
      : line.kind === 'assigned'
        ? `${by} vous a désigné`
        : line.kind === 'visa_given'
          ? `${by} ${line.receivedFrom ? `a inscrit le visa reçu ${ofName(line.receivedFrom)}` : 'a posé son visa'}${version}${verdict}`
          : line.kind === 'visa_changed'
            ? `${by} a changé ${line.receivedFrom ? `le visa reçu ${ofName(line.receivedFrom)}` : 'son visa'}${version}${verdict}`
            : line.kind === 'reply'
              ? `${by} a répondu à ${line.alsoReplied ? 'un commentaire auquel vous avez aussi répondu' : 'votre commentaire'}`
              : `${by} a commenté un élément qui vous désigne`;
  return [what, ...(line.ref ? [] : [line.projectName]), when].join(' · ');
}

/** Lectures en échec : phrases dites dans la section (jamais une liste vide trompeuse). */
export function activitySkippedMessages(load: ActivityLoad): string[] {
  const out: string[] = [];
  if (load.skipped.failed > 0) out.push(load.skipped.failed === 1 ? 'Historique d’un projet non lu (lecture en échec).' : `Historique de ${load.skipped.failed} projets non lu (lecture en échec).`);
  if (load.identified && load.result.mentionsUnread) out.push(ACTIVITY_PEOPLE_UNREAD);
  if (load.identified && load.seenFailed) out.push(ACTIVITY_SEEN_UNREAD);
  return out;
}

/** Itinéraire d'une ligne : la fiche de l'élément, comme une ligne des rappels. */
export function activityRoute(line: ActivityLine): Route {
  return { kind: 'project', projectId: line.projectId, itemId: line.itemId };
}
