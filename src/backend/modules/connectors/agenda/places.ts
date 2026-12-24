/** Agenda dans les deux sens (D-586) : un même agenda CalDAV n'est jamais tenu à la fois par un export et par une liaison. */
import type { AgendaServer } from '../../../../core/contracts/api/connectors-agenda';
import type { Db } from '../../../db/sqlite';
import { parseJson } from '../../../util/json';

/** Origine et chemin d'un agenda, sans « / » final ; `null` : adresse illisible. */
export function calendarPlace(url: string, calendarId = ''): string | null {
  try {
    const u = new URL(calendarId, url.trim());
    return `${u.origin}${decodeURI(u.pathname).replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

/** Liaison qui tient un agenda : son nom et son projet, peut-être supprimé (`trashed.ts`). */
export interface AgendaHolder {
  label: string;
  project_id: string;
}

/** Liaison dans les deux sens qui tient cet agenda, tous projets confondus. */
export function twoWayAgendaAt(db: Db, url: string): AgendaHolder | null {
  const place = calendarPlace(url);
  const rows = db.all<AgendaHolder & { server: string | null; calendar_id: string }>("SELECT label, project_id, server, calendar_id FROM connector_agenda_connections WHERE provider = 'caldav' AND archived_at IS NULL");
  return rows.find((r) => place !== null && calendarPlace(parseJson<Partial<AgendaServer>>(r.server ?? '{}', {}).url ?? '', r.calendar_id) === place) ?? null;
}

/** Connexion d'agenda sortant qui écrit dans cet agenda. */
export function outgoingAgendaAt(db: Db, url: string, calendarId: string): AgendaHolder | null {
  const place = calendarPlace(url, calendarId);
  const rows = db.all<AgendaHolder & { file_path: string; remote: string | null }>("SELECT label, project_id, file_path, remote FROM connector_connections WHERE kind = 'calendar' AND transport = 'webdav' AND archived_at IS NULL");
  return rows.find((r) => place !== null && parseJson<{ kind?: unknown }>(r.remote ?? '{}', {}).kind === 'caldav' && calendarPlace(r.file_path) === place) ?? null;
}
