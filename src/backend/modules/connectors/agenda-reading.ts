/**
 * Relevé d'agenda d'un compte (Outlook, Google) proposé par **l'agenda entrant existant** : ce que les services partagent
 * (sorti de `microsoft/service.ts` par D-587, comportement inchangé). Le service lit ses événements ; ce module contrôle la
 * demande avant tout réseau, écrit le relevé `.ics` choisi par la personne, crée la connexion d'agenda entrant au premier
 * relevé et rend son analyse, où **aucun** événement nouveau n'est retenu d'office.
 */
import { extname, isAbsolute } from 'node:path';
import { CONNECTOR_MAX_BYTES, type IncomingCalendarConfig, type M365AgendaEntry, type M365AgendaReading, type SyncChoices } from '../../../core/contracts/api/connectors';
import type { Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { graphEventsToIcs, selectAgendaEvents, type GraphEvent } from '../../../core/connectors/microsoft/events';
import { addDays } from '../../../core/domain/dates';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { plural } from '../../../core/domain/text';
import type { SecretStore } from '../../app/secrets';
import { existsSync, readFileSync, statSync } from '../../util/fs';
import { writeFileAtomic } from '../../util/files';
import { isWithinDirectory } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';
import { ConnectorService } from './service';

const AGENDA_MAX_DAYS = 366;

export interface AgendaReadingInput {
  projectId: string;
  from: string;
  to: string;
  filePath: string;
  typeKey?: string | undefined;
  includeSensitive?: boolean | undefined;
}

/** Service lu : son nom dans les phrases, et la marque (`PRODID`) de ses relevés. */
export interface AgendaReadingSource {
  name: string;
  prodId: string;
}

/** Emplacement du relevé : hors de l'espace ; un fichier existant n'est remplacé que s'il est un relevé écrit ici (`PRODID`). */
function assertReplaceable(s: WorkspaceSession, filePath: string, source: AgendaReadingSource): void {
  if (isWithinDirectory(s.info.directory, filePath)) throw new PosError('VALIDATION', 'Le relevé d’agenda doit être hors du dossier de l’Espace de travail (celui-ci est géré par Project OS).');
  if (!existsSync(filePath)) return;
  const st = statSync(filePath);
  if (!st.isFile() || st.size > CONNECTOR_MAX_BYTES || !readFileSync(filePath, 'utf8').includes(`PRODID:${source.prodId}`)) {
    throw new PosError('CONFLICT', `Ce fichier existe et n’a pas été écrit par Project OS comme relevé d’agenda ${source.name} : il n’est pas remplacé. Choisissez un autre nom.`);
  }
}

/** Contrôles sans réseau : période, projet, type, fichier. */
export function checkAgendaReading(s: WorkspaceSession, p: AgendaReadingInput, source: AgendaReadingSource): { project: Project; type: ObjectTypeDef } {
  const days = (Date.parse(`${p.to}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(days) || addDays(p.from, 0) !== p.from || addDays(p.to, 0) !== p.to) throw new PosError('VALIDATION', 'Période invalide : dates AAAA-MM-JJ attendues.');
  if (days < 0) throw new PosError('VALIDATION', 'Période invalide : la fin précède le début.');
  if (days >= AGENDA_MAX_DAYS) throw new PosError('VALIDATION', `Période trop longue : ${AGENDA_MAX_DAYS} jours au plus.`);
  const project = s.projects.get(p.projectId);
  s.projects.assertWritable(project);
  const def = s.projects.methodOf(project);
  const type = p.typeKey ? findType(def, p.typeKey) : typesWithTrait(def, 'meeting')[0];
  if (!type || !type.traits.includes('meeting')) throw new PosError('VALIDATION', p.typeKey ? `Le type « ${p.typeKey} » n’est pas un type de réunion de la méthode du projet.` : 'La méthode de ce projet n’a pas de type de réunion : les événements ne peuvent pas y être proposés comme réunions.');
  if (!isAbsolute(p.filePath) || extname(p.filePath).toLowerCase() !== '.ics') throw new PosError('VALIDATION', 'Choisissez l’emplacement du relevé d’agenda : un fichier .ics (chemin complet).');
  assertReplaceable(s, p.filePath, source);
  return { project, type };
}

/** Relevé écrit puis proposé par l'agenda entrant. `problems` : événements illisibles déjà écartés par le service. */
export async function proposeAgendaReading(
  s: WorkspaceSession,
  secrets: SecretStore,
  p: AgendaReadingInput,
  source: AgendaReadingSource,
  read: { project: Project; type: ObjectTypeDef; calendarName: string; timeZone: string; events: readonly GraphEvent[]; problems: string[]; linkedUids: ReadonlySet<string>; linkedIds: ReadonlySet<string> },
): Promise<M365AgendaReading> {
  const { project, type, problems } = read;
  const skipped = problems.length;
  // Tri avant toute écriture : les événements privés, personnels ou confidentiels ne sont ni écrits ni rendus (sauf demande
  // explicite) ; un événement créé par une invitation envoyée depuis une réunion du projet n'est pas reproposé.
  const selected = selectAgendaEvents(read.events, { includeSensitive: p.includeSensitive === true, linkedUids: read.linkedUids, linkedIds: read.linkedIds });
  const built = graphEventsToIcs({ calendarName: read.calendarName, events: selected.kept, stamp: s.now(), prodId: source.prodId });
  if (built.duplicates) problems.push(`${plural(built.duplicates, 'événement en double ignoré', 'événements en double ignorés')} (même identifiant).`);
  if (Buffer.byteLength(built.ics, 'utf8') > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', 'Le relevé de cette période dépasse la taille maximale d’un agenda : réduisez la période. Rien n’a été écrit.');
  // Le fichier a pu changer pendant la lecture de l'agenda : contrôles refaits juste avant l'écriture.
  assertReplaceable(s, p.filePath, source);
  writeFileAtomic(p.filePath, built.ics, { failure: 'Le relevé d’agenda n’a pas pu être écrit.' });

  // Suite par l'agenda entrant existant : connexion du fichier (créée au premier relevé), analyse sans écriture.
  const svc = s.service('connectors', (x) => new ConnectorService(x, secrets));
  let connection = svc.list({ projectId: project.id }).find((c) => c.kind === 'calendar' && c.transport === 'file' && c.filePath === p.filePath && c.calendar?.direction === 'incoming');
  const created = !connection;
  if (!connection) {
    const fields: IncomingCalendarConfig['fields'] = [{ target: 'title', column: 'Titre' }];
    if (type.roles?.date) fields.push({ target: `field:${type.roles.date}`, column: 'Début' });
    if (type.roles?.description) fields.push({ target: `field:${type.roles.description}`, column: 'Description' });
    connection = svc.create({ projectId: project.id, kind: 'calendar', label: read.calendarName.slice(0, 200), filePath: p.filePath, calendar: { direction: 'incoming', typeKey: type.key, fields } });
  }
  // Aucun événement nouveau n'est retenu d'office : chaque ligne qui créerait une réunion est proposée « ne pas
  // ajouter », et l'analyse rendue (donc son empreinte) porte ces choix. La personne retient ligne à ligne.
  const first = await svc.analyseAny(connection.id, {});
  const choices: SyncChoices = { rows: Object.fromEntries(first.rows.filter((x) => x.allowed.includes('create') && x.allowed.includes('skip')).map((x) => [x.id, 'skip' as const])) };
  const analysis = await svc.analyseAny(connection.id, choices);
  // Date et heure de chaque événement, rapprochées de sa ligne d'analyse : n-ième événement du fichier = n-ième ligne
  // de données (la ligne 1 porte les en-têtes) ; sans titre identique, pas de rapprochement (jamais deviné).
  const byLine = new Map(analysis.rows.filter((x) => x.line !== null).map((x) => [x.line!, x]));
  const entries: M365AgendaEntry[] = built.writtenEvents.map((e, i) => {
    const row = byLine.get(i + 2);
    return { rowId: row && row.title === (e.subject || '(sans objet)') ? row.id : null, subject: e.subject, start: e.start, end: e.end, allDay: e.allDay, cancelled: e.cancelled, sensitivity: e.sensitivity };
  });
  return { filePath: p.filePath, from: p.from, to: p.to, timeZone: read.timeZone, events: built.written, skipped, withheld: selected.withheld, alreadyInProject: selected.linked, problems, entries, connectionId: connection.id, created, choices, analysis };
}
