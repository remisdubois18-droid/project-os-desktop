/**
 * Gestionnaires `connectors.m365*` (chantiers CONN-M365 et CONN-M365-2), inscrits par `connectors/index.ts` (passage borné du moment A
 * du 2026-11-18). Un service par espace ouvert : connexions en attente, jetons en mémoire et accords réservés ne
 * survivent ni à la fermeture de l'espace ni au redémarrage.
 */
import type { ConnectorsApi } from '../../../../core/contracts/api';
import type { AccessStatus, EffectivePermissions } from '../../../../core/contracts/api/access';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import type { Handlers, ModuleContext } from '../../types';
import { M365_ENTITY, MicrosoftService, type MicrosoftPorts } from './service';

/**
 * Genres d'historique **propres au poste** du connecteur (`replication.stationEventKinds` de `connectors/index.ts`) :
 * la vie du compte (création, connexion, déconnexion, retrait) ne quitte pas le poste. Depuis la relance 1 de
 * CONN-M365-2, son résumé ne porte plus que le libellé du compte (ni application, ni annuaire, ni adresse) ; les
 * événements écrits avant gardent leur texte. Le résumé d'un envoi (`m365_send`) reste dans le projet.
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

/** Lectures du module `access` dont dépend la réponse à « ce compte administre-t-il les connecteurs ? ». */
export interface M365AccessReads {
  /** `access.status` : espace en équipe ou non, compte choisi sur ce poste. */
  status(): Promise<Pick<AccessStatus, 'team' | 'currentAccount'>>;
  /** `access.myPermissions` : aperçu des permissions du compte choisi ; n'écrit aucune trace de refus. */
  permissions(): Promise<Pick<EffectivePermissions, 'account' | 'capabilities'>>;
}

/**
 * Le compte de l'appel administre-t-il les connecteurs de tout l'espace ? **Repli fermé** (relance 1) : oui en espace
 * individuel (une seule personne, aucun contrôle de droits) ; en équipe, oui seulement pour un compte choisi sur ce
 * poste à qui `M365_ADMIN_CAPABILITY` est accordée sur tout l'espace. Équipe sans compte choisi, aperçu sans compte ou
 * lecture qui échoue : non. Les permissions ne sont calculées qu'en équipe, avec un compte choisi.
 */
export async function m365Administers(access: M365AccessReads): Promise<boolean> {
  try {
    const status = await access.status();
    if (!status.team) return true;
    if (!status.currentAccount) return false;
    const mine = await access.permissions();
    if (!mine.account || mine.account.id !== status.currentAccount.id) return false;
    const cap = mine.capabilities.find((c) => c.method === M365_ADMIN_CAPABILITY);
    return !!cap && (cap.decision === 'always' || cap.decision === 'granted');
  } catch {
    return false;
  }
}

/**
 * Liens du service avec le reste du produit, toujours par l'API (`ctx.app.call`) : le contrôle d'accès du compte de
 * l'appel s'applique à la lecture de la réunion et à l'export du compte rendu, comme à tout appel imbriqué.
 */
export function ports(ctx: ModuleContext): MicrosoftPorts {
  return {
    administers: () => m365Administers({ status: () => ctx.app.call('access.status'), permissions: () => ctx.app.call('access.myPermissions') }),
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
