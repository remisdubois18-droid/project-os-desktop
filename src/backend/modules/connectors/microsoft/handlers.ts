/**
 * Gestionnaires `connectors.m365*` (chantiers CONN-M365 et CONN-M365-2), inscrits par `connectors/index.ts` (passage borné du moment A
 * du 2026-11-18). Un service par espace ouvert : connexions en attente, jetons en mémoire et accords réservés ne
 * survivent ni à la fermeture de l'espace ni au redémarrage.
 */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Handlers, ModuleContext } from '../../types';
import { M365_ENTITY, MicrosoftService, type MicrosoftPorts } from './service';

/**
 * Genres d'historique **propres au poste** du connecteur (`replication.stationEventKinds` de `connectors/index.ts`) :
 * la vie du compte (création, connexion, déconnexion, retrait) porte l'identifiant d'application, l'annuaire et
 * l'adresse de la personne — elle ne quitte pas le poste. Le résumé d'un envoi (`m365_send`) reste dans le projet.
 */
export const M365_STATION_EVENT_KINDS: readonly string[] = [M365_ENTITY];

type M365Method = Extract<keyof ConnectorsApi & string, `connectors.m365${string}`>;

/**
 * Capacité qui vaut « administre les connecteurs » pour les comptes Microsoft 365 des autres (CONN-M365-2, décision
 * technique de la session) : « Effacer le secret d'une connexion » (`connectors.clearSecret`, nature administration).
 * Déconnecter ou retirer le compte d'un autre, c'est effacer ses jetons du coffre ; aucune méthode ni capacité nouvelle
 * n'est créée. Elle doit être accordée **sur tout l'espace** (une attribution limitée à un projet ne suffit pas).
 */
export const M365_ADMIN_CAPABILITY = 'connectors.clearSecret';

/**
 * Liens du service avec le reste du produit, toujours par l'API (`ctx.app.call`) : le contrôle d'accès du compte de
 * l'appel s'applique à la lecture de la réunion et à l'export du compte rendu, comme à tout appel imbriqué.
 */
function ports(ctx: ModuleContext): MicrosoftPorts {
  return {
    async administers() {
      // Aperçu des permissions du compte choisi sur ce poste : n'écrit aucune trace de refus.
      const mine = await ctx.app.call('access.myPermissions');
      if (!mine.account) return true; // espace individuel : aucun contrôle de droits, une seule personne
      const cap = mine.capabilities.find((c) => c.method === M365_ADMIN_CAPABILITY);
      return !!cap && (cap.decision === 'always' || cap.decision === 'granted');
    },
    meeting: (meetingId) => ctx.app.call('meetings.get', { meetingId }),
    exportMinutes: (p) => ctx.app.call('meetings.exportMinutes', p),
  };
}

const service = (s: WorkspaceSession, secrets: SecretStore, p: MicrosoftPorts) => s.service('connectors.m365', (x) => new MicrosoftService(x, secrets, p));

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
    'connectors.m365Agenda': (p) => svc().agenda(p),
    'connectors.m365InvitePreview': (p) => svc().invitePreview(p),
    'connectors.m365InviteSend': (p) => svc().inviteSend(p),
    'connectors.m365MailPreview': (p) => svc().mailPreview(p),
    'connectors.m365MailSend': (p) => svc().mailSend(p),
    'connectors.m365Sends': (p) => svc().sends(p),
  };
}
