/**
 * Lectures de l'onglet « Changements » (BAO-15), par `call`. Aucune méthode d'API nouvelle : `links.list` existe.
 */
import type { BaselineComparison, Item, Link } from '../../../core/contracts/entities';
import { envelopeAlreadyMoved, envelopeChanges, traceAfter, type EnvelopeMove } from '../../../core/changes/envelope-history';
import { REPORTED_LINK_KIND } from '../../../core/changes/follow-up';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { call } from '../../api/client';
import type { QueryState } from '../../api/hooks';

/** Genre du lien « la demande concerne cet élément » (de la demande vers l'élément). */
export const AFFECTS_LINK = 'changes.affects';
/** Genre du lien « le report de la demande a repoussé cet élément » (de la demande vers l'élément ; étape 3). */
export const REPORTED_LINK = REPORTED_LINK_KIND;

/** Lecture en échec sans donnée plus ancienne : l'écran le dit au lieu d'attendre ou de montrer une liste vide. */
export const readFailed = (q: Pick<QueryState<unknown>, 'data' | 'error'>): boolean => q.error !== null && q.data === undefined;

/** Liens « concerne » du projet. */
export function loadAffectsLinks(projectId: string): Promise<Link[]> {
  return call('links.list', { projectId, kind: AFFECTS_LINK });
}

/** Actions qui appliquent une demande et reports déjà faits (D-573). */
export async function loadFollowLinks(projectId: string): Promise<Link[]> {
  return (await Promise.all([CHAIN_LINK_KIND, REPORTED_LINK].map((kind) => call('links.list', { projectId, kind })))).flat();
}

/** Liens « reporté » du projet (trace du report au planning). */
export function loadReportedLinks(projectId: string): Promise<Link[]> {
  return call('links.list', { projectId, kind: REPORTED_LINK });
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

/** Traces des effets d'économie du projet (les quatre genres). */
export async function loadSavingLinks(projectId: string): Promise<Link[]> {
  return (await Promise.all(SAVING_LINK_KINDS.map((kind) => call('links.list', { projectId, kind })))).flat();
}

/** Éléments à la corbeille que visent les traces des reports et des effets d'économie : leur référence et leur type restent connus. */
export async function loadTrashedTargets(projectId: string): Promise<Item[]> {
  const links = (await Promise.all([REPORTED_LINK, ...SAVING_LINK_KINDS].map((kind) => call('links.list', { projectId, kind })))).flat();
  // Borne du contrat de `items.list`.
  const ids = [...new Set(links.map((l) => l.toId))].slice(0, 5000);
  return ids.length === 0 ? [] : (await call('items.list', { projectId, ids, includeDeleted: true })).filter((i) => i.deletedAt);
}

/**
 * L'enveloppe porte-t-elle déjà ce mouvement (`delta` signé) pour cette demande ? Lu de l'historique, car la suppression définitive d'une ligne
 * efface la trace sans remettre l'enveloppe. `unread` : historique non lu.
 */
export async function loadEnvelopeAlready(projectId: string, field: string, changeId: string, delta: number): Promise<'yes' | 'no' | 'unread'> {
  try {
    const kinds = new Set<string>([REPORTED_LINK, ...SAVING_LINK_KINDS]);
    const same = envelopeChanges(await call('history.list', { projectId, entityId: projectId, kinds: ['project'], limit: 1000 }), field).filter((m) => Math.abs(m.delta) === Math.abs(delta));
    const moves: EnvelopeMove[] = [];
    for (const m of same) {
      const next = await call('history.list', { projectId, kinds: ['project', 'item', 'link'], beforeSeq: m.seq + 10, limit: 10 });
      moves.push({ ...m, change: traceAfter(next, m.seq, kinds) });
    }
    return envelopeAlreadyMoved(moves, changeId, delta) ? 'yes' : 'no';
  } catch {
    return 'unread';
  }
}

/** Dépendances du projet (comme le Gantt). */
export function loadDependencyLinks(projectId: string): Promise<Link[]> {
  return call('links.list', { projectId, kind: 'depends_on', includeIncoming: true });
}

/** Comparaison avec la **première** référence du projet (numéro le plus petit : montants initiaux) ; `none` : aucune référence. */
export async function loadInitialComparison(projectId: string): Promise<{ status: 'none' } | { status: 'ok'; comparison: BaselineComparison }> {
  const list = await call('baselines.list', { projectId });
  if (list.length === 0) return { status: 'none' };
  const first = list.reduce((a, b) => (b.number < a.number ? b : a));
  return { status: 'ok', comparison: await call('baselines.compare', { projectId, baselineId: first.id }) };
}
