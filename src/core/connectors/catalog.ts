/**
 * Catalogue des connecteurs d'outils (décisions R-18 et R-26 ; `docs/conception/FOURNISSEURS.md` §4.1) : plateforme
 * extensible, standards d'abord ; chaque entrée déclare ses capacités et son état. **Un connecteur non testé n'est
 * jamais affiché fonctionnel ni choisi** : seul un état testé permet de créer une connexion.
 *
 * Ordre de réalisation (lot P2, choix réversible du chantier) : fichiers par WebDAV d'abord — un standard qui couvre
 * Nextcloud et d'autres serveurs de fichiers, et qui porte sans le changer le moteur existant (tableur d'échange,
 * agenda ICS). Les autres entrées sont « conçues » : décrites, jamais activables.
 *
 * Rangement par outil (tranche CF0 de la fiche `connecteurs-familles`, §2.4) : un fichier d'entrées par outil sous
 * `catalog/<outil>.ts` ; ce fichier les réunit dans l'ordre d'affichage historique, sans liste à part. Une tranche qui
 * ajoute ou fait évoluer l'entrée d'un outil ne touche que son fichier (et ce fichier pour un outil nouveau).
 */
import { LOCAL_TESTED_LABEL, PROVIDER_STATUS_LABELS, isActivatable, type ProviderStatus } from '../providers/status';
import { caldavEntries } from './catalog/caldav';
import { carddavEntries } from './catalog/carddav';
import { confluenceEntries } from './catalog/confluence';
import { fileCalendarEntries } from './catalog/file-calendar';
import { fileSpreadsheetEntries } from './catalog/file-spreadsheet';
import { githubEntries } from './catalog/github';
import { gitlabEntries } from './catalog/gitlab';
import { googleEntries } from './catalog/google';
import { imapSmtpEntries } from './catalog/imap-smtp';
import { jiraEntries } from './catalog/jira';
import { ldapEntries } from './catalog/ldap';
import { microsoftGraphEntries } from './catalog/microsoft-graph';
import { notionEntries } from './catalog/notion';
import { trelloEntries } from './catalog/trello';
import { webdavEntries } from './catalog/webdav';

export const CONNECTOR_FAMILIES = ['Messagerie', 'Agendas', 'Fichiers', 'Connaissance', 'Gestion de projet', 'Développement', 'Contacts, annuaires'] as const;
export type ConnectorFamily = (typeof CONNECTOR_FAMILIES)[number];

export interface ConnectorCatalogDescriptor {
  id: string;
  label: string;
  family: ConnectorFamily;
  /** Autres familles couvertes par le même connecteur (additif, CF0) : par exemple une forge qui porte aussi des tickets. */
  alsoFamilies?: ConnectorFamily[];
  /** Standard ou API. */
  standard: string;
  /** `file` : fichier local choisi ; `network` : service joint par le réseau. */
  transport: 'file' | 'network';
  /** Capacités déclarées (import, export, synchronisation, conflits, authentification, objets, limites). */
  capabilities: string[];
  status: ProviderStatus;
  /** Test automatisé qui justifie l'état. */
  evidence: string | null;
  /**
   * Descripteur d'une source REST porté par l'entrée (additif, CF0 ; fiche `connecteurs-familles` §2.4) : identifiant
   * et version. Aucune entrée n'en porte avant le premier descripteur (CF1b).
   */
  descriptor?: { id: string; version: number };
}

/** Fichiers d'entrées par outil, dans l'ordre d'affichage historique du catalogue (inchangé par le rangement). */
const BY_TOOL: readonly (readonly ConnectorCatalogDescriptor[])[] = [
  fileSpreadsheetEntries,
  fileCalendarEntries,
  webdavEntries,
  caldavEntries,
  imapSmtpEntries,
  carddavEntries,
  ldapEntries,
  microsoftGraphEntries,
  googleEntries,
  jiraEntries,
  trelloEntries,
  githubEntries,
  gitlabEntries,
  confluenceEntries,
  notionEntries,
];

export const CONNECTOR_CATALOG: readonly ConnectorCatalogDescriptor[] = BY_TOOL.flat();

export function connectorStatusLabel(d: Pick<ConnectorCatalogDescriptor, 'status' | 'transport'>): string {
  return d.transport === 'file' && d.status === 'simulated' ? LOCAL_TESTED_LABEL : PROVIDER_STATUS_LABELS[d.status];
}

export function connectorActivatable(id: string): boolean {
  const d = CONNECTOR_CATALOG.find((c) => c.id === id);
  return !!d && isActivatable(d.status);
}
