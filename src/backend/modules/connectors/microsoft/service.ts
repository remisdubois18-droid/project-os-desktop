/**
 * Connecteur Microsoft 365 par Microsoft Graph (chantier CONN-M365 ; UC-39, UC-29, UC-32 ; catalogue `microsoft-graph`).
 *
 * - **Compte du poste** : identifiant d'application et annuaire saisis par l'organisation (jamais fournis par le
 *   produit), origines, usages ; table `connector_m365_accounts`, sans aucun jeton.
 * - **Connexion** : OAuth 2.0, code d'autorisation avec PKCE, par le navigateur du système et une adresse de retour sur
 *   la boucle locale (`oauth.ts`, générique). L'adresse d'autorisation est rendue **avant** toute ouverture ; le
 *   navigateur n'est ouvert que par l'interface injectée (`oauth-browser.ts`), sinon l'adresse est à ouvrir ou à copier.
 * - **Jetons** : coffre du poste seulement (`oauth-store.ts`, clé `connectors/m365-<id>`), liés à l'application et aux
 *   origines. Renouvelés avant l'échéance ; après une rotation, le nouveau jeton est écrit au coffre **avant** d'être
 *   utilisé ; si cette écriture échoue, les jetons ne vivent que dans la mémoire de la session et le compte passe
 *   « reconnexion nécessaire » : l'ancien jeton du coffre n'est plus jamais envoyé. Jamais dans l'espace, l'historique,
 *   une réponse d'API ni un message d'erreur.
 * - **Agenda** : les événements d'une période sont écrits dans un fichier `.ics` choisi par la personne, puis proposés
 *   par **l'agenda entrant existant** (`service.ts` : analyse, puis `connectors.apply` confirmé). Aucun second mécanisme.
 * - **Invitation et courriel** : aperçu exact, accord explicite, empreinte de l'aperçu, accord à usage unique, trace
 *   sans le texte — les règles de la messagerie (`mail-service.ts`), dont ce service reprend le format du message
 *   (`buildMessage`), le contrôle d'adresse, la marque d'issue inconnue et les formes du contrat. La garde « un accord
 *   ne sert qu'une fois » de `mail-service.ts` est privée et liée à SMTP : elle est rejouée ici à l'identique sur la
 *   table des envois Microsoft 365 (demande M365-D3 de la fiche : la partager).
 * - **Sans connexion** : chaque méthode qui lirait ou enverrait refuse nettement, avant tout réseau.
 * - **À qui est le compte** (CONN-M365-2 ; réponse du propriétaire du 2026-11-18, « Aussi les chefs de projet ») : le
 *   compte Microsoft 365 est celui de la personne qui l'a relié (`owner_id`). Elle seule s'en sert (`assertMine`) ; elle
 *   seule le déconnecte ou le retire, sauf un compte qui administre les connecteurs sur tout l'espace
 *   (`assertMineOrAdmin`), qui garde ce geste sûr sans jamais se servir du compte ; la liste ne rend à un compte que
 *   les siens, sauf à cette même administration.
 * - **Compte rendu joint** (CONN-M365-2, « Joindre le document ») : le fichier d'une version **publiée** est obtenu par
 *   l'appel imbriqué `meetings.exportMinutes` (contrôle d'accès du compte qui envoie compris), dans un dossier de
 *   travail privé créé puis effacé ici ; il part en pièce jointe d'un message `multipart/mixed`. L'empreinte de
 *   l'accord couvre le message entier, pièce comprise, et la dernière version publiée.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join } from 'node:path';
import { CONNECTOR_MAX_BYTES, M365_ATTACHMENT_MAX_BYTES } from '../../../../core/contracts/api/connectors';
import type {
  ConnectorRemoteTest,
  IncomingCalendarConfig,
  M365Account,
  M365AgendaEntry,
  M365AgendaReading,
  M365InvitePreview,
  M365MailAttachment,
  M365MailPreview,
  M365SendTrace,
  M365State,
  SyncChoices,
} from '../../../../core/contracts/api/connectors';
import type { MeetingDetail, MinutesExport } from '../../../../core/contracts/api/meetings';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import { M365_DEFAULT_AUTHORITY, M365_DEFAULT_GRAPH, m365ConfigProblems, m365Endpoints, m365Scopes, type M365Uses } from '../../../../core/connectors/microsoft/config';
import { M365_ICS_PRODID, graphEventsToIcs, readGraphEvent, selectAgendaEvents, type GraphEvent } from '../../../../core/connectors/microsoft/events';
import { invitationProblems, invitationRequest, invitationTransactionId, type InvitationInput } from '../../../../core/connectors/microsoft/invitation';
import { addDays } from '../../../../core/domain/dates';
import { newId } from '../../../../core/domain/ids';
import { findType, typesWithTrait } from '../../../../core/domain/method-model';
import { plural } from '../../../../core/domain/text';
import { originOf } from '../../../../core/providers/endpoint';
import { scrubSecrets } from '../../../../core/providers/transport';
import { isVaultLockedError, type SecretStore } from '../../../app/secrets';
import { writeFileAtomic } from '../../../util/files';
import { checksumOf, sha256 } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import { isWithinDirectory } from '../../../util/paths';
import type { WorkspaceSession } from '../../../workspace/session';
import { requireRev } from '../../core/errors';
import { OUTCOME_UNKNOWN, buildMessage, buildMessageWithAttachment, validAddress } from '../mail-wire';
import { OAuthError, refreshTokens, startAuthorization, type OAuthProvider, type OAuthTokens, type PendingAuthorization } from '../oauth';
import { openAuthorization } from '../oauth-browser';
import { oauthSecretsOf, readOAuthRecord, writeOAuthRecord, type OAuthRecord } from '../oauth-store';
import { ConnectorService } from '../service';
import { GraphTransportFailure, graphJson, graphProblem, graphSend, type GraphRequest } from './graph';

/** Genre d'historique de la **vie du compte** (création, connexion, déconnexion, retrait) : propre au poste, sans projet. */
export const M365_ENTITY = 'm365_account';
/** Genre d'historique du **résumé d'un envoi** (invitation, courriel) : dans le projet, partagé avec lui ; jamais le texte. */
export const M365_SEND_ENTITY = 'm365_send';
/** Marge avant l'échéance du jeton d'accès : en deçà, il est renouvelé avant l'appel. */
const REFRESH_MARGIN_MS = 120_000;
/** Bornes du relevé d'agenda. */
const AGENDA_MAX_DAYS = 366;
const AGENDA_PAGE = 100;
const AGENDA_MAX_PAGES = 20;

const NOT_CONNECTED = 'Ce compte Microsoft 365 n’est pas connecté sur ce poste : connectez-le depuis « Connecteurs ». Rien n’a été lu ni envoyé.';
const RECONNECT = 'Reconnexion nécessaire : la connexion de ce compte Microsoft 365 n’est plus valable sur ce poste (jeton refusé ou expiré, application ou adresse modifiée, ou coffre en échec). Reconnectez-le depuis « Connecteurs ». Rien n’a été lu ni envoyé.';

const secretKey = (id: string) => `connectors/m365-${id}`;

/**
 * Ce que le service demande au reste du produit, fourni par `handlers.ts` : toujours par l'API (`ctx.app.call`), donc
 * avec le contrôle d'accès du compte de l'appel — jamais autour.
 */
export interface MicrosoftPorts {
  /**
   * Vrai si le compte de l'appel administre les connecteurs sur tout l'espace (ou si l'espace est individuel, sans
   * contrôle de droits) : il voit tous les comptes Microsoft 365 du poste, peut déconnecter et retirer celui d'un autre.
   */
  administers(): Promise<boolean>;
  /** Réunion et ses versions publiées (`meetings.get`). */
  meeting(meetingId: string): Promise<MeetingDetail>;
  /** Fichier d'une version publiée du compte rendu, écrit à `targetPath` (`meetings.exportMinutes`). */
  exportMinutes(p: { meetingId: string; version: number; format: 'docx' | 'html'; targetPath: string }): Promise<MinutesExport>;
}

/** Type de contenu de la pièce jointe, par format du compte rendu exporté. */
const MINUTES_CONTENT_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  html: 'text/html; charset=utf-8',
} as const;
const MINUTES_FORMAT_LABELS = { docx: 'document Word', html: 'page web' } as const;

interface AccountRow {
  id: string;
  label: string;
  tenant: string;
  client_id: string;
  authority: string;
  graph: string;
  uses: string;
  username: string | null;
  display_name: string | null;
  auth_state: 'reconnect' | null;
  owner_id: string;
  rev: number;
  created_at: string;
  created_by: string;
  archived_at: string | null;
}

interface SendRow {
  id: string;
  account_id: string;
  project_id: string;
  meeting_id: string | null;
  kind: 'mail' | 'invitation';
  at: string;
  by_name: string;
  recipients: string;
  subject: string;
  body_sha256: string;
  size: number;
  fingerprint: string;
  outcome: 'sent' | 'failed';
  error: string | null;
  event_id: string | null;
  event_ical_uid: string | null;
  attachment_name: string | null;
  attachment_size: number | null;
  attachment_sha256: string | null;
}

interface Pending {
  flow: PendingAuthorization;
  opened: boolean;
}

interface MailInput {
  id: string;
  projectId: string;
  meetingId?: string | undefined;
  to: string[];
  subject: string;
  body: string;
  minutes?: { version: number; format: 'docx' | 'html' } | undefined;
}

/** Pièce jointe prête : ce que l'aperçu en dit, et ses octets. */
interface Piece {
  info: M365MailAttachment;
  content: Buffer;
}

interface InviteInput extends Omit<InvitationInput, 'location'> {
  id: string;
  projectId: string;
  meetingId?: string | undefined;
  location?: string | undefined;
}

/** Ce qu'un envoi remet à Graph, calculé une fois pour l'aperçu et pour l'envoi. */
interface Outgoing {
  kind: 'mail' | 'invitation';
  recipients: string[];
  subject: string;
  bodySha256: string;
  size: number;
  fingerprint: string;
  request: GraphRequest;
  /** Stamp de minute de l'aperçu (un accord vaut dans sa minute). */
  minute: string;
  /** Pièce jointe du courriel, pour la trace et le résumé (jamais son contenu). */
  attachment?: M365MailAttachment | undefined;
}

/**
 * Accords en cours d'envoi ou consommés (empreinte de l'aperçu), pour tout le processus comme dans `mail-service.ts` :
 * fermer puis rouvrir l'espace dans la minute ne rend pas un accord.
 */
const RESERVED = new Map<string, 'sending' | 'sent' | 'unknown'>();

export class MicrosoftService {
  /** Connexions ouvertes, en attente du retour du navigateur (mémoire de la session). */
  private readonly pending = new Map<string, Pending>();
  /** Cause lisible du dernier échec de connexion, sans secret. */
  private readonly lastError = new Map<string, string>();
  /** Jetons gardés en mémoire seulement, après un échec d'écriture du coffre qui suit une rotation. */
  private readonly memory = new Map<string, OAuthRecord>();
  /** Renouvellement en cours par compte : des appels simultanés n'en font qu'un. */
  private readonly refreshing = new Map<string, Promise<OAuthRecord>>();
  /**
   * Génération des jetons par compte : avancée par une déconnexion, un retrait ou une connexion aboutie. Un
   * renouvellement parti avant n'écrit plus rien à son retour (ni coffre, ni mémoire, ni état).
   */
  private readonly generation = new Map<string, number>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly ports: MicrosoftPorts,
  ) {}

  /* ------------------------------------------------------------------------------------------ Comptes */

  private row(id: string): AccountRow {
    const r = this.s.db.get<AccountRow>('SELECT * FROM connector_m365_accounts WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', 'Compte Microsoft 365 introuvable.');
    return r;
  }

  private active(id: string): AccountRow {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte Microsoft 365 est retiré.');
    return r;
  }

  private usesOf(r: AccountRow): M365Uses {
    const u = parseJson<Partial<M365Uses>>(r.uses, {});
    return { invitation: u.invitation === true, mail: u.mail === true };
  }

  private providerOf(r: AccountRow): OAuthProvider {
    const e = m365Endpoints({ tenant: r.tenant, authority: r.authority, graph: r.graph });
    return {
      id: 'microsoft',
      authorizationEndpoint: e.authorization,
      tokenEndpoint: e.token,
      // La plateforme d'identité de Microsoft n'a pas de point de révocation par jeton (RFC 7009) : effacement local.
      revocationEndpoint: null,
      clientId: r.client_id,
      scopes: m365Scopes(this.usesOf(r)),
      // Adresse déclarée par le service informatique : `http://localhost` (port ignoré par Microsoft).
      redirect: { host: 'localhost', path: '' },
      extraAuthParams: { prompt: 'select_account' },
    };
  }

  private bindingOf(r: AccountRow) {
    return { apiOrigin: originOf(r.graph) ?? '', tokenOrigin: originOf(r.authority) ?? '', clientId: r.client_id };
  }

  private apiBase(r: AccountRow): string {
    return m365Endpoints({ tenant: r.tenant, authority: r.authority, graph: r.graph }).api;
  }

  /** État de la connexion, sans jamais rendre un jeton ; un coffre verrouillé est dit, pas contourné. */
  private stateOf(r: AccountRow): M365State {
    if (this.pending.has(r.id)) return 'pending';
    if (r.archived_at) return 'disconnected';
    if (r.auth_state === 'reconnect') return 'reconnect';
    try {
      const read = readOAuthRecord(this.secrets, secretKey(r.id), this.bindingOf(r));
      return read.state === 'ok' ? 'connected' : read.state === 'absent' ? 'disconnected' : 'reconnect';
    } catch (e) {
      return isVaultLockedError(e) ? 'locked' : 'reconnect';
    }
  }

  private toAccount(r: AccountRow): M365Account {
    const mine = r.owner_id === this.s.actor.id;
    // L'adresse d'autorisation porte le `state` de la connexion : rendue au seul compte qui l'a ouverte.
    const p = mine ? this.pending.get(r.id) : undefined;
    const uses = this.usesOf(r);
    return {
      id: r.id,
      label: r.label,
      clientId: r.client_id,
      tenant: r.tenant,
      authority: r.authority,
      graph: r.graph,
      uses,
      scopes: m365Scopes(uses),
      state: this.stateOf(r),
      mine,
      username: r.username,
      displayName: r.display_name,
      pending: p ? { authorizationUrl: p.flow.url, redirectUri: p.flow.redirectUri, expiresAt: p.flow.expiresAt, opened: p.opened } : null,
      lastError: this.lastError.get(r.id) ?? null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      archivedAt: r.archived_at,
    };
  }

  /**
   * Vie du compte : genre propre au poste (`stationEventKinds`), jamais rattaché à un projet. Le résumé ne porte que le
   * **libellé** du compte (relance 1 de CONN-M365-2, réponse « Seulement le sien ») : ni l'adresse, ni le nom de la
   * personne, ni l'application, ni l'annuaire — ils restent dans la table, rendue par `list` à qui en a le droit.
   */
  private record(r: AccountRow, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: M365_ENTITY, entityId: r.id, action, data: { ref: 'Microsoft 365', title: r.label, summary } });
  }

  /** Résumé d'un envoi : dans le projet (auteur, destinataires, objet ; jamais le texte, ni l'application, ni l'annuaire). */
  private recordSend(sendId: string, projectId: string, action: 'sent' | 'send_failed', title: string, summary: string, meetingId: string | undefined): void {
    this.s.record({ projectId, entityKind: M365_SEND_ENTITY, entityId: sendId, action, data: { ref: 'Microsoft 365', title, summary, sendId, ...(meetingId ? { meetingId } : {}) } });
  }

  /**
   * Comptes du poste. Un compte ne voit que ceux qu'il a reliés (adresse et nom de la personne compris) ; seul un compte
   * qui administre les connecteurs sur tout l'espace les voit tous (choix prudent, question 2 de la fiche CONN-M365-2).
   */
  async list(p: { includeArchived?: boolean | undefined } = {}): Promise<M365Account[]> {
    const me = this.s.actor.id;
    const rows = this.s.db.all<AccountRow>('SELECT * FROM connector_m365_accounts ORDER BY created_at, id').filter((r) => p.includeArchived || !r.archived_at);
    // Les permissions ne sont relues que s'il existe un compte relié par un autre : sinon la réponse ne change rien.
    const all = rows.some((r) => r.owner_id !== me) && (await this.ports.administers());
    return rows.filter((r) => all || r.owner_id === me).map((r) => this.toAccount(r));
  }

  create(p: { label: string; clientId: string; tenant: string; uses: M365Uses; authority?: string | undefined; graph?: string | undefined }): M365Account {
    const config = {
      clientId: p.clientId.trim().toLowerCase(),
      tenant: p.tenant.trim().toLowerCase(),
      authority: (p.authority ?? M365_DEFAULT_AUTHORITY).trim().replace(/\/+$/, ''),
      graph: (p.graph ?? M365_DEFAULT_GRAPH).trim().replace(/\/+$/, ''),
    };
    const issues = m365ConfigProblems(config);
    if (issues.length) throw new PosError('VALIDATION', 'Le compte Microsoft 365 est incomplet ou invalide.', issues.map((message) => ({ message })));
    const id = newId();
    this.s.tx(() => {
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        'INSERT INTO connector_m365_accounts (id, label, tenant, client_id, authority, graph, uses, owner_id, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
        id,
        p.label.trim(),
        config.tenant,
        config.clientId,
        config.authority,
        config.graph,
        JSON.stringify({ invitation: p.uses.invitation, mail: p.uses.mail }),
        this.s.actor.id,
        now,
        who,
        now,
        who,
      );
      const r = this.row(id);
      this.record(r, 'created', `Compte Microsoft 365 « ${r.label} » créé sur ce poste : non connecté, rien n’a été lu ni envoyé`);
    });
    return this.toAccount(this.row(id));
  }

  /** Efface les jetons de ce poste (coffre et mémoire) et ferme une connexion en attente. */
  private forget(id: string): void {
    this.bump(id);
    this.pending.get(id)?.flow.cancel();
    this.pending.delete(id);
    this.memory.delete(id);
    this.refreshing.delete(id);
    this.lastError.delete(id);
    this.secrets.delete(secretKey(id));
  }

  private bump(id: string): void {
    this.generation.set(id, (this.generation.get(id) ?? 0) + 1);
  }

  /** Fermeture de l'espace (`WorkspaceSession.close`) : écoutes locales fermées, jetons en mémoire oubliés. */
  dispose(): void {
    for (const [id, p] of this.pending) {
      this.bump(id);
      p.flow.cancel();
    }
    this.pending.clear();
    this.memory.clear();
    this.refreshing.clear();
  }

  /**
   * Déconnecter ou retirer : la personne qui a relié le compte, ou un compte qui administre les connecteurs sur tout
   * l'espace (geste sûr : il efface des jetons, il ne s'en sert pas). Contrôlé **avant** tout effet : ni jeton effacé,
   * ni connexion en attente fermée, ni ligne écrite pour le compte d'un autre.
   */
  private async assertMineOrAdmin(r: AccountRow): Promise<void> {
    if (r.owner_id === this.s.actor.id) return;
    if (await this.ports.administers()) return;
    throw new PosError('FORBIDDEN', `Ce compte Microsoft 365 a été relié par ${r.created_by} : lui seul, ou une personne qui administre les connecteurs de l’espace, peut le déconnecter ou le retirer. Rien n’a été modifié.`);
  }

  async disconnect(p: { id: string }): Promise<M365Account> {
    await this.assertMineOrAdmin(this.row(p.id));
    const r = this.row(p.id);
    this.forget(r.id);
    this.s.tx(() => {
      this.s.db.run('UPDATE connector_m365_accounts SET auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'secret_cleared', `Compte Microsoft 365 « ${r.label} » déconnecté : jetons effacés du coffre du poste`);
    });
    return this.toAccount(this.row(r.id));
  }

  async archive(p: { id: string; rev: number }): Promise<M365Account> {
    await this.assertMineOrAdmin(this.row(p.id));
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Ce compte Microsoft 365 est déjà retiré.');
      this.s.db.run('UPDATE connector_m365_accounts SET archived_at = ?, auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', this.s.now(), this.s.now(), this.s.actor.name, r.id);
      this.record(r, 'archived', `Compte Microsoft 365 « ${r.label} » retiré (ses jetons ne servent plus ; traces conservées)`);
    });
    try {
      this.forget(p.id);
    } catch {
      // Coffre illisible ou verrouillé : le compte reste retiré (ses jetons ne servent plus), et l'écart est dit.
      this.lastError.set(p.id, 'Les jetons de ce compte n’ont pas pu être effacés du coffre du poste (coffre verrouillé ou illisible) : déverrouillez le coffre, puis « Déconnecter » ce compte retiré.');
    }
    return this.toAccount(this.row(p.id));
  }

  /* ---------------------------------------------------------------------------------------- Connexion */

  /**
   * Compte personnel : seul le compte Project OS qui l'a relié s'en sert (connexion, lecture, envoi). Sur un poste
   * partagé, un autre compte — même administrateur — n'agit jamais au nom de cette personne chez Microsoft.
   */
  private assertMine(r: AccountRow): void {
    if (r.owner_id !== this.s.actor.id) {
      throw new PosError('FORBIDDEN', `Ce compte Microsoft 365 a été relié par ${r.created_by} : lui seul peut s’en servir sur ce poste. Rien n’a été lu ni envoyé.`);
    }
  }

  async connect(p: { id: string }): Promise<M365Account> {
    const r = this.active(p.id);
    this.assertMine(r);
    if (!this.secrets.available()) {
      throw new PosError('UNSUPPORTED', 'Le coffre des secrets de ce poste n’est pas utilisable : la connexion n’est pas ouverte, car les jetons ne sont jamais conservés en clair.');
    }
    // Coffre verrouillé : dit avant d'ouvrir quoi que ce soit (l'erreur dédiée invite à déverrouiller).
    try {
      this.secrets.get(secretKey(r.id));
    } catch (e) {
      // Entrée indéchiffrable : la reconnexion la remplacera ; seul le verrou arrête ici.
      if (isVaultLockedError(e)) throw e;
    }
    this.pending.get(r.id)?.flow.cancel();
    this.pending.delete(r.id);
    this.lastError.delete(r.id);
    const provider = this.providerOf(r);
    let flow: PendingAuthorization;
    try {
      flow = await startAuthorization(provider, { now: () => Date.parse(this.s.clockNow()) });
    } catch (e) {
      throw new PosError('VALIDATION', errorMessages(e).join(' '));
    }
    // Une autre demande a pu ouvrir sa connexion pendant l'attente : une seule reste, la dernière.
    this.pending.get(r.id)?.flow.cancel();
    const entry: Pending = { flow, opened: false };
    this.pending.set(r.id, entry);
    const who = this.s.actor.name;
    void flow.done.then(
      (tokens) => this.completeConnect(r.id, entry, tokens, who),
      (e: unknown) => this.failConnect(r.id, entry, e),
    );
    // L'adresse est rendue à l'appelant dans tous les cas ; le navigateur n'est ouvert que par l'interface injectée,
    // et seulement sur l'hôte du point de connexion du compte.
    entry.opened = await openAuthorization(flow.url, [new URL(provider.authorizationEndpoint).host]);
    return this.toAccount(this.row(r.id));
  }

  private failConnect(id: string, entry: Pending, e: unknown): void {
    if (this.pending.get(id) !== entry) return;
    this.pending.delete(id);
    if (e instanceof OAuthError && e.kind === 'cancelled') return;
    this.lastError.set(id, e instanceof OAuthError ? e.message : 'La connexion n’a pas abouti.');
  }

  /** Retour du navigateur : profil lu, jetons écrits au coffre, puis seulement le compte est dit connecté. */
  private async completeConnect(id: string, entry: Pending, tokens: OAuthTokens, who: string): Promise<void> {
    if (this.pending.get(id) !== entry) return;
    const secrets = [tokens.accessToken, tokens.refreshToken ?? ''];
    try {
      const r = this.active(id);
      const res = await graphSend(this.apiBase(r), tokens.accessToken, { method: 'GET', target: 'me?$select=displayName,mail,userPrincipalName' });
      if (res.status !== 200) throw graphProblem(res, 'Lecture du profil', secrets);
      const me = graphJson(res);
      const username = [me.mail, me.userPrincipalName].find((v): v is string => typeof v === 'string' && v.trim() !== '')?.trim().slice(0, 320) ?? '';
      const displayName = typeof me.displayName === 'string' ? me.displayName.trim().slice(0, 200) : '';
      if (this.pending.get(id) !== entry) return;
      // Tout renouvellement parti avec les anciens jetons n'écrira plus rien.
      this.bump(id);
      this.refreshing.delete(id);
      this.memory.delete(id);
      writeOAuthRecord(this.secrets, secretKey(id), { v: 2, kind: 'oauth2', ...this.bindingOf(r), account: username, refreshToken: tokens.refreshToken, accessToken: tokens.accessToken, expiresAt: tokens.expiresAt, scopes: tokens.scopes });
      try {
        this.s.tx(() => {
          const now = this.s.now();
          this.s.db.run('UPDATE connector_m365_accounts SET username = ?, display_name = ?, auth_state = NULL, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', username || null, displayName || null, now, who, id);
          this.record(r, 'secret_set', `Compte Microsoft 365 « ${r.label} » connecté : jetons gardés dans le coffre du poste, jamais dans l’espace`);
        });
      } catch (e) {
        // L'espace n'a pas pris la connexion : les jetons ne restent pas au coffre sous un autre nom de compte.
        this.secrets.delete(secretKey(id));
        throw e;
      }
      this.pending.delete(id);
    } catch (e) {
      if (this.pending.get(id) === entry) this.pending.delete(id);
      this.lastError.set(id, scrubSecrets(errorMessages(e).join(' ').slice(0, 500), secrets) || 'La connexion n’a pas abouti.');
    }
  }

  /* ------------------------------------------------------------------------------------------- Jetons */

  /** `false` si l'espace n'a pas pu être marqué (fermé, disque plein). */
  private markReconnect(id: string): boolean {
    try {
      this.s.tx(() => this.s.db.run("UPDATE connector_m365_accounts SET auth_state = 'reconnect', updated_at = ? WHERE id = ? AND auth_state IS NULL", this.s.now(), id));
      return true;
    } catch {
      return false;
    }
  }

  private clearReconnect(id: string): void {
    this.s.tx(() => this.s.db.run('UPDATE connector_m365_accounts SET auth_state = NULL, updated_at = ? WHERE id = ?', this.s.now(), id));
  }

  /** Jetons utilisables : mémoire de la session d'abord, sinon coffre lié ; jamais ceux d'un compte « à reconnecter ». */
  private stored(r: AccountRow): OAuthRecord {
    this.assertMine(r);
    const inMemory = this.memory.get(r.id);
    if (inMemory) return inMemory;
    if (r.auth_state === 'reconnect') throw new PosError('VALIDATION', RECONNECT);
    // Un coffre verrouillé lève ici son erreur dédiée : aucun renouvellement n'est tenté.
    const read = readOAuthRecord(this.secrets, secretKey(r.id), this.bindingOf(r));
    if (read.state === 'absent') throw new PosError('VALIDATION', NOT_CONNECTED);
    if (read.state === 'reconnect') throw new PosError('VALIDATION', RECONNECT);
    return read.record;
  }

  /**
   * Compte prêt à servir, pour un contrôle fait **avant** tout aperçu, relevé ou envoi. Un renouvellement en cours
   * marque le compte « à reconnecter » dans l'espace le temps de l'échange (voir `renew`) : on attend sa fin, puis on
   * relit la ligne — sans quoi un aperçu demandé à cet instant serait refusé à tort.
   */
  private async ready(id: string): Promise<AccountRow> {
    const r = this.active(id);
    this.assertMine(r);
    const running = this.refreshing.get(id);
    if (!running) {
      this.stored(r);
      return r;
    }
    await running.catch(() => undefined);
    const after = this.active(id);
    this.stored(after);
    return after;
  }

  /**
   * Renouvellement. Le compte est marqué « à reconnecter » dans l'espace **avant** l'envoi, et la marque n'est levée
   * qu'une fois le nouveau jeton écrit au coffre : un arrêt, un coffre ou un disque en échec entre les deux laissent la
   * marque, et l'ancien jeton du coffre (mort après la rotation) ne repart jamais. Marque impossible : pas d'envoi.
   */
  private async renew(r: AccountRow, current: OAuthRecord): Promise<OAuthRecord> {
    if (!current.refreshToken) {
      this.markReconnect(r.id);
      throw new PosError('VALIDATION', RECONNECT);
    }
    const generation = this.generation.get(r.id) ?? 0;
    const superseded = () => (this.generation.get(r.id) ?? 0) !== generation;
    if (!this.markReconnect(r.id)) throw new PosError('CONFLICT', 'L’espace n’a pas pu être écrit : la connexion Microsoft 365 n’est pas renouvelée. Rien n’a été lu ni envoyé.');
    let tokens: OAuthTokens;
    try {
      tokens = await refreshTokens(this.providerOf(r), current.refreshToken, { now: () => Date.parse(this.s.clockNow()) });
    } catch (e) {
      if (superseded()) throw new PosError('VALIDATION', NOT_CONNECTED);
      if (e instanceof OAuthError && e.kind === 'invalid_grant') {
        this.memory.delete(r.id);
        throw new PosError('VALIDATION', RECONNECT);
      }
      // Demande non aboutie (réseau, refus autre que le jeton) : le jeton en place reste celui du coffre ou de la mémoire.
      if (!this.memory.has(r.id)) {
        try {
          this.clearReconnect(r.id);
        } catch {
          /* la marque reste : reconnexion */
        }
      }
      throw new PosError('CONFLICT', `${scrubSecrets(errorMessages(e).join(' '), [current.accessToken, current.refreshToken])} Rien n’a été lu ni envoyé.`);
    }
    // Déconnexion, retrait ou nouvelle connexion pendant l'échange : ces jetons ne sont écrits nulle part.
    if (superseded()) throw new PosError('VALIDATION', NOT_CONNECTED);
    const next: OAuthRecord = { ...current, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, expiresAt: tokens.expiresAt, scopes: tokens.scopes };
    // Rotation : le nouveau jeton est écrit au coffre avant d'être utilisé ; la marque n'est levée qu'ensuite.
    try {
      writeOAuthRecord(this.secrets, secretKey(r.id), next);
      this.clearReconnect(r.id);
      this.memory.delete(r.id);
    } catch {
      // Écriture refusée : jetons en mémoire pour la session seulement ; la marque reste dans l'espace.
      this.memory.set(r.id, next);
    }
    return next;
  }

  /**
   * Jeton d'accès en vigueur. `stale` : jeton que Graph vient de refuser (401) — renouvelé sauf si un autre appel l'a
   * déjà fait. Des appels simultanés partagent le même renouvellement.
   */
  private async token(id: string, stale: string | null = null): Promise<OAuthRecord> {
    const r = this.active(id);
    this.assertMine(r);
    const running = this.refreshing.get(id);
    if (running) return running;
    const current = this.stored(r);
    const fresh = Date.parse(current.expiresAt) - Date.parse(this.s.clockNow()) > REFRESH_MARGIN_MS;
    if (stale === null ? fresh : current.accessToken !== stale) return current;
    const renewal: Promise<OAuthRecord> = this.renew(r, current).finally(() => {
      if (this.refreshing.get(id) === renewal) this.refreshing.delete(id);
    });
    this.refreshing.set(id, renewal);
    return renewal;
  }

  /** Secrets à masquer dans tout message né d'un échange de ce compte. */
  private secretsOf(id: string, extra: readonly string[] = []): string[] {
    let stored: string | null = null;
    try {
      stored = this.secrets.get(secretKey(id));
    } catch {
      stored = null;
    }
    const m = this.memory.get(id);
    return [...oauthSecretsOf(stored), ...(m ? [m.accessToken, m.refreshToken ?? ''] : []), ...extra].filter((x) => x.length >= 4);
  }

  /** Un échange avec Graph au nom du compte ; un 401 déclenche un seul renouvellement et une seule reprise. */
  private async graph(id: string, req: GraphRequest, known?: OAuthRecord): Promise<{ status: number; res: Awaited<ReturnType<typeof graphSend>>; secrets: string[] }> {
    const r = this.active(id);
    const base = this.apiBase(r);
    let rec = known ?? (await this.token(id));
    let res = await graphSend(base, rec.accessToken, req);
    if (res.status === 401) {
      const refused = rec.accessToken;
      rec = await this.token(id, refused);
      res = await graphSend(base, rec.accessToken, req);
      if (res.status === 401) {
        this.memory.delete(id);
        this.markReconnect(id);
        throw new PosError('VALIDATION', RECONNECT);
      }
    }
    return { status: res.status, res, secrets: this.secretsOf(id, [rec.accessToken, rec.refreshToken ?? '']) };
  }

  async test(id: string): Promise<ConnectorRemoteTest> {
    const at = this.s.now();
    const steps: ConnectorRemoteTest['steps'] = [];
    try {
      this.active(id);
      const rec = await this.token(id);
      steps.push({ label: 'Jeton', ok: true, detail: `Jeton d’accès en vigueur jusqu’à ${rec.expiresAt.slice(11, 16)} UTC (renouvelé au besoin) ; gardé dans le coffre du poste.` });
      const { status, res, secrets } = await this.graph(id, { method: 'GET', target: 'me?$select=displayName,mail,userPrincipalName' }, rec);
      if (status !== 200) throw graphProblem(res, 'Lecture du profil', secrets);
      const me = graphJson(res);
      steps.push({ label: 'Profil', ok: true, detail: `Microsoft Graph joint au nom de ${typeof me.mail === 'string' && me.mail ? me.mail : typeof me.userPrincipalName === 'string' ? me.userPrincipalName : 'ce compte'} ; rien n’a été écrit ni envoyé.` });
    } catch (e) {
      if (isVaultLockedError(e)) throw e;
      steps.push({ label: steps.length ? 'Profil' : 'Jeton', ok: false, detail: scrubSecrets(errorMessages(e).join(' '), this.secretsOf(id)) });
    }
    const failed = steps.find((x) => !x.ok);
    return { ok: !failed, at, steps, error: failed ? failed.detail : null };
  }

  /* ------------------------------------------------------------------------------------------- Agenda */

  private connectors(): ConnectorService {
    return this.s.service('connectors', (x) => new ConnectorService(x, this.secrets));
  }

  /** Emplacement du relevé : hors de l'espace ; un fichier existant n'est remplacé que s'il est un relevé écrit ici (`PRODID`). */
  private assertReplaceable(filePath: string): void {
    if (isWithinDirectory(this.s.info.directory, filePath)) throw new PosError('VALIDATION', 'Le relevé d’agenda doit être hors du dossier de l’espace (celui-ci est géré par Project OS).');
    if (!existsSync(filePath)) return;
    const st = statSync(filePath);
    if (!st.isFile() || st.size > CONNECTOR_MAX_BYTES || !readFileSync(filePath, 'utf8').includes(`PRODID:${M365_ICS_PRODID}`)) {
      throw new PosError('CONFLICT', 'Ce fichier existe et n’a pas été écrit par Project OS comme relevé d’agenda Outlook : il n’est pas remplacé. Choisissez un autre nom.');
    }
  }

  /** Identifiants des événements Outlook créés par une invitation envoyée depuis une réunion (encore présente) de ce projet. */
  private linkedEvents(projectId: string): { uids: Set<string>; ids: Set<string> } {
    const uids = new Set<string>();
    const ids = new Set<string>();
    const rows = this.s.db.all<{ meeting_id: string; event_id: string | null; event_ical_uid: string | null }>(
      "SELECT meeting_id, event_id, event_ical_uid FROM connector_m365_sends WHERE project_id = ? AND kind = 'invitation' AND outcome = 'sent' AND meeting_id IS NOT NULL AND (event_id IS NOT NULL OR event_ical_uid IS NOT NULL)",
      projectId,
    );
    const present = new Map<string, boolean>();
    for (const x of rows) {
      if (!present.has(x.meeting_id)) {
        let ok = false;
        try {
          ok = this.s.items.get(x.meeting_id).projectId === projectId;
        } catch {
          ok = false;
        }
        present.set(x.meeting_id, ok);
      }
      if (!present.get(x.meeting_id)) continue;
      if (x.event_ical_uid) uids.add(x.event_ical_uid);
      if (x.event_id) ids.add(x.event_id);
    }
    return { uids, ids };
  }

  async agenda(p: { id: string; projectId: string; from: string; to: string; filePath: string; typeKey?: string | undefined; includeSensitive?: boolean | undefined }): Promise<M365AgendaReading> {
    let r = this.active(p.id);
    this.assertMine(r);
    // Contrôles sans réseau d'abord : période, projet, type, fichier.
    const days = (Date.parse(`${p.to}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) / 86_400_000;
    if (!Number.isFinite(days) || addDays(p.from, 0) !== p.from || addDays(p.to, 0) !== p.to) throw new PosError('VALIDATION', 'Période invalide : dates AAAA-MM-JJ attendues.');
    if (days < 0) throw new PosError('VALIDATION', 'Période invalide : la fin précède le début.');
    if (days >= AGENDA_MAX_DAYS) throw new PosError('VALIDATION', `Période trop longue : ${AGENDA_MAX_DAYS} jours au plus.`);
    const project = this.s.projects.get(p.projectId);
    this.s.projects.assertWritable(project);
    const def = this.s.projects.methodOf(project);
    const type = p.typeKey ? findType(def, p.typeKey) : typesWithTrait(def, 'meeting')[0];
    if (!type || !type.traits.includes('meeting')) throw new PosError('VALIDATION', p.typeKey ? `Le type « ${p.typeKey} » n’est pas un type de réunion de la méthode du projet.` : 'La méthode de ce projet n’a pas de type de réunion : les événements ne peuvent pas y être proposés comme réunions.');
    if (!isAbsolute(p.filePath) || extname(p.filePath).toLowerCase() !== '.ics') throw new PosError('VALIDATION', 'Choisissez l’emplacement du relevé d’agenda : un fichier .ics (chemin complet).');
    this.assertReplaceable(p.filePath);
    r = await this.ready(r.id);

    // Heures rendues par Graph dans le fuseau de ce poste (jour civil et heure tels que la personne les lit).
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const query = new URLSearchParams({
      startDateTime: `${p.from}T00:00:00`,
      endDateTime: `${addDays(p.to, 1)}T00:00:00`,
      // `sensitivity` : confidentialité de l'événement dans Outlook (privé, personnel, confidentiel) — lue pour écarter.
      $select: 'id,iCalUId,subject,bodyPreview,start,end,location,isAllDay,isCancelled,categories,lastModifiedDateTime,sensitivity',
      $orderby: 'start/dateTime',
      $top: String(AGENDA_PAGE),
    });
    const events: GraphEvent[] = [];
    const problems: string[] = [];
    let target: string | null = `me/calendarView?${query.toString()}`;
    for (let page = 0; target; page++) {
      if (page >= AGENDA_MAX_PAGES) throw new PosError('VALIDATION', `Cette période compte plus de ${AGENDA_PAGE * AGENDA_MAX_PAGES} événements : réduisez-la. Rien n’a été écrit.`);
      const { status, res, secrets } = await this.graph(r.id, { method: 'GET', target, headers: { prefer: `outlook.timezone="${timeZone}"` } });
      if (status !== 200) throw graphProblem(res, 'Lecture de l’agenda', secrets);
      const body = graphJson(res);
      if (!Array.isArray(body.value)) throw new PosError('CONFLICT', 'Réponse inattendue de Microsoft Graph (liste d’événements attendue). Rien n’a été écrit.');
      for (const raw of body.value) {
        const read = readGraphEvent(raw);
        if (read.event) events.push(read.event);
        else if (read.problem && problems.length < 50) problems.push(`Ignoré : ${read.problem}.`);
      }
      const next: unknown = body['@odata.nextLink'];
      target = typeof next === 'string' && next ? next : null;
    }
    const skipped = problems.length;
    // Tri avant toute écriture : les événements privés, personnels ou confidentiels ne sont ni écrits ni rendus (sauf
    // demande explicite) ; un événement créé par une invitation envoyée depuis une réunion du projet n'est pas reproposé.
    const linked = this.linkedEvents(project.id);
    const selected = selectAgendaEvents(events, { includeSensitive: p.includeSensitive === true, linkedUids: linked.uids, linkedIds: linked.ids });
    const built = graphEventsToIcs({ calendarName: `Agenda Outlook — ${r.username ?? r.label}`, events: selected.kept, stamp: this.s.now() });
    if (built.duplicates) problems.push(`${plural(built.duplicates, 'événement en double ignoré', 'événements en double ignorés')} (même identifiant).`);
    if (Buffer.byteLength(built.ics, 'utf8') > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', 'Le relevé de cette période dépasse la taille maximale d’un agenda : réduisez la période. Rien n’a été écrit.');
    // Le fichier a pu changer pendant la lecture de l'agenda : contrôles refaits juste avant l'écriture.
    this.assertReplaceable(p.filePath);
    writeFileAtomic(p.filePath, built.ics, { failure: 'Le relevé d’agenda n’a pas pu être écrit.' });

    // Suite par l'agenda entrant existant : connexion du fichier (créée au premier relevé), analyse sans écriture.
    const svc = this.connectors();
    let connection = svc.list({ projectId: project.id }).find((c) => c.kind === 'calendar' && c.transport === 'file' && c.filePath === p.filePath && c.calendar?.direction === 'incoming');
    const created = !connection;
    if (!connection) {
      const fields: IncomingCalendarConfig['fields'] = [{ target: 'title', column: 'Titre' }];
      if (type.roles?.date) fields.push({ target: `field:${type.roles.date}`, column: 'Début' });
      if (type.roles?.description) fields.push({ target: `field:${type.roles.description}`, column: 'Description' });
      connection = svc.create({ projectId: project.id, kind: 'calendar', label: `Agenda Outlook — ${r.username ?? r.label}`, filePath: p.filePath, calendar: { direction: 'incoming', typeKey: type.key, fields } });
    }
    // Aucun événement nouveau n'est retenu d'office : chaque ligne qui créerait une réunion est proposée « ne pas
    // ajouter », et l'analyse rendue (donc son empreinte) porte ces choix. La personne retient ligne à ligne.
    const first = await svc.analyseAny(connection.id, {});
    const choices: SyncChoices = { rows: Object.fromEntries(first.rows.filter((x) => x.allowed.includes('create') && x.allowed.includes('skip')).map((x) => [x.id, 'skip' as const])) };
    const analysis = await svc.analyseAny(connection.id, choices);
    // Date et heure de chaque événement, rapprochées de sa ligne d'analyse : n-ième événement du fichier = n-ième ligne
    // de données (la ligne 1 porte les en-têtes) ; sans titre identique, pas de rapprochement (jamais deviné).
    const byLine = new Map(analysis.rows.filter((x) => x.line !== null).map((x) => [x.line!, x]));
    const entries: M365AgendaEntry[] = built.writtenEvents.map((e, i) => {
      const row = byLine.get(i + 2);
      return { rowId: row && row.title === (e.subject || '(sans objet)') ? row.id : null, subject: e.subject, start: e.start, end: e.end, allDay: e.allDay, cancelled: e.cancelled, sensitivity: e.sensitivity };
    });
    return { filePath: p.filePath, from: p.from, to: p.to, timeZone, events: built.written, skipped, withheld: selected.withheld, alreadyInProject: selected.linked, problems, entries, connectionId: connection.id, created, choices, analysis };
  }

  /* ------------------------------------------------------------------------------- Invitation, courriel */

  /** Minute de l'aperçu : un même contenu donne le même accord dans la minute (comme la messagerie). */
  private minute(): string {
    return `${this.s.now().slice(0, 16)}:00.000Z`;
  }

  private nextMinute(): string {
    const next = new Date(Date.parse(this.minute()) + 60_000);
    return `${next.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, heure du poste`;
  }

  /** Compte connecté, usage coché, projet et réunion contrôlés : avant tout aperçu comme avant tout envoi. */
  private async sender(p: { id: string; projectId: string; meetingId?: string | undefined }, use: keyof M365Uses): Promise<{ r: AccountRow; from: string }> {
    const r = await this.ready(p.id);
    if (!this.usesOf(r)[use]) {
      throw new PosError('VALIDATION', use === 'mail' ? 'Ce compte Microsoft 365 n’a pas été connecté pour l’envoi de courriels (permission « Mail.Send » non demandée). Rien n’a été envoyé.' : 'Ce compte Microsoft 365 n’a pas été connecté pour les invitations (permission « Calendars.ReadWrite » non demandée). Rien n’a été envoyé.');
    }
    this.s.projects.get(p.projectId);
    if (p.meetingId) {
      const meeting = this.s.items.get(p.meetingId);
      if (meeting.projectId !== p.projectId) throw new PosError('VALIDATION', 'Cette réunion n’appartient pas à ce projet. Rien n’a été envoyé.');
    }
    const from = r.username ?? '';
    if (!validAddress(from)) throw new PosError('VALIDATION', 'L’adresse du compte connecté est inconnue : reconnectez le compte. Rien n’a été envoyé.');
    return { r, from };
  }

  private async mailOutgoing(p: MailInput): Promise<{ r: AccountRow; from: string; message: string; out: Outgoing }> {
    const { r, from } = await this.sender(p, 'mail');
    const to = p.to.map((x) => x.trim());
    const bad = to.filter((x) => !validAddress(x));
    if (bad.length) throw new PosError('VALIDATION', `${bad.length > 1 ? 'Adresses invalides' : 'Adresse invalide'} : ${bad.map((b) => b.replace(/[\r\n]+/g, ' ')).join(', ')}. Rien n’a été envoyé.`);
    if (/[\r\n]/.test(p.subject)) throw new PosError('VALIDATION', 'Objet invalide (retour à la ligne) : rien n’a été envoyé.');
    const subject = p.subject.trim();
    // Pièce jointe : après tous les contrôles sans lecture (compte, usage, projet, réunion du projet, adresses, objet).
    const piece = p.minutes ? await this.minutesPiece(p.meetingId, p.minutes) : null;
    const minute = this.minute();
    const bodySha256 = sha256(new TextEncoder().encode(p.body));
    const stamp = checksumOf({ a: r.id, to, s: subject, b: bodySha256, minute, ...(piece ? { piece: piece.info.sha256 } : {}) }).slice(0, 24);
    const domain = (from.split('@')[1] ?? 'project-os.local').replace(/[^A-Za-z0-9.-]/g, '');
    const mail = { from, to, subject, body: p.body, date: minute, messageId: `<${stamp}@${domain}>` };
    // Même message que la messagerie (`buildMessage`) : c'est lui qui est montré, puis remis tel quel à Graph (MIME, base64).
    // Avec une pièce : `multipart/mixed` (texte, puis la pièce), frontière tirée du même cachet (stable dans la minute).
    const message = piece
      ? buildMessageWithAttachment(mail, { fileName: piece.info.fileName, contentType: MINUTES_CONTENT_TYPES[piece.info.format], content: piece.content }, `=_ProjectOS_${stamp}`)
      : buildMessage(mail);
    // L'accord couvre le message entier (pièce encodée comprise) et, avec une pièce, la dernière version publiée : un
    // compte rendu republié depuis l'aperçu change l'empreinte, donc l'envoi est refusé.
    const fingerprint = checksumOf({
      kind: 'mail',
      account: [r.id, r.client_id, r.graph, from],
      project: p.projectId,
      meeting: p.meetingId ?? null,
      message,
      ...(piece ? { minutes: { version: piece.info.version, latest: piece.info.latestVersion, format: piece.info.format, sha256: piece.info.sha256 } } : {}),
    });
    const request: GraphRequest = { method: 'POST', target: 'me/sendMail', headers: { 'content-type': 'text/plain' }, body: Buffer.from(message, 'utf8').toString('base64') };
    return { r, from, message, out: { kind: 'mail', recipients: to, subject, bodySha256, size: Buffer.byteLength(message, 'utf8'), fingerprint, request, minute, attachment: piece?.info } };
  }

  /**
   * Fichier d'une version **publiée** du compte rendu, pour la pièce jointe. Lecture de la réunion et fabrication du
   * fichier par l'API (`meetings.get`, `meetings.exportMinutes`) : droits du compte de l'appel, version non publiée
   * refusée, aucune seconde fabrication du document. Le fichier passe par un dossier de travail privé du poste, hors
   * de l'espace, effacé dans tous les cas.
   */
  private async minutesPiece(meetingId: string | undefined, want: { version: number; format: 'docx' | 'html' }): Promise<Piece> {
    if (!meetingId) throw new PosError('VALIDATION', 'Le compte rendu joint est celui d’une réunion : envoyez-le depuis l’écran de cette réunion. Rien n’a été envoyé.');
    const versions = (await this.ports.meeting(meetingId)).minutesVersions.map((v) => v.version);
    if (versions.length === 0) throw new PosError('VALIDATION', 'Cette réunion n’a pas de compte rendu publié. Publiez le compte rendu avant de l’envoyer. Rien n’a été envoyé.');
    if (!versions.includes(want.version)) throw new PosError('VALIDATION', `La version ${want.version} du compte rendu n’est pas publiée. Rien n’a été envoyé.`);
    const tooBig = (size: number) =>
      new PosError('VALIDATION', `Le compte rendu à joindre pèse ${size.toLocaleString('fr-FR')} octets : au-delà de 2 Mo, Project OS ne le joint pas (il n’envoie pas en plusieurs morceaux). Rien n’a été envoyé.`);
    const dir = mkdtempSync(join(tmpdir(), 'pos-m365-cr-'));
    try {
      const out = await this.ports.exportMinutes({ meetingId, version: want.version, format: want.format, targetPath: join(dir, `compte-rendu.${want.format}`) });
      // Seul un fichier écrit dans le dossier de travail créé ici est lu (jamais un chemin rendu d'ailleurs).
      if (!out.written || !isWithinDirectory(dir, out.written.path)) throw new PosError('CONFLICT', 'Le compte rendu n’a pas pu être préparé pour l’envoi. Rien n’a été envoyé.');
      // Taille lue sur le fichier lui-même, avant de le charger.
      const onDisk = statSync(out.written.path).size;
      if (onDisk > M365_ATTACHMENT_MAX_BYTES) throw tooBig(onDisk);
      const content = readFileSync(out.written.path);
      if (content.length > M365_ATTACHMENT_MAX_BYTES) throw tooBig(content.length);
      return { content, info: { fileName: out.fileName, format: want.format, version: want.version, latestVersion: Math.max(...versions), size: content.length, sha256: sha256(content) } };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async mailPreview(p: MailInput): Promise<M365MailPreview> {
    const { r, from, message, out } = await this.mailOutgoing(p);
    return { destination: new URL(this.apiBase(r)).host, from, to: out.recipients, subject: out.subject, message, size: out.size, fingerprint: out.fingerprint, attachment: out.attachment ?? null };
  }

  private async inviteOutgoing(p: InviteInput): Promise<{ r: AccountRow; from: string; out: Outgoing }> {
    const { r, from } = await this.sender(p, 'invitation');
    const input: InvitationInput = { subject: p.subject, body: p.body, start: p.start, end: p.end, timeZone: p.timeZone, location: p.location ?? '', attendees: p.attendees.map((a) => a.trim()) };
    const issues = invitationProblems(input);
    if (issues.length) throw new PosError('VALIDATION', `${issues.map((i) => i.replace(/[\r\n]+/g, ' ')).join(' ')} Rien n’a été envoyé.`);
    const minute = this.minute();
    const fingerprint = checksumOf({ kind: 'invitation', account: [r.id, r.client_id, r.graph, from], project: p.projectId, meeting: p.meetingId ?? null, input, minute });
    const body = invitationRequest(input, invitationTransactionId(fingerprint));
    const request: GraphRequest = { method: 'POST', target: 'me/events', headers: { 'content-type': 'application/json' }, body };
    return { r, from, out: { kind: 'invitation', recipients: input.attendees, subject: input.subject.trim(), bodySha256: sha256(new TextEncoder().encode(p.body)), size: Buffer.byteLength(body, 'utf8'), fingerprint, request, minute } };
  }

  async invitePreview(p: InviteInput): Promise<M365InvitePreview> {
    const { r, from, out } = await this.inviteOutgoing(p);
    return { destination: new URL(this.apiBase(r)).host, from, attendees: out.recipients, subject: out.subject, start: p.start, end: p.end, timeZone: p.timeZone, request: out.request.body ?? '', size: out.size, fingerprint: out.fingerprint };
  }

  async mailSend(p: MailInput & { fingerprint: string }): Promise<M365SendTrace> {
    const { r, out } = await this.mailOutgoing(p);
    return this.deliver(r, p, out);
  }

  async inviteSend(p: InviteInput & { fingerprint: string }): Promise<M365SendTrace> {
    const { r, out } = await this.inviteOutgoing(p);
    return this.deliver(r, p, out);
  }

  private servedMessage(): string {
    return `Cet envoi vient d’être fait avec cet accord : un accord ne sert qu’une fois. Pour un nouvel envoi, revoyez l’aperçu à partir de ${this.nextMinute()}. Rien n’a été envoyé.`;
  }

  private consumedMessage(): string {
    return `Accord déjà consommé : l’envoi fait avec cet accord a une issue inconnue (il a pu aboutir ; vérifiez dans Outlook). Pour renvoyer, demandez un nouvel accord : revoyez l’aperçu à partir de ${this.nextMinute()} (avant, l’aperçu redonne ce même accord). Rien n’a été envoyé.`;
  }

  /** Envoi confirmé : même contenu que l'aperçu (empreinte), accord à usage unique, trace dans tous les cas. */
  private async deliver(r: AccountRow, p: { projectId: string; meetingId?: string | undefined; fingerprint: string }, out: Outgoing): Promise<M365SendTrace> {
    // La trace de l'envoi entre dans l'historique du projet : projet clôturé ou prêté sans accord, rien ne part.
    this.s.projects.assertWritable(this.s.projects.get(p.projectId));
    if (out.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', 'Le contenu ou le compte a changé depuis l’aperçu (ou l’aperçu date de plus d’une minute) : revoyez l’aperçu. Rien n’a été envoyé.');
    const held = RESERVED.get(out.fingerprint);
    // Envoi abouti dans ce processus : dit comme tel (la trace le dit aussi, mais elle a pu ne pas s'écrire).
    if (held === 'sent') throw new PosError('CONFLICT', this.servedMessage());
    if (held === 'unknown') throw new PosError('CONFLICT', this.consumedMessage());
    if (held === 'sending') throw new PosError('CONFLICT', 'Cet accord est déjà en cours d’envoi : un accord ne sert qu’une fois. Rien n’a été envoyé.');
    const already = this.s.db.get<{ outcome: string }>(
      "SELECT outcome FROM connector_m365_sends WHERE fingerprint = ? AND (outcome = 'sent' OR (outcome = 'failed' AND error LIKE ?)) ORDER BY outcome DESC LIMIT 1",
      out.fingerprint,
      `${OUTCOME_UNKNOWN}%`,
    );
    if (already?.outcome === 'sent') throw new PosError('CONFLICT', this.servedMessage());
    if (already) throw new PosError('CONFLICT', this.consumedMessage());
    RESERVED.set(out.fingerprint, 'sending');
    let release = true;
    const id = newId();
    const what = out.kind === 'mail' ? 'Envoi du courriel' : 'Envoi de l’invitation';
    // Invitation aboutie : identifiants de l'événement créé dans Outlook, lus dans la réponse de Graph.
    let created: { id: string | null; iCalUId: string | null } = { id: null, iCalUId: null };
    const trace = (outcome: 'sent' | 'failed', error: string | null) =>
      this.s.db.run(
        'INSERT INTO connector_m365_sends (id, account_id, project_id, meeting_id, kind, at, by_name, recipients, subject, body_sha256, size, fingerprint, outcome, error, event_id, event_ical_uid, attachment_name, attachment_size, attachment_sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        r.id,
        p.projectId,
        p.meetingId ?? null,
        out.kind,
        this.s.now(),
        this.s.actor.name,
        JSON.stringify(out.recipients),
        out.subject,
        out.bodySha256,
        out.size,
        out.fingerprint,
        outcome,
        error,
        outcome === 'sent' ? created.id : null,
        outcome === 'sent' ? created.iCalUId : null,
        out.attachment?.fileName ?? null,
        out.attachment?.size ?? null,
        out.attachment?.sha256 ?? null,
      );
    try {
      let failure: PosError | null = null;
      try {
        const { status, res, secrets } = await this.graph(r.id, out.request);
        if (status >= 500) failure = new PosError('CONFLICT', `${OUTCOME_UNKNOWN} : ${graphProblem(res, what, secrets).message} L’envoi a pu aboutir : vérifiez dans Outlook avant de recommencer.`);
        else if (status < 200 || status > 299) failure = graphProblem(res, what, secrets);
        else if (out.kind === 'invitation') {
          // Identifiants opaques, bornés ; une réponse sans eux laisse la trace sans lien (l'envoi reste abouti).
          const body = graphJson(res);
          const text = (v: unknown) => (typeof v === 'string' && v.trim() !== '' && v.length <= 1000 ? v : null);
          created = { id: text(body.id), iCalUId: text(body.iCalUId) };
        }
      } catch (e) {
        if (isVaultLockedError(e)) throw e;
        if (e instanceof GraphTransportFailure && e.sent === 'maybe') failure = new PosError('CONFLICT', `${OUTCOME_UNKNOWN} : ${e.message} L’envoi a pu aboutir : vérifiez dans Outlook avant de recommencer.`);
        else failure = PosError.is(e) ? e : new PosError('CONFLICT', `${what} : ${errorMessages(e).join(' ')}`);
      }
      if (failure) {
        const error = scrubSecrets(failure.message, this.secretsOf(r.id));
        if (error.startsWith(OUTCOME_UNKNOWN)) {
          release = false;
          RESERVED.set(out.fingerprint, 'unknown');
        }
        this.s.tx(() => {
          trace('failed', error);
          // Résumé partagé (historique du projet, répliqué) : jamais la cause, qui peut citer l'application ou l'annuaire
          // (`error_description` du service de connexion) ; elle reste dans la trace de ce poste (`connector_m365_sends`).
          this.recordSend(id, p.projectId, 'send_failed', out.subject, `${what} « ${out.subject} » à ${plural(out.recipients.length, 'destinataire', 'destinataires')} : échec (cause gardée dans la trace de ce poste)`, p.meetingId);
        });
        throw new PosError(failure.code, error);
      }
      // Envoi abouti : l'accord est consommé quoi qu'il arrive à la trace (jamais un second envoi avec le même accord).
      release = false;
      RESERVED.set(out.fingerprint, 'sent');
      this.s.tx(() => {
        trace('sent', null);
        this.recordSend(
          id,
          p.projectId,
          'sent',
          out.subject,
          out.kind === 'mail'
            ? `Courriel « ${out.subject} » envoyé à ${out.recipients.join(', ')} depuis ${r.username ?? 'le compte'} par Microsoft 365${out.attachment ? `, avec le compte rendu joint « ${out.attachment.fileName} » (version ${out.attachment.version}, ${MINUTES_FORMAT_LABELS[out.attachment.format]})` : ''} (accord explicite ; texte non conservé)`
            : `Invitation « ${out.subject} » envoyée par Outlook à ${out.recipients.join(', ')} depuis ${r.username ?? 'le compte'} (accord explicite ; texte non conservé)`,
          p.meetingId,
        );
      });
      // La trace « envoyé » est écrite : elle porte désormais le refus d'un second usage de cet accord.
      RESERVED.delete(out.fingerprint);
      return this.sends({ projectId: p.projectId }).find((x) => x.id === id)!;
    } finally {
      if (release) RESERVED.delete(out.fingerprint);
    }
  }

  sends(p: { projectId: string }): M365SendTrace[] {
    this.s.projects.get(p.projectId);
    return this.s.db
      .all<SendRow>('SELECT * FROM connector_m365_sends WHERE project_id = ? ORDER BY at DESC, id DESC', p.projectId)
      .map((x) => ({ id: x.id, accountId: x.account_id, projectId: x.project_id, meetingId: x.meeting_id, kind: x.kind, at: x.at, by: x.by_name, recipients: parseJson<string[]>(x.recipients, []), subject: x.subject, bodySha256: x.body_sha256, size: Number(x.size), outcome: x.outcome, error: x.error, eventId: x.event_id ?? null, eventICalUId: x.event_ical_uid ?? null, attachment: x.attachment_name ? { fileName: x.attachment_name, size: Number(x.attachment_size ?? 0), sha256: x.attachment_sha256 ?? '' } : null }));
  }
}
