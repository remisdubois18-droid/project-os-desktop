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
import { connectorsMigrations } from './migrations';
import { MailService } from './mail-service';
import { connectorCatalog, ConnectorService } from './service';

const service = (s: WorkspaceSession, secrets: SecretStore) => s.service('connectors', (x) => new ConnectorService(x, secrets));
const mail = (s: WorkspaceSession, secrets: SecretStore) => s.service('connectors.mail', (x) => new MailService(x, secrets));

export const connectorsModule: BackendModule = {
  id: 'connectors',
  // Onglet de projet « Connecteurs » affiché seulement pour un projet qui a une connexion (écart EC-21).
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM connector_connections WHERE project_id = ? LIMIT 1', projectId),
  migrations: connectorsMigrations,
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
      // Messagerie IMAP/SMTP (mission 4 (b)) : lecture seule, propositions à valider, envoi confirmé.
      'connectors.mailAccounts': (p) => mail(ctx.requireSession(), ctx.secrets).list(p ?? {}),
      'connectors.mailCreate': (p) => mail(ctx.requireSession(), ctx.secrets).create(p),
      'connectors.mailArchive': (p) => mail(ctx.requireSession(), ctx.secrets).archive(p),
      'connectors.mailSetSecret': (p) => mail(ctx.requireSession(), ctx.secrets).setSecret(p),
      'connectors.mailTest': (p) => mail(ctx.requireSession(), ctx.secrets).test(p.id),
      'connectors.mailMessages': (p) => mail(ctx.requireSession(), ctx.secrets).messages(p),
      'connectors.mailPropose': (p) => mail(ctx.requireSession(), ctx.secrets).propose(p),
      'connectors.mailPreviewSend': (p) => mail(ctx.requireSession(), ctx.secrets).previewSend(p),
      'connectors.mailSend': (p) => mail(ctx.requireSession(), ctx.secrets).send(p),
      'connectors.mailSends': (p) => mail(ctx.requireSession(), ctx.secrets).sends(p.id),
    };
  },
};
