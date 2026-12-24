/**
 * Relevé d'un agenda Google (D-587) proposé par l'agenda entrant existant, comme celui d'Outlook : la lecture vient du port
 * (`agenda-port.ts`), le reste de `agenda-reading.ts`. Rien n'est écrit chez Google.
 */
import { toReadingEvent } from '../../../../core/connectors/google/events';
import type { M365AgendaReading } from '../../../../core/contracts/api/connectors';
import type { GoogleCalendar } from '../../../../core/contracts/api/connectors-google';
import { addDays } from '../../../../core/domain/dates';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { checkAgendaReading, proposeAgendaReading, type AgendaReadingInput } from '../agenda-reading';
import { googleAccounts } from './account';
import { googleAgendaPort, readGoogleEvents } from './agenda-port';

const SOURCE = { name: 'Google', prodId: '-//Project OS//Releve Google Agenda//FR' };

export const googleCalendars = (s: WorkspaceSession, secrets: SecretStore, id: string): Promise<GoogleCalendar[]> => googleAgendaPort(s, secrets, id).calendars();

export async function googleAgenda(s: WorkspaceSession, secrets: SecretStore, p: AgendaReadingInput & { id: string; calendarId: string }): Promise<M365AgendaReading> {
  const checked = checkAgendaReading(s, p, SOURCE);
  const accounts = googleAccounts(s, secrets);
  const account = await accounts.using(p.id, 'agenda-read');
  // Dernier jour compris, comme pour Outlook ; la borne haute du port est exclusive.
  const { read, timeZone } = await readGoogleEvents(accounts, p.id, { calendarId: p.calendarId, from: p.from, to: addDays(p.to, 1) });
  const events = [];
  const problems: string[] = [];
  for (const x of read) {
    if (x.event) events.push(toReadingEvent(x.raw, x.event));
    else if (problems.length < 50) problems.push('Ignoré : un événement sans identifiant ou sans dates lisibles.');
  }
  // Project OS n'envoie pas d'invitation par Google : aucun événement n'est déjà relié à une réunion.
  return proposeAgendaReading(s, secrets, p, SOURCE, { ...checked, calendarName: `Agenda Google — ${account.username ?? account.label}`, timeZone, events, problems, linkedUids: new Set(), linkedIds: new Set() });
}
