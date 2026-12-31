/**
 * Clients IMAP (RFC 9051, lecture seule) et SMTP (RFC 5321, envoi) du connecteur de messagerie (mission 4 (b)).
 *
 * - IMAP : bibliothèque `imapflow` (décision Q-23 du propriétaire) ; `EXAMINE` (boîte ouverte **en lecture seule** :
 *   aucun indicateur modifié, aucun message déplacé ni supprimé), `UID SEARCH`, `UID FETCH` avec `BODY.PEEK` (le message
 *   n'est pas marqué lu), `LOGOUT`. La politique (liaison, délai, bornes, secrets) reste écrite ici.
 * - SMTP : écrit par le projet (`node:net`, `node:tls`), gardé sur réponse à la demande M-18 (option (a),
 *   REP-20261006-1630-M-18 : la bibliothèque nodemailer remettait le message aux destinataires acceptés quand un autre est
 *   refusé, ce qui contredit la règle « tout ou rien » de l'envoi ; dépendance retirée, US-021, D-353) ; invitation
 *   iCalendar jointe en `multipart/alternative` (`buildMessageWithCalendar`, US-021) ; `EHLO`, `STARTTLS` si demandé, `AUTH PLAIN` (ou `AUTH LOGIN` quand le serveur n'annonce que lui, mandat
 *   D-288, tranche envois), `MAIL FROM`, `RCPT TO`, `DATA` (texte UTF-8 en base64, points
 *   doublés), `QUIT`.
 * - Liaison : TLS directe, STARTTLS, ou en clair **seulement vers ce poste** (127.0.0.1, ::1, localhost) ou avec
 *   l'accord explicite de la connexion. Certificats vérifiés (jamais désactivé). Délai sur tout l'échange ; réponses
 *   bornées ; aucun secret dans les messages d'erreur.
 * - Refus avant tout envoi d'un retour à la ligne dans un identifiant, un mot de passe, une adresse ou un objet
 *   (injection de commandes).
 */
import { ImapFlow } from 'imapflow';
import { isIP, connect as netConnect, type Socket } from 'node:net';
import { connect as tlsConnect, type TLSSocket } from 'node:tls';
import { PosError } from '../../../core/contracts/errors';
import { impossibleAddress } from '../../../core/domain/mail-address';
import { receivedTitle, stripInvisibleChars } from '../../../core/domain/text';
import { headerText, HIDDEN_TEXT_NOTE, hidesContent, parseMail } from '../../../core/documents/mail';
import { scrubSecrets } from '../../../core/providers/transport';
import { OUTCOME_UNKNOWN } from '../../../core/connectors/send-choice';
import { isCertificateRefusal } from '../../util/certificate';
import { alsoRefused, mailRoute, openedTransport, type MailRoute } from './mail-route';

export type MailSecurity = 'tls' | 'starttls' | 'none';

export interface MailServer {
  host: string;
  port: number;
  security: MailSecurity;
  username: string;
  /** Accord explicite pour une liaison en clair vers un autre poste. */
  allowInsecure?: boolean;
}

/** Ce qui identifie : un mot de passe, ou le jeton d'un compte Google ou Microsoft (D-588, SASL XOAUTH2). */
export type MailAuth = string | { accessToken: string };
const authText = (a: MailAuth) => (typeof a === 'string' ? a : a.accessToken);
/** Réponse initiale de XOAUTH2 (documentation de Google et de Microsoft, lue le 2026-12-24 : `core/connectors/mail/login.ts`). */
const xoauth2 = (username: string, token: string) => Buffer.from(`user=${username}\x01auth=Bearer ${token}\x01\x01`, 'utf8').toString('base64');

export const MAIL_TIMEOUT_MS = 30_000;
const TIMEOUT = 'délai dépassé';
/** Taille maximale des réponses lues pendant un échange. */
export const MAIL_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Service arrêté, en défaut ou trop sollicité, boîte occupée (RFC 5530) : passager, à ne pas prendre pour un mot de passe refusé.
 * `CONTACTADMIN` et `ALERT` n'en sont pas : un compte bloqué, ou un mot de passe d'application exigé, ne se réessaie pas tout seul.
 */
const PASSING = new Set(['UNAVAILABLE', 'INUSE', 'LIMIT', 'SERVERBUG', 'THROTTLED']);
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost', '[::1]']);

/** Contrôles d'un serveur de messagerie (sans secret). */
export function mailServerProblems(s: MailServer, what: string): string[] {
  const out: string[] = [];
  if (!/^[A-Za-z0-9.-]+$|^\[?[0-9a-fA-F:]+\]?$/.test(s.host.trim())) out.push(`${what} : nom de serveur invalide.`);
  if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535) out.push(`${what} : port invalide.`);
  if (s.security === 'none' && !LOOPBACK.has(s.host.trim().toLowerCase()) && !s.allowInsecure) {
    out.push(`${what} : liaison en clair vers un autre poste : choisissez TLS ou STARTTLS, ou acceptez explicitement une liaison non chiffrée.`);
  }
  if (/[\r\n]/.test(s.username)) out.push(`${what} : identifiant invalide (retour à la ligne).`);
  return out;
}

type Service = 'IMAP' | 'SMTP';
/** Réponse en clair là où une liaison TLS directe était attendue. */
const NOT_TLS = /^(ERR_SSL_(WRONG_VERSION_NUMBER|PACKET_LENGTH_TOO_LONG|HTTP_REQUEST)|EPROTO)$/;

/**
 * Autre réglage de sécurité à essayer (D-1270) : liaison TLS directe vers un port qui parle d'abord en clair, l'inverse (le serveur attend en
 * silence), ou identification refusée sur une liaison non chiffrée. Le réglage se choisit à la création du compte.
 */
const otherSecurity = (service: Service, why: string, choice: string): string =>
  ` ${why} : choisissez ${choice} dans « Sécurité ${service} » en recréant le compte.`;
const useStarttls = (service: Service) => otherSecurity(service, 'Ce port n’attend pas une liaison TLS directe', '« STARTTLS »');
const useTls = (service: Service) => otherSecurity(service, 'Le serveur n’a rien répondu, ce port attend sans doute une liaison TLS directe', '« TLS »');
const useEncryption = (service: Service, sure: boolean) => otherSecurity(service, sure ? 'Ce serveur demande une liaison chiffrée' : 'Si le mot de passe est juste, ce serveur demande peut-être une liaison chiffrée', '« STARTTLS » ou « TLS »');

/** Lecteur de réponses : lignes CRLF et littéraux IMAP `{n}`, borné. */
class Wire {
  private buf = Buffer.alloc(0);
  private waiters: (() => void)[] = [];
  private ended: Error | null = null;
  private total = 0;
  /** Masquage du mot de passe dans toute ligne du serveur citée, appliqué **avant** de la couper (MC16-M-1). */
  hide: (text: string) => string = (t) => t;
  /** Secrets de la session (mot de passe, forme `AUTH PLAIN`) : masqués aussi sur une réponse entière (MC17-M-2). */
  secrets: string[] = [];

  constructor(public socket: Socket | TLSSocket) {
    this.attach(socket);
  }

  attach(socket: Socket | TLSSocket): void {
    this.socket = socket;
    socket.on('data', (d: Buffer) => {
      this.total += d.length;
      if (this.total > MAIL_MAX_BYTES) {
        this.ended = new PosError('VALIDATION', 'Réponse du serveur de messagerie trop volumineuse : échange arrêté.');
        socket.destroy();
      } else this.buf = Buffer.concat([this.buf, d]);
      this.wake();
    });
    socket.on('error', (e) => {
      this.ended ??= e;
      this.wake();
    });
    socket.on('close', () => {
      this.ended ??= new Error('connexion fermée par le serveur');
      this.wake();
    });
  }

  /** Liaison ouverte, et pas un octet reçu depuis. */
  get silent(): boolean {
    return this.total === 0;
  }

  /** Nouvelle liaison (STARTTLS) : les octets déjà reçus en clair sont abandonnés. */
  reset(socket: TLSSocket): void {
    this.buf = Buffer.alloc(0);
    this.ended = null;
    this.attach(socket);
  }

  private wake(): void {
    const w = this.waiters;
    this.waiters = [];
    for (const f of w) f();
  }

  private async more(): Promise<void> {
    if (this.ended) throw this.ended;
    await new Promise<void>((r) => this.waiters.push(r));
  }

  async line(): Promise<string> {
    for (;;) {
      const i = this.buf.indexOf('\r\n');
      if (i >= 0) {
        const l = this.buf.subarray(0, i).toString('utf8');
        this.buf = this.buf.subarray(i + 2);
        return l;
      }
      await this.more();
    }
  }

  async bytes(n: number): Promise<Buffer> {
    while (this.buf.length < n) await this.more();
    const b = this.buf.subarray(0, n);
    this.buf = this.buf.subarray(n);
    return Buffer.from(b);
  }

  write(s: string | Buffer): void {
    this.socket.write(s);
  }
}

/** Nom du serveur sans crochets (adresse IPv6). */
const bareHost = (s: MailServer) => s.host.trim().replace(/^\[|\]$/g, '');

/**
 * Contrôle du certificat, à donner aussi à une liaison déjà ouverte (STARTTLS) : sans hôte, Node compare le certificat d'une adresse IP au nom
 * « localhost ». `rejectUnauthorized` : aucune variable d'environnement ne coupe le contrôle (D-617). Nom de serveur TLS seulement hors adresse IP
 * (MC86-M-8 ; une adresse IP n'est pas un nom SNI).
 */
const tlsCheck = (host: string) => ({ host, rejectUnauthorized: true, ...(isIP(host) ? {} : { servername: host }) });

async function open(s: MailServer, deadline: number, through: Socket | null): Promise<Wire> {
  const host = bareHost(s);
  if (through) {
    const wire = new Wire(through);
    // Liaison rendue en pause par le proxy : les premiers octets du serveur attendaient un lecteur.
    through.resume();
    return wire;
  }
  const socket = await new Promise<Socket | TLSSocket>((resolve, reject) => {
    const sock = s.security === 'tls' ? tlsConnect({ ...tlsCheck(host), port: s.port }) : netConnect({ host, port: s.port });
    sock.once(s.security === 'tls' ? 'secureConnect' : 'connect', () => resolve(sock));
    sock.once('error', reject);
    sock.setTimeout(Math.max(1, deadline - Date.now()), () => sock.destroy(new Error(TIMEOUT)));
  });
  return new Wire(socket);
}

async function upgrade(wire: Wire, s: MailServer): Promise<void> {
  const tls = await new Promise<TLSSocket>((resolve, reject) => {
    const t = tlsConnect({ socket: wire.socket as Socket, ...tlsCheck(bareHost(s)) });
    t.once('secureConnect', () => resolve(t));
    t.once('error', reject);
  });
  wire.reset(tls);
}

/** Échange complet sous délai ; toute erreur réseau devient une cause lisible (jamais de secret). */
async function session<T>(s: MailServer, service: Service, fn: (w: Wire, deadline: number) => Promise<T>, timeoutMs = MAIL_TIMEOUT_MS): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  const what = `Serveur ${service}`;
  let wire: Wire | null = null;
  let route: MailRoute | null = null;
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      (async () => {
        route = await mailRoute(bareHost(s), s.port, s.security === 'tls', timeoutMs);
        wire = await open(s, deadline, route.socket);
        return fn(wire, deadline);
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(TIMEOUT)), timeoutMs);
      }),
    ]);
  } catch (e) {
    if (PosError.is(e)) throw e;
    const m = e instanceof Error ? e.message : String(e);
    const code = (e as { code?: string }).code;
    // Certificat refusé (non reconnu, expiré, autre nom) : cause exacte, jamais « injoignable » (MC11-M-3).
    if (isCertificateRefusal(code ?? null)) {
      throw new PosError('CONFLICT', `${what} « ${s.host} » : certificat du serveur non reconnu (${code}) : rien n’a été envoyé.`);
    }
    const other = s.security === 'tls' ? (NOT_TLS.test(code ?? '') ? useStarttls(service) : '') : (wire as Wire | null)?.silent && m === TIMEOUT ? useTls(service) : '';
    throw new PosError('CONFLICT', `${what} « ${s.host} » : ${code ? `injoignable (${code})` : m}${alsoRefused(route)}.${other} Rien n’a été modifié.`);
  } finally {
    clearTimeout(timer);
    (wire as Wire | null)?.socket.destroy();
    (route as MailRoute | null)?.socket?.destroy();
  }
}

/* ------------------------------------------------------------------------------------------------ IMAP */

/**
 * Client IMAP : bibliothèque `imapflow` (décision Q-23 du propriétaire, revue de licence dans `docs/DEPENDENCIES.md`).
 * La politique reste écrite ici : boîte ouverte en lecture seule (`EXAMINE`), lecture par `BODY.PEEK` (rien n'est marqué
 * lu), aucune commande qui modifie la boîte ; TLS directe, STARTTLS exigé, ou en clair seulement si `mailServerProblems`
 * l'a permis ; certificats toujours vérifiés ; délai sur tout l'échange ; réponses bornées ; aucun journal de la
 * bibliothèque (`logger: false`) ; aucun secret dans les erreurs ; retours à la ligne refusés avant tout appel.
 */
/** Taille maximale d'une réponse IMAP (une ligne de `FETCH` : six en-têtes et 16 Kio de texte au plus, MC86-M-1). */
export const IMAP_MAX_RESPONSE_BYTES = 1024 * 1024;

/**
 * Options du client IMAP (politique du projet, vérifiées par un essai, MC86-M-2) : aucun journal de la bibliothèque,
 * identité vide pour `ID` (`ID NIL` : ni nom ni version de la bibliothèque sur le réseau, même avant STARTTLS, MC86-M-3),
 * ni IDLE, ni compression, ni `ENABLE` automatique, certificats vérifiés, réponses bornées.
 */
export function imapClientOptions(s: MailServer, password: MailAuth, timeoutMs = MAIL_TIMEOUT_MS) {
  const host = bareHost(s);
  return {
    host,
    port: s.port,
    secure: s.security === 'tls',
    doSTARTTLS: s.security === 'starttls',
    auth: typeof password === 'string' ? { user: s.username, pass: password } : { user: s.username, accessToken: password.accessToken },
    logger: false as const,
    // `os` et `os-version` : ajoutés par la bibliothèque (2.13 et 2.14) sauf s'ils sont donnés ici ; le système du poste et sa
    // version ne partent pas non plus.
    clientInfo: { name: '', version: '', vendor: '', 'support-url': '', os: '', 'os-version': '' },
    disableAutoIdle: true,
    disableCompression: true,
    disableAutoEnable: true,
    disableBinary: true,
    tls: { rejectUnauthorized: true, ...(isIP(host) ? {} : { servername: host }) },
    connectionTimeout: timeoutMs,
    // Un peu avant la fin du délai : un serveur joint mais muet se distingue d'un serveur injoignable (D-1270).
    greetingTimeout: Math.round(timeoutMs * 0.9),
    socketTimeout: timeoutMs,
    maxLiteralSize: IMAP_MAX_RESPONSE_BYTES,
    maxResponseSize: IMAP_MAX_RESPONSE_BYTES + 64 * 1024,
    maxLineLength: IMAP_MAX_RESPONSE_BYTES,
  };
}

/** Intervalle de la surveillance du total reçu pendant une session IMAP (MC88-M-2). */
const WATCH_MS = 20;

/** Total reçu pendant l'échange : contrôlé après chaque étape et chaque message (MC86-M-1), et surveillé entre-temps. */
export function checkReceived(c: ImapFlow, max = MAIL_MAX_BYTES): void {
  if (c.stats().received > max) throw new PosError('VALIDATION', 'Réponse du serveur de messagerie trop volumineuse : échange arrêté.');
}

/** Valeurs envoyées au serveur IMAP : un retour à la ligne est refusé avant tout appel (injection de commandes). */
export function imapInputProblem(s: MailServer, password: MailAuth, mailbox: string | null): void {
  if (/[\r\n\0]/.test(authText(password))) throw new PosError('VALIDATION', 'Mot de passe invalide (retour à la ligne) : rien n’a été envoyé.');
  if (/[\r\n\0]/.test(s.username) || (mailbox !== null && /[\r\n\0]/.test(mailbox))) throw new PosError('VALIDATION', 'Valeur invalide (retour à la ligne) : rien n’a été envoyé.');
}

/**
 * Session IMAP sous délai : connexion (accueil, STARTTLS, identification), puis `fn`. L'étape en cours nomme l'erreur ;
 * le texte du serveur n'est jamais repris pour l'identification (il pourrait citer le mot de passe, MC11-M-2) et il est
 * masqué puis coupé ailleurs (MC16-M-1, MC17-M-1).
 */
export async function imapSession<T>(s: MailServer, password: MailAuth, fn: (c: ImapFlow, step: (what: string) => void) => Promise<T>, timeoutMs = MAIL_TIMEOUT_MS, maxBytes = MAIL_MAX_BYTES): Promise<T> {
  // Contrôles du serveur rejoués à chaque appel (MC86-M-7) : la ligne enregistrée n'est pas crue sur parole.
  const problems = mailServerProblems(s, 'Serveur IMAP');
  if (problems.length) throw new PosError('VALIDATION', `${problems.join(' ')} Rien n’a été envoyé.`);
  const host = bareHost(s);
  const route = await mailRoute(host, s.port, s.security === 'tls', timeoutMs);
  const client = new ImapFlow({ ...imapClientOptions(s, password, timeoutMs), ...(route.socket ? { transport: openedTransport(route.socket, tlsCheck(host)) } : {}) });
  // Erreur de la liaison (ex. réponse trop grande) : gardée pour nommer la cause ; l'appel en cours ne rend souvent
  // qu'une liaison fermée (`NoConnection`). L'événement seul ne doit pas arrêter le processus.
  let linkError: { code?: string } | null = null;
  client.on('error', (e: { code?: string }) => (linkError ??= e));
  const hide = hider(s, password);
  let what = 'Identification';
  let timer: NodeJS.Timeout | undefined;
  // Total reçu surveillé pendant toute la session, aussi au milieu d'une étape (réponses non étiquetées en masse pendant
  // `EXAMINE` ou `UID SEARCH`, MC88-M-2) : au-delà de 8 Mio, la liaison est fermée et l'échange refusé.
  let watch: NodeJS.Timeout | undefined;
  const overflow = new Promise<never>((_, reject) => {
    watch = setInterval(() => {
      if (client.stats().received > maxBytes) {
        clearInterval(watch);
        client.close();
        reject(new PosError('VALIDATION', 'Réponse du serveur de messagerie trop volumineuse : échange arrêté.'));
      }
    }, WATCH_MS);
  });
  overflow.catch(() => undefined);
  try {
    return await Promise.race([
      overflow,
      (async () => {
        await client.connect();
        checkReceived(client, maxBytes);
        const out = await fn(client, (w) => {
          checkReceived(client, maxBytes);
          what = w;
        });
        checkReceived(client, maxBytes);
        await client.logout().catch(() => undefined);
        return out;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(TIMEOUT)), timeoutMs);
      }),
    ]);
  } catch (e) {
    if (PosError.is(e)) throw e;
    const err = e as { code?: string; authenticationFailed?: boolean; serverResponseCode?: string; tlsFailed?: boolean; responseText?: string; message?: string; cause?: { code?: string } };
    const code = (linkError as { code?: string } | null)?.code ?? err.code ?? err.cause?.code;
    if (isCertificateRefusal(code ?? null)) {
      throw new PosError('CONFLICT', `Serveur IMAP « ${s.host} » : certificat du serveur non reconnu (${code}) : rien n’a été envoyé.`);
    }
    if (code === 'LiteralTooLarge' || code === 'ResponseTooLarge' || code === 'LineTooLarge') throw new PosError('VALIDATION', 'Réponse du serveur de messagerie trop volumineuse : échange arrêté.');
    if (err.authenticationFailed && PASSING.has(err.serverResponseCode ?? '')) throw new PosError('CONFLICT', 'Identification : le serveur IMAP est momentanément indisponible. Réessayez plus tard.');
    if (err.authenticationFailed) {
      const wantsSecret = err.serverResponseCode === 'PRIVACYREQUIRED' || client.capabilities.has('LOGINDISABLED');
      // `AUTHENTICATIONFAILED` (RFC 5530) : l'identifiant ou le mot de passe, donc pas la liaison.
      const more = s.security === 'none' && err.serverResponseCode !== 'AUTHENTICATIONFAILED' ? useEncryption('IMAP', wantsSecret) : typeof password === 'string' ? '' : ` ${TOKEN_REFUSED}`;
      throw new PosError('CONFLICT', `Identification : refusé par le serveur IMAP.${more}`);
    }
    // STARTTLS exigé mais non proposé, ou refusé : texte du projet, jamais celui de la bibliothèque (MC86-M-4).
    if (err.tlsFailed) throw new PosError('CONFLICT', `Serveur IMAP « ${s.host} » : le serveur ne propose pas STARTTLS (ou le passage en liaison chiffrée a échoué) : rien n’a été envoyé.`);
    if (typeof err.responseText === 'string') {
      const detail = what === 'Identification' ? '' : hide(err.responseText.replace(/^\[[^\]]*\]\s*/, '')).slice(0, 200);
      throw new PosError('CONFLICT', `${what} : refusé par le serveur IMAP${detail ? ` (« ${detail} »)` : ''}.`);
    }
    // Texte de la bibliothèque jamais montré (anglais, MC86-M-4) : délai, code d'erreur, ou cause générique.
    // Fermeture par un serveur qui a répondu (codes `Closed…`, `NoConnection` d'imapflow) : jamais « injoignable » (MC88-M-7).
    const closed = code !== undefined && /^(Closed|NoConnection)/.test(code);
    const silent = code === 'GREETING_TIMEOUT';
    const other = s.security === 'tls' ? (NOT_TLS.test(code ?? '') ? useStarttls('IMAP') : '') : silent ? useTls('IMAP') : '';
    const cause = err.message === TIMEOUT || silent ? TIMEOUT : closed ? `liaison fermée par le serveur (${code})` : code ? `injoignable (${code})` : 'échange interrompu (aucune cause donnée)';
    throw new PosError('CONFLICT', `Serveur IMAP « ${s.host} » : ${cause}${closed ? '' : alsoRefused(route)}.${other} Rien n’a été modifié.`);
  } finally {
    clearTimeout(timer);
    clearInterval(watch);
    client.close();
    route.socket?.destroy();
  }
}

export interface MailHeader {
  uid: number;
  size: number;
  from: string;
  subject: string;
  date: string | null;
  messageId: string | null;
  snippet: string;
}

/** Mots encodés d'un en-tête (RFC 2047, B et Q ; UTF-8, ISO-8859-1, Windows-1252). */
export function decodeWords(v: string): string {
  return v
    .replace(/(=\?[^?]+\?[BbQq]\?[^?]*\?=)\s+(?==\?)/g, '$1')
    .replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (all, cs: string, enc: string, data: string) => {
      const charset = cs.toLowerCase().replace(/\*.*$/, '');
      const bytes = enc.toUpperCase() === 'B' ? Buffer.from(data, 'base64') : Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      try {
        return new TextDecoder(charset === 'utf8' ? 'utf-8' : charset).decode(bytes);
      } catch {
        return all;
      }
    });
}

/** En-têtes dépliés → dictionnaire (noms en minuscules, première occurrence). */
export function parseHeaders(raw: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = l.indexOf(':');
    if (i > 0) {
      const k = l.slice(0, i).trim().toLowerCase();
      if (!out.has(k)) out.set(k, l.slice(i + 1).trim());
    }
  }
  return out;
}

/** Octets d'une partie, encodage de transport retiré (base64, quoted-printable). */
export function decodeBytes(body: Buffer, cte: string | undefined): Buffer {
  const enc = (cte ?? '').toLowerCase();
  let bytes = body;
  if (enc === 'base64') bytes = Buffer.from(body.toString('latin1').replace(/[^A-Za-z0-9+/=]/g, ''), 'base64');
  else if (enc === 'quoted-printable') {
    bytes = Buffer.from(
      body
        .toString('latin1')
        .replace(/=\r?\n/g, '')
        .replace(/=([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))),
      'latin1',
    );
  }
  return bytes;
}

export function decodeTransfer(body: Buffer, cte: string | undefined, charset: string | undefined): string {
  const bytes = decodeBytes(body, cte);
  try {
    return new TextDecoder((charset ?? 'utf-8').toLowerCase(), { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** En-têtes reçus de la boîte : une ligne accentuée écrite sans codage reste lisible (D-1269). */
export const receivedHeaders = (raw: Buffer | undefined): Map<string, string> => parseHeaders(raw ? headerText(raw.toString('latin1')) : '');

/**
 * Extrait lisible du début d'un message, au plus `max` caractères, avec le lecteur des courriels glissés (D-1269) : texte brut de
 * préférence, à quelque niveau qu'il soit (pièces jointes, images dans le texte), sinon HTML. Le reste du message n'est jamais lu.
 */
export function snippetOf(headers: Map<string, string>, body: Buffer, max = 600): string {
  const head = ['content-type', 'content-transfer-encoding'].flatMap((n) => (headers.has(n) ? [`${n}: ${headers.get(n)}\r\n`] : []));
  // Sans type annoncé, un message est du texte : la ligne ajoutée le dit au lecteur, qui refuse un message sans aucun en-tête.
  const bytes = Buffer.concat([Buffer.from(`${headers.has('content-type') ? '' : 'content-type: text/plain\r\n'}${head.join('')}\r\n`, 'utf8'), body]);
  let html: string | null = null;
  let text = '';
  try {
    // `only` : aucune pièce n'est décodée.
    text = parseMail(bytes, { only: -1, html: (h) => (html = h) }).text;
  } catch {
    /* message piégé (trop de parties) : pas d'extrait */
  }
  return stripInvisibleChars((html === null ? text : htmlText(html)).replace(/\s+/g, ' ')).trim().slice(0, max);
}

/**
 * Texte d'un message en HTML (D-851) : balises, commentaires, styles et scripts retirés, jusqu'au bout du texte lu quand l'un d'eux
 * n'y est pas fermé. Un texte caché à la lecture reste, annoncé en tête. Une seule traversée : coût linéaire (D-650).
 */
function htmlText(html: string): string {
  const token = /<!--|<(style|script|title)(?=[\s/>])|<[^>]*(?:>|$)/gi;
  const out: string[] = [];
  let at = 0;
  let hidden = false;
  for (let m = token.exec(html); m; m = token.exec(html)) {
    const tag = m[0];
    out.push(html.slice(at, m.index), ' ');
    at = token.lastIndex;
    if (tag === '<!--' || m[1]) {
      // Comme un navigateur : `--!>` ferme aussi un commentaire, et `<!-->` est déjà fermé.
      const close = tag === '<!--' ? /--!?>/g : new RegExp(`</${m[1]}(?=[\\s/>])`, 'gi');
      close.lastIndex = tag === '<!--' && html[at] !== '!' ? at - 2 : at;
      const end = close.exec(html) ? html.indexOf('>', close.lastIndex - 1) : -1;
      at = end < 0 ? html.length : end + 1;
    } else if (!tag.endsWith('>')) {
      // Rien ne ferme ce signe : balise coupée par la fin de la lecture, ou « plus petit que » écrit dans le texte.
      if (!/^<[/!a-z]/i.test(tag)) out.push(tag);
    } else hidden ||= hidesContent(tag);
    if (at >= html.length) break;
    token.lastIndex = at;
  }
  out.push(html.slice(at));
  return `${hidden ? `${HIDDEN_TEXT_NOTE} ` : ''}${out.join('')}`;
}

/**
 * Lecture seule des derniers messages d'une boîte : `EXAMINE` puis `UID FETCH … BODY.PEEK` (rien n'est marqué lu).
 * `uidValidity` permet de former une clé stable de message (`<uidvalidity>/<uid>`).
 */
export async function imapList(s: MailServer, password: MailAuth, mailbox: string, limit: number, timeoutMs = MAIL_TIMEOUT_MS): Promise<{ uidValidity: string; messages: MailHeader[] }> {
  imapInputProblem(s, password, mailbox);
  return imapSession(s, password, async (c, step) => {
    step(`Ouverture de la boîte « ${mailbox} »`);
    const box = await c.mailboxOpen(mailbox, { readOnly: true });
    const uidValidity = String(box.uidValidity ?? '0');
    step('Recherche des messages');
    const found = await c.search({ all: true }, { uid: true });
    const uids = (found || [])
      .filter((n) => Number.isInteger(n) && n > 0)
      .sort((a, b) => a - b)
      .slice(-limit);
    const messages: MailHeader[] = [];
    if (uids.length) {
      step('Lecture des messages');
      const query = {
        uid: true,
        size: true,
        headers: ['from', 'subject', 'date', 'message-id', 'content-type', 'content-transfer-encoding'],
        bodyParts: [{ key: 'TEXT', start: 0, maxLength: 16384 }],
      };
      for await (const m of c.fetch(uids.join(','), query, { uid: true })) {
        checkReceived(c);
        const h = receivedHeaders(m.headers);
        const body = m.bodyParts?.get('text');
        messages.push({
          uid: m.uid,
          size: m.size ?? 0,
          from: receivedTitle(decodeWords(h.get('from') ?? '')),
          subject: receivedTitle(decodeWords(h.get('subject') ?? '')),
          date: (() => {
            const d = h.get('date');
            const t = d ? Date.parse(d) : NaN;
            return Number.isNaN(t) ? null : new Date(t).toISOString();
          })(),
          messageId: h.get('message-id') ?? null,
          snippet: body ? snippetOf(h, body) : '',
        });
      }
    }
    step('Fin de session');
    return { uidValidity, messages: messages.sort((a, b) => b.uid - a.uid) };
  }, timeoutMs);
}

/** Test : liaison, identification, ouverture de la boîte en lecture seule ; aucun message lu. */
export async function imapProbe(s: MailServer, password: MailAuth, mailbox: string, timeoutMs = MAIL_TIMEOUT_MS): Promise<{ count: number }> {
  imapInputProblem(s, password, mailbox);
  return imapSession(s, password, async (c, step) => {
    step(`Ouverture de la boîte « ${mailbox} »`);
    const box = await c.mailboxOpen(mailbox, { readOnly: true });
    step('Fin de session');
    return { count: box.exists ?? 0 };
  }, timeoutMs);
}

/* ------------------------------------------------------------------------------------------------ SMTP */

/**
 * Réponse SMTP lue strictement (MC15-M-1) : chaque ligne commence par trois chiffres suivis d'une espace, d'un tiret
 * (ligne non finale) ou de la fin de ligne. Une ligne mal formée (`4e2 …`, `450bonjour`, `4501 x`) ou des codes
 * différents d'une ligne à l'autre donnent le code 0 (réponse illisible) ; la ligne mal formée est citée telle quelle.
 */
async function smtpReply(w: Wire): Promise<{ code: number; lines: string[]; quote: string }> {
  const lines: string[] = [];
  let code: number | null = null;
  let bad: { index: number; prefix: string } | null = null;
  // Citation tirée de la réponse **entière** masquée (MC17-M-2) : un mot de passe coupé par le serveur sur deux lignes
  // est reconnu sur leur texte mis bout à bout, avant tout découpage.
  const quoteOf = (texts: string[], i: number, prefix = '') => prefix + maskAcross(texts, w.secrets)[i]!;
  for (;;) {
    const l = await w.line();
    // Grammaire de RFC 5321 (§ 4.2) : premier chiffre 2 à 5, deuxième 0 à 5 (MC16-M-4) ; sinon ligne illisible.
    const m = /^([2-5][0-5]\d)([ -]|$)/.exec(l);
    if (!m) return { code: 0, lines, quote: quoteOf([...lines, l], lines.length) };
    lines.push(l.slice(4));
    // Codes mêlés : la citation est la première ligne dont le code diffère (MC16-M-2).
    if (code !== null && Number(m[1]) !== code && bad === null) bad = { index: lines.length - 1, prefix: l.slice(0, 4) };
    code = Number(m[1]);
    if (m[2] !== '-') {
      if (bad === null) return { code, lines, quote: lines.length ? quoteOf(lines, 0) : '' };
      return { code: 0, lines, quote: quoteOf(lines, bad.index, bad.prefix) };
    }
  }
}

/** Plus courte tête ou queue d'un secret masquée en bord de ligne (MC18-M-3). Choix réversible, à revoir. */
const EDGE_MIN = 2;

/**
 * Masque, sur le texte des lignes mis bout à bout, chaque occurrence entière d'un secret (même coupée entre deux lignes)
 * et rend les lignes masquées (une suite masquée devient « •••• » dans chaque ligne touchée). En bord de ligne, une fin
 * égale au début d'un secret, ou un début égal à sa fin, blancs non comptés, est aussi masquée (au moins `EDGE_MIN`
 * caractères) : le reste du secret a pu partir sur une ligne non lue (ligne illisible qui arrête la lecture, MC18-M-3,
 * MC19-M-6).
 */
function maskAcross(texts: string[], secrets: readonly string[]): string[] {
  const joined = texts.join('');
  const cover = new Uint8Array(joined.length);
  for (const s of secrets) if (s) for (let i = joined.indexOf(s); i >= 0; i = joined.indexOf(s, i + 1)) cover.fill(1, i, i + s.length);
  let start = 0;
  for (const t of texts) {
    // Bords comparés sans les blancs, qui sont masqués avec la tête ou la queue (MC19-M-6).
    const tail = t.trimEnd();
    const lead = t.length - t.trimStart().length;
    const body = t.slice(lead);
    for (const s of secrets) {
      for (let k = Math.min(s.length - 1, tail.length); k >= EDGE_MIN; k--) {
        if (tail.endsWith(s.slice(0, k))) {
          cover.fill(1, start + tail.length - k, start + t.length);
          break;
        }
      }
      for (let k = Math.min(s.length - 1, body.length); k >= EDGE_MIN; k--) {
        if (body.startsWith(s.slice(-k))) {
          cover.fill(1, start, start + lead + k);
          break;
        }
      }
    }
    start += t.length;
  }
  let at = 0;
  return texts.map((t) => {
    let out = '';
    for (let k = 0; k < t.length; k++, at++) {
      if (!cover[at]) out += t[k];
      else if (k === 0 || !cover[at - 1]) out += '••••';
    }
    return out;
  });
}

/** Ligne du serveur citée : mot de passe masqué d'abord, puis coupée (MC16-M-1). */
function cite(w: Wire, text: string, max = 160): string {
  return w.hide(text).slice(0, max);
}

/** Masquage du mot de passe et de sa forme `AUTH PLAIN` (base64 de `\0identifiant\0mot de passe`). */
function hider(s: MailServer, password: MailAuth | null): (text: string) => string {
  if (!password) return (t) => t;
  const forms = secretForms(s.username, password);
  return (t) => scrubSecrets(t, forms);
}

/**
 * Formes du mot de passe qui circulent sur la liaison : en clair, `AUTH PLAIN` (base64 de `\0identifiant\0mot de passe`)
 * et `AUTH LOGIN` (base64 du mot de passe seul, mandat D-288, tranche envois). Toutes masquées.
 */
export function secretForms(username: string, password: MailAuth): string[] {
  if (typeof password !== 'string') return [password.accessToken, xoauth2(username, password.accessToken)];
  return [password, Buffer.from(`\0${username}\0${password}`, 'utf8').toString('base64'), Buffer.from(password, 'utf8').toString('base64')];
}

/** Masquage de la session : par ligne citée (`hide`) et sur une réponse entière (`secrets`). */
function guard(w: Wire, s: MailServer, password: MailAuth | null): void {
  w.hide = hider(s, password);
  w.secrets = password ? secretForms(s.username, password) : [];
}

/**
 * Mécanismes d'identification annoncés par le serveur (lignes `AUTH …` ou `AUTH=…` de la réponse à `EHLO`), en majuscules ;
 * `null` si aucune ligne ne les annonce.
 */
export function authMechanisms(ehlo: readonly string[]): string[] | null {
  const lines = ehlo.filter((l) => /^AUTH[ =]/i.test(l));
  if (!lines.length) return null;
  return [...new Set(lines.flatMap((l) => l.slice(5).trim().toUpperCase().split(/\s+/).filter(Boolean)))];
}

/** Refus d'un jeton : causes que la documentation des fournisseurs nomme. */
const TOKEN_REFUSED = 'Vérifiez l’identifiant (adresse de la boîte), le compte choisi à la connexion, et que l’administrateur autorise IMAP et SMTP pour cette boîte.';

/** Phrase ajoutée à un refus d'identification (535 et voisins) : la cause probable, nommée. */
const AUTH_REFUSED = 'Identifiant ou mot de passe refusé : vérifiez-les (un mot de passe d’application est souvent demandé).';

/**
 * Identification (mandat D-288, tranche envois, L2bis-A7) : `AUTH PLAIN` s'il est annoncé, ou si le serveur n'annonce
 * rien (comportement d'avant) ; sinon `AUTH LOGIN` s'il est annoncé (relais qui n'offre que lui) ; sinon refus nommé.
 * Le texte du serveur n'est jamais repris pendant l'identification (il pourrait citer la ligne envoyée, MC11-M-2).
 */
async function smtpAuth(w: Wire, s: MailServer, password: MailAuth, ehlo: readonly string[]): Promise<void> {
  const offered = authMechanisms(ehlo);
  if (typeof password !== 'string') {
    if (!offered?.includes('XOAUTH2')) throw new PosError('CONFLICT', 'Le serveur SMTP ne propose pas la connexion par compte (AUTH XOAUTH2) : rien n’a été envoyé.');
    await smtpExpect(w, 'AUTH XOAUTH2', [334], 'Identification', true);
    w.write(`${xoauth2(s.username, password.accessToken)}\r\n`);
    let r = await smtpReply(w);
    // Google rend d'abord 334 avec le détail de l'erreur : une réponse vide est attendue, puis vient le refus.
    if (r.code === 334) {
      w.write('\r\n');
      r = await smtpReply(w);
    }
    if (r.code !== 235) throw new PosError('CONFLICT', `Identification : refusé par le serveur SMTP (${r.code}). ${TOKEN_REFUSED} Rien n’a été envoyé.`);
    return;
  }
  const named = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      const code = PosError.is(e) ? /^Identification : refusé par le serveur SMTP \((\d+)\)/.exec(e.message)?.[1] : undefined;
      const more = `${code === '535' ? ` ${AUTH_REFUSED}` : ''}${code !== '535' && s.security === 'none' && ehlo.some((l) => /^STARTTLS\b/i.test(l)) ? useEncryption('SMTP', code === '530' || code === '538') : ''}`;
      if (PosError.is(e) && code && more) throw new PosError('CONFLICT', e.message.replace(/\. Rien n’a été envoyé\.$/, () => `.${more} Rien n’a été envoyé.`));
      throw e;
    }
  };
  if (offered === null || offered.includes('PLAIN')) {
    const plain = Buffer.from(`\0${s.username}\0${password}`, 'utf8').toString('base64');
    await named(() => smtpExpect(w, `AUTH PLAIN ${plain}`, [235], 'Identification', true));
    return;
  }
  if (offered.includes('LOGIN')) {
    await named(async () => {
      await smtpExpect(w, 'AUTH LOGIN', [334], 'Identification', true);
      await smtpExpect(w, Buffer.from(s.username, 'utf8').toString('base64'), [334], 'Identification', true);
      await smtpExpect(w, Buffer.from(password, 'utf8').toString('base64'), [235], 'Identification', true);
    });
    return;
  }
  throw new PosError('CONFLICT', `Le serveur SMTP ne propose ni AUTH PLAIN ni AUTH LOGIN (il annonce : ${offered.join(', ').slice(0, 120) || 'rien'}) : identification impossible depuis Project OS. Rien n’a été envoyé.`);
}

/** Refus d'acheminer (relais) : code 5yz avec une cause de relais ou de politique (`5.7.1`, « relay », « relais »). */
const RELAY_REFUSAL = /relay|relais|\b5\.7\.1\b/i;

/** Destinataire refusé : refus de relais nommé ; tout autre refus inchangé. */
async function smtpRecipient(w: Wire, to: string): Promise<void> {
  try {
    await smtpExpect(w, `RCPT TO:<${to}>`, [250, 251], `Destinataire « ${to} »`);
  } catch (e) {
    // Cause cherchée dans la seule réponse du serveur, jamais dans l'adresse (« relais@… »).
    const said = PosError.is(e) ? (/ : refusé par le serveur SMTP (\(5\d\d[\s\S]*)$/.exec(e.message)?.[1] ?? '') : '';
    if (PosError.is(e) && said && RELAY_REFUSAL.test(said)) {
      throw new PosError(
        'CONFLICT',
        e.message
          .replace(' : refusé par le serveur SMTP', ' : relais refusé par le serveur SMTP')
          .replace(/ Rien n’a été envoyé\.$/, ' Le serveur n’accepte pas d’acheminer ce message pour ce compte ou cette adresse : demandez au service informatique d’autoriser ce poste ou cet expéditeur sur le relais. Rien n’a été envoyé.'),
      );
    }
    throw e;
  }
}

async function smtpExpect(w: Wire, cmd: string | null, ok: number[], what: string, quiet = false): Promise<string[]> {
  if (cmd !== null) w.write(`${cmd}\r\n`);
  const r = await smtpReply(w);
  if (!ok.includes(r.code) && quiet) {
    // Identification : le texte du serveur n'est jamais repris (il pourrait citer la ligne envoyée, MC11-M-2).
    throw new PosError('CONFLICT', `${what} : refusé par le serveur SMTP (${r.code}). Rien n’a été envoyé.`);
  }
  if (!ok.includes(r.code)) {
    // Après le texte du message, le refus final vaut non-envoi (RFC 5321 : pas de remise sans 250).
    throw new PosError('CONFLICT', `${what} : refusé par le serveur SMTP (${r.code}${r.quote ? ` « ${cite(w, r.quote)} »` : ''}). Rien n’a été envoyé.`);
  }
  return r.lines;
}

/** Adresse électronique simple (`nom@domaine`), sans retour à la ligne ni chevron. */
export function validAddress(a: string): boolean {
  return !impossibleAddress(a.trim()) && /^[^\s<>@"(),;:\\]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$|^[^\s<>@"(),;:\\]+@(localhost|127\.0\.0\.1)$/.test(a.trim());
}

/** Longueur conseillée d'une ligne d'en-tête (RFC 5322 : 78 signes ; RFC 2047 : 76 avec un mot encodé). */
const HEADER_LINE = 76;
/** Longueur jamais dépassée, sous la limite de 998 signes de RFC 5322. */
const HEADER_LINE_MAX = 900;

/**
 * En-tête « Objet » (D-852) : en clair et replié aux espaces, ou en mots encodés (RFC 2047, UTF-8, base64) de 75 signes au plus,
 * un par ligne, qui ne coupent jamais un caractère. Un objet court garde la même forme qu'avant.
 */
function subjectHeader(subject: string): string {
  const name = 'Subject: ';
  if (/^[\x20-\x7e]*$/.test(subject)) {
    const lines = [name];
    // Coupure devant l'espace qui précède un mot : la ligne repliée se relit à l'identique.
    for (const piece of subject.split(/(?= [^ ])/)) {
      if (lines.at(-1)! !== name && lines.at(-1)!.length + piece.length > HEADER_LINE) lines.push(piece);
      else lines[lines.length - 1] += piece;
    }
    if (lines.every((l) => l.length <= HEADER_LINE_MAX)) return lines.join('\r\n');
  }
  const words = [''];
  for (const c of subject) {
    // 39 octets sur la première ligne, après « Subject: » ; 45 ensuite (60 signes en base64, 72 avec l'enveloppe).
    if (Buffer.byteLength(words.at(-1)! + c, 'utf8') > (words.length === 1 ? 39 : 45)) words.push('');
    words[words.length - 1] += c;
  }
  return name + words.map((w) => `=?UTF-8?B?${Buffer.from(w, 'utf8').toString('base64')}?=`).join('\r\n ');
}

/** En-tête « À », replié entre deux adresses. */
function recipientsHeader(to: readonly string[]): string {
  const lines = ['To:'];
  to.forEach((address, i) => {
    const piece = ` ${address}${i < to.length - 1 ? ',' : ''}`;
    if (i > 0 && lines.at(-1)!.length + piece.length > HEADER_LINE) lines.push(piece);
    else lines[lines.length - 1] += piece;
  });
  return lines.join('\r\n');
}

/** Nom de fichier hors ASCII (RFC 2231) ; en plusieurs morceaux quand une seule ligne serait trop longue. */
function encodedFileName(fileName: string): string {
  const encoded = encodeURIComponent(fileName);
  if (encoded.length <= HEADER_LINE_MAX) return ` filename*=UTF-8''${encoded}`;
  return (encoded.match(/(?:%[0-9A-F]{2}|[^%]){1,200}/g) ?? []).map((part, i) => ` filename*${i}*=${i === 0 ? "UTF-8''" : ''}${part}`).join(';\r\n');
}

export interface OutgoingMail {
  from: string;
  to: string[];
  subject: string;
  body: string;
  date: string;
  messageId: string;
  /** BAO-9, étape 2 : pièce jointe et frontière du message `multipart/mixed` ; toujours ensemble, ou aucune des deux. */
  attachment?: OutgoingAttachment | undefined;
  boundary?: string | undefined;
  /**
   * US-021 (D-353) : invitation iCalendar (`METHOD:REQUEST`) jointe au texte, en `multipart/alternative` ; exige
   * `boundary`, exclut `attachment`.
   */
  calendar?: string | undefined;
}

/** Message complet (RFC 5322) : texte UTF-8 en base64, lignes de 76 caractères. */
export function buildMessage(m: OutgoingMail): string {
  const b64 = Buffer.from(m.body.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/.{1,76}/g, (x) => `${x}\r\n`);
  return [
    `From: ${m.from}`,
    recipientsHeader(m.to),
    subjectHeader(m.subject),
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${m.messageId}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    'X-Mailer: Project OS',
    '',
    b64,
  ].join('\r\n');
}

/** Pièce jointe d'un message sortant (CONN-M365-2) : nom déjà assaini par l'appelant, type de contenu, octets. */
export interface OutgoingAttachment {
  fileName: string;
  contentType: string;
  content: Uint8Array;
}

/**
 * Message complet avec **une** pièce jointe (CONN-M365-2 ; RFC 2046, `multipart/mixed` : le texte, puis la pièce), à côté
 * de `buildMessage` dont il reprend les règles : en-têtes encodés et repliés, texte UTF-8 et pièce en base64,
 * lignes de 76 caractères. `boundary` est fourni par l'appelant (stable pour un même contenu, afin que l'aperçu et
 * l'envoi donnent le même message) ; un nom de fichier hors ASCII est donné sous les deux formes (repli ASCII et
 * RFC 2231). Lève si la frontière, le nom ou le type porteraient un retour à la ligne ou un guillemet.
 */
export function buildMessageWithAttachment(m: OutgoingMail, a: OutgoingAttachment, boundary: string): string {
  if (!/^[A-Za-z0-9_=.-]{8,70}$/.test(boundary)) throw new PosError('VALIDATION', 'Frontière du message invalide : rien n’a été envoyé.');
  if (!a.fileName.trim() || /[\r\n"\\/]/.test(a.fileName) || !/^[A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+(; charset=utf-8)?$/.test(a.contentType)) {
    throw new PosError('VALIDATION', 'Nom ou type de la pièce jointe invalide : rien n’a été envoyé.');
  }
  const lines = (b: Buffer) => b.toString('base64').replace(/.{1,76}/g, (x) => `${x}\r\n`);
  const ascii = /^[\x20-\x7e]*$/.test(a.fileName);
  const disposition = ascii
    ? `Content-Disposition: attachment; filename="${a.fileName}"`
    : `Content-Disposition: attachment; filename="${a.fileName.replace(/[^\x20-\x7e]/g, '_')}";\r\n${encodedFileName(a.fileName)}`;
  return [
    `From: ${m.from}`,
    recipientsHeader(m.to),
    subjectHeader(m.subject),
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${m.messageId}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    'X-Mailer: Project OS',
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    `${lines(Buffer.from(m.body.replace(/\r?\n/g, '\r\n'), 'utf8'))}--${boundary}`,
    `Content-Type: ${a.contentType}`,
    disposition,
    'Content-Transfer-Encoding: base64',
    '',
    `${lines(Buffer.from(a.content))}--${boundary}--`,
    '',
  ].join('\r\n');
}

/**
 * Invitation (US-021, D-353 ; RFC 6047, iMIP) : `multipart/alternative` avec le texte, puis la même réunion en
 * `text/calendar; method=REQUEST` — la forme qu'Outlook, Thunderbird et Gmail montrent comme une invitation à accepter.
 * Mêmes règles que `buildMessageWithAttachment` : en-têtes encodés, parties en base64, lignes de 76 caractères,
 * frontière fournie par l'appelant (stable pour que l'aperçu et l'envoi donnent le même message).
 */
export function buildMessageWithCalendar(m: OutgoingMail, calendar: string, boundary: string): string {
  if (!/^[A-Za-z0-9_=.-]{8,70}$/.test(boundary)) throw new PosError('VALIDATION', 'Frontière du message invalide : rien n’a été envoyé.');
  // D-588 : `CANCEL`, annulation de l'invitation ; même méthode dans le texte iCalendar et dans l'en-tête de la partie.
  const method = /\r\nMETHOD:(REQUEST|CANCEL)\r\n/.exec(calendar)?.[1];
  if (!/^BEGIN:VCALENDAR\r\n/.test(calendar) || !method) throw new PosError('VALIDATION', 'Invitation invalide : rien n’a été envoyé.');
  const lines = (b: Buffer) => b.toString('base64').replace(/.{1,76}/g, (x) => `${x}\r\n`);
  return [
    `From: ${m.from}`,
    recipientsHeader(m.to),
    subjectHeader(m.subject),
    `Date: ${new Date(m.date).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${m.messageId}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    'X-Mailer: Project OS',
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    `${lines(Buffer.from(m.body.replace(/\r?\n/g, '\r\n'), 'utf8'))}--${boundary}`,
    `Content-Type: text/calendar; charset=utf-8; method=${method}`,
    'Content-Transfer-Encoding: base64',
    '',
    `${lines(Buffer.from(calendar, 'utf8'))}--${boundary}--`,
    '',
  ].join('\r\n');
}

/** Message remis pour un envoi : texte seul, texte et pièce jointe, ou texte et invitation (règle unique, aperçu et envoi). */
export function messageOf(m: OutgoingMail): string {
  if (m.calendar !== undefined && m.attachment) throw new PosError('VALIDATION', 'Une invitation ne porte pas de pièce jointe : rien n’a été envoyé.');
  if (m.calendar !== undefined) return buildMessageWithCalendar(m, m.calendar, m.boundary ?? '');
  return m.attachment ? buildMessageWithAttachment(m, m.attachment, m.boundary ?? '') : buildMessage(m);
}

/** Préfixe des échecs dont l'issue est inconnue : le texte est parti, la réponse finale manque ou n'est pas un refus 4yz/5yz (MC13-M-1, MC14-M-1). Seule copie dans le noyau (`send-choice.ts`). */
export { OUTCOME_UNKNOWN };

/**
 * Envoi d'un message ; rend la réponse finale du serveur (identifiant de file s'il en donne un). Un refus explicite du
 * serveur (4yz, 5yz) signifie que rien n'est remis ; une coupure, un délai ou une réponse autre (illisible, code 0…)
 * **après** la fin du texte laisse l'issue **inconnue** : le message a pu être remis (erreur commençant par `OUTCOME_UNKNOWN`).
 */
export async function smtpSend(s: MailServer, password: MailAuth | null, m: OutgoingMail): Promise<string> {
  for (const v of [m.from, m.subject, ...m.to]) if (/[\r\n]/.test(v)) throw new PosError('VALIDATION', 'Adresse ou objet invalide (retour à la ligne) : rien n’a été envoyé.');
  if (password !== null && /[\r\n]/.test(authText(password))) throw new PosError('VALIDATION', 'Mot de passe invalide : rien n’a été envoyé.');
  let dataSent = false;
  let refused = false;
  try {
    return await smtpSendSession(s, password, m, () => (dataSent = true), () => (refused = true));
  } catch (e) {
    if (!dataSent || refused) throw e;
    // Seule la fin propre au code est retirée, jamais une citation du serveur (MC16-M-2).
    const cause = (e instanceof Error ? e.message : String(e)).replace(/\s*Rien n’a été (modifié|envoyé)\.?\s*$/, '').replace(/\.\s*$/, '');
    throw new PosError('CONFLICT', `${OUTCOME_UNKNOWN} : le texte du message a été confié à la liaison vers le serveur SMTP « ${s.host} », mais sa réponse finale manque ou n’est pas un refus (${cause}). Le message a pu être remis : vérifiez auprès des destinataires avant tout nouvel envoi.`);
  }
}

function smtpSendSession(s: MailServer, password: MailAuth | null, m: OutgoingMail, onDataSent: () => void, onRefused: () => void): Promise<string> {
  return session(s, 'SMTP', async (w) => {
    guard(w, s, password);
    await smtpExpect(w, null, [220], 'Accueil du serveur');
    let ehlo = await smtpExpect(w, 'EHLO project-os.local', [250], 'Présentation (EHLO)');
    if (s.security === 'starttls') {
      if (!ehlo.some((l) => /^STARTTLS\b/i.test(l))) throw new PosError('CONFLICT', 'Le serveur SMTP ne propose pas STARTTLS : rien n’a été envoyé.');
      await smtpExpect(w, 'STARTTLS', [220], 'Passage en liaison chiffrée (STARTTLS)');
      await upgrade(w, s);
      ehlo = await smtpExpect(w, 'EHLO project-os.local', [250], 'Présentation (EHLO)');
    }
    if (s.username) {
      if (password === null) throw new PosError('VALIDATION', 'Aucun mot de passe enregistré dans le coffre du poste : rien n’a été envoyé.');
      await smtpAuth(w, s, password, ehlo);
    }
    await smtpExpect(w, `MAIL FROM:<${m.from}>`, [250], 'Expéditeur');
    for (const to of m.to) await smtpRecipient(w, to);
    await smtpExpect(w, 'DATA', [354], 'Début du message');
    // BAO-9, étape 2 : avec une pièce, le message remis est celui de l'aperçu (`multipart/mixed`), jamais le texte seul.
    // Pièce sans frontière : refus (« Frontière du message invalide »), avant que le texte ne parte.
    // US-021 (D-353) : avec une invitation, `multipart/alternative` (texte, puis `text/calendar`), comme à l'aperçu.
    const data = messageOf(m)
      .split('\r\n')
      .map((l) => (l.startsWith('.') ? `.${l}` : l))
      .join('\r\n');
    w.write(`${data}\r\n.\r\n`);
    onDataSent();
    // Seuls les codes 4yz et 5yz sont des refus (rien n'est remis, RFC 5321) ; toute autre réponse (illisible, code 0,
    // 2yz autre que 250…), comme une coupure ou un délai, laisse l'issue inconnue (MC14-M-1).
    const done = await smtpReply(w);
    const said = done.quote ? ` « ${cite(w, done.quote)} »` : '';
    if (done.code >= 400 && done.code < 600) {
      onRefused();
      throw new PosError('CONFLICT', `Fin du message : refusé par le serveur SMTP (${done.code}${said}). Rien n’a été envoyé.`);
    }
    if (done.code !== 250) throw new PosError('CONFLICT', `Fin du message : réponse inattendue du serveur SMTP (${done.code}${said})`);
    w.write('QUIT\r\n');
    return done.lines[0] ?? '';
  });
}

/** Test : liaison, présentation, identification ; aucun message envoyé. */
export async function smtpProbe(s: MailServer, password: MailAuth | null): Promise<void> {
  await session(s, 'SMTP', async (w) => {
    guard(w, s, password);
    await smtpExpect(w, null, [220], 'Accueil du serveur');
    let ehlo = await smtpExpect(w, 'EHLO project-os.local', [250], 'Présentation (EHLO)');
    if (s.security === 'starttls') {
      if (!ehlo.some((l) => /^STARTTLS\b/i.test(l))) throw new PosError('CONFLICT', 'Le serveur SMTP ne propose pas STARTTLS.');
      await smtpExpect(w, 'STARTTLS', [220], 'Passage en liaison chiffrée (STARTTLS)');
      await upgrade(w, s);
      ehlo = await smtpExpect(w, 'EHLO project-os.local', [250], 'Présentation (EHLO)');
    }
    if (s.username) {
      if (password === null) throw new PosError('VALIDATION', 'Aucun mot de passe enregistré dans le coffre du poste.');
      await smtpAuth(w, s, password, ehlo);
    }
    w.write('QUIT\r\n');
  });
}
