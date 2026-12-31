/**
 * Module backend « connectors » — responsable : Chantier M — Fournisseurs (UC-39 ; repris du chantier J, clos, au
 * moment A du 2026-09-28). Migrations : identifiants `connectors.NNNN_nom`. Méthodes d'API : `connectors.*` (contrat :
 * src/core/contracts/api/connectors.ts). Secrets : vue du coffre du poste `ctx.secrets`, clés `connectors/<connexion>`.
 * Connexions par fichier (tableur d'échange CSV ou XLSX bidirectionnel, agenda ICS sortant), local ou sur un serveur
 * WebDAV (lot P2) ; analyse sans écriture, application confirmée — ou par politique explicite de la connexion (RC-04)
 * — dans une transaction par les services du noyau, fichier écrit en dernier, trace de chaque synchronisation.
 */
import type { ConnectorsApi } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { PERSON_NAME_HOLDERS_SERVICE, PersonNameHolders } from '../../../core/people/fields';
import type { SecretStore } from '../../app/secrets';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { twinOf } from './exchange-place';
import { connectorsMigrations } from './migrations';
import { mailHandlers, mailService } from './mail/handlers';
import { startAutoSender } from './channels/auto';
import { noteItem, WaitingPersonNames } from './channels/auto-store';
import { autosOf, channelHandlers } from './channels/handlers';
import { M365_STATION_EVENT_KINDS, microsoftHandlers, ports } from './microsoft/handlers';
import { GOOGLE_STATION_EVENT_KINDS, googleHandlers } from './google/handlers';
import { connectorCatalog } from './service-support';
import { ConnectorService } from './service';
import { withHealth } from './health/handlers';
import { agendaHandlers } from './agenda/handlers';
import { writebackHandlers } from './writeback/handlers';
import { startWatch } from './health/watch';
import { keepForgettingSecrets, purgeConnectorItems, purgeConnectorProject } from './purge';
import { connectorChosenHere, forgetConnectorPlace, otherStationRefusal, pruneConnectorPlaces, recordConnectorPlace, type ConnectorContact } from './places';

const service = (s: WorkspaceSession, secrets: SecretStore) => s.service('connectors', (x) => new ConnectorService(x, secrets));

export const connectorsModule: BackendModule = {
  id: 'connectors',
  /** Suppression définitive d'éléments (D-326), puis d'un projet entier (D-379) : `purge.ts`. */
  purgeItemData: (session, { itemIds }) => purgeConnectorItems(session, itemIds),
  purgeProjectData: purgeConnectorProject,
  onSessionOpen: (session) => session.service(PERSON_NAME_HOLDERS_SERVICE, () => new PersonNameHolders()).add('connectors.waiting', new WaitingPersonNames(session)),
  onWorkspaceReady: (session, ctx) => {
    keepForgettingSecrets(session, ctx.secrets);
    startWatch(session, ctx);
    // Une connexion effacée ou retirée ne garde aucune trace « choisie sur ce poste » (D-1200). Les agendas CalDAV
    // portent la même garde (D-1475) et leurs identifiants sont donc gardés vivants ici aussi.
    const live = new Set([
      ...session.db.all<{ id: string }>('SELECT id FROM connector_connections WHERE archived_at IS NULL').map((r) => r.id),
      ...session.db.all<{ id: string }>('SELECT id FROM connector_agenda_connections WHERE archived_at IS NULL').map((r) => r.id),
    ]);
    pruneConnectorPlaces(ctx.app.settings, session.info.id, live);
    startAutoSender(session, () => autosOf(ctx));
  },
  // Avis automatiques d'un canal (D-1350) : une annulation compte comme un geste, elle remet les anciennes valeurs.
  afterItemCreate: (session, e) => noteItem(session, e.item, null),
  afterItemUpdate: (session, e) => noteItem(session, e.item, e.before),
  afterItemTransition: (session, e) => noteItem(session, e.item, e.before),
  // Onglet de projet « Connecteurs » affiché seulement pour un projet qui a une connexion (écart EC-21).
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM connector_connections WHERE project_id = ? UNION ALL SELECT 1 FROM connector_agenda_connections WHERE project_id = ? LIMIT 1', projectId, projectId),
  migrations: connectorsMigrations,
  // - connexions de tableur ou d'agenda, leurs liens et leurs synchronisations : **propres au poste** (chemin d'un fichier
  //   de ce poste, copies de sauvegarde locales, base de la comparaison à trois points), comme leurs copies d'échange ;
  // - messagerie : du projet (serveurs sans secret ; mot de passe dans le coffre de chaque poste).
  replication: {
    // Canaux de discussion (D-588) : propres au poste, comme leur adresse, gardée au coffre du poste.
    // CONN-M365 (passage borné, 2026-11-18) : comptes Microsoft 365 et traces de leurs envois, propres au poste (jetons au coffre du poste).
    stationTables: ['connector_connections', 'connector_links', 'connector_syncs', 'connector_m365_accounts', 'connector_m365_sends', 'connector_agenda_connections', 'connector_agenda_links', 'connector_agenda_runs', 'connector_google_accounts', 'connector_storage_accounts', 'connector_channels', 'connector_channel_sends', 'connector_channel_autos', 'connector_channel_waiting', 'connector_writeback', 'connector_writeback_sends', 'connector_secrets_to_forget', 'connector_checks'],
    stationFileDirs: ['connectors'],
    // CONN-M365, relance 1 (I3) : la vie du compte Microsoft 365 (genre `m365_account`) ne quitte pas le poste.
    stationEventKinds: [...M365_STATION_EVENT_KINDS, ...GOOGLE_STATION_EVENT_KINDS],
  },
  tableScopes: {
    connector_mail_accounts: { kind: 'project', project: { column: 'project_id' } },
    connector_mail_proposals: { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } },
    connector_mail_files: { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } },
    connector_mail_sends: { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } },
  },
  createHandlers: (ctx): Handlers<keyof ConnectorsApi & string> => {
    const svc = () => service(ctx.requireSession(), ctx.secrets);
    const settings = ctx.app.settings;
    const contactOf = (id: string): (ConnectorContact & { id: string }) | undefined =>
      ctx.requireSession().db.get<ConnectorContact & { id: string }>('SELECT id, transport, file_path, remote FROM connector_connections WHERE id = ? AND archived_at IS NULL', id);
    /**
     * Garde par poste (SEC-N11 étendu aux connecteurs, D-1200) : le fichier ou le serveur d'une connexion n'est contacté — lecture,
     * essai, écriture, renvoi, surveillance — que s'il a été choisi sur ce poste. Une connexion d'une base reçue d'une autre
     * personne, absente des réglages de ce poste, est refusée sans rien contacter. Une connexion retirée ou absente passe (le
     * service rend alors son refus habituel).
     */
    const guardChosen = <T>(id: string, run: () => T): T => {
      const r = contactOf(id);
      if (r && !connectorChosenHere(settings, ctx.requireSession().info.id, id, r)) throw otherStationRefusal();
      return run();
    };
    /** Note qu'une connexion vient d'être choisie sur ce poste (geste local : création, modification, saisie du secret). */
    const noteChosen = <T extends { id: string }>(summary: T): T => {
      const r = contactOf(summary.id);
      if (r) recordConnectorPlace(settings, ctx.requireSession().info.id, summary.id, r, ctx.requireSession().now());
      return summary;
    };
    const writeback = writebackHandlers(ctx);
    /** Après avoir cherché, s'il le faut, une connexion d'un autre emplacement qui aurait déjà ce fichier. */
    const withTwin = <T>(p: { filePath?: string | undefined }, selfId: string | null, then: (c: ConnectorService, twin: string | null) => T): T | Promise<T> => {
      const s = ctx.requireSession();
      const twin = twinOf(s, p.filePath, selfId);
      if (twin === null) return then(service(s, ctx.secrets), null);
      return twin.then((found) => {
        if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
        return then(service(s, ctx.secrets), found);
      });
    };
    // Chaque lecture et chaque test laissent leur date et leur erreur au tableau de santé (D-1020).
    return withHealth(ctx, {
      'connectors.list': (p) => svc().list(p ?? {}),
      'connectors.get': (p) => svc().get(p.id),
      'connectors.inspect': (p) => svc().inspect(p),
      // Créer, modifier ou saisir le secret, c'est choisir le fichier ou le serveur sur ce poste (D-1200) : la connexion est notée.
      'connectors.create': (p) => withTwin(p, null, (c, twin) => noteChosen(c.create(p, twin))),
      'connectors.update': (p) => withTwin(p, p.id, (c, twin) => noteChosen(c.update(p, twin))),
      'connectors.archive': (p) => {
        const r = svc().archive(p);
        forgetConnectorPlace(settings, ctx.requireSession().info.id, p.id);
        return r;
      },
      'connectors.analyse': (p) => guardChosen(p.id, () => svc().analyseAny(p.id, p.choices ?? {})),
      'connectors.apply': (p) => guardChosen(p.id, () => svc().applyAny(p)),
      'connectors.syncs': (p) => svc().syncs(p.connectionId),
      'connectors.getSync': (p) => svc().getSync(p.id),
      // Le catalogue ne dépend d'aucun espace ouvert.
      'connectors.catalog': () => connectorCatalog(),
      'connectors.setSecret': (p) => noteChosen(svc().setSecret(p)),
      'connectors.clearSecret': (p) => svc().clearSecret(p),
      'connectors.testRemote': (p) => guardChosen(p.id, () => svc().testRemote(p.id)),
      'connectors.setPolicy': (p) => svc().setPolicy(p),
      'connectors.run': (p) => guardChosen(p.id, () => svc().run(p.id)),
      // Sortie d'une clé de comparaison absente ou illisible (CF-FINALISATION T1 = CF-Tb).
      'connectors.rekeyLinks': (p) => svc().rekeyLinks(p),
      // Connexion par la page de l'outil (D-585).
      'connectors.toolConnect': (p) => guardChosen(p.id, () => svc().toolConnect(p.id, ports(ctx).browser ?? null)),
      'connectors.toolDisconnect': (p) => svc().toolDisconnect(p.id),
      // Messagerie IMAP/SMTP (mission 4 (b)) : lecture seule, propositions à valider, envoi confirmé.
      'connectors.mailAccounts': (p) => mailService(ctx).list(p ?? {}),
      'connectors.mailCreate': (p) => mailService(ctx).create(p),
      'connectors.mailArchive': (p) => mailService(ctx).archive(p),
      'connectors.mailSetSecret': (p) => mailService(ctx).setSecret(p),
      'connectors.mailTest': (p) => mailService(ctx).test(p.id),
      'connectors.mailTestSend': (p) => mailService(ctx).testSend(p.id),
      'connectors.mailMessages': (p) => mailService(ctx).messages(p),
      'connectors.mailPropose': (p) => mailService(ctx).propose(p),
      'connectors.mailPreviewSend': (p) => mailService(ctx).previewSend(p),
      'connectors.mailSend': (p) => mailService(ctx).send(p),
      'connectors.mailSends': (p) => mailService(ctx).sends(p.id),
      // Microsoft 365 par Graph (chantier CONN-M365 ; passage borné du moment A du 2026-11-18).
      ...microsoftHandlers(ctx),
      // Agenda dans les deux sens (D-586).
      ...agendaHandlers(ctx),
      // Google, dossiers Nextcloud et WebDAV (D-587).
      ...googleHandlers(ctx),
      // Canaux de discussion (D-588).
      ...channelHandlers(ctx),
      // Messagerie, suites (D-588) : connexion par compte, dossiers, pièces reçues, réponses des invités.
      ...mailHandlers(ctx),
      // Renvoi vers l'outil (D-589).
      ...writeback,
      // Le renvoi vers l'outil contacte son serveur : même garde par poste (D-1200). Les réglages lus, enregistrés ou
      // l'historique des envois restent sur le poste (pas de contact) ; seules les méthodes qui joignent le serveur sont gardées.
      'connectors.writebackOptions': (p) => guardChosen(p.id, () => writeback['connectors.writebackOptions'](p)),
      'connectors.writebackPrepare': (p) => guardChosen(p.id, () => writeback['connectors.writebackPrepare'](p)),
      'connectors.writebackApply': (p) => guardChosen(p.id, () => writeback['connectors.writebackApply'](p)),
    });
  },
};
