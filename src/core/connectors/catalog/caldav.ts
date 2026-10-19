/** Entrée de catalogue : agenda CalDAV. Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const caldavEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'caldav',
    label: 'Agenda CalDAV',
    family: 'Agendas',
    standard: 'CalDAV (RFC 4791) : PROPFIND, GET, PUT et DELETE conditionnels (ETag)',
    transport: 'network',
    capabilities: [
      'agenda : export (Project OS maître), un événement par ressource ; échéances, jalons, réunions',
      'lecture : événements modifiés dans l’agenda et événements d’autres sources signalés, jamais modifiés ni supprimés ; aucun objet créé',
      'conflits : modification concurrente détectée (ETag), jamais écrasée ; écritures d’un passage défaites en cas d’échec',
      'authentification : aucune, mot de passe d’application (Basic) ou jeton',
      'limites : collection réservée à la connexion ; serveur sans ETag refusé ; récurrences lues à la première occurrence',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-caldav.test.ts',
  },
];
