/**
 * Saisies pas encore enregistrées, mises à l'abri avant le verrouillage de l'espace (FDP-04, D-465). Table propre au poste, dans la
 * base chiffrée : rien n'est écrit dans les objets du projet, ni au Journal ; la personne reprend ou écarte à la réouverture.
 * Même place et mêmes règles que les copies de secours des réunions (`meeting_unsaved_copies`, SAP-01).
 */
import type { UiResults, UnsavedCopy, UnsavedField } from '../../../core/contracts/api/ui';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  place: string;
  route: string | null;
  fields: string;
  created_at: string;
}

export function keepUnsaved(s: WorkspaceSession, p: { place: string; route: Record<string, string> | null; projectId: string | null; fields: UnsavedField[] }): UiResults['ui.keepUnsaved'] {
  const id = newId();
  s.tx(() =>
    s.db.run(
      'INSERT INTO ui_unsaved_copies (id, project_id, place, route, fields, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      p.projectId,
      p.place,
      p.route ? JSON.stringify(p.route) : null,
      JSON.stringify(p.fields),
      s.now(),
    ),
  );
  return { id };
}

export function unsavedCopies(s: WorkspaceSession): UnsavedCopy[] {
  return s.db.all<Row>('SELECT id, place, route, fields, created_at FROM ui_unsaved_copies ORDER BY created_at DESC, rowid DESC').map((r) => ({
    id: r.id,
    place: r.place,
    route: r.route ? (JSON.parse(r.route) as Record<string, string>) : null,
    fields: JSON.parse(r.fields) as UnsavedField[],
    at: r.created_at,
  }));
}

export function discardUnsaved(s: WorkspaceSession, id: string): null {
  s.tx(() => s.db.run('DELETE FROM ui_unsaved_copies WHERE id = ?', id));
  return null;
}
