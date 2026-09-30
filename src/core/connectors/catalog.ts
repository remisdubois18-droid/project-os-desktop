/**
 * Catalogue des connecteurs d'outils (décisions R-18 et R-26 ; `docs/conception/FOURNISSEURS.md` §4.1) : plateforme
 * extensible, standards d'abord ; chaque entrée déclare ses capacités et son état. **Un connecteur non testé n'est
 * jamais affiché fonctionnel ni choisi** : seul un état testé permet de créer une connexion.
 *
 * Ordre de réalisation (lot P2, choix réversible du chantier) : fichiers par WebDAV d'abord — un standard qui couvre
 * Nextcloud et d'autres serveurs de fichiers, et qui porte sans le changer le moteur existant (tableur d'échange,
 * agenda ICS). Les autres entrées sont « conçues » : décrites, jamais activables.
 */
import { LOCAL_TESTED_LABEL, PROVIDER_STATUS_LABELS, isActivatable, type ProviderStatus } from '../providers/status';

export const CONNECTOR_FAMILIES = ['Messagerie', 'Agendas', 'Fichiers', 'Connaissance', 'Gestion de projet', 'Développement', 'Contacts, annuaires'] as const;
export type ConnectorFamily = (typeof CONNECTOR_FAMILIES)[number];

export interface ConnectorCatalogDescriptor {
  id: string;
  label: string;
  family: ConnectorFamily;
  /** Standard ou API. */
  standard: string;
  /** `file` : fichier local choisi ; `network` : service joint par le réseau. */
  transport: 'file' | 'network';
  /** Capacités déclarées (import, export, synchronisation, conflits, authentification, objets, limites). */
  capabilities: string[];
  status: ProviderStatus;
  /** Test automatisé qui justifie l'état. */
  evidence: string | null;
}

export const CONNECTOR_CATALOG: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'file-spreadsheet',
    label: 'Tableur d’échange (fichier)',
    family: 'Gestion de projet',
    standard: 'CSV, classeur XLSX',
    transport: 'file',
    capabilities: ['import', 'export', 'synchronisation (maître par champ)', 'conflits tranchés', 'objets : ceux d’un type de la méthode'],
    status: 'simulated',
    evidence: 'tests/integration/connectors.test.ts',
  },
  {
    id: 'file-calendar',
    label: 'Agenda (fichier ICS)',
    family: 'Agendas',
    standard: 'iCalendar (RFC 5545)',
    transport: 'file',
    capabilities: ['export (Project OS maître)', 'objets : échéances, jalons, réunions'],
    status: 'simulated',
    evidence: 'tests/integration/connectors.test.ts',
  },
  {
    id: 'webdav',
    label: 'Fichiers sur un serveur WebDAV (dont Nextcloud)',
    family: 'Fichiers',
    standard: 'WebDAV (RFC 4918) : GET, PUT conditionnel (ETag), PROPFIND',
    transport: 'network',
    capabilities: [
      'tableur d’échange CSV ou XLSX : import, export, synchronisation',
      'agenda ICS : export',
      'conflits : modification concurrente détectée (ETag), jamais écrasée',
      'authentification : aucune, mot de passe d’application (Basic) ou jeton',
      'reprise : relancer l’analyse ; version précédente conservée dans l’espace',
      'limites : taille des fichiers d’échange',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-webdav.test.ts',
  },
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
  {
    id: 'imap-smtp',
    label: 'Messagerie IMAP / SMTP',
    family: 'Messagerie',
    standard: 'IMAP (RFC 9051), SMTP (RFC 5321)',
    transport: 'network',
    capabilities: [
      'lecture seule : derniers messages d’une boîte (EXAMINE, BODY.PEEK) ; rien n’est marqué lu, déplacé ni supprimé',
      'message → proposition d’objet (action, décision…) à valider ; un message n’est proposé qu’une fois',
      'envoi : aperçu exact, accord explicite, trace sans le texte',
      'liaison : TLS, STARTTLS, en clair vers ce poste seulement (sauf accord) ; mot de passe d’application dans le coffre du poste',
      'limites : pièces jointes non reprises ; OAuth non fait',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-mail.test.ts',
  },
  { id: 'carddav', label: 'Contacts CardDAV', family: 'Contacts, annuaires', standard: 'CardDAV (RFC 6352)', transport: 'network', capabilities: ['personnes, ressources (avec les comptes, R-21)'], status: 'designed', evidence: null },
  { id: 'ldap', label: 'Annuaire LDAP', family: 'Contacts, annuaires', standard: 'LDAP', transport: 'network', capabilities: ['personnes, ressources (lecture)'], status: 'designed', evidence: null },
  { id: 'microsoft-graph', label: 'Microsoft 365 (Graph)', family: 'Agendas', standard: 'API Microsoft Graph', transport: 'network', capabilities: ['agendas, messages, fichiers OneDrive et SharePoint, Planner', 'OAuth 2.0'], status: 'designed', evidence: null },
  { id: 'google', label: 'Google Agenda et Drive', family: 'Agendas', standard: 'API Google', transport: 'network', capabilities: ['agendas, fichiers', 'OAuth 2.0'], status: 'designed', evidence: null },
  { id: 'jira', label: 'Jira', family: 'Gestion de projet', standard: 'API Jira', transport: 'network', capabilities: ['tickets ↔ tâches, statuts', 'jeton'], status: 'designed', evidence: null },
  { id: 'trello', label: 'Trello', family: 'Gestion de projet', standard: 'API Trello', transport: 'network', capabilities: ['cartes ↔ tâches'], status: 'designed', evidence: null },
  { id: 'github-gitlab', label: 'GitHub, GitLab', family: 'Développement', standard: 'API GitHub, API GitLab', transport: 'network', capabilities: ['tickets, demandes de fusion, versions', 'jeton'], status: 'designed', evidence: null },
  { id: 'confluence-notion', label: 'Confluence, Notion', family: 'Connaissance', standard: 'API Confluence, API Notion', transport: 'network', capabilities: ['pages ↔ documents, comptes rendus'], status: 'designed', evidence: null },
];

export function connectorStatusLabel(d: Pick<ConnectorCatalogDescriptor, 'status' | 'transport'>): string {
  return d.transport === 'file' && d.status === 'simulated' ? LOCAL_TESTED_LABEL : PROVIDER_STATUS_LABELS[d.status];
}

export function connectorActivatable(id: string): boolean {
  const d = CONNECTOR_CATALOG.find((c) => c.id === id);
  return !!d && isActivatable(d.status);
}
