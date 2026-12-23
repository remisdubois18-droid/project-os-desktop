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
import type { MailAccount, MailListing, MailProposalResult, MailSendPreview, MailSendTrace, ConnectorRemoteTest } from '../../../core/contracts/api/connectors';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { findType } from '../../../core/domain/method-model';
import { SECRET_OTHER_ADDRESS, bindSecret, rawSecret, readBoundSecret } from '../../../core/providers/secret-binding';
import { scrubSecrets } from '../../../core/providers/transport';
import type { SecretStore } from '../../app/secrets';
import { checksumOf, sha256 } from '../../util/hash';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from '../core/errors';
import { assertAccord, minuteOf, previewMinute, rememberPreview, reserveAccord, usedError, type AccordReservation, type AccordWords } from './accord';
import { OUTCOME_UNKNOWN, imapList, imapProbe, mailServerProblems, secretForms, smtpProbe, smtpSend, validAddress, messageOf, type MailServer, type OutgoingMail } from './mail-wire';
import { invitationIcs, invitationSequence } from '../../../core/connectors/invitation-ics';
import { invitationProblems } from '../../../core/connectors/microsoft/invitation';
import { isKnownTimeZone } from '../../../core/connectors/ics';
import { plural } from '../../../core/domain/text';
import { mailNeedsSecret } from '../../../core/connectors/send-choice';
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

type ImapConfig = MailServer & { mailbox: string };
type SmtpConfig = MailServer & { from: string };

interface AccountRow {
  id: string;
  project_id: string;
  label: string;
  imap: string;
  smtp: string | null;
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
}

/** Invitation demandée avec l'envoi (US-021, D-353). */
interface InvitationAsk {
  start: string;
  end: string;
  timeZone: string;
  location?: string | undefined;
}
type SendAsk = { id: string; to: string[]; subject: string; body: string; meetingId?: string | undefined; minutes?: { version: number; format: 'docx' | 'html' } | undefined; invitation?: InvitationAsk | undefined };

/** Message prêt à remettre, tel que l'aperçu l'a montré. */
interface Ready {
  smtp: SmtpConfig;
  mail: OutgoingMail;
  piece: Piece | null;
}

/** Origine à laquelle le mot de passe est lié ; `-` pour le serveur absent (boîte d'un compte d'envoi seul, ou envoi). */
const originOf = (imap: ImapConfig | null, smtp: SmtpConfig | null) => `mail:${imap ? `${imap.host}:${imap.port}` : '-'}|${smtp ? `${smtp.host}:${smtp.port}` : '-'}`;
/** Identifiant auquel le mot de passe est lié : celui de la boîte, sinon (envoi seul) celui du serveur d'envoi. */
const identityOf = (imap: ImapConfig | null, smtp: SmtpConfig | null) => imap?.username ?? smtp?.username ?? '';
const SEND_ONLY = 'Ce compte est une messagerie d’envoi seul : il n’a aucune boîte à lire.';

export class MailService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    /** Lectures de la réunion et du compte rendu, par l'API : `microsoft/handlers.ts`. */
    private readonly ports: MinutesPiecePorts,
  ) {}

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
    return scrubSecrets(text, raw ? users.flatMap((u) => secretForms(u, raw)) : [raw]);
  }

  private toAccount(r: AccountRow): MailAccount {
    const i = this.imapOf(r);
    const sm = this.smtpOf(r);
    const server = (x: MailServer) => ({ host: x.host, port: x.port, security: x.security, username: x.username, allowInsecure: !!x.allowInsecure });
    return {
      id: r.id,
      projectId: r.project_id,
      label: r.label,
      imap: i ? { ...server(i), mailbox: i.mailbox } : null,
      smtp: sm ? { ...server(sm), from: sm.from } : null,
      hasSecret: this.bound(r).state === 'ok',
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
      ? this.s.db.all<AccountRow>('SELECT * FROM connector_mail_accounts WHERE project_id = ? ORDER BY created_at', p.projectId)
      : this.s.db.all<AccountRow>('SELECT * FROM connector_mail_accounts ORDER BY created_at');
    return rows.map((r) => this.toAccount(r));
  }

  create(p: { projectId: string; label: string; imap?: ImapConfig | undefined; smtp?: SmtpConfig | undefined }): MailAccount {
    const imap: ImapConfig | null = p.imap ? { ...p.imap, host: p.imap.host.trim(), username: p.imap.username.trim(), mailbox: p.imap.mailbox.trim() } : null;
    const smtp: SmtpConfig | null = p.smtp ? { ...p.smtp, host: p.smtp.host.trim(), username: p.smtp.username.trim(), from: p.smtp.from.trim() } : null;
    // Envoi seul (tranche envois) : sans boîte, le serveur d'envoi est exigé.
    if (!imap && !smtp) throw new PosError('VALIDATION', 'Messagerie d’envoi seul : indiquez le serveur d’envoi (SMTP). Rien n’a été enregistré.');
    const issues = [...(imap ? mailServerProblems(imap, 'IMAP') : []), ...(smtp ? mailServerProblems(smtp, 'SMTP') : [])];
    if (imap && /[\r\n"]/.test(imap.mailbox)) issues.push('IMAP : nom de boîte invalide.');
    if (smtp && !validAddress(smtp.from)) issues.push('SMTP : adresse d’expéditeur invalide.');
    if (issues.length) throw new PosError('VALIDATION', 'Le compte de messagerie est incomplet ou invalide.', issues.map((message) => ({ message })));
    const id = newId();
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO connector_mail_accounts (id, project_id, label, imap, smtp, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
        id,
        p.projectId,
        p.label.trim(),
        JSON.stringify(imap),
        smtp ? JSON.stringify(smtp) : null,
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
      this.record(r, 'archived', `Compte de messagerie « ${r.label} » retiré (mot de passe effacé du coffre du poste ; trace conservée)`);
    });
    try {
      this.secrets.delete(secretKey(p.id));
    } catch {
      /* coffre illisible : le compte reste retiré, le secret ne sert plus */
    }
    return this.toAccount(this.row(p.id));
  }

  setSecret(p: { id: string; secret: string }): MailAccount {
    const r = this.row(p.id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte de messagerie est retiré.');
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
      const secret = this.secretOf(r);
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

  async messages(p: { id: string; limit?: number | undefined }): Promise<MailListing> {
    const r = this.active(p.id);
    const imap = this.mailboxOf(r);
    const secret = this.secretOf(r);
    if (secret === null) throw new PosError('VALIDATION', 'Aucun mot de passe enregistré dans le coffre du poste pour ce compte.');
    let listed;
    try {
      listed = await imapList(imap, secret, imap.mailbox, p.limit ?? 30);
    } catch (e) {
      throw PosError.is(e) ? new PosError(e.code, this.scrub(r.id, e.message)) : e;
    }
    const proposed = new Map(this.s.db.all<{ message_key: string; proposal_id: string }>('SELECT message_key, proposal_id FROM connector_mail_proposals WHERE account_id = ?', r.id).map((x) => [x.message_key, x.proposal_id]));
    return {
      mailbox: imap.mailbox,
      messages: listed.messages.map((m) => {
        const key = `${listed.uidValidity}/${m.uid}`;
        return { key, from: m.from, subject: m.subject, date: m.date, size: m.size, snippet: m.snippet, proposalId: proposed.get(key) ?? null };
      }),
    };
  }

  async propose(p: { id: string; key: string; targetTypeKey: string; title?: string | undefined }): Promise<MailProposalResult> {
    const r = this.active(p.id);
    if (this.s.db.get('SELECT 1 FROM connector_mail_proposals WHERE account_id = ? AND message_key = ?', r.id, p.key)) {
      throw new PosError('CONFLICT', 'Ce message a déjà été proposé : voyez la rubrique « Propositions » du projet.');
    }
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
    const actor = this.s.actor;
    const opId = newId();
    let proposalId = '';
    this.s.runServiceOperation({ kind: 'connector', operationId: opId, accountId: actor.id, accountName: actor.name, label: `Messagerie « ${r.label} »` }, () =>
      this.s.tx(() => {
        const created = this.s.proposals.create({
          projectId: r.project_id,
          sourceKind: 'mail',
          sourceId: null,
          sourceExcerpt: `Message de ${m.from || '(expéditeur inconnu)'}${m.date ? ` du ${m.date.slice(0, 10)}` : ''}, objet « ${m.subject || '(sans objet)'} »${m.snippet ? ` — « ${m.snippet.slice(0, 300)} »` : ''}`,
          targetTypeKey: type.key,
          payload: { title, fields: {} },
        });
        proposalId = created.id;
        this.s.db.run('INSERT INTO connector_mail_proposals (account_id, message_key, proposal_id, at, by_name) VALUES (?, ?, ?, ?, ?)', r.id, p.key, created.id, this.s.now(), actor.name);
        this.record(r, 'proposed', `Message « ${m.subject || '(sans objet)'} » proposé comme « ${title} » (${type.label}) : à valider, aucun objet créé`, { proposalId: created.id });
      }),
    );
    return { proposalId, key: p.key };
  }

  private outgoing(r: AccountRow, p: { to: string[]; subject: string; body: string; meetingId?: string | undefined; invitation?: InvitationAsk | undefined }, stamp: { date: string; messageId: string; boundary: string }, piece: Piece | null = null): { smtp: SmtpConfig; mail: OutgoingMail } {
    const smtp = this.smtpOf(r);
    if (!smtp) throw new PosError('VALIDATION', 'Ce compte n’a pas de serveur d’envoi (SMTP).');
    const to = p.to.map((x) => x.trim());
    const bad = to.filter((x) => !validAddress(x));
    if (bad.length) throw new PosError('VALIDATION', `${bad.length > 1 ? 'Adresses invalides' : 'Adresse invalide'} : ${bad.join(', ')}. Rien n’a été envoyé.`);
    if (/[\r\n]/.test(p.subject)) throw new PosError('VALIDATION', 'Objet invalide (retour à la ligne) : rien n’a été envoyé.');
    // Avec une pièce : `multipart/mixed` (texte, puis la pièce), frontière tirée du même cachet (minute de l'aperçu).
    const joined = piece ? { attachment: { fileName: piece.info.fileName, contentType: MINUTES_CONTENT_TYPES[piece.info.format], content: piece.content }, boundary: stamp.boundary } : {};
    const calendar = p.invitation ? { calendar: this.calendarOf(r, smtp, { ...p, to }, p.invitation, stamp.date), boundary: stamp.boundary } : {};
    return { smtp, mail: { from: smtp.from, to, subject: p.subject.trim(), body: p.body, date: stamp.date, messageId: stamp.messageId, ...joined, ...calendar } };
  }

  /**
   * Invitation iCalendar (US-021, D-353) : mêmes contrôles que l'invitation Outlook (`invitationProblems` : objet, heures,
   * fin après le début, invités valides et sans doublon), fuseau connu de ce poste. Identifiant de l'événement stable
   * pour ce compte et cette réunion : un nouvel envoi met à jour l'événement déjà reçu au lieu d'en créer un second.
   */
  private calendarOf(r: AccountRow, smtp: SmtpConfig, p: { to: string[]; subject: string; body: string; meetingId?: string | undefined }, inv: InvitationAsk, minute: string): string {
    const problems = invitationProblems({ subject: p.subject, body: p.body, start: inv.start, end: inv.end, timeZone: inv.timeZone, location: inv.location ?? '', attendees: p.to });
    if (!problems.length && !isKnownTimeZone(inv.timeZone)) problems.push('Fuseau horaire inconnu de ce poste.');
    if (problems.length) throw new PosError('VALIDATION', `${problems.join(' ')} Rien n’a été envoyé.`);
    const domain = (smtp.from.split('@')[1] ?? 'project-os.local').replace(/[^A-Za-z0-9.-]/g, '');
    const uid = `pos-${checksumOf({ account: r.id, meeting: p.meetingId ?? null, subject: p.meetingId ? null : p.subject.trim(), start: p.meetingId ? null : inv.start }).slice(0, 32)}@${domain}`;
    return invitationIcs({ uid, sequence: invitationSequence(minute), stamp: minute, organizer: smtp.from, attendees: p.to, subject: p.subject, body: p.body, start: inv.start, end: inv.end, timeZone: inv.timeZone, location: inv.location ?? '' });
  }

  private stampOf(r: AccountRow, p: { to: string[]; subject: string; body: string; invitation?: InvitationAsk | undefined }, minute: string, piece: Piece | null = null): { date: string; messageId: string; boundary: string } {
    // Horodatage et identifiant tirés de la minute de l'aperçu : l'aperçu et l'envoi remettent le même message.
    const h = checksumOf({ a: r.id, to: p.to, s: p.subject, b: sha256(new TextEncoder().encode(p.body)), minute, ...(piece ? { piece: piece.info.sha256 } : {}), ...(p.invitation ? { invitation: p.invitation } : {}) }).slice(0, 24);
    const domain = (this.smtpOf(r)?.from.split('@')[1] ?? 'project-os.local').replace(/[^A-Za-z0-9.-]/g, '');
    return { date: minute, messageId: `<${h}@${domain}>`, boundary: `=_ProjectOS_${h}` };
  }

  /**
   * Aperçu et pièce d'un envoi (BAO-9, étape 2), dans l'ordre : compte, serveur d'envoi, adresses et objet ; réunion du
   * **projet du compte** (contrôle sans lecture par l'API, même phrase pour une réunion inconnue) ; puis seulement la
   * pièce (`minutes-piece.ts`). Le message montré est celui qui sera remis. `minute` : celle de l'aperçu.
   */
  private async prepared(p: SendAsk, minute: string): Promise<{ preview: MailSendPreview; ready: Ready; content: string }> {
    const r = this.active(p.id);
    if (p.invitation && p.minutes) throw new PosError('VALIDATION', 'Une invitation ne porte pas de compte rendu en pièce jointe : envoyez-les séparément. Rien n’a été envoyé.');
    const plain = this.outgoing(r, p, this.stampOf(r, p, minute));
    if (p.meetingId) {
      let project: string | null = null;
      try {
        project = this.s.items.get(p.meetingId).projectId;
      } catch (e) {
        if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
      }
      if (project !== r.project_id) throw new PosError('VALIDATION', 'Cette réunion n’appartient pas au projet de ce compte de messagerie. Rien n’a été envoyé.');
    }
    const piece = p.minutes ? await minutesPiece(this.ports, p.meetingId, p.minutes) : null;
    const { smtp, mail } = piece ? this.outgoing(r, p, this.stampOf(r, p, minute, piece), piece) : plain;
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
    const content = checksumOf({ kind: 'smtp', account: r.id, to: mail.to, subject: mail.subject, body: p.body, piece: piece?.info.sha256 ?? null, invitation: p.invitation ?? null });
    return { preview, ready: { smtp, mail, piece }, content };
  }

  async previewSend(p: SendAsk): Promise<MailSendPreview> {
    const minute = minuteOf(this.s.now());
    const { preview, content } = await this.prepared(p, minute);
    rememberPreview(preview.fingerprint, content, minute, this.s.now());
    return preview;
  }

  async send(p: SendAsk & { fingerprint: string; consent: true }): Promise<MailSendTrace> {
    // Message refait avec la minute de son aperçu, pas avec celle de l'horloge (`accord.ts`).
    const minute = previewMinute(p.fingerprint, this.s.now());
    const { preview, ready, content } = await this.prepared(p, minute ?? minuteOf(this.s.now()));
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
  private assertNotSent(r: AccountRow, p: { meetingId?: string | undefined }, mail: OutgoingMail, content: string): void {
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
    // Invitation : son numéro de révision est la minute de l'aperçu. Partie après une plus récente de la même réunion, elle
    // serait ignorée par les agendas des invités, ou remplacerait la bonne.
    if (mail.calendar === undefined || !p.meetingId) return;
    const newer = this.s.db.get(
      "SELECT 1 FROM connector_mail_sends WHERE account_id = ? AND meeting_id = ? AND kind = 'invitation' AND (outcome = 'sent' OR error LIKE ?) AND substr(at, 1, 16) > ? AND substr(at, 1, 16) <= ?",
      r.id,
      p.meetingId,
      `${OUTCOME_UNKNOWN}%`,
      minute,
      now.slice(0, 16),
    );
    if (newer) throw new PosError('CONFLICT', 'Une autre invitation est partie pour cette réunion depuis l’aperçu : revoyez l’aperçu. Rien n’a été envoyé.');
  }

  private async sendReserved(p: SendAsk, preview: MailSendPreview, ready: Ready, content: string, reservation: AccordReservation): Promise<MailSendTrace> {
    const r = this.active(p.id);
    // Le message remis est celui de l'aperçu que l'empreinte vient de vérifier (BAO-9, étape 2) : même cachet, même
    // pièce — rien n'est recalculé ni refabriqué ici (ni second export).
    const { smtp, mail, piece } = ready;
    this.assertNotSent(r, p, mail, content);
    const secret = smtp.username ? this.secretOf(r) : null;
    const id = newId();
    const base = (at: string) => ({ id, account_id: r.id, at, by_name: this.s.actor.name, recipients: JSON.stringify(mail.to), subject: mail.subject, body_sha256: sha256(new TextEncoder().encode(p.body)), size: preview.size });
    // Pièce de l'envoi (BAO-9-D11) : nom, taille et empreinte du fichier joint, jamais son contenu ; `NULL` sans pièce.
    // Réunion de l'envoi (tranche envois, L2bis-E7) : contrôlée par `prepared` (réunion du projet du compte), avec ou sans pièce.
    const joined = { attachment_name: piece?.info.fileName ?? null, attachment_size: piece?.info.size ?? null, attachment_sha256: piece?.info.sha256 ?? null, meeting_id: p.meetingId ?? null, kind: mail.calendar !== undefined ? 'invitation' : 'mail', content_sha256: content };
    const invitation = mail.calendar !== undefined;
    const INSERT_SEND =
      'INSERT INTO connector_mail_sends (id, account_id, at, by_name, recipients, subject, body_sha256, size, outcome, error, attachment_name, attachment_size, attachment_sha256, meeting_id, kind, content_sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
    try {
      await smtpSend(smtp, secret, mail);
    } catch (e) {
      const at = this.s.now();
      // Issue inconnue (le serveur a pu remettre le message) : accord consommé avant la trace (MC13-M-1, MC14-M-2).
      if (errorMessages(e).join(' ').startsWith(OUTCOME_UNKNOWN)) reservation.consume('unknown', at);
      const error = this.scrub(r.id, errorMessages(e).join(' '));
      this.s.tx(() => {
        this.s.db.run(INSERT_SEND, ...Object.values({ ...base(at), outcome: 'failed', error, ...joined }));
        this.record(r, 'send_failed', `${invitation ? 'Invitation' : 'Envoi'} « ${mail.subject} » à ${plural(mail.to.length, 'destinataire', 'destinataires')} : échec (${error})`, { sendId: id });
      });
      throw new PosError(PosError.is(e) ? e.code : 'CONFLICT', error);
    }
    // Message remis : l'accord est consommé quoi qu'il arrive à la trace (jamais un second envoi avec le même accord).
    const sentAt = this.s.now();
    reservation.consume('sent', sentAt);
    this.s.tx(() => {
      this.s.db.run(INSERT_SEND, ...Object.values({ ...base(sentAt), outcome: 'sent', error: null, ...joined }));
      this.record(r, 'sent', `${invitation ? 'Invitation' : 'Message'} « ${mail.subject} » envoyé${invitation ? 'e' : ''} à ${mail.to.join(', ')} par ${smtp.host} (accord explicite ; texte non conservé)`, {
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
      .map((x) => ({ id: x.id, accountId: x.account_id, at: x.at, by: x.by_name, recipients: parseJson<string[]>(x.recipients, []), subject: x.subject, bodySha256: x.body_sha256, size: Number(x.size), outcome: x.outcome, error: x.error, attachment: x.attachment_name ? { fileName: x.attachment_name, size: Number(x.attachment_size ?? 0), sha256: x.attachment_sha256 ?? '' } : null, meetingId: x.meeting_id ?? null, kind: x.kind ?? 'mail' }));
  }
}
