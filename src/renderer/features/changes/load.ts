/**
 * Lectures de l'onglet « Changements » (BAO-15). Chaque lecture facultative passe par le droit lu sans trace
 * (`decisionFor`, `callIfAllowed`) : sans le droit, rien n'est appelé et aucun refus n'est inscrit au Journal.
 * Aucune méthode d'API nouvelle : `links.list` existe.
 */
import type { Link } from '../../../core/contracts/entities';
import { callIfAllowed, permissionFor } from '../../components/permissions';

/** Genre du lien « la demande concerne cet élément » (de la demande vers l'élément). */
export const AFFECTS_LINK = 'changes.affects';
/** Genre du lien « le report de la demande a repoussé cet élément » (de la demande vers l'élément ; étape 3). */
export const REPORTED_LINK = 'changes.reported';

/** Liens « concerne » du projet ; `null` sans le droit de les lire. */
export function loadAffectsLinks(projectId: string): Promise<Link[] | null> {
  return callIfAllowed('links.list', { projectId, kind: AFFECTS_LINK }, projectId);
}

/** Droits des gestes de l'onglet, lus sans trace. */
export async function loadChangeRights(projectId: string): Promise<{ link: boolean; unlink: boolean }> {
  const [link, unlink] = await Promise.all([permissionFor('links.create', projectId), permissionFor('links.delete', projectId)]);
  return { link: link === 'yes', unlink: unlink === 'yes' };
}

/** Liens « reporté » du projet (trace du report au planning) ; `null` sans le droit de les lire. */
export function loadReportedLinks(projectId: string): Promise<Link[] | null> {
  return callIfAllowed('links.list', { projectId, kind: REPORTED_LINK }, projectId);
}

/** Dépendances du projet (comme le Gantt) ; `null` sans le droit de les lire. */
export function loadDependencyLinks(projectId: string): Promise<Link[] | null> {
  return callIfAllowed('links.list', { projectId, kind: 'depends_on', includeIncoming: true }, projectId);
}

/**
 * Droits du report au planning, lus sans trace : le bouton n'existe que si `items.update` **et** `links.create` sont permis ; `unlink` (`links.delete`)
 * sert à « Annuler » (retirer la trace).
 */
export async function loadReportRights(projectId: string): Promise<{ report: boolean; unlink: boolean }> {
  const [update, link, unlink] = await Promise.all([permissionFor('items.update', projectId), permissionFor('links.create', projectId), permissionFor('links.delete', projectId)]);
  return { report: update === 'yes' && link === 'yes', unlink: unlink === 'yes' };
}
