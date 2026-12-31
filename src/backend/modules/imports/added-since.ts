/**
 * Travail ajouté depuis un import sur les éléments qu'il a créés (D-1442). Rien de tout cela ne change la révision d'un élément : « Annuler ce
 * lot » reste possible et l'emporte à la corbeille avec lui, à condition de le dire d'abord. Lecture par projet : la liste des lots n'en refait
 * pas une par lot.
 */
import { plural } from '../../../core/domain/text';
import type { Db } from '../../db/sqlite';

export interface AddedSince {
  /** Ce qui part avec les éléments : « 3 commentaires », « 4 h de temps passé ». */
  added: string[];
  /** Sous-éléments créés depuis : ils restent, sans leur élément parent. */
  detached: number;
}

type Counted = { id: string; n: number };

/** Lecteur d'un projet : `created` et `ownLinks` viennent du lot. */
export function additionsOf(db: Db, projectId: string): (batchId: string, created: ReadonlySet<string>, ownLinks: readonly string[]) => AddedSince {
  const per = (sql: string) => db.all<Counted>(sql, projectId);
  let read: { comments: Counted[]; files: Counted[]; lines: Counted[]; time: (Counted & { unit: string })[]; links: { id: string; a: string; b: string }[]; children: { id: string; parent: string }[] } | null = null;
  const load = () =>
    (read ??= {
      comments: per('SELECT item_id AS id, COUNT(*) AS n FROM card_comments WHERE project_id = ? AND deleted_at IS NULL GROUP BY item_id'),
      files: per('SELECT item_id AS id, COUNT(*) AS n FROM card_files WHERE project_id = ? GROUP BY item_id'),
      lines: per('SELECT item_id AS id, COUNT(*) AS n FROM checklist_items WHERE project_id = ? GROUP BY item_id'),
      time: db.all('SELECT item_id AS id, unit, SUM(quantity) AS n FROM timesheets_entries WHERE project_id = ? GROUP BY item_id, unit', projectId),
      links: db.all('SELECT id, from_id AS a, to_id AS b FROM links WHERE project_id = ?', projectId),
      children: db.all('SELECT id, parent_id AS parent FROM items WHERE project_id = ? AND parent_id IS NOT NULL AND deleted_at IS NULL', projectId),
    });
  return (batchId, created, ownLinks) => {
    if (created.size === 0) return { added: [], detached: 0 };
    const all = load();
    const sum = (rows: readonly Counted[]) => rows.reduce((n, r) => (created.has(r.id) ? n + Number(r.n) : n), 0);
    const own = new Set(ownLinks);
    const time = new Map<string, number>();
    for (const t of all.time) if (created.has(t.id)) time.set(t.unit, (time.get(t.unit) ?? 0) + Number(t.n));
    // Avancement, dates imposées : écrits sur l'élément sans changer sa révision (un autre changement empêche déjà l'annulation).
    const progress = Number(
      db.get<{ n: number }>(
        `SELECT COUNT(DISTINCT e.entity_id) AS n FROM import_rows r JOIN events e ON e.entity_id = r.item_id
         WHERE r.batch_id = ? AND r.outcome = 'created' AND e.entity_kind = 'item' AND e.action = 'updated' AND e.correlation_id IS NOT r.batch_id`,
        batchId,
      )!.n,
    );
    const counts: [number, string, string][] = [
      [sum(all.comments), 'commentaire', 'commentaires'],
      [sum(all.files), 'pièce jointe', 'pièces jointes'],
      [sum(all.lines), 'ligne de liste à cocher', 'lignes de listes à cocher'],
      [all.links.filter((l) => !own.has(l.id) && (created.has(l.a) || created.has(l.b))).length, 'lien', 'liens'],
      [progress, 'avancement ou date imposée saisis', 'avancements ou dates imposées saisis'],
    ];
    return {
      added: [...counts.flatMap(([n, one, many]) => (n > 0 ? [plural(n, one, many)] : [])), ...[...time].map(([unit, n]) => `${String(Math.round(n * 100) / 100).replace('.', ',')} ${unit} de temps passé`)],
      detached: all.children.filter((c) => created.has(c.parent) && !created.has(c.id)).length,
    };
  };
}
