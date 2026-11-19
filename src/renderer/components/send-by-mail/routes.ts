/**
 * Voies d'envoi proposées par la boîte « Envoyer par courriel » (chantier BAO-9, étape 1) : lues **sans trace**
 * (`permissionFor`, `callIfAllowed`), jamais par un appel « pour voir » qui inscrirait un refus au Journal en équipe.
 *
 * - Messagerie du projet (SMTP) : proposée seulement si l'aperçu **et** l'envoi (`connectors.mailPreviewSend`,
 *   `connectors.mailSend`, de nature « admin ») sont permis sans condition ; une décision « partielle » vaut « voie non
 *   proposée ». Comptes lus par `connectors.mailAccounts` (projet de l'onglet).
 * - Outlook (Microsoft 365) : proposé seulement si l'aperçu et l'envoi (`connectors.m365MailPreview`,
 *   `connectors.m365MailSend`) sont permis ; comptes lus par `connectors.m365Accounts`.
 *
 * Ce n'est pas une protection : le noyau contrôle chaque appel (aperçu et envoi compris).
 */
import { sendRoutes, usableMailAccounts, usableOutlookAccounts, type SendRoute } from '../../../core/connectors/send-choice';
import { callIfAllowed, permissionFor } from '../permissions';

async function allowed(methods: readonly string[], projectId: string): Promise<boolean> {
  for (const m of methods) if ((await permissionFor(m, projectId)) !== 'yes') return false;
  return true;
}

export async function loadSendRoutes(projectId: string): Promise<SendRoute[]> {
  const smtp = (await allowed(['connectors.mailPreviewSend', 'connectors.mailSend'], projectId))
    ? usableMailAccounts((await callIfAllowed('connectors.mailAccounts', { projectId }, projectId)) ?? [], projectId)
    : [];
  const outlook = (await allowed(['connectors.m365MailPreview', 'connectors.m365MailSend'], projectId))
    ? usableOutlookAccounts((await callIfAllowed('connectors.m365Accounts', {}, projectId)) ?? [])
    : [];
  return sendRoutes(smtp, outlook);
}
