/**
 * Lectures de l'onglet « Changements » (BAO-15). Chaque lecture facultative passe par le droit lu sans trace
 * (`decisionFor`, `callIfAllowed`) : sans le droit, rien n'est appelé et aucun refus n'est inscrit au Journal.
 * Aucune méthode d'API nouvelle : `links.list` existe.
 */
import type { Link } from '../../../core/contracts/entities';
import { callIfAllowed, permissionFor } from '../../components/permissions';

/** Genre du lien « la demande concerne cet élément » (de la demande vers l'élément). */
export const AFFECTS_LINK = 'changes.affects';
/** Genre du lien « la demande a été reportée sur cet élément » (étapes 3 et 4). */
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
