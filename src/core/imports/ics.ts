/** Adaptation du lecteur iCalendar partagé vers le pipeline d'import tabulaire ; aucun second parseur. */
import { parseIcs } from '../connectors/ics';
import type { CsvTable } from './csv';

export function icsTable(text: string): { table: CsvTable; problems: string[] } {
  const parsed = parseIcs(text);
  const recurring = parsed.events.some((event) => event.recurring) || /(?:^|\r?\n)(?:EXRULE|EXDATE|RECURRENCE-ID)[;:]/i.test(text);
  return {
    table: {
      headers: ['UID', 'Titre', 'Description', 'Début', 'Heure', 'Fuseau', 'Fin exclusive (journée entière)', 'État', 'Catégories'],
      headerLine: 1,
      emptyLines: 0,
      issues: [],
      rows: parsed.events.map((event, index) => ({
        line: index + 2,
        cells: [event.uid, event.summary, event.description, event.date, event.time ?? '', event.timeZone ?? '', event.endDate ?? '', event.status ?? '', event.categories.join('; ')],
        issue: null,
      })),
    },
    problems: [...parsed.problems, ...(recurring ? ['Cet agenda contient des récurrences : import refusé pour éviter de perdre leurs occurrences. Exportez des événements individuels avant de les importer.'] : [])],
  };
}
