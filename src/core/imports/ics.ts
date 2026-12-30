/** Adaptation du lecteur iCalendar partagé vers le pipeline d'import tabulaire ; aucun second parseur. */
import { parseIcs, type IcsAside, type ParsedEvent } from '../connectors/ics';
import type { CsvTable } from './csv';

const tableOf = (events: readonly ParsedEvent[]): CsvTable => ({
  headers: ['UID', 'Titre', 'Description', 'Début', 'Heure', 'Fuseau', 'Fin exclusive (journée entière)', 'État', 'Catégories', 'Fin (date-heure)', 'Heure de fin', 'Fuseau de fin'],
  headerLine: 1,
  emptyLines: 0,
  issues: [],
  rows: events.map((event, index) => ({
    line: index + 2,
    cells: [event.uid, event.summary, event.description, event.date, event.time ?? '', event.timeZone ?? '', event.endTime === null ? event.endDate ?? '' : '', event.status ?? '', event.categories.join('; '), event.endTime !== null ? event.endDate ?? '' : '', event.endTime ?? '', event.endTimeZone ?? ''],
    issue: null,
  })),
});

export function icsTable(text: string): { table: CsvTable; problems: string[] } {
  const parsed = parseIcs(text);
  // Le lecteur partagé reconnaît les propriétés dépliées dans VEVENT seulement :
  // les règles du fuseau VTIMEZONE ne rendent pas ses événements récurrents.
  const recurring = parsed.events.some((event) => event.recurring);
  return {
    table: tableOf(parsed.events),
    problems: [...parsed.problems, ...(recurring ? ['Cet agenda contient des récurrences : import refusé pour éviter de perdre leurs occurrences. Exportez des événements individuels avant de les importer.'] : [])],
  };
}

/**
 * Lecture d'un agenda entrant relié (D-1021) : un événement que Project OS ne sait pas lire (série, durée, date illisible, identifiant en
 * double) est laissé de côté et nommé, les autres sont lus. Aucun événement lisible : refus, comme pour un fichier abîmé.
 */
export function icsTableReadable(text: string): { table: CsvTable; problems: string[]; aside: IcsAside[] } {
  const parsed = parseIcs(text);
  const out = new Set(parsed.aside.map((x) => x.uid));
  const events = parsed.events.filter((e) => !out.has(e.uid));
  const refused = parsed.blocking.length > 0 || (events.length === 0 && parsed.aside.length > 0);
  return { table: tableOf(events), problems: refused ? icsTable(text).problems : [], aside: refused ? [] : parsed.aside };
}
