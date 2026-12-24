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
 *
 * Libellé qualifié « vérifié » (tranche CF-V, partie code ; D-CF-1 = A, Q-CF-B ; fonction `UC39.libelle-verifie`) : calculé
 * ici à partir d'un attribut `verification` complet ; jamais « vérifié sur un compte réel », qui reste l'état `verified` des
 * fournisseurs (`PROVIDER_STATUSES` inchangé). L'attribut n'est posé que par l'exécution hébergée consignée d'un connecteur.
 */
import { LOCAL_TESTED_LABEL, PROVIDER_STATUS_LABELS, isActivatable, type ProviderStatus } from '../providers/status';
import { caldavEntries } from './catalog/caldav';
import { channelEntries } from './catalog/canaux';
import { carddavEntries } from './catalog/carddav';
import { confluenceEntries } from './catalog/confluence';
import { fileCalendarEntries } from './catalog/file-calendar';
import { fileSpreadsheetEntries } from './catalog/file-spreadsheet';
import { githubEntries } from './catalog/github';
import { gitlabEntries } from './catalog/gitlab';
import { glpiEntries } from './catalog/glpi';
import { googleEntries } from './catalog/google';
import { imapSmtpEntries } from './catalog/imap-smtp';
import { jiraEntries } from './catalog/jira';
import { ldapEntries } from './catalog/ldap';
import { microsoftGraphEntries } from './catalog/microsoft-graph';
import { notionEntries } from './catalog/notion';
import { outilsEntries } from './catalog/outils';
import { openprojectEntries } from './catalog/openproject';
import { redmineEntries } from './catalog/redmine';
import { trelloEntries } from './catalog/trello';
import { webdavEntries } from './catalog/webdav';
import { azureDevopsServerEntries } from './catalog/azure-devops-server';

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
  /**
   * Exécution qualifiante consignée (CF-V, D-CF-1 et Q-CF-B ; fiche `connecteurs-familles` §2.23) : additif. Aucune entrée
   * de la version ne le porte ; il n'est posé que par la tranche d'exécution d'un connecteur. Il ne rend rien activable.
   */
  verification?: ConnectorVerification;
}

/** Exécution hébergée qui qualifie un connecteur « vérifié » (D-CF-1 A, Q-CF-B) ; recette humaine pour un fichier Office. */
export interface ConnectorVerification {
  /** Date de l'exécution hébergée, `AAAA-MM-JJ`, date calendaire valide. */
  date: string;
  /** Numéro de l'exécution hébergée (chiffres). */
  run: string;
  /** Empreinte de la tête exécutée (7 à 40 caractères hexadécimaux minuscules). */
  head: string;
  /** e2e joués sur l'application installée (au moins un, `tests/e2e/<nom>.spec.ts`). */
  e2e: readonly string[];
  platform: 'windows';
  /** « serveur simulé » pour un connecteur réseau ; « tests du dépôt » pour un fichier local, qui n'a pas de serveur. */
  basis: 'serveur simulé' | 'tests du dépôt';
  /** Recette humaine sur Windows 11, exigée pour un connecteur qui ouvre des fichiers Office (Q-CF-B). */
  humanRecipe?: { date: string; by: string };
}

/** Entrées dont le format d'échange est un fichier Office (lecture [P] de Q-CF-B) : recette humaine exigée. */
export const OFFICE_FILE_ENTRIES: readonly string[] = ['file-spreadsheet', 'webdav'];

/** Ce que lisent le libellé et le contrôle : les appels d'aujourd'hui passent `{ status, transport }` seulement. */
export type ConnectorLabelInput = Pick<ConnectorCatalogDescriptor, 'status' | 'transport'> & Partial<Pick<ConnectorCatalogDescriptor, 'id' | 'verification'>>;

function calendarDate(s: unknown): boolean {
  const m = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** Vrai seulement pour une entrée testée sur serveur simulé dont l'attribut est complet et bien formé (fiche §3.3, CF-V). */
export function verificationComplete(d: ConnectorLabelInput): boolean {
  const v = d.verification;
  if (d.status !== 'simulated') return false;
  if (v == null) return false; // `null` (hors du type, fichier écrit à la main) refusé comme l'absence, sans exception
  if (typeof d.id !== 'string' || d.id === '') return false;
  if (!calendarDate(v.date)) return false;
  if (typeof v.run !== 'string' || !/^\d+$/.test(v.run)) return false;
  if (typeof v.head !== 'string' || !/^[0-9a-f]{7,40}$/.test(v.head)) return false;
  if (!Array.isArray(v.e2e) || v.e2e.length === 0 || !v.e2e.every((e) => typeof e === 'string' && /^tests\/e2e\/[A-Za-z0-9._-]+\.spec\.ts$/.test(e))) return false;
  if (v.platform !== 'windows') return false;
  if (v.basis !== (d.transport === 'file' ? 'tests du dépôt' : 'serveur simulé')) return false;
  const h = v.humanRecipe;
  if (h !== undefined && !(h !== null && calendarDate(h.date) && typeof h.by === 'string' && h.by.trim() !== '')) return false;
  if (OFFICE_FILE_ENTRIES.includes(d.id) && h === undefined) return false;
  return true;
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
  redmineEntries,
  glpiEntries,
  openprojectEntries,
  azureDevopsServerEntries,
  outilsEntries,
  channelEntries,
];

export const CONNECTOR_CATALOG: readonly ConnectorCatalogDescriptor[] = BY_TOOL.flat();

export function connectorStatusLabel(d: ConnectorLabelInput): string {
  if (verificationComplete(d) && d.verification) {
    const v = d.verification;
    const human = v.humanRecipe ? `, recette humaine du ${v.humanRecipe.date}` : '';
    return `vérifié (${v.basis}, application assemblée, recette Windows du ${v.date}, exécution ${v.run}${human})`;
  }
  return d.transport === 'file' && d.status === 'simulated' ? LOCAL_TESTED_LABEL : PROVIDER_STATUS_LABELS[d.status];
}

export function connectorActivatable(id: string): boolean {
  const d = CONNECTOR_CATALOG.find((c) => c.id === id);
  return !!d && isActivatable(d.status);
}
