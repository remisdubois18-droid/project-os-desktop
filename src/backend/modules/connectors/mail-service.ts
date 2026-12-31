/**
 * Connecteur de messagerie IMAP/SMTP (mission 4 (b) ; catalogue `imap-smtp`) : compte de messagerie d'un projet.
 *
 * - **Lecture seule** (IMAP) : les derniers messages de la boîte choisie sont lus à la demande (`EXAMINE`,
 *   `BODY.PEEK`) : rien n'est marqué lu, déplacé ni supprimé ; leur texte n'est jamais conservé par Project OS.
 * - **Message → proposition** : un message devient une proposition d'objet (action, décision…) **à valider par un
 *   humain** (D-08) ; la source reprend l'expéditeur, l'objet, la date et le début du
 *   texte ; un message n'est proposé qu'une fois (clé `<uidvalidity>/<uid>`).
 * - **Envoi confirmé** (SMTP) : aperçu exact (message tel qu'il sera remis), puis envoi avec accord explicite et
 *   empreinte de l'aperçu, valable dix minutes et une seule fois (`accord.ts`) ; trace immuable sans le texte (destinataires, objet, empreinte, taille).
 * - **Compte rendu joint** (BAO-9, étape 2) : une version **publiée** du compte rendu d'une réunion du projet du compte
 *   part en pièce jointe (`multipart/mixed`). La pièce est fabriquée par `minutes-piece.ts`, la même aide que pour
 *   Microsoft 365 (appels imbriqués `meetings.get` et `meetings.exportMinutes` ;
 *   dossier de travail privé effacé dans tous les cas). L'empreinte de l'accord couvre le message entier, pièce
 *   comprise, et la dernière version publiée.
 *   La trace de l'envoi garde le nom, la taille et l'empreinte de la pièce (CF-COURRIEL-SUITES, BAO-9-D11), jamais
 *   son contenu ; réussi ou en échec, comme la trace Microsoft 365.
 * - Mot de passe (d'application) commun aux deux serveurs, dans le coffre du poste, lié aux serveurs et à
 *   l'identifiant ; jamais dans l'espace ni dans un message d'erreur.
 * - **Envoi seul** (mandat D-288, tranche envois, L2bis-A7) : un compte sans boîte IMAP (relais SMTP de l'organisation) ;
 *   colonne `imap` à la valeur JSON `null`. Le test ne joint que le relais ; la lecture et la proposition de messages
 *   sont refusées. Sans identifiant d'envoi (relais ouvert à ce poste), aucun mot de passe n'est demandé.
 * - **Réunion de l'envoi** (tranche envois, L2bis-E7) : la trace garde la réunion de l'envoi (`meeting_id`,
 *   `connectors.0011`), réussi ou en échec, avec ou sans pièce.
 * - **Invitation** (audit du 2026-12-11, INT-04, US-021, D-353) : le message peut porter une invitation iCalendar
 *   (`text/calendar; method=REQUEST`, `invitation-ics.ts`) au lieu d'une pièce jointe ; les destinataires sont les
 *   invités, l'expéditeur l'organisateur. Identifiant de l'événement stable par compte et réunion (un nouvel envoi met à
 *   jour l'événement reçu), révision croissante sans rien garder. La trace dit sa nature (`kind`, `connectors.0012`).
 */
import type { MailAccount, MailListing, MailProposalResult, MailSendPreview, MailSendTrace, MinutesPieceFormat, ConnectorRemoteTest } from '../../../core/contracts/api/connectors';
import type { FieldValues } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { MAIL_TEXT_MISSING, mailDescription } from '../../../core/documents/dropped';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { SECRET_OTHER_ADDRESS, bindSecret, rawSecret, readBoundSecret } from '../../../core/providers/secret-binding';
import { scrubSecrets } from '../../../core/providers/transport';
import { isVaultLockedError, type SecretStore } from '../../app/secrets';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from '../core/errors';
import { assertAccord, minuteOf, previewMinute, rememberPreview, reserveAccord, usedError, type AccordReservation, type AccordWords } from './accord';
import { OUTCOME_UNKNOWN, imapList, imapProbe, mailServerProblems, secretForms, smtpProbe, smtpSend, validAddress, messageOf, type MailAuth, type MailServer, type OutgoingMail } from './mail-wire';
import { cancellationIcs, invitationIcs, invitationSequence } from '../../../core/connectors/invitation-ics';
import { invitationProblems } from '../../../core/connectors/microsoft/invitation';
import { isKnownTimeZone } from '../../../core/connectors/ics';
import { onceEach } from '../../../core/domain/mail-address';
import { plural } from '../../../core/domain/text';
import { mailNeedsSecret } from '../../../core/connectors/send-choice';
import { invitedState, type InvitationTrace } from '../../../core/connectors/mail/invited';
import { mailLoginProblems, MAIL_LOGIN_LABELS, type MailLogin, type MailLoginProvider } from '../../../core/connectors/mail/login';
import { imapText, type MessageRef } from './mail/read';
import { MailLogins, type LoginTarget } from './mail/login';
import type { OAuthBrowser } from './oauth-browser';
import { LIVE_PROJECT, assertCanSend } from './trashed';
import { resumeWatch } from './health/store';
import { MINUTES_CONTENT_TYPES, minutesPiece, type MinutesPiecePorts, type Piece } from './minutes-piece';

export const MAIL_ENTITY = 'mail_account';
/** Accord de l'envoi (durée, usage unique) : règle commune, `accord.ts`. */
const ACCORD: AccordWords = { done: 'Ce message vient d’être envoyé', check: 'le message a pu être remis ; vérifiez auprès des destinataires', again: 'Pour un nouvel envoi' };

/**
 * Longueur minimale du mot de passe (MC17-M-2) : le masquage des messages (`scrubSecrets`) ignore les secrets de moins
 * de 4 caractères ; un mot de passe plus court serait recopié tel quel s'il revenait dans une réponse du serveur.
 * Choix réversible, à revoir (plutôt que masquer 1 à 3 caractères partout, ce qui défigurerait les messages).
 */
const MAIL_SECRET_MIN = 4;
const SHORT_SECRET = `Mot de passe trop court : ${MAIL_SECRET_MIN} caractères au moins (il ne pourrait pas être masqué dans les messages du serveur). Rien n’a été enregistré ni envoyé.`;

const secretKey = (id: string) => `connectors/mail-${id}`;

/** `first` (D-588) : dossier lu à la création, gardé quand il change ; dans un autre, la clé d'un message porte la marque du dossier. */
type ImapConfig = MailServer & { mailbox: string; first?: string };
type SmtpConfig = MailServer & { from: string };

interface AccountRow {
  id: string;
  project_id: string;
  label: string;
  imap: string;
  smtp: string | null;
  /** D-588 (`connectors.0018`) : connexion par compte (`MailLogin`), `NULL` pour un mot de passe. */
  login: string | null;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}

interface SendRow {
  id: string;
  account_id: string;
  at: string;
  by_name: string;
  recipients: string;
  subject: string;
  body_sha256: string;
  size: number;
  outcome: 'sent' | 'failed';
  error: string | null;
  /** Pièce jointe (CF-COURRIEL-SUITES, `connectors.0010`) : `NULL` sans pièce et pour les lignes d'avant. */
  attachment_name: string | null;
  attachment_size: number | null;
  attachment_sha256: string | null;
  /** Réunion de l'envoi (tranche envois, `connectors.0011`) : `NULL` sans réunion et pour les lignes d'avant. */
  meeting_id: string | null;
  /** Nature de l'envoi (US-021, `connectors.0012`) : `mail` pour les lignes d'avant. */
  kind: 'mail' | 'invitation';
  /** D-588 (`connectors.0018`) : invitation ou annulation (`SentEvent`) ; `NULL` pour un message et les lignes d'avant. */
  event: string | null;
}

/** Événement d'une invitation envoyée. */
interface SentEvent {
  method: 'REQUEST' | 'CANCEL';
  sequence: number;
  when: { start: string; end: string; timeZone: string } | null;
}

/** Invitations d'une réunion parties par un compte, de la plus ancienne à la plus récente. */
interface InvitationHistory {
  uid: string;
  mailbox: string | null;
  traces: InvitationTrace[];
  /** Dernière invitation (hors annulation). */
  last: { subject: string; at: string; sequence: number; when: SentEvent['when'] } | null;
  /** Plus grande révision envoyée ; -1 : aucune. */
  sequence: number;
}

export interface MailPorts extends MinutesPiecePorts {
  /** Ouverture du navigateur du système, pour la connexion par compte. */
  browser?: OAuthBrowser | null | undefined;
}

/** Invitation demandée avec l'envoi (US-021, D-353). */
interface InvitationAsk {
  start: string;
  end: string;
  timeZone: string;
  location?: string | undefined;
}
type SendAsk = { id: string; to: string[]; subject: string; body: string; meetingId?: string | undefined; minutes?: { version: number; minutesId?: string | undefined; format: MinutesPieceFormat } | undefined; invitation?: InvitationAsk | undefined; cancelInvitation?: true | undefined };

/** Message prêt à remettre, tel que l'aperçu l'a montré. */
interface Ready {
  smtp: SmtpConfig;
  mail: OutgoingMail;
  piece: Piece | null;
  event: SentEvent | null;
}

/** Origine à laquelle le mot de passe est lié ; `-` pour le serveur absent (boîte d'un compte d'envoi seul, ou envoi). */
const originOf = (imap: ImapConfig | null, smtp: SmtpConfig | null) => `mail:${imap ? `${imap.host}:${imap.port}` : '-'}|${smtp ? `${smtp.host}:${smtp.port}` : '-'}`;
/** Identifiant auquel le mot de passe est lié : celui de la boîte, sinon (envoi seul) celui du serveur d'envoi. */
const identityOf = (imap: ImapConfig | null, smtp: SmtpConfig | null) => imap?.username ?? smtp?.username ?? '';
/** Marque courte d'un dossier dans la clé d'un message (deux dossiers peuvent avoir les mêmes numéros). */
const folderMark = (mailbox: string) => sha256(new TextEncoder().encode(mailbox)).slice(0, 8);
const SEND_ONLY = 'Ce compte est une messagerie d’envoi seul : il n’a aucune boîte à lire.';

export class MailService {
  private readonly logins: MailLogins;
  /** Révision montrée par chaque aperçu d'invitation, par empreinte : l'envoi remet la même, ou est refusé si une autre est partie. */
  private readonly shown = new Map<string, number>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    /** Lectures de la réunion et du compte rendu, par l'API : `microsoft/handlers.ts`. */
    private readonly ports: MailPorts,
  ) {
    this.logins = new MailLogins(
      secrets,
      () => Date.parse(this.s.clockNow()),
      (id, connected) => {
        if (!connected || this.s.isClosed) return;
        const r = this.row(id);
        resumeWatch(this.s, 'mail', id);
        this.s.tx(() => this.record(r, 'secret_set', `Messagerie « ${r.label} » connectée par compte : jetons gardés dans le coffre du poste, jamais dans l’Espace de travail`));
      },
    );
  }

  /** Fermeture de l'espace : connexions en attente abandonnées. */
  dispose(): void {
    this.logins.dispose();
  }

  /* ------------------------------------------------------------------ Connexion par compte (D-588) */

  private targetOf(r: AccountRow): LoginTarget | null {
    const login = parseJson<MailLogin | null>(r.login ?? 'null', null);
    if (!login) return null;
    const imap = this.imapOf(r);
    const smtp = this.smtpOf(r);
    return { id: r.id, login, origin: originOf(imap, smtp), username: identityOf(imap, smtp), uses: { imap: imap !== null, smtp: smtp !== null } };
  }

  /** Serveurs contrôlés de nouveau : la ligne a pu être écrite ailleurs, et un jeton ne part que chez son fournisseur. */
  private checkedTarget(r: AccountRow): LoginTarget | null {
    const t = this.targetOf(r);
    if (!t) return null;
    const problems = mailLoginProblems(t.login, [this.imapOf(r), this.smtpOf(r)].filter((x) => x !== null));
    if (problems.length) throw new PosError('VALIDATION', `${problems.join(' ')} Rien n’a été envoyé.`);
    return t;
  }

  private loginTarget(id: string): { r: AccountRow; t: LoginTarget } {
    const r = this.active(id);
    const t = this.checkedTarget(r);
    if (!t) throw new PosError('VALIDATION', 'Cette messagerie emploie un mot de passe : elle n’a pas de compte à connecter.');
    return { r, t };
  }

  async connect(p: { id: string; appSecret?: string | undefined }): Promise<MailAccount> {
    const { r, t } = this.loginTarget(p.id);
    await this.logins.connect(t, this.ports.browser ?? null, p.appSecret);
    return this.toAccount(this.row(r.id));
  }

  async disconnect(id: string): Promise<MailAccount> {
    const { r, t } = this.loginTarget(id);
    await this.logins.disconnect(t);
    this.s.tx(() => this.record(r, 'secret_cleared', `Messagerie « ${r.label} » déconnectée : jetons effacés du coffre du poste`));
    return this.toAccount(this.row(r.id));
  }

  /** Mot de passe ou jeton à employer ; `null` : aucun mot de passe enregistré. */
  private async authOf(r: AccountRow): Promise<MailAuth | null> {
    const t = this.checkedTarget(r);
    return t ? { accessToken: await this.logins.accessToken(t) } : this.secretOf(r);
  }

  /* ------------------------------------------------------------------ Boîte lue (D-588 : `mail/inbox.ts`) */

  projectOf(id: string): string {
    return this.active(id).project_id;
  }

  /** Événement du Journal d'un compte, à appeler dans une transaction. */
  note(id: string, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.record(this.row(id), action, summary, data);
  }

  private keyOf(imap: ImapConfig, uidValidity: string, uid: number): string {
    return `${uidValidity}/${uid}${imap.first !== undefined && imap.first !== imap.mailbox ? `/${folderMark(imap.mailbox)}` : ''}`;
  }

  /** Lecture de la boîte, erreurs sans secret. */
  async reading<T>(id: string, fn: (box: { imap: ImapConfig; auth: MailAuth; refOf: (key: string) => MessageRef }) => Promise<T>): Promise<T> {
    const r = this.active(id);
    const imap = this.mailboxOf(r);
    const auth = await this.authOf(r);
    if (auth === null) throw new PosError('VALIDATION', 'Aucun mot de passe enregistré dans le coffre du poste pour ce compte.');
    const refOf = (key: string): MessageRef => {
      const m = /^(\d+)\/(\d+)(?:\/[0-9a-f]+)?$/.exec(key);
      if (!m || key !== this.keyOf(imap, m[1]!, Number(m[2]))) throw new PosError('NOT_FOUND', 'Ce message n’est pas dans le dossier lu : relisez la liste.');
      return { mailbox: imap.mailbox, uidValidity: m[1]!, uid: Number(m[2]) };
    };
    try {
      return await fn({ imap, auth, refOf });
    } catch (e) {
      throw PosError.is(e) ? new PosError(e.code, this.scrub(r.id, e.message)) : e;
    }
  }

  async setFolder(p: { id: string; rev: number; mailbox: string }): Promise<MailAccount> {
    if (/[\r\n\0"]/.test(p.mailbox)) throw new PosError('VALIDATION', 'Nom de dossier invalide. Rien n’a été changé.');
    // Ouvert d'abord en lecture seule : un dossier inconnu n'est jamais enregistré.
    await this.reading(p.id, ({ imap, auth }) => imapProbe(imap, auth, p.mailbox));
    this.s.tx(() => {
      const r = this.active(p.id);
      requireRev(Number(r.rev), p.rev);
      const imap = this.mailboxOf(r);
      if (imap.mailbox === p.mailbox) return;
      this.s.db.run('UPDATE connector_mail_accounts SET imap = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', JSON.stringify({ ...imap, mailbox: p.mailbox, first: imap.first ?? imap.mailbox }), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'updated', `Messagerie « ${r.label} » : dossier lu « ${p.mailbox} » (avant : « ${imap.mailbox} »), toujours en lecture seule`);
    });
    return this.toAccount(this.row(p.id));
  }

  /* ------------------------------------------------------------------ Invitations d'une réunion (D-588) */

  private isMeeting(id: string): boolean {
    const item = this.s.items.get(id);
    return !!findType(this.s.projects.methodOf(this.s.projects.get(item.projectId)), item.typeKey)?.traits.includes('meeting');
  }

  private invitationUid(r: AccountRow, smtp: SmtpConfig, p: { meetingId?: string | undefined; subject: string; start: string }): string {
    // Un invité ou une inscription (D-1113) : un rendez-vous par objet, car la même personne peut être invitée à deux moments.
    const apart = p.meetingId !== undefined && !this.isMeeting(p.meetingId);
    const domain = (smtp.from.split('@')[1] ?? 'project-os.local').replace(/[^A-Za-z0-9.-]/g, '');
    return `pos-${checksumOf({ account: r.id, meeting: p.meetingId ?? null, subject: p.meetingId && !apart ? null : p.subject.trim(), start: p.meetingId ? null : p.start }).slice(0, 32)}@${domain}`;
  }

  /** Invitations et annulations parties (ou d'issue inconnue) pour une réunion du projet du compte. */
  invitationHistory(id: string, meetingId: string): InvitationHistory {
    const r = this.active(id);
    this.assertMeeting(r, meetingId);
    const smtp = this.smtpOf(r);
    if (!smtp) throw new PosError('VALIDATION', 'Ce compte n’a pas de serveur d’envoi (SMTP).');
    const rows = this.s.db.all<Pick<SendRow, 'at' | 'recipients' | 'subject' | 'event' | 'outcome'>>(
      "SELECT at, recipients, subject, event, outcome FROM connector_mail_sends WHERE account_id = ? AND meeting_id = ? AND kind = 'invitation' AND (outcome = 'sent' OR error LIKE ?) ORDER BY at, rowid",
      r.id,
      meetingId,
      `${OUTCOME_UNKNOWN}%`,
    );
    const out: InvitationHistory = { uid: this.invitationUid(r, smtp, { meetingId, subject: '', start: '' }), mailbox: this.imapOf(r)?.mailbox ?? null, traces: [], last: null, sequence: -1 };
    for (const x of rows) {
      const e = parseJson<SentEvent | null>(x.event ?? 'null', null);
      // Ligne d'avant `connectors.0018` : une invitation, dont la révision est au plus la minute de l'envoi.
      const sequence = e?.sequence ?? invitationSequence(x.at);
      const cancel = e?.method === 'CANCEL';
      // Issue inconnue : la révision compte (le message a pu être remis), l'annulation reste à renvoyer (`invitedState`).
      out.traces.push({ at: x.at, recipients: parseJson<string[]>(x.recipients, []), cancel, unknown: x.outcome !== 'sent' });
      out.sequence = Math.max(out.sequence, sequence);
      if (!cancel) out.last = { subject: x.subject, at: x.at, sequence, when: e?.when ?? null };
    }
    return out;
  }

  private assertMeeting(r: AccountRow, meetingId: string): void {
    let project: string | null = null;
    try {
      project = this.s.items.get(meetingId).projectId;
    } catch (e) {
      if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
    }
    if (project !== r.project_id) throw new PosError('VALIDATION', 'Cette réunion n’appartient pas au projet de ce compte de messagerie. Rien n’a été envoyé.');
  }

  /** Révision d'une invitation ou d'une annulation : la minute de l'aperçu, et toujours plus que la dernière envoyée. */
  private nextSequence(r: AccountRow, meetingId: string | undefined, minute: string, shown: number | undefined): number {
    if (shown !== undefined) return shown;
    return Math.max(invitationSequence(minute), meetingId ? this.invitationHistory(r.id, meetingId).sequence + 1 : 0);
  }

  private cancellationOf(r: AccountRow, smtp: SmtpConfig, p: { to: string[]; meetingId?: string | undefined }, minute: string, shown: number | undefined): { calendar: string; event: SentEvent } {
    if (!p.meetingId) throw new PosError('VALIDATION', 'Une annulation concerne une réunion : ouvrez-la depuis cette réunion. Rien n’a été envoyé.');
    const h = this.invitationHistory(r.id, p.meetingId);
    const { invited } = invitedState(h.traces);
    const low = (a: string) => a.toLowerCase();
    const stranger = p.to.filter((a) => !invited.some((i) => low(i) === low(a)));
    if (!h.last || stranger.length) throw new PosError('VALIDATION', `${stranger.length ? `Pas d’invitation en cours pour ${stranger.join(', ')}` : 'Aucune invitation en cours'} : il n’y a rien à annuler. Rien n’a été envoyé.`);
    if (new Set(p.to.map(low)).size !== p.to.length) throw new PosError('VALIDATION', 'Un invité figure deux fois. Rien n’a été envoyé.');
    const sequence = this.nextSequence(r, p.meetingId, minute, shown);
    const event: SentEvent = { method: 'CANCEL', sequence, when: h.last.when };
    return { event, calendar: cancellationIcs({ uid: h.uid, sequence, stamp: minute, organizer: smtp.from, attendees: p.to, subject: h.last.subject, whole: p.to.length === invited.length, when: h.last.when }) };
  }

  private row(id: string): AccountRow {
    const r = this.s.db.get<AccountRow>('SELECT * FROM connector_mail_accounts WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Compte de messagerie introuvable.');
    return r;
  }

  /** Boîte lue ; `null` : messagerie d'envoi seul (valeur JSON `null` dans la colonne). */
  private imapOf(r: AccountRow): ImapConfig | null {
    return parseJson<ImapConfig | null>(r.imap, null);
  }

  /** Boîte d'un compte qui en a une ; refus nommé pour une messagerie d'envoi seul. */
  private mailboxOf(r: AccountRow): ImapConfig {
    const imap = this.imapOf(r);
    if (!imap) throw new PosError('VALIDATION', SEND_ONLY);
    return imap;
  }

  private bound(r: AccountRow) {
    const imap = this.imapOf(r);
    const smtp = this.smtpOf(r);
    return readBoundSecret(this.stored(r.id), originOf(imap, smtp), identityOf(imap, smtp));
  }

  private smtpOf(r: AccountRow): SmtpConfig | null {
    return parseJson<SmtpConfig | null>(r.smtp ?? 'null', null);
  }

  private stored(id: string): string | null {
    try {
      return this.secrets.get(secretKey(id));
    } catch {
      return null;
    }
  }

  private secretOf(r: AccountRow): string | null {
    const b = this.bound(r);
    if (b.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    // Mot de passe trop court pour être masqué sans défigurer les messages (MC17-M-2) : jamais utilisé.
    if (b.secret !== null && b.secret.length < MAIL_SECRET_MIN) throw new PosError('VALIDATION', SHORT_SECRET);
    return b.secret;
  }

  /** Message sans le mot de passe, ni ses formes `AUTH PLAIN` et `AUTH LOGIN` (base64, MC11-M-2 ; tranche envois). */
  private scrub(id: string, text: string): string {
    const raw = rawSecret(this.stored(id));
    const r = this.s.db.get<AccountRow>('SELECT * FROM connector_mail_accounts WHERE id = ?', id);
    const users = r ? [this.imapOf(r)?.username ?? '', this.smtpOf(r)?.username ?? ''] : [''];
    if (r?.login) {
      const tokens = this.logins.secretsOf(id);
      return scrubSecrets(text, [...tokens, ...tokens.flatMap((t) => users.flatMap((u) => secretForms(u, { accessToken: t })))]);
    }
    return scrubSecrets(text, raw ? users.flatMap((u) => secretForms(u, raw)) : [raw]);
  }

  private toAccount(r: AccountRow): MailAccount {
    const i = this.imapOf(r);
    const sm = this.smtpOf(r);
    const target = this.targetOf(r);
    const server = (x: MailServer) => ({ host: x.host, port: x.port, security: x.security, username: x.username, allowInsecure: !!x.allowInsecure });
    return {
      id: r.id,
      projectId: r.project_id,
      label: r.label,
      imap: i ? { ...server(i), mailbox: i.mailbox } : null,
      smtp: sm ? { ...server(sm), from: sm.from } : null,
      hasSecret: target ? this.logins.stateOf(target) === 'connected' : this.bound(r).state === 'ok',
      login: target ? this.logins.summary(target) : null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      archivedAt: r.archived_at,
    };
  }

  private record(r: AccountRow, action: string, summary: string, data: Record<string, unknown> = {}): void {
    this.s.record({ projectId: r.project_id, entityKind: MAIL_ENTITY, entityId: r.id, action, data: { ref: 'Messagerie', title: r.label, summary, ...data } });
  }

  list(p: { projectId?: string | undefined } = {}): MailAccount[] {
    const rows = p.projectId
      ? this.s.db.all<AccountRow>(`SELECT * FROM connector_mail_accounts WHERE ${LIVE_PROJECT} AND project_id = ? ORDER BY created_at`, p.projectId)
      : this.s.db.all<AccountRow>(`SELECT * FROM connector_mail_accounts WHERE ${LIVE_PROJECT} ORDER BY created_at`);
    return rows.map((r) => this.toAccount(r));
  }

  create(p: { projectId: string; label: string; imap?: ImapConfig | undefined; smtp?: SmtpConfig | undefined; login?: { provider: MailLoginProvider; clientId: string; tenant?: string | undefined; authority?: string | undefined } | undefined }): MailAccount {
    const imap: ImapConfig | null = p.imap ? { ...p.imap, host: p.imap.host.trim(), username: p.imap.username.trim(), mailbox: p.imap.mailbox.trim() } : null;
    const smtp: SmtpConfig | null = p.smtp ? { ...p.smtp, host: p.smtp.host.trim(), username: p.smtp.username.trim(), from: p.smtp.from.trim() } : null;
    // Envoi seul (tranche envois) : sans boîte, le serveur d'envoi est exigé.
    if (!imap && !smtp) throw new PosError('VALIDATION', 'Messagerie d’envoi seul : indiquez le serveur d’envoi (SMTP). Rien n’a été enregistré.');
    const issues = [...(imap ? mailServerProblems(imap, 'IMAP') : []), ...(smtp ? mailServerProblems(smtp, 'SMTP') : [])];
    if (imap && /[\r\n"]/.test(imap.mailbox)) issues.push('IMAP : nom de boîte invalide.');
    if (smtp && !validAddress(smtp.from)) issues.push('SMTP : adresse d’expéditeur invalide.');
    const login: MailLogin | null = p.login ? { provider: p.login.provider, clientId: p.login.clientId.trim(), tenant: p.login.provider === 'microsoft' ? (p.login.tenant?.trim() ?? '') : null, authority: p.login.authority?.trim() || null } : null;
    if (login) {
      issues.push(...mailLoginProblems(login, [imap, smtp].filter((x) => x !== null)));
      if ([imap, smtp].some((x) => x !== null && !x.username)) issues.push('L’adresse de la boîte est obligatoire pour se connecter par compte.');
    }
    if (issues.length) throw new PosError('VALIDATION', 'Le compte de messagerie est incomplet ou invalide.', issues.map((message) => ({ message })));
    const id = newId();
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO connector_mail_accounts (id, project_id, label, imap, smtp, login, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
        id,
        p.projectId,
        p.label.trim(),
        JSON.stringify(imap),
        smtp ? JSON.stringify(smtp) : null,
        login ? JSON.stringify(login) : null,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.record(
        this.row(id),
        'created',
        imap
          ? `Compte de messagerie « ${p.label.trim()} » (${imap.host}, boîte « ${imap.mailbox} »${smtp ? `, envoi par ${smtp.host}` : ''}) : lecture seule, aucun message lu`
          : `Messagerie d’envoi seul « ${p.label.trim()} » (envoi par ${smtp!.host}, aucune boîte lue)`,
      );
    });
    return this.toAccount(this.row(id));
  }

  archive(p: { id: string; rev: number }): MailAccount {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte de messagerie est déjà retiré.');
      this.s.db.run('UPDATE connector_mail_accounts SET archived_at = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'archived', `Compte de messagerie « ${r.label} » retiré (${this.forgetSecret(r)} ; trace conservée)`);
    });
    return this.toAccount(this.row(p.id));
  }

  /**
   * Efface ce que le coffre de ce poste garde pour ce compte, et dit ce qui a été fait. Un coffre verrouillé lève son erreur
   * dédiée, qui annule le retrait : l'écran propose de l'ouvrir, puis rejoue. Un compte repris d'un autre poste n'a rien ici.
   */
  private forgetSecret(r: AccountRow): string {
    const unlessLocked = (e: unknown) => {
      if (isVaultLockedError(e)) throw e;
    };
    let held = true;
    try {
      held = this.secrets.get(secretKey(r.id)) !== null;
    } catch (e) {
      unlessLocked(e); // gardé par une autre session : illisible, effacé quand même
    }
    try {
      this.logins.forget(r.id);
    } catch (e) {
      unlessLocked(e);
      return 'coffre du poste illisible : ce qu’il garde ne sert plus';
    }
    if (r.login) return 'connexion par compte retirée de ce poste';
    return held ? 'mot de passe effacé du coffre du poste' : 'aucun mot de passe sur ce poste';
  }

  setSecret(p: { id: string; secret: string }): MailAccount {
    const r = this.row(p.id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte de messagerie est retiré.');
    if (r.login) throw new PosError('VALIDATION', `Cette messagerie se connecte par un compte ${MAIL_LOGIN_LABELS[this.targetOf(r)!.login.provider]} : aucun mot de passe à enregistrer.`);
    if (p.secret.length < MAIL_SECRET_MIN) throw new PosError('VALIDATION', SHORT_SECRET);
    // Refus explicite si le poste ne chiffre pas : jamais écrit en clair ; lié aux serveurs et à l'identifiant.
    this.secrets.set(secretKey(r.id), bindSecret(p.secret, originOf(this.imapOf(r), this.smtpOf(r)), identityOf(this.imapOf(r), this.smtpOf(r))));
    this.s.tx(() => this.record(r, 'secret_set', `Mot de passe du compte « ${r.label} » enregistré dans le coffre du poste (jamais dans l’Espace de travail)`));
    return this.toAccount(r);
  }

  private active(id: string): AccountRow {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte de messagerie est retiré.');
    return r;
  }

  async test(id: string): Promise<ConnectorRemoteTest> {
    const r = this.active(id);
    const at = this.s.now();
    const steps: ConnectorRemoteTest['steps'] = [];
    const imap = this.imapOf(r);
    const smtp = this.smtpOf(r);
    try {
      const secret = await this.authOf(r);
      // Envoi seul vers un relais ouvert (identifiant vide) : aucun mot de passe demandé (tranche envois).
      if (secret === null && mailNeedsSecret({ imap, smtp })) throw new PosError('VALIDATION', 'Aucun mot de passe enregistré dans le coffre du poste pour ce compte.');
      if (imap) {
        const { count } = await imapProbe(imap, secret!, imap.mailbox);
        steps.push({ label: 'IMAP', ok: true, detail: `Boîte « ${imap.mailbox} » ouverte en lecture seule (${plural(count, 'message', 'messages')}) ; aucun message lu.` });
      }
      if (smtp) {
        await smtpProbe(smtp, smtp.username ? secret : null);
        steps.push({ label: 'SMTP', ok: true, detail: smtp.username ? 'Serveur d’envoi joint et identification acceptée ; aucun message envoyé.' : 'Serveur d’envoi joint, sans identification (relais ouvert à ce poste) ; aucun message envoyé.' });
      }
    } catch (e) {
      steps.push({ label: steps.length || !imap ? 'SMTP' : 'IMAP', ok: false, detail: this.scrub(r.id, errorMessages(e).join(' ')) });
    }
    const failed = steps.find((x) => !x.ok);
    return { ok: !failed, at, steps, error: failed ? failed.detail : null };
  }

  /**
   * Courriel de test (D-1022), par le même chemin qu'un envoi ordinaire, trace comprise. Le geste de la personne est l'accord : le
   * destinataire est l'adresse d'expédition du compte, jamais une adresse reçue de l'écran, et le texte est fixe.
   */
  async testSend(id: string): Promise<MailSendTrace> {
    const r = this.active(id);
    const smtp = this.smtpOf(r);
    if (!smtp) throw new PosError('VALIDATION', 'Cette messagerie ne sait que lire : aucun serveur d’envoi n’est réglé. Rien n’a été envoyé.');
    const ask = {
      id,
      to: [smtp.from],
      subject: 'Courriel de test de Project OS',
      body: 'Ce courriel vient de Project OS. Si vous le lisez, l’envoi fonctionne avec cette messagerie.\n\nVous n’avez rien à faire.',
    };
    const { fingerprint } = await this.previewSend(ask);
    return this.send({ ...ask, fingerprint, consent: true });
  }

  async messages(p: { id: string; limit?: number | undefined }): Promise<MailListing> {
    const r = this.active(p.id);
    const { imap, listed } = await this.reading(p.id, async (box) => ({ imap: box.imap, listed: await imapList(box.imap, box.auth, box.imap.mailbox, p.limit ?? 30) }));
    const proposed = new Map(this.s.db.all<{ message_key: string; proposal_id: string }>('SELECT message_key, proposal_id FROM connector_mail_proposals WHERE account_id = ?', r.id).map((x) => [x.message_key, x.proposal_id]));
    return {
      mailbox: imap.mailbox,
      messages: listed.messages.map((m) => {
        const key = this.keyOf(imap, listed.uidValidity, m.uid);
        return { key, from: m.from, subject: m.subject, date: m.date, size: m.size, snippet: m.snippet, proposalId: proposed.get(key) ?? null };
      }),
    };
  }

  /** Texte du message pour le champ de description du type ; vide si le type n'en a pas, ou si le message n'a pas de texte. Un texte qui n'a pas pu être lu est dit. */
  private async describe(id: string, key: string, type: ObjectTypeDef): Promise<FieldValues> {
    const field = type.roles?.description;
    if (!field) return {};
    const mail = await this.reading(id, ({ imap, auth, refOf }) => imapText(imap, auth, refOf(key)));
    if (!mail) return { [field]: MAIL_TEXT_MISSING };
    if (!mail.text) return {};
    return { [field]: mailDescription(mail, mail.sentAt ? formatDateFr(toIsoDate(new Date(mail.sentAt))) : null) };
  }

  async propose(p: { id: string; key: string; targetTypeKey: string; title?: string | undefined; withText?: boolean | undefined }): Promise<MailProposalResult> {
    const r = this.active(p.id);
    const assertNotProposed = (): void => {
      if (!this.s.db.get('SELECT 1 FROM connector_mail_proposals WHERE account_id = ? AND message_key = ?', r.id, p.key)) return;
      throw new PosError('CONFLICT', 'Ce message a déjà été proposé : voyez la rubrique « Propositions » du projet.');
    };
    assertNotProposed();
    // Relecture du message au moment de la demande : jamais une copie gardée.
    const listing = await this.messages({ id: p.id, limit: 200 });
    const m = listing.messages.find((x) => x.key === p.key);
    if (!m) throw new PosError('NOT_FOUND', 'Message introuvable dans la boîte (retiré, ou boîte réinitialisée) : relisez la liste.');
    const project = this.s.projects.get(r.project_id);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, p.targetTypeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.targetTypeKey} » n’existe pas dans la méthode du projet.`);
    const title = (p.title ?? m.subject).trim() || '(message sans objet)';
    // Jour du poste, comme la liste des messages : la date lue est en temps universel.
    const received = m.date ? formatDateFr(toIsoDate(new Date(m.date))) : '';
    const fields = p.withText ? await this.describe(r.id, p.key, type) : {};
    const actor = this.s.actor;
    const opId = newId();
    let proposalId = '';
    this.s.runServiceOperation({ kind: 'connector', operationId: opId, accountId: actor.id, accountName: actor.name, label: `Messagerie « ${r.label} »` }, () =>
      this.s.tx(() => {
        // Un second clic pendant la lecture du texte ne propose pas deux fois.
        assertNotProposed();
        const created = this.s.proposals.create({
          projectId: r.project_id,
          sourceKind: 'mail',
          sourceId: null,
          sourceExcerpt: `Message de ${m.from || '(expéditeur inconnu)'}${received ? ` du ${received}` : ''}, objet « ${m.subject || '(sans objet)'} »${m.snippet ? ` — « ${m.snippet.slice(0, 300)} »` : ''}`,
          targetTypeKey: type.key,
          payload: { title, fields },
        });
        proposalId = created.id;
        this.s.db.run('INSERT INTO connector_mail_proposals (account_id, message_key, proposal_id, at, by_name) VALUES (?, ?, ?, ?, ?)', r.id, p.key, created.id, this.s.now(), actor.name);
        this.record(r, 'proposed', `Message « ${m.subject || '(sans objet)'} » proposé comme « ${title} » (${type.label}) : à valider, aucun objet créé`, { proposalId: created.id });
      }),
    );
    return { proposalId, key: p.key };
  }

  private outgoing(r: AccountRow, p: { to: string[]; subject: string; body: string; meetingId?: string | undefined; invitation?: InvitationAsk | undefined; cancelInvitation?: true | undefined }, stamp: { date: string; messageId: string; boundary: string }, piece: Piece | null = null, shown?: number): { smtp: SmtpConfig; mail: OutgoingMail; event: SentEvent | null } {
    const smtp = this.smtpOf(r);
    if (!smtp) throw new PosError('VALIDATION', 'Ce compte n’a pas de serveur d’envoi (SMTP).');
    const given = p.to.map((x) => x.trim());
    // Une invitation nomme l'invité cité deux fois (`invitationProblems`) ; un message ne lui part qu'une fois.
    const to = p.invitation ? given : onceEach(given);
    const bad = to.filter((x) => !validAddress(x));
    if (bad.length) throw new PosError('VALIDATION', `${bad.length > 1 ? 'Adresses invalides' : 'Adresse invalide'} : ${bad.join(', ')}. Rien n’a été envoyé.`);
    if (/[\r\n]/.test(p.subject)) throw new PosError('VALIDATION', 'Objet invalide (retour à la ligne) : rien n’a été envoyé.');
    // Avec une pièce : `multipart/mixed` (texte, puis la pièce), frontière tirée du même cachet (minute de l'aperçu).
    const joined = piece ? { attachment: { fileName: piece.info.fileName, contentType: MINUTES_CONTENT_TYPES[piece.info.format], content: piece.content }, boundary: stamp.boundary } : {};
    const made = p.invitation ? this.calendarOf(r, smtp, { ...p, to }, p.invitation, stamp.date, shown) : p.cancelInvitation ? this.cancellationOf(r, smtp, { ...p, to }, stamp.date, shown) : null;
    const calendar = made ? { calendar: made.calendar, boundary: stamp.boundary } : {};
    return { smtp, event: made?.event ?? null, mail: { from: smtp.from, to, subject: p.subject.trim(), body: p.body, date: stamp.date, messageId: stamp.messageId, ...joined, ...calendar } };
  }

  /**
   * Invitation iCalendar (US-021, D-353) : mêmes contrôles que l'invitation Outlook (`invitationProblems` : objet, heures,
   * fin après le début, invités valides et sans doublon), fuseau connu de ce poste. Identifiant de l'événement stable
   * pour ce compte et cette réunion : un nouvel envoi met à jour l'événement déjà reçu au lieu d'en créer un second.
   */
  private calendarOf(r: AccountRow, smtp: SmtpConfig, p: { to: string[]; subject: string; body: string; meetingId?: string | undefined }, inv: InvitationAsk, minute: string, shown: number | undefined): { calendar: string; event: SentEvent } {
    const problems = invitationProblems({ subject: p.subject, body: p.body, start: inv.start, end: inv.end, timeZone: inv.timeZone, location: inv.location ?? '', attendees: p.to });
    if (!problems.length && !isKnownTimeZone(inv.timeZone)) problems.push('Fuseau horaire inconnu de ce poste.');
    if (problems.length) throw new PosError('VALIDATION', `${problems.join(' ')} Rien n’a été envoyé.`);
    const uid = this.invitationUid(r, smtp, { ...p, start: inv.start });
    const sequence = this.nextSequence(r, p.meetingId, minute, shown);
    const event: SentEvent = { method: 'REQUEST', sequence, when: { start: inv.start, end: inv.end, timeZone: inv.timeZone } };
    return { event, calendar: invitationIcs({ uid, sequence, stamp: minute, organizer: smtp.from, attendees: p.to, subject: p.subject, body: p.body, start: inv.start, end: inv.end, timeZone: inv.timeZone, location: inv.location ?? '' }) };
  }

  private stampOf(r: AccountRow, p: { to: string[]; subject: string; body: string; invitation?: InvitationAsk | undefined; cancelInvitation?: true | undefined }, minute: string, piece: Piece | null = null): { date: string; messageId: string; boundary: string } {
    // Horodatage et identifiant tirés de la minute de l'aperçu : l'aperçu et l'envoi remettent le même message.
    const h = checksumOf({ a: r.id, to: p.to, s: p.subject, b: sha256(new TextEncoder().encode(p.body)), minute, ...(piece ? { piece: piece.info.sha256 } : {}), ...(p.invitation ? { invitation: p.invitation } : {}), ...(p.cancelInvitation ? { cancel: true } : {}) }).slice(0, 24);
    const domain = (this.smtpOf(r)?.from.split('@')[1] ?? 'project-os.local').replace(/[^A-Za-z0-9.-]/g, '');
    return { date: minute, messageId: `<${h}@${domain}>`, boundary: `=_ProjectOS_${h}` };
  }

  /**
   * Aperçu et pièce d'un envoi (BAO-9, étape 2), dans l'ordre : compte, serveur d'envoi, adresses et objet ; réunion du
   * **projet du compte** (contrôle sans lecture par l'API, même phrase pour une réunion inconnue) ; puis seulement la
   * pièce (`minutes-piece.ts`). Le message montré est celui qui sera remis. `minute` : celle de l'aperçu.
   */
  private async prepared(p: SendAsk, minute: string, shown?: number): Promise<{ preview: MailSendPreview; ready: Ready; content: string }> {
    const r = this.active(p.id);
    assertCanSend(this.s, r.project_id);
    if (p.invitation && p.minutes) throw new PosError('VALIDATION', 'Une invitation ne porte pas de compte rendu en pièce jointe : envoyez-les séparément. Rien n’a été envoyé.');
    if (p.cancelInvitation && (p.invitation || p.minutes)) throw new PosError('VALIDATION', 'Une annulation part seule, sans invitation ni compte rendu. Rien n’a été envoyé.');
    const plain = this.outgoing(r, p, this.stampOf(r, p, minute), null, shown);
    if (p.meetingId) this.assertMeeting(r, p.meetingId);
    const piece = p.minutes ? await minutesPiece(this.ports, p.meetingId, p.minutes) : null;
    const { smtp, mail, event } = piece ? this.outgoing(r, p, this.stampOf(r, p, minute, piece), piece) : plain;
    const message = messageOf(mail);
    const preview: MailSendPreview = {
      destination: `${smtp.host}:${smtp.port}`,
      from: mail.from,
      to: mail.to,
      subject: mail.subject,
      message,
      size: Buffer.byteLength(message, 'utf8'),
      // L'accord couvre le message entier (pièce encodée comprise) et, avec une pièce, la réunion et la dernière version
      // publiée : un compte rendu republié depuis l'aperçu change l'empreinte, donc l'envoi est refusé.
      fingerprint: checksumOf({
        account: [r.id, r.rev],
        smtp,
        message,
        ...(piece ? { meeting: p.meetingId ?? null, minutes: { version: piece.info.version, latest: piece.info.latestVersion, format: piece.info.format, sha256: piece.info.sha256 } } : {}),
        // Tranche envois : sans pièce, la réunion rattachée à la trace est aussi couverte par l'accord.
        ...(!piece && p.meetingId ? { meeting: p.meetingId } : {}),
      }),
      attachment: piece?.info ?? null,
    };
    // Contenu sans la minute de l'aperçu : le même pour deux aperçus du même envoi (`accord.ts`).
    const content = checksumOf({ kind: 'smtp', account: r.id, to: mail.to, subject: mail.subject, body: p.body, piece: piece?.info.sha256 ?? null, invitation: p.invitation ?? null, ...(p.cancelInvitation ? { cancel: p.meetingId ?? null } : {}) });
    return { preview, ready: { smtp, mail, piece, event }, content };
  }

  async previewSend(p: SendAsk): Promise<MailSendPreview> {
    const minute = minuteOf(this.s.now());
    const { preview, ready, content } = await this.prepared(p, minute);
    if (ready.event) this.shown.set(preview.fingerprint, ready.event.sequence);
    if (this.shown.size > 500) this.shown.delete(this.shown.keys().next().value!);
    rememberPreview(preview.fingerprint, content, minute, this.s.now());
    return preview;
  }

  async send(p: SendAsk & { fingerprint: string; consent: true }): Promise<MailSendTrace> {
    // Message refait avec la minute de son aperçu, pas avec celle de l'horloge (`accord.ts`).
    const minute = previewMinute(p.fingerprint, this.s.now());
    const { preview, ready, content } = await this.prepared(p, minute ?? minuteOf(this.s.now()), this.shown.get(p.fingerprint));
    assertAccord(p.fingerprint, minute, preview.fingerprint, 'Le message ou le compte');
    const reservation = reserveAccord(p.fingerprint, content, minute, this.s.now(), ACCORD);
    try {
      return await this.sendReserved(p, preview, ready, content, reservation);
    } finally {
      reservation.end();
    }
  }

  /**
   * Refus tirés de la trace, donc valables après un redémarrage : même contenu (pièce et invitation comprises) envoyé, ou
   * d'issue inconnue, à la minute de l'aperçu ou depuis (MC11-M-1).
   */
  private assertNotSent(r: AccountRow, p: { meetingId?: string | undefined }, mail: OutgoingMail, content: string, event: SentEvent | null): void {
    const now = this.s.now();
    const minute = mail.date.slice(0, 16);
    const already = this.s.db.get<{ outcome: string; at: string }>(
      "SELECT outcome, at FROM connector_mail_sends WHERE account_id = ? AND content_sha256 = ? AND (outcome = 'sent' OR error LIKE ?) AND substr(at, 1, 16) BETWEEN ? AND ? ORDER BY at DESC LIMIT 1",
      r.id,
      content,
      `${OUTCOME_UNKNOWN}%`,
      minute,
      now.slice(0, 16),
    );
    if (already) throw usedError({ fate: already.outcome === 'sent' ? 'sent' : 'unknown', minute: minuteOf(already.at) }, now, ACCORD);
    // Partie après une plus récente de la même réunion, une invitation serait ignorée par les agendas des invités, ou
    // remplacerait la bonne.
    const newer = event !== null && p.meetingId !== undefined && this.invitationHistory(r.id, p.meetingId).sequence >= event.sequence;
    if (newer) throw new PosError('CONFLICT', 'Une autre invitation est partie pour cette réunion depuis l’aperçu : revoyez l’aperçu. Rien n’a été envoyé.');
  }

  private async sendReserved(p: SendAsk, preview: MailSendPreview, ready: Ready, content: string, reservation: AccordReservation): Promise<MailSendTrace> {
    const r = this.active(p.id);
    assertCanSend(this.s, r.project_id);
    // Le message remis est celui de l'aperçu que l'empreinte vient de vérifier (BAO-9, étape 2) : même cachet, même
    // pièce — rien n'est recalculé ni refabriqué ici (ni second export).
    const { smtp, mail, piece, event } = ready;
    const secret = smtp.username ? await this.authOf(r) : null;
    this.assertNotSent(r, p, mail, content, event);
    const id = newId();
    const base = (at: string) => ({ id, account_id: r.id, at, by_name: this.s.actor.name, recipients: JSON.stringify(mail.to), subject: mail.subject, body_sha256: sha256(new TextEncoder().encode(p.body)), size: preview.size });
    // Pièce de l'envoi (BAO-9-D11) : nom, taille et empreinte du fichier joint, jamais son contenu ; `NULL` sans pièce.
    // Réunion de l'envoi (tranche envois, L2bis-E7) : contrôlée par `prepared` (réunion du projet du compte), avec ou sans pièce.
    const joined = { attachment_name: piece?.info.fileName ?? null, attachment_size: piece?.info.size ?? null, attachment_sha256: piece?.info.sha256 ?? null, meeting_id: p.meetingId ?? null, kind: mail.calendar !== undefined ? 'invitation' : 'mail', content_sha256: content, event: event ? JSON.stringify(event) : null };
    const cancel = event?.method === 'CANCEL';
    const invitation = mail.calendar !== undefined;
    const INSERT_SEND =
      'INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome, error, attachment_name, attachment_size, attachment_sha256, meeting_id, kind, content_sha256, event) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
    try {
      await smtpSend(smtp, secret, mail);
    } catch (e) {
      const at = this.s.now();
      // Issue inconnue (le serveur a pu remettre le message) : accord consommé avant la trace (MC13-M-1, MC14-M-2).
      if (errorMessages(e).join(' ').startsWith(OUTCOME_UNKNOWN)) reservation.consume('unknown', at);
      const error = this.scrub(r.id, errorMessages(e).join(' '));
      this.s.tx(() => {
        this.s.db.run(INSERT_SEND, ...Object.values({ ...base(at), outcome: 'failed', error, ...joined }));
        this.record(r, 'send_failed', `${cancel ? 'Annulation d’invitation' : invitation ? 'Invitation' : 'Envoi'} « ${mail.subject} » à ${plural(mail.to.length, 'destinataire', 'destinataires')} : échec (${error})`, { sendId: id });
      });
      throw new PosError(PosError.is(e) ? e.code : 'CONFLICT', error);
    }
    // Message remis : l'accord est consommé quoi qu'il arrive à la trace (jamais un second envoi avec le même accord).
    const sentAt = this.s.now();
    reservation.consume('sent', sentAt);
    this.s.tx(() => {
      this.s.db.run(INSERT_SEND, ...Object.values({ ...base(sentAt), outcome: 'sent', error: null, ...joined }));
      this.record(r, 'sent', `${cancel ? 'Annulation d’invitation' : invitation ? 'Invitation' : 'Message'} « ${mail.subject} » envoyé${invitation ? 'e' : ''} à ${mail.to.join(', ')} par ${smtp.host} (accord explicite ; texte non conservé)`, {
        sendId: id,
        ...(invitation ? { kind: 'invitation' } : {}),
        // BAO-9, étape 2 : la pièce jointe (nom, version, format, empreinte) et sa réunion ; jamais son contenu.
        // Tranche envois : la réunion de l'envoi, avec ou sans pièce (comme la trace).
        ...(p.meetingId ? { meetingId: p.meetingId } : piece ? { meetingId: null } : {}),
        ...(piece ? { attachment: { fileName: piece.info.fileName, version: piece.info.version, format: piece.info.format, sha256: piece.info.sha256 } } : {}),
      });
    });
    return this.sends(r.id).find((x) => x.id === id)!;
  }

  sends(id: string): MailSendTrace[] {
    this.row(id);
    return this.s.db
      .all<SendRow>('SELECT * FROM connector_mail_sends WHERE account_id = ? ORDER BY at DESC, id DESC', id)
      .map((x) => ({ id: x.id, accountId: x.account_id, at: x.at, by: x.by_name, recipients: parseJson<string[]>(x.recipients, []), subject: x.subject, bodySha256: x.body_sha256, size: Number(x.size), outcome: x.outcome, error: x.error, attachment: x.attachment_name ? { fileName: x.attachment_name, size: Number(x.attachment_size ?? 0), sha256: x.attachment_sha256 ?? '' } : null, meetingId: x.meeting_id ?? null, kind: x.kind ?? 'mail', cancel: parseJson<SentEvent | null>(x.event ?? 'null', null)?.method === 'CANCEL' }));
  }
}
