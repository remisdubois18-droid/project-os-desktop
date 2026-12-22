/**
 * Voies d'envoi proposées par la boîte « Envoyer par courriel » (chantier BAO-9, étape 1) : la messagerie du projet (SMTP, comptes lus par
 * `connectors.mailAccounts`) et Outlook (Microsoft 365, comptes lus par `connectors.m365Accounts`). Le noyau contrôle chaque appel (aperçu et envoi compris).
 */
import type { ChangeNotice } from '../../../core/contracts/entities';
import { sendRoutes, usableMailAccounts, usableOutlookAccounts, type SendRoute } from '../../../core/connectors/send-choice';
import { call } from '../../api/client';

/** Voies proposées. */
export interface SendRoutes {
  routes: SendRoute[];
}

/**
 * Avis après lequel les voies sont à relire (étape 2) : un compte de messagerie ou Microsoft 365 créé, réglé ou retiré
 * (genres `mail_account`, `m365_account` ; leurs actions ne portent pas le nom de la méthode).
 */
export function routesNotice(notices: readonly Pick<ChangeNotice, 'entityKind'>[]): boolean {
  return notices.some((n) => n.entityKind === 'mail_account' || n.entityKind === 'm365_account');
}

export async function loadSendRoutes(projectId: string): Promise<SendRoutes> {
  const smtp = usableMailAccounts(await call('connectors.mailAccounts', { projectId }), projectId);
  const outlook = usableOutlookAccounts(await call('connectors.m365Accounts', {}));
  return { routes: sendRoutes(smtp, outlook) };
}
