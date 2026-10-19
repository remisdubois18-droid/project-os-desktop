/**
 * Entrée de catalogue : agenda par fichier ICS local. Rangement par outil (tranche CF0) ; la capacité d'import entrant
 * (agenda ICS entrant local, confirmé à chaque synchronisation) est désormais déclarée : elle existait sans être dite.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const fileCalendarEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'file-calendar',
    label: 'Agenda (fichier ICS)',
    family: 'Agendas',
    standard: 'iCalendar (RFC 5545)',
    transport: 'file',
    capabilities: [
      'export (Project OS maître)',
      'import (entrant) : événements d’un fichier ICS de ce poste, confirmation de chaque synchronisation',
      'objets : échéances, jalons, réunions',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors.test.ts',
  },
];
