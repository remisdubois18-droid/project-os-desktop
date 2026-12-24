/**
 * Connexion de la messagerie du projet par un compte Google ou Microsoft (D-588) : serveurs, droits et points de connexion.
 * Fonctions pures.
 *
 * Documentation lue le 2026-12-24 :
 * - Microsoft : learn.microsoft.com/en-us/exchange/client-developer/legacy-protocols/how-to-authenticate-an-imap-pop-smtp-application-by-using-oauth
 *   (droits `IMAP.AccessAsUser.All` et `SMTP.Send` de `https://outlook.office.com`, `offline_access`) ;
 * - Google : developers.google.com/workspace/gmail/imap/xoauth2-protocol et …/imap-smtp (droit `https://mail.google.com/`) ;
 *   developers.google.com/identity/protocols/oauth2/native-app (retour sur `http://127.0.0.1:<port>`).
 *
 * Le jeton n'est remis qu'aux serveurs du fournisseur : un autre serveur est refusé à la création du compte et avant chaque usage.
 */
import { checkEndpoint, isLoopbackHost } from '../../providers/endpoint';

export const MAIL_LOGIN_PROVIDERS = ['microsoft', 'google'] as const;
export type MailLoginProvider = (typeof MAIL_LOGIN_PROVIDERS)[number];
export const MAIL_LOGIN_LABELS: Readonly<Record<MailLoginProvider, string>> = { microsoft: 'Microsoft', google: 'Google' };

/** Réglage gardé avec le compte de messagerie : aucun secret. */
export interface MailLogin {
  provider: MailLoginProvider;
  /** Identifiant d'application, saisi par l'organisation. */
  clientId: string;
  /** Annuaire Microsoft (`null` pour Google). */
  tenant: string | null;
  /** Service de connexion simulé, sur ce poste seulement (essais) ; `null` : celui du fournisseur. */
  authority: string | null;
}

type Security = 'tls' | 'starttls' | 'none';
interface Server {
  host: string;
  port: number;
  security: Security;
}

/** Serveurs proposés à la saisie. */
export const MAIL_LOGIN_SERVERS: Readonly<Record<MailLoginProvider, { imap: Server; smtp: Server }>> = {
  microsoft: { imap: { host: 'outlook.office365.com', port: 993, security: 'tls' }, smtp: { host: 'smtp.office365.com', port: 587, security: 'starttls' } },
  google: { imap: { host: 'imap.gmail.com', port: 993, security: 'tls' }, smtp: { host: 'smtp.gmail.com', port: 465, security: 'tls' } },
};

const TENANT = /^[A-Za-z0-9.-]{1,120}$/;

export function mailLoginProblems(login: MailLogin, servers: readonly Server[]): string[] {
  const out: string[] = [];
  const name = MAIL_LOGIN_LABELS[login.provider];
  if (!/^[A-Za-z0-9._-]{3,200}$/.test(login.clientId)) out.push('Identifiant d’application invalide.');
  if (login.provider === 'microsoft' && !TENANT.test(login.tenant ?? '')) out.push('Annuaire Microsoft manquant ou invalide.');
  if (login.authority !== null) {
    // Seulement un service simulé de ce poste, et alors avec des serveurs de ce poste.
    if (!checkEndpoint(login.authority, false).ok || !isLoopbackHost(new URL(login.authority).hostname)) out.push('Service de connexion non permis.');
    if (servers.some((s) => !isLoopbackHost(s.host))) out.push('Serveur de messagerie non permis avec ce service de connexion.');
    return out;
  }
  const known = MAIL_LOGIN_SERVERS[login.provider];
  const allowed: readonly string[] = [known.imap.host, known.smtp.host];
  for (const s of servers) {
    if (!allowed.includes(s.host.toLowerCase())) out.push(`Avec un compte ${name}, les serveurs sont « ${known.imap.host} » et « ${known.smtp.host} ».`);
    else if (s.security === 'none') out.push(`Avec un compte ${name}, la liaison doit être chiffrée.`);
  }
  return [...new Set(out)];
}

export function mailLoginEndpoints(login: MailLogin): { authorization: string; token: string; revocation: string | null } {
  if (login.provider === 'google') {
    const at = login.authority?.replace(/\/$/, '') ?? null;
    return at
      ? { authorization: `${at}/o/oauth2/v2/auth`, token: `${at}/token`, revocation: `${at}/revoke` }
      : { authorization: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', revocation: 'https://oauth2.googleapis.com/revoke' };
  }
  const base = `${login.authority?.replace(/\/$/, '') ?? 'https://login.microsoftonline.com'}/${encodeURIComponent(login.tenant ?? '')}/oauth2/v2.0`;
  return { authorization: `${base}/authorize`, token: `${base}/token`, revocation: null };
}

/** Droits demandés : au plus juste (lecture IMAP et envoi SMTP séparés chez Microsoft ; Google n'a qu'un droit pour les deux). */
export function mailLoginScopes(provider: MailLoginProvider, uses: { imap: boolean; smtp: boolean }): string[] {
  if (provider === 'google') return ['https://mail.google.com/'];
  return [...(uses.imap ? ['https://outlook.office.com/IMAP.AccessAsUser.All'] : []), ...(uses.smtp ? ['https://outlook.office.com/SMTP.Send'] : []), 'offline_access'];
}
