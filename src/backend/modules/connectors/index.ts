/**
 * Module backend « connectors » — responsable : Chantier M — Fournisseurs (UC-39 ; repris du chantier J, clos, au
 * moment A du 2026-09-28). Migrations : identifiants `connectors.NNNN_nom`. Méthodes d'API : `connectors.*` (contrat :
 * src/core/contracts/api/connectors.ts). Secrets : vue du coffre du poste `ctx.secrets`, clés `connectors/<connexion>`.
 * Connexions par fichier (tableur d'échange CSV ou XLSX bidirectionnel, agenda ICS sortant), local ou sur un serveur
 * WebDAV (lot P2) ; analyse sans écriture, application confirmée — ou par politique explicite de la connexion (RC-04)
 * — dans une transaction par les services du noyau, fichier écrit en dernier, trace de chaque synchronisation.
 */
import type { ConnectorsApi } from '../../../core/contracts/api';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { resolveConnectorsAccessTarget } from './access';
import { connectorsMigrations } from './migrations';
import { MailService } from './mail-service';
import { M365_STATION_EVENT_KINDS, microsoftHandlers, ports } from './microsoft/handlers';
import type { MinutesPiecePorts } from './minutes-piece';
import { connectorCatalog } from './service-support';
import { ConnectorService } from './service';
import { deleteRowsWhere, owned } from '../../util/purge-rows';

const service = (s: WorkspaceSession, secrets: SecretStore) => s.service('connectors', (x) => new ConnectorService(x, secrets));
const mail = (s: WorkspaceSession, secrets: SecretStore, p: MinutesPiecePorts) => s.service('connectors.mail', (x) => new MailService(x, secrets, p));

export const connectorsModule: BackendModule = {
  id: 'connectors',
  /** Suppression définitive (D-326) : liens de synchronisation d'un élément effacé, envois de courriel d'une réunion effacée. */
  purgeItemData: (session, { itemIds }) =>
    owned(deleteRowsWhere(session.db, 'connector_links', 'item_id', itemIds), deleteRowsWhere(session.db, 'connector_mail_sends', 'meeting_id', itemIds), deleteRowsWhere(session.db, 'connector_m365_sends', 'meeting_id', itemIds)),
  // Onglet de projet « Connecteurs » affiché seulement pour un projet qui a une connexion (écart EC-21).
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM connector_connections WHERE project_id = ? LIMIT 1', projectId),
  migrations: connectorsMigrations,
  resolveAccessTarget: resolveConnectorsAccessTarget,
  // Portées des tables (R-48, lot L0 de K ; LIV-20261006-1610-M ; choix réversibles de M, écrits dans sa fiche) :
  // - connexions de tableur ou d'agenda, leurs liens et leurs synchronisations : **propres au poste** (chemin d'un
  //   fichier de ce poste, copies de sauvegarde locales, base de la comparaison à trois points ; MC86-K-8) ;
  // - messagerie : du projet (serveurs sans secret ; mot de passe dans le coffre de chaque poste).
  // Aucune méthode du module n'est captée (`connectors.*`), comme avant cette déclaration.
  // Copies d'échange (version précédente du fichier, `files/connectors/<connexion>/`, `service.ts`) : propres au poste
  // comme les connexions qui les désignent — jamais dans l'état initial ni dans un état servi (constat voisin du
  // chantier `sync-fichiers-hors-portee`, fiche `sync-documents` §2.15).
  replication: {
    // CONN-M365 (passage borné, 2026-11-18) : comptes Microsoft 365 et traces de leurs envois, propres au poste (jetons au coffre du poste).
    stationTables: ['connector_connections', 'connector_links', 'connector_syncs', 'connector_m365_accounts', 'connector_m365_sends'],
    stationFileDirs: ['connectors'],
    // CONN-M365, relance 1 (I3) : la vie du compte Microsoft 365 (genre `m365_account`) ne quitte pas le poste.
    stationEventKinds: [...M365_STATION_EVENT_KINDS],
    uncapturedMethods: ['connectors.*'],
  },
  tableScopes: {
    connector_mail_accounts: { kind: 'project', project: { column: 'project_id' } },
    connector_mail_proposals: { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } },
    connector_mail_sends: { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } },
  },
  createHandlers: (ctx): Handlers<keyof ConnectorsApi & string> => {
    const svc = () => service(ctx.requireSession(), ctx.secrets);
    return {
      'connectors.list': (p) => svc().list(p ?? {}),
      'connectors.get': (p) => svc().get(p.id),
      'connectors.inspect': (p) => svc().inspect(p),
      'connectors.create': (p) => svc().create(p),
      'connectors.update': (p) => svc().update(p),
      'connectors.archive': (p) => svc().archive(p),
      'connectors.analyse': (p) => svc().analyseAny(p.id, p.choices ?? {}),
      'connectors.apply': (p) => svc().applyAny(p),
      'connectors.syncs': (p) => svc().syncs(p.connectionId),
      'connectors.getSync': (p) => svc().getSync(p.id),
      // Le catalogue ne dépend d'aucun espace ouvert.
      'connectors.catalog': () => connectorCatalog(),
      'connectors.setSecret': (p) => svc().setSecret(p),
      'connectors.clearSecret': (p) => svc().clearSecret(p),
      'connectors.testRemote': (p) => svc().testRemote(p.id),
      'connectors.setPolicy': (p) => svc().setPolicy(p),
      'connectors.run': (p) => svc().run(p.id),
      // Sortie d'une clé de comparaison absente ou illisible (CF-FINALISATION T1 = CF-Tb).
      'connectors.rekeyLinks': (p) => svc().rekeyLinks(p),
      // Messagerie IMAP/SMTP (mission 4 (b)) : lecture seule, propositions à valider, envoi confirmé.
      'connectors.mailAccounts': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).list(p ?? {}),
      'connectors.mailCreate': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).create(p),
      'connectors.mailArchive': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).archive(p),
      'connectors.mailSetSecret': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).setSecret(p),
      'connectors.mailTest': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).test(p.id),
      'connectors.mailMessages': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).messages(p),
      'connectors.mailPropose': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).propose(p),
      'connectors.mailPreviewSend': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).previewSend(p),
      'connectors.mailSend': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).send(p),
      'connectors.mailSends': (p) => mail(ctx.requireSession(), ctx.secrets, ports(ctx)).sends(p.id),
      // Microsoft 365 par Graph (chantier CONN-M365 ; passage borné du moment A du 2026-11-18).
      ...microsoftHandlers(ctx),
    };
  },
};
