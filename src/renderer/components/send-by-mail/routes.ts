/**
 * Voies d'envoi proposées par la boîte « Envoyer par courriel » (chantier BAO-9, étape 1) : lues **sans trace**
 * (`decisionFor`, puis appel épinglé au compte de la décision), jamais par un appel « pour voir » qui inscrirait un refus au Journal en équipe.
 *
 * - Messagerie du projet (SMTP) : proposée seulement si l'aperçu **et** l'envoi (`connectors.mailPreviewSend`,
 *   `connectors.mailSend`, de nature « admin ») sont permis sans condition ; une décision « partielle » vaut « voie non
 *   proposée ». Comptes lus par `connectors.mailAccounts` (projet de l'onglet).
 * - Outlook (Microsoft 365) : proposé seulement si l'aperçu et l'envoi (`connectors.m365MailPreview`,
 *   `connectors.m365MailSend`) sont permis ; comptes lus par `connectors.m365Accounts`.
 *
 * Compte de la décision (D-116 ; relance 1) : les voies sont rendues avec le compte pour lequel les droits ont été lus.
 * L'aperçu et l'envoi partent ensuite par `callFor` avec ce compte : si le compte du poste a changé depuis, le noyau
 * refuse l'appel sans rien lire ni écrire. Si le compte change pendant la lecture elle-même, aucune voie n'est proposée
 * (le plus strict).
 *
 * Ce n'est pas une protection : le noyau contrôle chaque appel (aperçu et envoi compris).
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { sendRoutes, usableMailAccounts, usableOutlookAccounts, type SendRoute } from '../../../core/connectors/send-choice';
import { callFor, type AccountPin } from '../../api/client';
import { decisionFor } from '../permissions';

/** Voies proposées et compte pour lequel elles ont été décidées (`undefined` : hors équipe). */
export interface SendRoutes {
  account: AccountPin;
  routes: SendRoute[];
}

/**
 * Avis après lequel les voies sont à relire (étape 2) : un compte de messagerie ou Microsoft 365 créé, réglé ou retiré
 * (genres `mail_account`, `m365_account` ; leurs actions ne portent pas le nom de la méthode), un compte ou un droit
 * modifié (`access.*`).
 */
export function routesNotice(notices: readonly Pick<ChangeNotice, 'action' | 'entityKind'>[]): boolean {
  return notices.some((n) => n.entityKind === 'mail_account' || n.entityKind === 'm365_account' || n.action.startsWith('access.') || n.entityKind.startsWith('access_'));
}

/** Vrai si toutes les méthodes sont permises sans condition **au compte attendu** ; « partielle » vaut « non ». */
async function allowed(account: AccountPin, methods: readonly string[], projectId: string): Promise<boolean> {
  for (const m of methods) {
    const d = await decisionFor(m, projectId);
    if (d.permission !== 'yes' || d.account !== account) return false;
  }
  return true;
}

/** Lecture facultative, seulement si elle est permise au compte attendu, et épinglée à lui (jamais « pour voir »). */
async function readIfAllowed<M extends ApiMethod>(account: AccountPin, method: M, params: ApiParams<M>, projectId: string): Promise<ApiResult<M> | null> {
  if (!(await allowed(account, [method], projectId))) return null;
  return (callFor as (a: AccountPin, m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(account, method, params);
}

export async function loadSendRoutes(projectId: string): Promise<SendRoutes> {
  const account = (await decisionFor('connectors.mailPreviewSend', projectId)).account;
  const smtp = (await allowed(account, ['connectors.mailPreviewSend', 'connectors.mailSend'], projectId))
    ? usableMailAccounts((await readIfAllowed(account, 'connectors.mailAccounts', { projectId }, projectId)) ?? [], projectId)
    : [];
  const outlook = (await allowed(account, ['connectors.m365MailPreview', 'connectors.m365MailSend'], projectId))
    ? usableOutlookAccounts((await readIfAllowed(account, 'connectors.m365Accounts', {}, projectId)) ?? [])
    : [];
  return { account, routes: sendRoutes(smtp, outlook) };
}
