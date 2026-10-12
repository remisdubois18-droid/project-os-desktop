/** Adaptation du lecteur iCalendar partagé vers le pipeline d'import tabulaire ; aucun second parseur. */
import { parseIcs } from '../connectors/ics';
import type { CsvTable } from './csv';

export function icsTable(text: string): { table: CsvTable; problems: string[] } {
  const parsed = parseIcs(text);
  // Le lecteur partagé reconnaît les propriétés dépliées dans VEVENT seulement :
  // les règles du fuseau VTIMEZONE ne rendent pas ses événements récurrents.
  const recurring = parsed.events.some((event) => event.recurring);
  return {
    table: {
      headers: ['UID', 'Titre', 'Description', 'Début', 'Heure', 'Fuseau', 'Fin exclusive (journée entière)', 'État', 'Catégories', 'Fin (date-heure)', 'Heure de fin', 'Fuseau de fin'],
      headerLine: 1,
      emptyLines: 0,
      issues: [],
      rows: parsed.events.map((event, index) => ({
        line: index + 2,
        cells: [event.uid, event.summary, event.description, event.date, event.time ?? '', event.timeZone ?? '', event.endTime === null ? event.endDate ?? '' : '', event.status ?? '', event.categories.join('; '), event.endTime !== null ? event.endDate ?? '' : '', event.endTime ?? '', event.endTimeZone ?? ''],
        issue: null,
      })),
    },
    problems: [...parsed.problems, ...(recurring ? ['Cet agenda contient des récurrences : import refusé pour éviter de perdre leurs occurrences. Exportez des événements individuels avant de les importer.'] : [])],
  };
}
