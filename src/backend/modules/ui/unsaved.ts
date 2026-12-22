/**
 * Saisies pas encore enregistrées, mises à l'abri avant le verrouillage de l'espace (FDP-04, D-465). Table propre au poste, dans la
 * base chiffrée : rien n'est écrit dans les objets du projet, ni au Journal ; la personne reprend ou écarte à la réouverture.
 * Même place et mêmes règles que les copies de secours des réunions (`meeting_unsaved_copies`, SAP-01).
 *
 * V-08 : la base peut être ouverte par une autre personne, ou depuis un autre poste. Une saisie porte donc son auteur (le profil du
 * poste, V1 sans comptes) et le poste où elle a été tapée. Son contenu n'est rendu qu'à cette personne sur ce poste ; ailleurs, seul le
 * fait qu'elle attend est rendu. La même personne, sur un autre poste (ordinateur changé ou renommé), peut la reprendre d'un geste.
 * Une saisie gardée avant cette règle n'a pas d'auteur : elle reste rendue à tous, pour ne pas être perdue.
 */
import type { UiResults, UnsavedCopy, UnsavedField, UnsavedWaiting } from '../../../core/contracts/api/ui';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  place: string;
  route: string | null;
  fields: string;
  created_at: string;
  kept_by: string | null;
}

export function keepUnsaved(
  s: WorkspaceSession,
  station: string,
  p: { place: string; route: Record<string, string> | null; projectId: string | null; fields: UnsavedField[] },
): UiResults['ui.keepUnsaved'] {
  const id = newId();
  s.tx(() =>
    s.db.run(
      'INSERT INTO ui_unsaved_copies (id, project_id, place, route, fields, created_at, kept_by, kept_by_name, station_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      p.projectId,
      p.place,
      p.route ? JSON.stringify(p.route) : null,
      JSON.stringify(p.fields),
      s.now(),
      s.actor.id,
      s.actor.name,
      station,
    ),
  );
  return { id };
}

/** Saisies à proposer ici : celles de cette personne sur ce poste, et celles d'avant V-08, sans auteur. */
export function unsavedCopies(s: WorkspaceSession, station: string): UnsavedCopy[] {
  return s.db
    .all<Row>(
      `SELECT id, place, route, fields, created_at, kept_by FROM ui_unsaved_copies
       WHERE kept_by IS NULL OR (kept_by = ? AND station_id = ?) ORDER BY created_at DESC, rowid DESC`,
      s.actor.id,
      station,
    )
    .map((r) => ({
      id: r.id,
      place: r.place,
      route: r.route ? (JSON.parse(r.route) as Record<string, string>) : null,
      fields: JSON.parse(r.fields) as UnsavedField[],
      at: r.created_at,
      authorKnown: r.kept_by !== null,
    }));
}

/** Saisies qui attendent quelqu'un d'autre, ou la même personne sur un autre poste : jamais leur contenu, ni l'écran d'où elles viennent. */
export function unsavedWaiting(s: WorkspaceSession, station: string): UnsavedWaiting[] {
  return s.db
    .all<{ id: string; kept_by: string; kept_by_name: string; created_at: string }>(
      `SELECT id, kept_by, kept_by_name, created_at FROM ui_unsaved_copies
       WHERE kept_by IS NOT NULL AND NOT (kept_by = ? AND station_id = ?) ORDER BY created_at DESC, rowid DESC`,
      s.actor.id,
      station,
    )
    .map((r) => ({ id: r.id, person: r.kept_by_name, mine: r.kept_by === s.actor.id, at: r.created_at }));
}

/** Refuse le geste sur la saisie d'une autre personne ; faux si elle n'existe plus. */
function assertOwn(s: WorkspaceSession, id: string): boolean {
  const row = s.db.get<{ kept_by: string | null; kept_by_name: string }>('SELECT kept_by, kept_by_name FROM ui_unsaved_copies WHERE id = ?', id);
  if (row && row.kept_by !== null && row.kept_by !== s.actor.id) {
    throw new PosError('FORBIDDEN', `Ce texte non enregistré appartient à « ${row.kept_by_name} » : rien n’a été changé.`);
  }
  return row !== undefined;
}

/** Reprend sur ce poste une saisie que la même personne a laissée sur un autre. */
export function claimUnsaved(s: WorkspaceSession, station: string, id: string): null {
  s.tx(() => {
    if (!assertOwn(s, id)) throw new PosError('NOT_FOUND', 'Ce texte n’attend plus : il a déjà été repris ou supprimé.');
    s.db.run('UPDATE ui_unsaved_copies SET station_id = ? WHERE id = ? AND kept_by IS NOT NULL', station, id);
  });
  return null;
}

export function discardUnsaved(s: WorkspaceSession, id: string): null {
  s.tx(() => {
    if (assertOwn(s, id)) s.db.run('DELETE FROM ui_unsaved_copies WHERE id = ?', id);
  });
  return null;
}
