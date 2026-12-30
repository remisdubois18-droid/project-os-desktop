/**
 * Gestionnaires `connectors.m365*` (chantiers CONN-M365 et CONN-M365-2), inscrits par `connectors/index.ts` (passage borné du moment A
 * du 2026-11-18). Un service par espace ouvert : connexions en attente, jetons en mémoire et accords réservés ne
 * survivent ni à la fermeture de l'espace ni au redémarrage.
 */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Handlers, ModuleContext } from '../../types';
import { recordConnectorById } from '../places';
import { M365_ENTITY, type MicrosoftPorts } from './service';
import { MicrosoftSuiteService } from './service-suite';

/**
 * Genres d'historique **propres au poste** du connecteur (`replication.stationEventKinds` de `connectors/index.ts`) :
 * la vie du compte (création, connexion, déconnexion, retrait) ne quitte pas le poste. Depuis la relance 1 de
 * CONN-M365-2, son résumé ne porte plus que le libellé du compte (ni application, ni annuaire, ni adresse) ; les
 * événements écrits avant gardent leur texte. Le résumé d'un envoi (`m365_send`) reste dans le projet.
 */
export const M365_STATION_EVENT_KINDS: readonly string[] = [M365_ENTITY];

type M365Method = Extract<keyof ConnectorsApi & string, `connectors.m365${string}`>;

/** Liens du service avec le reste du produit, toujours par l'API (`ctx.app.call`). */
export function ports(ctx: ModuleContext): MicrosoftPorts {
  return {
    meeting: (meetingId) => ctx.app.call('meetings.get', { meetingId }),
    exportMinutes: (p) => ctx.app.call('meetings.exportMinutes', p),
    document: (documentId) => ctx.app.call('documents.get', { documentId }),
    // D-358 : le processus principal ouvre le navigateur après sa confirmation ; hors application de bureau, l'appel est
    // refusé et l'adresse reste montrée, à ouvrir ou à copier.
    browser: { open: async (url) => (await ctx.app.call('shell.openExternal', { url })).opened },
  };
}

const service = (s: WorkspaceSession, secrets: SecretStore, p: MicrosoftPorts) => s.service('connectors.m365', (x) => new MicrosoftSuiteService(x, secrets, p));

/** Service du compte de l'espace ouvert, pour l'agenda dans les deux sens (D-586). */
export const microsoftSuite = (ctx: ModuleContext): MicrosoftSuiteService => service(ctx.requireSession(), ctx.secrets, ports(ctx));

export function microsoftHandlers(ctx: ModuleContext): Handlers<M365Method> {
  const links = ports(ctx);
  const svc = () => service(ctx.requireSession(), ctx.secrets, links);
  return {
    'connectors.m365Accounts': (p) => svc().list(p ?? {}),
    'connectors.m365Create': (p) => svc().create(p),
    'connectors.m365Archive': (p) => svc().archive(p),
    'connectors.m365Connect': (p) => svc().connect(p),
    'connectors.m365Disconnect': (p) => svc().disconnect(p),
    'connectors.m365Test': (p) => svc().test(p.id),
    'connectors.m365Agenda': async (p) => {
      const r = await svc().agenda(p);
      recordConnectorById(ctx.app.settings, ctx.requireSession(), r.connectionId);
      return r;
    },
    'connectors.m365InvitePreview': (p) => svc().invitePreview(p),
    'connectors.m365InviteSend': (p) => svc().inviteSend(p),
    'connectors.m365MailPreview': (p) => svc().mailPreview(p),
    'connectors.m365MailSend': (p) => svc().mailSend(p),
    'connectors.m365Sends': (p) => svc().sends(p),
    'connectors.m365Places': (p) => svc().places(p),
    'connectors.m365Folder': (p) => svc().folder(p),
    'connectors.m365DepositPreview': (p) => svc().depositPreview(p),
    'connectors.m365DepositSend': (p) => svc().depositSend(p),
    'connectors.m365Fetch': (p) => svc().fetchFile(p),
    'connectors.m365Plans': (p) => svc().plans(p.id),
    'connectors.m365PlannerPreview': (p) => svc().plannerPreview(p),
    'connectors.m365PlannerImport': (p) => svc().plannerImport(p),
  };
}
