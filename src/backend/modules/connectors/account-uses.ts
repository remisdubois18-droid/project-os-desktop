/**
 * Ce qui se sert d'un compte Google ou Microsoft 365 de ce poste, à nommer avant de le retirer.
 *
 * Retirer un compte Google annule aussi l'accès chez Google, pour toute l'application : « Revocation removes all OAuth 2.0 scopes
 * previously granted to a project […] for all clients registered under that project »
 * (developers.google.com/identity/protocols/oauth2/native-app, lue le 2026-12-24). Une messagerie ou un autre compte du poste, à la
 * même adresse et de la même application, devra donc se reconnecter. Microsoft n'a pas d'annulation : les jetons sont effacés du poste.
 */
import type { AccountUse } from '../../../core/contracts/api/connectors';
import type { MailLogin } from '../../../core/connectors/mail/login';
import type { Db } from '../../db/sqlite';
import { parseJson } from '../../util/json';

type Row = { label: string; name: string; deleted_at: string | null };
const use = (kind: AccountUse['kind'], r: Row): AccountUse => ({ kind, label: r.label, project: { name: r.name, trashed: r.deleted_at !== null } });

export function agendasOf(db: Db, provider: 'google' | 'microsoft', accountId: string): AccountUse[] {
  return db
    .all<Row>(
      `SELECT c.label, p.name, p.deleted_at FROM connector_agenda_connections c JOIN projects p ON p.id = c.project_id
       WHERE c.provider = ? AND c.account_id = ? AND c.archived_at IS NULL ORDER BY c.created_at, c.id`,
      provider,
      accountId,
    )
    .map((r) => use('agenda', r));
}

const ACCOUNTS = { google: 'connector_google_accounts', microsoft: 'connector_m365_accounts' } as const;

/** Nom d'un compte de ce poste, retiré compris. */
export function accountNamed(db: Db, provider: 'google' | 'microsoft', id: string): { label: string; removed: boolean } | null {
  const r = db.get<{ label: string; archived_at: string | null }>(`SELECT label, archived_at FROM ${ACCOUNTS[provider]} WHERE id = ?`, id);
  return r ? { label: r.label, removed: r.archived_at !== null } : null;
}

/** Projet Google de l'application : le numéro qui commence son identifiant ; sinon l'identifiant entier. */
const googleProject = (clientId: string): string => /^(\d+)-/.exec(clientId)?.[1] ?? clientId;

/** Messageries et autres comptes Google reliés à la même adresse par la même application. */
export function sameGoogleAccess(db: Db, account: { id: string; client_id: string; username: string | null }): AccountUse[] {
  const address = account.username?.toLowerCase();
  if (!address) return [];
  const project = googleProject(account.client_id);
  const mails = db
    .all<Row & { login: string; imap: string | null; smtp: string | null }>(
      'SELECT m.label, m.login, m.imap, m.smtp, p.name, p.deleted_at FROM connector_mail_accounts m JOIN projects p ON p.id = m.project_id WHERE m.login IS NOT NULL AND m.archived_at IS NULL ORDER BY m.created_at, m.id',
    )
    .filter((m) => {
      const login = parseJson<Partial<MailLogin>>(m.login, {});
      const of = (server: string | null) => parseJson<{ username?: string } | null>(server ?? 'null', null)?.username?.toLowerCase();
      return login.provider === 'google' && googleProject(login.clientId ?? '') === project && (of(m.imap) ?? of(m.smtp)) === address;
    })
    .map((m) => use('mail', m));
  const accounts = db
    .all<{ label: string; client_id: string; username: string }>('SELECT label, client_id, username FROM connector_google_accounts WHERE id <> ? AND archived_at IS NULL AND username IS NOT NULL ORDER BY created_at, id', account.id)
    .filter((a) => a.username.toLowerCase() === address && googleProject(a.client_id) === project)
    .map((a): AccountUse => ({ kind: 'account', label: a.label, project: null }));
  return [...mails, ...accounts];
}
