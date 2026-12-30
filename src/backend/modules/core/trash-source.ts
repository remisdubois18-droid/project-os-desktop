/**
 * Corbeille du noyau (D-326) : les éléments supprimés depuis leur fiche (`items.deleted_at`), et leur suppression définitive.
 *
 * Effacé avec un élément : sa ligne, ses liens (dans les deux sens) et leurs extrémités calculées (`link_ends`), les propositions qui
 * le visent, en sont la source ou l'ont créé, sa trace dans les instantanés des références (`project_baselines.snapshot`) et des
 * migrations de méthode (`project_migrations.snapshot`). Une référence prise pour une demande de changement effacée garde sa ligne,
 * sans demande (`change_id` vidé). Un enfant encore vivant perd son parent (rattaché à la racine), avec un événement sans contenu effacé.
 * La restauration reste `items.restore` (révision exigée, règles de la fiche) : aucun `restore` ici.
 */
import { findType } from '../../../core/domain/method-model';
import { scrubPurgedJson, type TrashEntry } from '../../../core/trash';
import type { WorkspaceSession } from '../../workspace/session';
import type { PurgeOwned, TrashSource } from '../types';

/** Liste passée en une seule valeur (D-1322) : SQLite refuse une question de plus de 32 766 valeurs, et une corbeille n'a pas de taille maximale. */
const LISTED = '(SELECT value FROM json_each(?))';

export const coreItemTrashSource: TrashSource = {
  kind: 'item',
  list(s: WorkspaceSession, projectId: string): TrashEntry[] {
    const project = s.projects.get(projectId);
    const def = s.projects.methodOf(project);
    return s.db
      .all<{ id: string; ref: string; title: string; type_key: string; deleted_at: string; updated_by: string }>(
        'SELECT id, ref, title, type_key, deleted_at, updated_by FROM items WHERE project_id = ? AND deleted_at IS NOT NULL',
        projectId,
      )
      .map((r) => ({
        kind: 'item' as const,
        id: r.id,
        projectId,
        ref: r.ref,
        title: r.title,
        typeLabel: findType(def, r.type_key)?.label ?? r.type_key,
        deletedAt: r.deleted_at,
        deletedBy: r.updated_by,
      }));
  },
  purge(s: WorkspaceSession, projectId: string, ids: readonly string[]): PurgeOwned {
    const db = s.db;
    const set = new Set(ids);
    const entityIds: string[] = [];
    const all = JSON.stringify(ids);
    // Liens dans les deux sens, et leurs extrémités calculées.
    const links = db.all<{ id: string }>(`SELECT id FROM links WHERE from_id IN ${LISTED} OR to_id IN ${LISTED}`, all, all).map((r) => r.id);
    entityIds.push(...links);
    if (links.length > 0) db.run(`DELETE FROM link_ends WHERE link_id IN ${LISTED}`, JSON.stringify(links));
    db.run(`DELETE FROM link_ends WHERE item_id IN ${LISTED}`, all);
    if (links.length > 0) db.run(`DELETE FROM links WHERE id IN ${LISTED}`, JSON.stringify(links));
    // Propositions qui visent l'élément, en sont la source ou l'ont créé (leur charge porte son texte).
    const proposals = db
      .all<{ id: string }>(`SELECT id FROM proposals WHERE target_item_id IN ${LISTED} OR result_item_id IN ${LISTED} OR source_id IN ${LISTED}`, all, all, all)
      .map((r) => r.id);
    entityIds.push(...proposals);
    if (proposals.length > 0) db.run(`DELETE FROM proposals WHERE id IN ${LISTED}`, JSON.stringify(proposals));
    // Instantanés des références et des migrations de méthode.
    db.run(`UPDATE project_baselines SET change_id = NULL WHERE change_id IN ${LISTED}`, all);
    for (const b of db.all<{ id: string; snapshot: string }>('SELECT id, snapshot FROM project_baselines WHERE project_id = ?', projectId)) {
      const next = scrubPurgedJson(b.snapshot, set);
      if (next !== null) db.run('UPDATE project_baselines SET snapshot = ? WHERE id = ?', next, b.id);
    }
    for (const r of db.all<{ id: string; snapshot: string }>('SELECT id, snapshot FROM project_migrations WHERE project_id = ?', projectId)) {
      const next = scrubPurgedJson(r.snapshot, set);
      if (next !== null) db.run('UPDATE project_migrations SET snapshot = ? WHERE id = ?', next, r.id);
    }
    // Enfants vivants (ou en corbeille, non effacés) : rattachés à la racine.
    const children = db.all<{ id: string; ref: string }>(`SELECT id, ref FROM items WHERE parent_id IN ${LISTED}`, all).filter((c) => !set.has(c.id));
    for (const c of children) {
      db.run('UPDATE items SET parent_id = NULL, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', s.now(), s.actor.name, c.id);
      s.record({ projectId, entityKind: 'item', entityId: c.id, action: 'updated', data: { ref: c.ref, summary: `${c.ref} rattaché à la racine : son parent a été supprimé définitivement` } });
    }
    db.run(`DELETE FROM items WHERE id IN ${LISTED}`, all);
    return { entityIds };
  },
};
