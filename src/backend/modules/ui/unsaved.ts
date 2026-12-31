/**
 * Saisies pas encore enregistrées, mises à l'abri avant le verrouillage de l'espace (FDP-04, D-465). Table propre au poste, dans la
 * base chiffrée : rien n'est écrit dans les objets du projet, ni au Journal ; la personne reprend ou écarte à la réouverture.
 * Même place et mêmes règles que les copies de secours des réunions (`meeting_unsaved_copies`, SAP-01).
 *
 * V-08 : la base peut être ouverte par une autre personne, ou depuis un autre poste. Une saisie porte donc son auteur (le profil du
 * poste, V1 sans comptes) et le poste où elle a été tapée. Son contenu n'est rendu qu'à cette personne sur ce poste ; ailleurs, seul le
 * fait qu'elle attend est rendu. Une autre personne peut la lire ou l'effacer après une confirmation (choix du propriétaire, 22/12/2026) :
 * lire n'écrit rien, effacer passe par la transaction de la session, qui relit le verrou de l'espace. La même personne, sur un autre poste (ordinateur changé ou renommé), peut la reprendre d'un geste.
 * Une saisie gardée avant cette règle n'a pas d'auteur : elle reste rendue à tous, pour ne pas être perdue.
 *
 * D-1400 : une saisie est aussi gardée pendant l'écriture (`running`), refaite toutes les quelques secondes sous le même identifiant, et
 * retirée dès qu'il n'y a plus rien à perdre. Celle qu'on trouve à l'ouverture dit donc que l'application s'est arrêtée brutalement.
 *
 * V-13 : elle garde aussi l'identifiant de la fiche où elle était en cours. Référence, titre et suppression sont relus à chaque lecture :
 * rien n'en est recopié ici, un élément renommé porte son nouveau nom.
 */
import type { UiResults, UnsavedAbout, UnsavedAboutRef, UnsavedCopy, UnsavedField, UnsavedWaiting } from '../../../core/contracts/api/ui';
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
  about_kind: UnsavedAboutRef['kind'] | null;
  about_id: string | null;
  running: number;
}

function aboutOf(s: WorkspaceSession, kind: UnsavedAboutRef['kind'], id: string): UnsavedAbout {
  const gone: UnsavedAbout = { kind, id, state: 'gone', ref: null, title: null, projectId: null };
  if (kind === 'method') {
    const cut = id.lastIndexOf('@');
    const m = s.db.get<{ name: string; version: string }>('SELECT name, version FROM method_versions WHERE method_key = ? AND version = ?', id.slice(0, cut), id.slice(cut + 1));
    return m ? { ...gone, state: 'present', ref: m.version, title: m.name } : gone;
  }
  const i = s.db.get<{ ref: string; title: string; project_id: string; deleted_at: string | null }>('SELECT ref, title, project_id, deleted_at FROM items WHERE id = ?', id);
  return i ? { kind, id, state: i.deleted_at === null ? 'present' : 'trashed', ref: i.ref, title: i.title, projectId: i.project_id } : gone;
}

export function keepUnsaved(
  s: WorkspaceSession,
  station: string,
  p: { id?: string | undefined; running?: boolean | undefined; place: string; route: Record<string, string> | null; projectId: string | null; about?: UnsavedAboutRef | null | undefined; fields: UnsavedField[] },
): UiResults['ui.keepUnsaved'] {
  const id = p.id ?? newId();
  s.tx(() => {
    const known = p.id === undefined ? undefined : s.db.get<{ kept_by: string | null; station_id: string | null }>('SELECT kept_by, station_id FROM ui_unsaved_copies WHERE id = ?', id);
    if (known && (known.kept_by !== s.actor.id || known.station_id !== station)) throw new PosError('FORBIDDEN', 'Cette copie appartient à une autre écriture : rien n’a été changé.');
    s.db.run(
      `INSERT INTO ui_unsaved_copies (id, project_id, place, route, fields, created_at, kept_by, kept_by_name, station_id, about_kind, about_id, running) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET project_id = excluded.project_id, place = excluded.place, route = excluded.route, fields = excluded.fields, created_at = excluded.created_at,
         about_kind = excluded.about_kind, about_id = excluded.about_id, running = excluded.running`,
      id,
      p.projectId,
      p.place,
      p.route ? JSON.stringify(p.route) : null,
      JSON.stringify(p.fields),
      s.now(),
      s.actor.id,
      s.actor.name,
      station,
      p.about?.kind ?? null,
      p.about?.id ?? null,
      p.running ? 1 : 0,
    );
  });
  return { id };
}

const COLUMNS = 'id, place, route, fields, created_at, kept_by, about_kind, about_id, running';

const copyOf = (s: WorkspaceSession, r: Row): UnsavedCopy => ({
  id: r.id,
  place: r.place,
  route: r.route ? (JSON.parse(r.route) as Record<string, string>) : null,
  about: r.about_kind !== null && r.about_id !== null ? aboutOf(s, r.about_kind, r.about_id) : null,
  fields: JSON.parse(r.fields) as UnsavedField[],
  at: r.created_at,
  authorKnown: r.kept_by !== null,
  running: r.running === 1,
});

/** Saisies à proposer ici : celles de cette personne sur ce poste, et celles d'avant V-08, sans auteur. */
export function unsavedCopies(s: WorkspaceSession, station: string): UnsavedCopy[] {
  return s.db
    .all<Row>(
      `SELECT ${COLUMNS} FROM ui_unsaved_copies
       WHERE kept_by IS NULL OR (kept_by = ? AND station_id = ?) ORDER BY created_at DESC, rowid DESC`,
      s.actor.id,
      station,
    )
    .map((r) => copyOf(s, r));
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
    .map((r) => ({ id: r.id, person: r.kept_by_name, by: r.kept_by, mine: r.kept_by === s.actor.id, at: r.created_at }));
}

const noLongerWaiting = () => new PosError('NOT_FOUND', 'Ce texte n’attend plus : il a déjà été repris ou supprimé.');

/** Contenu d'une saisie qui attend quelqu'un d'autre, une fois la lecture confirmée. Aucune écriture : elle reste à son auteur. Refusée sur un poste qui n'a plus le verrou. */
export function readOtherUnsaved(s: WorkspaceSession, id: string): UnsavedCopy {
  s.requireLockOwned();
  const row = s.db.get<Row>(`SELECT ${COLUMNS} FROM ui_unsaved_copies WHERE id = ?`, id);
  if (!row) throw noLongerWaiting();
  return copyOf(s, row);
}

interface Keeper {
  kept_by: string | null;
  kept_by_name: string;
  created_at: string;
}

const keeperOf = (s: WorkspaceSession, id: string): Keeper | undefined => s.db.get<Keeper>('SELECT kept_by, kept_by_name, created_at FROM ui_unsaved_copies WHERE id = ?', id);

const ofOther = (s: WorkspaceSession, k: Keeper): boolean => k.kept_by !== null && k.kept_by !== s.actor.id;

const notYours = (k: Keeper) => new PosError('FORBIDDEN', `Ce texte non enregistré appartient à « ${k.kept_by_name} » : rien n’a été changé.`);

/** Reprend sur ce poste une saisie que la même personne a laissée sur un autre. */
export function claimUnsaved(s: WorkspaceSession, station: string, id: string): null {
  s.tx(() => {
    const keeper = keeperOf(s, id);
    if (!keeper) throw noLongerWaiting();
    if (ofOther(s, keeper)) throw notYours(keeper);
    s.db.run('UPDATE ui_unsaved_copies SET station_id = ? WHERE id = ? AND kept_by IS NOT NULL', station, id);
  });
  return null;
}

/** `confirmedOther` : la suppression du texte d'une autre personne a été confirmée ; elle est inscrite au Journal, sans le texte. */
export function discardUnsaved(s: WorkspaceSession, id: string, confirmedOther: boolean): null {
  s.tx(() => {
    const keeper = keeperOf(s, id);
    if (!keeper) return;
    if (ofOther(s, keeper)) {
      if (!confirmedOther) throw notYours(keeper);
      const person = keeper.kept_by_name;
      s.record({
        projectId: null,
        entityKind: 'workspace',
        entityId: s.info.id,
        action: 'ui.unsaved_discarded',
        data: { person, keptAt: keeper.created_at, summary: `Texte non enregistré de « ${person} » supprimé sans être repris` },
      });
    }
    s.db.run('DELETE FROM ui_unsaved_copies WHERE id = ?', id);
  });
  return null;
}
