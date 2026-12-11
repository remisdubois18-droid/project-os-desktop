/**
 * Lectures de l'onglet « Changements » (BAO-15). Chaque lecture facultative passe par le droit lu sans trace
 * (`decisionFor`, `callIfAllowed`) : sans le droit, rien n'est appelé et aucun refus n'est inscrit au Journal.
 * Aucune méthode d'API nouvelle : `links.list` existe.
 */
import type { BaselineComparison, Link } from '../../../core/contracts/entities';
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

/**
 * Mandat D-288, tranche x-d2 (EXT-D2 ; D-290, Q10) : genres des traces de l'effet d'une économie approuvée, de la demande vers une ligne du
 * budget, **une par écriture** (une panne au milieu laisse la trace de ce qui a été écrit) — `changes.released` : enveloppe baissée (vers la
 * ligne choisie, ancre de la trace) ; `changes.released_planned` : prévu de cette ligne baissé (case cochée) ; `changes.reallocated` : prévu de
 * la ligne source baissé ; `changes.reallocated_to` : prévu de la ligne cible monté. « Constater plus tard » n'écrit rien, donc aucune trace.
 */
export const RELEASED_LINK = 'changes.released';
export const RELEASED_PLANNED_LINK = 'changes.released_planned';
export const REALLOCATED_LINK = 'changes.reallocated';
export const REALLOCATED_TO_LINK = 'changes.reallocated_to';
export const SAVING_LINK_KINDS = [RELEASED_LINK, RELEASED_PLANNED_LINK, REALLOCATED_LINK, REALLOCATED_TO_LINK] as const;

/** Traces des effets d'économie du projet (les quatre genres) ; `null` sans le droit de les lire (rien n'est appelé, aucun refus inscrit). */
export async function loadSavingLinks(projectId: string): Promise<Link[] | null> {
  const lists = await Promise.all(SAVING_LINK_KINDS.map((kind) => callIfAllowed('links.list', { projectId, kind }, projectId)));
  if (lists.some((l) => l === null)) return null;
  return lists.flatMap((l) => l ?? []);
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

/**
 * Mandat D-288, tranche x-d (EXT-D5) : comparaison avec la **première** référence du projet (numéro le plus petit : montants initiaux), lue avec le
 * droit lu sans trace. `no_right` : sans `baselines.list` ou `baselines.compare` (rien n'est appelé) ; `none` : aucune référence. Le budget de la
 * comparaison est déjà retiré par le serveur pour un compte qui ne lit pas tout le budget (`budget: null`).
 */
export async function loadInitialComparison(projectId: string): Promise<{ status: 'no_right' } | { status: 'none' } | { status: 'ok'; comparison: BaselineComparison }> {
  const list = await callIfAllowed('baselines.list', { projectId }, projectId);
  if (list === null) return { status: 'no_right' };
  if (list.length === 0) return { status: 'none' };
  const first = list.reduce((a, b) => (b.number < a.number ? b : a));
  const comparison = await callIfAllowed('baselines.compare', { projectId, baselineId: first.id }, projectId);
  return comparison === null ? { status: 'no_right' } : { status: 'ok', comparison };
}
