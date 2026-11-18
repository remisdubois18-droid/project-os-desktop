/**
 * Gestionnaires `connectors.m365*` (chantier CONN-M365), inscrits par `connectors/index.ts` (passage borné du moment A
 * du 2026-11-18). Un service par espace ouvert : connexions en attente, jetons en mémoire et accords réservés ne
 * survivent ni à la fermeture de l'espace ni au redémarrage.
 */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Handlers, ModuleContext } from '../../types';
import { M365_ENTITY, MicrosoftService } from './service';

/**
 * Genres d'historique **propres au poste** du connecteur (`replication.stationEventKinds` de `connectors/index.ts`) :
 * la vie du compte (création, connexion, déconnexion, retrait) porte l'identifiant d'application, l'annuaire et
 * l'adresse de la personne — elle ne quitte pas le poste. Le résumé d'un envoi (`m365_send`) reste dans le projet.
 */
export const M365_STATION_EVENT_KINDS: readonly string[] = [M365_ENTITY];

type M365Method = Extract<keyof ConnectorsApi & string, `connectors.m365${string}`>;

const service = (s: WorkspaceSession, secrets: SecretStore) => s.service('connectors.m365', (x) => new MicrosoftService(x, secrets));

export function microsoftHandlers(ctx: ModuleContext): Handlers<M365Method> {
  const svc = () => service(ctx.requireSession(), ctx.secrets);
  return {
    'connectors.m365Accounts': (p) => svc().list(p ?? {}),
    'connectors.m365Create': (p) => svc().create(p),
    'connectors.m365Archive': (p) => svc().archive(p),
    'connectors.m365Connect': (p) => svc().connect(p),
    'connectors.m365Disconnect': (p) => svc().disconnect(p),
    'connectors.m365Test': (p) => svc().test(p.id),
    'connectors.m365Agenda': (p) => svc().agenda(p),
    'connectors.m365InvitePreview': (p) => svc().invitePreview(p),
    'connectors.m365InviteSend': (p) => svc().inviteSend(p),
    'connectors.m365MailPreview': (p) => svc().mailPreview(p),
    'connectors.m365MailSend': (p) => svc().mailSend(p),
    'connectors.m365Sends': (p) => svc().sends(p),
  };
}
