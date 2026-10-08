/**
 * Extrémités de remplacement des liens inter-projets (R-48, lot L5-2, gel L5-0 §D1–D8) : charge D8 calculée au
 * point dans la session donnée, et empreinte de remise d'un document `link-end`. `link_ends` reste hors
 * `replicatedTables` : ses lignes voyagent dans l'état réduit (posées par `reduceToScope`) et dans les documents
 * `link-end` du tirage (posés par `applyCopyDocuments`), jamais par le journal des opérations.
 */
import { createHash } from 'node:crypto';
import type { LinkEnd } from '../../../core/contracts/entities';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import type { LinkEndDocument } from '../../../core/sync';
import type { WorkspaceSession } from '../../workspace/session';
import type { LinkEndPorts } from '../types';

/**
 * Empreinte de remise d'un document `link-end`, commune à la réduction (`reduceToScope` la rapporte pour la
 * mémoire du point) et au tirage (`linkEndCopies`) : le document complet **hors `computedAt`** (heure de service
 * du point, jamais significative). Clés nommées explicitement — même chaîne des deux côtés du calcul.
 */
export function linkEndFingerprint(document: LinkEndDocument): string {
  const { link, end } = document;
  return createHash('sha256')
    .update(
      JSON.stringify({
        link: { id: link.id, projectId: link.projectId, fromId: link.fromId, toId: link.toId, kind: link.kind, createdAt: link.createdAt, createdBy: link.createdBy },
        end: { itemId: end.itemId, projectId: end.projectId, ref: end.ref, title: end.title, stateLabel: end.stateLabel, category: end.category, deleted: end.deleted, computedAt: null },
      }),
      'utf8',
    )
    .digest('hex');
}

/**
 * Charge D8 de l'extrémité de remplacement d'une cible `links.to_id`, calculée **au point** dans la session
 * donnée (gel §D8) : référence, titre, libellé et catégorie de l'état dans la méthode du projet cible,
 * suppression logique, `computedAt` de service ; jamais de nom ni de statut de projet, de type ni de dates.
 * `null` : objet absent ou méthode de son projet illisible (anomalie du point — la complétude D1 refuse alors
 * l'état réduit et le tirage ne sert pas de document).
 */
export function linkEndCharge(session: WorkspaceSession, itemId: string): LinkEnd | null {
  try {
    const row = session.db.get<{ id: string; project_id: string; ref: string; title: string; state: string | null; type_key: string; deleted_at: string | null }>(
      'SELECT id, project_id, ref, title, state, type_key, deleted_at FROM items WHERE id = ?',
      itemId,
    );
    if (!row) return null;
    const workflow = findWorkflow(session.projects.methodOf(session.projects.get(row.project_id)), row.type_key);
    const state = findState(workflow, row.state);
    return {
      itemId: row.id,
      projectId: row.project_id,
      ref: row.ref,
      title: row.title,
      stateLabel: state?.label ?? null,
      category: state?.category ?? null,
      deleted: row.deleted_at !== null,
      computedAt: session.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Port `linkEnds` du point (REP-20261008-2130 point 5 — écart borné consigné : le fichier du module noyau qui
 * fournira ce port est attribué à COORD ; tant qu'aucun module ne le déclare, le calcul équivalent de
 * `linkEndCharge` fait office — même session, même charge). Une charge qui ne désigne pas l'objet demandé est
 * rejetée (D4 : `link_ends.item_id` est l'identifiant réel — au gain du droit, `to_id` le désigne déjà).
 */
export function linkEndOf(modules: readonly { linkEnds?: LinkEndPorts | undefined }[], session: WorkspaceSession, itemId: string): LinkEnd | null {
  const port = modules.find((m) => m.linkEnds)?.linkEnds ?? null;
  const end = port ? port.linkEnd(session, itemId) : linkEndCharge(session, itemId);
  return end !== null && end.itemId === itemId ? end : null;
}
