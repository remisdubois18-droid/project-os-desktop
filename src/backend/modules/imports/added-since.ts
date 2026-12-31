/**
 * Travail ajouté depuis un import sur les éléments qu'il a créés (D-1442). Rien de tout cela ne change la révision d'un élément : « Annuler ce
 * lot » reste possible et l'emporte à la corbeille avec lui, à condition de le dire d'abord. Lecture par projet : la liste des lots n'en refait
 * pas une par lot.
 */
import { plural } from '../../../core/domain/text';
import type { Db } from '../../db/sqlite';

export interface AddedSince {
  /** Ce qui part avec les éléments : « 3 commentaires », « 1 son », « 4 h de temps passé ». */
  added: string[];
  /** Sous-éléments créés depuis : ils restent, sans leur élément parent. */
  detached: number;
}

type Counted = { id: string; n: number };

/** Avancement et dates imposées : écrits sur l'élément sans changer sa révision (un autre changement empêche déjà l'annulation). */
const DATED = ['percentComplete', 'actualStart', 'actualEnd', 'constraintType', 'constraintDate', 'deadline', 'startHalf', 'endHalf'];

/** Lecteur d'un projet : `created` et `ownLinks` viennent du lot. */
export function additionsOf(db: Db, projectId: string): (batchId: string, created: ReadonlySet<string>, ownLinks: readonly string[]) => AddedSince {
  const per = (sql: string) => db.all<Counted>(sql, projectId);
  let read: { comments: Counted[]; files: Counted[]; lines: Counted[]; sounds: Counted[]; texts: Counted[]; minutes: Counted[]; time: (Counted & { unit: string })[]; links: { id: string; a: string; b: string }[]; children: { id: string; parent: string }[] } | null = null;
  const load = () =>
    (read ??= {
      // Écrit au même instant que l'élément : repris du fichier par l'import lui-même, pas ajouté depuis.
      comments: per('SELECT c.item_id AS id, COUNT(*) AS n FROM card_comments c JOIN items i ON i.id = c.item_id WHERE c.project_id = ? AND c.deleted_at IS NULL AND c.created_at <> i.created_at GROUP BY c.item_id'),
      files: db.all(
        `SELECT f.item_id AS id, COUNT(*) AS n FROM card_files f JOIN items i ON i.id = f.item_id WHERE f.project_id = ? AND f.added_at <> i.created_at GROUP BY f.item_id
         UNION ALL SELECT a.meeting_id, COUNT(*) FROM meeting_attachments a JOIN items i ON i.id = a.meeting_id WHERE i.project_id = ? GROUP BY a.meeting_id`,
        projectId,
        projectId,
      ),
      sounds: per("SELECT meeting_id AS id, COUNT(*) AS n FROM recordings WHERE project_id = ? AND audio_deleted_at IS NULL AND (source_kind IS NULL OR source_kind <> 'transcript') GROUP BY meeting_id"),
      texts: per('SELECT meeting_id AS id, COUNT(DISTINCT recording_id) AS n FROM recording_transcripts WHERE project_id = ? AND deleted_at IS NULL GROUP BY meeting_id'),
      minutes: per('SELECT m.meeting_id AS id, 1 AS n FROM meeting_minutes m JOIN items i ON i.id = m.meeting_id WHERE i.project_id = ? GROUP BY m.meeting_id'),
      lines: per('SELECT c.item_id AS id, COUNT(*) AS n FROM checklist_items c JOIN items i ON i.id = c.item_id WHERE c.project_id = ? AND c.created_at <> i.created_at GROUP BY c.item_id'),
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
    // Saisis depuis, et encore là : une valeur saisie puis vidée n'est pas du travail perdu.
    const progress = Number(
      db.get<{ n: number }>(
        `SELECT COUNT(DISTINCT i.id) AS n FROM import_rows r JOIN items i ON i.id = r.item_id JOIN events e ON e.entity_id = i.id
         WHERE r.batch_id = ? AND r.outcome = 'created' AND e.entity_kind = 'item' AND e.action = 'updated' AND e.correlation_id IS NOT r.batch_id
           AND (i.percent_complete <> 0 OR i.actual_start IS NOT NULL OR i.actual_end IS NOT NULL OR i.constraint_type IS NOT NULL OR i.deadline IS NOT NULL OR i.start_half <> 0 OR i.end_half <> 0)
           AND (${DATED.map((field) => `e.changes LIKE '%"${field}"%'`).join(' OR ')})`,
        batchId,
      )!.n,
    );
    const counts: [number, string, string][] = [
      [sum(all.comments), 'commentaire', 'commentaires'],
      [sum(all.files), 'pièce jointe', 'pièces jointes'],
      [sum(all.lines), 'ligne de liste à cocher', 'lignes de listes à cocher'],
      [all.links.filter((l) => !own.has(l.id) && (created.has(l.a) || created.has(l.b))).length, 'lien', 'liens'],
      [progress, 'tâche avec un avancement ou une date imposée', 'tâches avec un avancement ou une date imposée'],
      [sum(all.sounds), 'son', 'sons'],
      [sum(all.texts), 'transcription', 'transcriptions'],
      [sum(all.minutes), 'compte rendu', 'comptes rendus'],
    ];
    return {
      added: [...counts.flatMap(([n, one, many]) => (n > 0 ? [plural(n, one, many)] : [])), ...[...time].map(([unit, n]) => `${String(Math.round(n * 100) / 100).replace('.', ',')} ${unit} de temps passé`)],
      detached: all.children.filter((c) => created.has(c.parent) && !created.has(c.id)).length,
    };
  };
}
