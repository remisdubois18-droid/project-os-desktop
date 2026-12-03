/**
 * Service du module « sync » (chantier K, mission 2, UC-42) : adresse et profil du point de synchronisation de
 * l'équipe (tables du module dans l'espace), jeton du poste (coffre du poste, lié à l'adresse), essai de connexion.
 * Rien n'est activé pour un espace individuel. Aucune donnée métier n'est envoyée ; le jeton n'est jamais écrit dans
 * l'espace, l'historique, la sauvegarde ou l'export.
 */
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, utimesSync, writeSync } from 'node:fs';
import { request as httpRequest, type ClientRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { dirname, join } from 'node:path';
import { connect as tlsConnect } from 'node:tls';
import { Readable } from 'node:stream';
import type { RemoteHistoryResult, SyncConflict, SyncConflictKind, SyncHostingProfile, SyncHostingProfileFacts, SyncJournal, SyncJournalEntry, SyncNode, SyncOperationState, SyncOperationStates, SyncFilesSummary, SyncRunResult, SyncStatus, SyncTestResult } from '../../../core/contracts/api/sync';
import type { ApiResponse } from '../../../core/contracts/api';
import { fileRefSchema, fileRefsOf, matchesMethodPattern, STATION_METHOD_PATTERNS } from '../../../core/contracts/capture';
import { PosError } from '../../../core/contracts/errors';
import { API_MODULE_PARAMS } from '../../../core/contracts/api';
import { isModeChangeOperation } from '../../../core/domain/automation-repeat';
import { newId } from '../../../core/domain/ids';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { checkTransition } from '../../../core/domain/workflow';
import { itemLinkedResolver } from '../core/items';
import { evaluateRules } from '../../../core/domain/rules';
import type { FieldValues, HistoryEvent } from '../../../core/contracts/entities';
import { guestMeetingDocumentSchema, type GuestMeetingDocument } from '../../../core/contracts/api/meetings';
import type { WorkflowDef } from '../../../core/contracts/method';
import { checkEndpoint, destinationLabel, isLoopbackHost, originOf } from '../../../core/providers/endpoint';
import { bindSecret, readBoundSecret, SECRET_OTHER_ADDRESS } from '../../../core/providers/secret-binding';
import { PROVIDER_STATUS_LABELS } from '../../../core/providers/status';
import { boundedFetch, scrubSecrets, TransportError } from '../../../core/providers/transport';
import {
  baseRevsOf,
  finalState,
  formatHlc,
  initialHlc,
  JOURNAL_REASON_LABELS,
  JOURNAL_STATE_LABELS,
  parseHlc,
  CONTENT_ROUTE_PREFIX,
  CONTENT_GONE_STATUS,
  CONTENT_MAX_BYTES,
  CERTIFICATE_SHA256_INVALID_MESSAGE,
  normalizeCertificateSha256,
  POS_ACCOUNT_HEADER,
  POS_DELIVERIES_HEADER,
  POS_REASON_HEADER,
  POS_TOKEN_EXPIRES_HEADER,
  POS_TOKEN_ISSUED_HEADER,
  TOKEN_CLOCK_TOLERANCE_MS,
  MAX_PUSH_OPS,
  pullResponseV2Schema,
  pushResponseSchema,
  identityResponseSchema,
  receive,
  registerResponseSchema,
  remoteHistoryResponseSchema,
  rotateTokenResponseSchema,
  SYNC_PROTOCOL_V2,
  POS_CAPS_HEADER,
  POS_NODE_HEADER,
  POS_PROTOCOL_HEADER,
  POS_REDUCED_HEADER,
  SYNC_CAP_LINK_END,
  SYNC_CAP_PARTIAL_V2,
  SYNC_CAP_COPIES_ACK,
  SYNC_CAP_REALIGN_SIGNAL,
  POS_COPIES_ACK_HEADER,
  tick,
  tokenResponseSchema,
  boundedEntityId,
  isContextKey,
  unrecordedWritesOf,
  CONFLICT_KIND_LABELS,
  type ConflictDetail,
  type CopyDocument,
  type FieldChange,
  type JournalReason,
  type JournalState,
  type PulledOpV2,
  type ScopeChanged,
  type ServedScope,
  type SyncOperation,
  sameValue,
} from '../../../core/sync';
import { plural } from '../../../core/domain/text';
import { summarizeFiles } from '../../../core/sync/files-summary';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, FilesPort, ReplayRequest } from '../types';
import { quoteIdent } from '../../db/sqlite';
import { sha256File } from '../../util/hash';
import { differingTables, replicatedFingerprints } from './concordance';
import { CONTENT_RECEPTION_IN_CYCLE, ContentFlows, contentPath, ManagedFiles, SPACE_SCOPE, type ContentCycle } from './contents';
import { contentReadableByDesignation } from './content-reading';
import { rowScopesOf, scopedLookup } from './scopes';
import type { SecretStore } from '../../app/secrets';
import { isStationHistory, stationDataOf } from './station';
import type { RealignOutcome } from './realign';
import { annotateRecoveryOutcome } from './recovery';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';


/** Profils décrits par leurs faits (R-22 ; `COLLABORATION.md` §3.1) ; tous « conçus » dans cette version. */
export const HOSTING_PROFILES: SyncHostingProfileFacts[] = [
  {
    key: 'poste',
    label: 'Sur un poste de l’équipe',
    location: 'Les données restent sur ce poste et sur celui qui héberge le point.',
    operator: 'L’équipe (la personne qui héberge le point).',
    security: 'Le poste hôte doit rester allumé et protégé ; hors de ce poste, liaison HTTPS exigée.',
    retention: 'Selon les sauvegardes du poste hôte.',
    status: 'designed',
  },
  {
    key: 'serveur-local',
    label: 'Serveur du réseau local de l’équipe',
    location: 'Les données restent dans les locaux de l’équipe.',
    operator: 'L’équipe ou son service informatique.',
    security: 'Liaison HTTPS exigée ; accès limité au réseau de l’équipe selon sa configuration.',
    retention: 'Selon les sauvegardes du serveur.',
    status: 'designed',
  },
  {
    key: 'cloud',
    label: 'Hébergement en ligne choisi par l’équipe',
    location: 'Les données sont chez l’hébergeur choisi, dans le pays qu’il indique.',
    operator: 'L’hébergeur et l’exploitant choisis par l’équipe (aucun n’est imposé ni fourni par l’éditeur).',
    security: 'Liaison HTTPS exigée ; sécurité et accès selon l’hébergeur et l’exploitant.',
    retention: 'Selon le contrat et les sauvegardes de l’hébergeur.',
    status: 'designed',
  },
];

interface PointRow {
  url: string;
  profile: SyncHostingProfile;
  updated_at: string;
  updated_by: string;
  /** Empreinte SHA-256 épinglée du certificat du point (UC42.epinglage-point, O-3) ; `null` : validation habituelle. */
  certificate_sha256: string | null;
}

type FetchFn = Parameters<typeof boundedFetch>[0];

export const POINT_HTTPS_REQUIRED = 'HTTPS exigé hors de ce poste : le jeton ne part jamais en clair (http seulement vers localhost, 127.x.x.x ou [::1]).';

/**
 * Contrôle de l'adresse du point (M2-K-2, M2R1-K-2, M2R1-K-3) : règles communes de `checkEndpoint` (M, lecture seule),
 * puis http seulement vers « ce poste », avec un message propre au point. « Ce poste » = règle unique `isLoopbackHost`
 * de M (décision M2R2-K-5, registre) : `localhost`, `127.x.x.x`, `[::1]` ; jamais un nom `*.localhost`.
 */
export function checkPointEndpoint(url: string): ReturnType<typeof checkEndpoint> {
  const c = checkEndpoint(url, true);
  const problems = [...c.problems];
  if (c.url && c.insecure && !c.loopback) problems.push(POINT_HTTPS_REQUIRED);
  return { ...c, ok: problems.length === 0, problems };
}

/**
 * Liaison en clair vers la boucle locale (décision M2R2-K-2, règle `isLoopbackHost` de M) : aucune résolution de
 * nom — `localhost` connecte à `127.0.0.1`, un littéral (`127.x.x.x`, `[::1]`) à l'adresse écrite ; l'en-tête
 * `Host` reste celui de l'adresse saisie. `null` si l'adresse n'est pas dans ce cas.
 */
export function plainLocalhostTarget(url: string): { host: string; port: number; path: string; hostHeader: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:') return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost') return { host: '127.0.0.1', port: u.port ? Number(u.port) : 80, path: `${u.pathname}${u.search}`, hostHeader: u.host };
  if (!isLoopbackHost(h)) return null;
  // Littéral de boucle (crochets retirés pour la connexion ; `Host` garde la forme saisie).
  return { host: h.replace(/^\[|\]$/g, ''), port: u.port ? Number(u.port) : 80, path: `${u.pathname}${u.search}`, hostHeader: u.host };
}

/** Corps en flux d'un fichier géré (lot transport-flux) : `{ stream, size }`, reconnu structurellement. */
function isStreamBody(body: unknown): body is { stream: ReadableStream<Uint8Array>; size: number } {
  return typeof body === 'object' && body !== null && (body as { stream?: unknown }).stream instanceof ReadableStream;
}

/**
 * Corps d'une requête HTTP écrit au socket : octets d'un coup, ou **flux** (`ReadableStream` posée par
 * `boundedFetch`, lot transport-flux REP-20261009-2100) lu morceau par morceau avec contre-pression (`drain`) ;
 * une erreur de lecture détruit la requête (le serveur retire son fichier temporaire, rien n'est rangé).
 */
function writeRequestBody(req: ClientRequest, body: string | Uint8Array | ReadableStream<Uint8Array> | undefined): void {
  if (body === undefined || body === null) {
    req.end();
    return;
  }
  if (body instanceof ReadableStream) {
    const source = Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]);
    void (async () => {
      try {
        for await (const chunk of source) {
          if (!req.write(chunk)) await once(req, 'drain');
        }
        req.end();
      } catch (e) {
        req.destroy(e instanceof Error ? e : new Error(String(e)));
      }
    })();
    return;
  }
  req.write(body);
  req.end();
}

/**
 * Requête en clair vers la boucle locale (`plainLocalhostTarget` : `localhost` par `127.0.0.1`, littéraux tels
 * quels — le `fetch` du poste ne permet pas de garder l'en-tête `Host` et accumule un corps en flux entier) ;
 * même forme que `fetch` pour que `boundedFetch` (M) borne l'échange (délai, taille, aucune redirection suivie).
 * Corps en flux écrit morceau par morceau avec contre-pression (`writeRequestBody`) — jamais accumulé.
 */
export const plainLocalhostFetch: FetchFn = (url, init) =>
  new Promise((resolve, reject) => {
    const t = plainLocalhostTarget(url);
    if (!t) {
      reject(new TypeError('Adresse hors du cas « localhost en clair ».'));
      return;
    }
    const req = httpRequest({ host: t.host, port: t.port, path: t.path, method: init.method, headers: { ...init.headers, host: t.hostHeader }, signal: init.signal }, (res) => {
      resolve({
        status: res.statusCode ?? 0,
        headers: {
          get: (name: string) => {
            const v = res.headers[name.toLowerCase()];
            return v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v);
          },
        },
        body: Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>,
      });
    });
    req.on('error', (e) => reject(Object.assign(new TypeError('fetch failed'), { cause: e })));
    writeRequestBody(req, init.body);
  });

/**
 * Requête https sans épinglage (lot transport-flux, REP-20261009-2100) : même forme que `fetch` pour
 * `boundedFetch`, par `https.request` — le `fetch` du poste accumule un corps en flux **entier** avant l'envoi
 * (mesuré : le fichier complet en mémoire), ce transport l'écrit morceau par morceau avec contre-pression et la
 * réponse est lue en flux. Validation TLS habituelle (chaîne et nom d'hôte), aucune redirection suivie.
 */
export const httpsFetch: FetchFn = (url, init) =>
  new Promise((resolve, reject) => {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      reject(new TypeError('Adresse illisible.'));
      return;
    }
    if (u.protocol !== 'https:') {
      reject(new TypeError('Adresse https attendue.'));
      return;
    }
    const req = httpsRequest({ hostname: u.hostname, port: u.port ? Number(u.port) : 443, path: `${u.pathname}${u.search}`, method: init.method, headers: init.headers, signal: init.signal }, (res) => {
      resolve({
        status: res.statusCode ?? 0,
        headers: {
          get: (name: string) => {
            const v = res.headers[name.toLowerCase()];
            return v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v);
          },
        },
        body: Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>,
      });
    });
    req.on('error', (e) => reject(Object.assign(new TypeError('fetch failed'), { cause: e })));
    writeRequestBody(req, init.body);
  });


/** Cause d'un refus de l'épinglage (empreinte du certificat présenté différente de l'empreinte épinglée). */
export const PIN_MISMATCH_CODE = 'POS_CERT_PIN_MISMATCH';
export const PIN_MISMATCH_MESSAGE =
  'Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce poste : certificat du point changé, ou point usurpé. Rien n’a été envoyé (ni jeton ni donnée). Vérifiez l’empreinte auprès de la personne qui administre le point, puis configurez de nouveau l’adresse avec la nouvelle empreinte.';

/**
 * Même refus à la jonction (« Rejoindre une équipe », revue MC40-K-7) : rien n'est encore configuré sur ce poste, la
 * fin dit de saisir l'empreinte vérifiée dans le formulaire. Extraits communs gardés à l'identique (attendus par
 * `team-setup.spec.ts` et cités par le guide).
 */
export const PIN_MISMATCH_JOIN_MESSAGE =
  'Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce poste : certificat du point changé, ou point usurpé. Rien n’a été envoyé (ni jeton ni donnée). Vérifiez l’empreinte auprès de la personne qui administre le point, puis saisissez-la dans « Empreinte du certificat du point » du formulaire « Rejoindre une équipe ».';

/**
 * Empreinte saisie normalisée (revue MC35-K-E5, `normalizeCertificateSha256`, fonction partagée avec les écrans) ;
 * illisible : refus `VALIDATION` au message exact, jamais « Paramètres invalides ».
 */
export function pinOf(input: string): string {
  const pin = normalizeCertificateSha256(input);
  if (!pin) throw new PosError('VALIDATION', CERTIFICATE_SHA256_INVALID_MESSAGE, [{ path: 'certificateSha256', message: CERTIFICATE_SHA256_INVALID_MESSAGE }]);
  return pin;
}

/** Vrai si l'erreur de transport vient d'un refus de l'épinglage. */
export function isPinMismatch(e: unknown): boolean {
  return e instanceof TransportError && e.code === PIN_MISMATCH_CODE;
}

/**
 * Transport épinglé (O-3, UC42.epinglage-point, choix de la coordination R-42) : la connexion TLS est ouverte **avant**
 * toute requête ; le certificat feuille présenté est accepté **si et seulement si** son empreinte SHA-256 égale
 * l'empreinte épinglée (comparaison à temps constant) ; la requête HTTP (en-têtes, jeton, corps) n'est écrite qu'après.
 * Avec une empreinte, ni l'autorité, ni le nom d'hôte, ni les dates de validité ne sont exigés (certificat autosigné, adresse IP) : l'empreinte
 * seule fait foi. Même forme que `fetch`, pour `boundedFetch` (délai, taille, aucune redirection suivie).
 */
export function pinnedFetch(fingerprint: string): FetchFn {
  const want = Buffer.from(fingerprint.toLowerCase(), 'hex');
  return (url, init) =>
    new Promise((resolve, reject) => {
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        reject(new TypeError('Adresse illisible.'));
        return;
      }
      if (u.protocol !== 'https:') {
        reject(new TypeError('Épinglage : adresse https attendue.'));
        return;
      }
      const host = u.hostname.replace(/^\[|\]$/g, '');
      const port = u.port ? Number(u.port) : 443;
      const socket = tlsConnect({ host, port, ...(isIP(host) ? {} : { servername: host }), rejectUnauthorized: false, ALPNProtocols: ['http/1.1'] });
      const fail = (cause: unknown) => {
        socket.destroy();
        reject(Object.assign(new TypeError('fetch failed'), { cause }));
      };
      const onAbort = () => fail({ code: 'ABORT_ERR' });
      init.signal?.addEventListener('abort', onAbort, { once: true });
      socket.once('error', (e) => fail(e));
      socket.once('secureConnect', () => {
        const raw = socket.getPeerCertificate(false)?.raw;
        const got = raw ? createHash('sha256').update(raw).digest() : Buffer.alloc(0);
        if (got.length !== want.length || !timingSafeEqual(got, want)) {
          fail({ code: PIN_MISMATCH_CODE });
          return;
        }
        // Requête HTTP écrite sur **cette** connexion TLS déjà vérifiée : sans `agent` (un agent ignorerait
        // `createConnection` et ouvrirait une seconde connexion, non vérifiée) ; aucune seconde validation.
        const req = httpRequest(
          { host, port, path: `${u.pathname}${u.search}`, method: init.method, headers: { ...init.headers, host: u.host }, createConnection: () => socket },
          (res) => {
            resolve({
              status: res.statusCode ?? 0,
              headers: {
                get: (name: string) => {
                  const v = res.headers[name.toLowerCase()];
                  return v === undefined ? null : Array.isArray(v) ? v.join(', ') : String(v);
                },
              },
              body: Readable.toWeb(res) as unknown as ReadableStream<Uint8Array>,
            });
          },
        );
        req.on('error', (e) => fail(e));
        writeRequestBody(req, init.body);
      });
    });
}

/** Empreinte d'un jeton, gardée **dans le coffre du poste** avec le nœud (revue MC32-K-1) ; jamais ailleurs. */
function tokenDigest(token: string): string {
  return createHash('sha256').update(`project-os-sync/jeton\u0000${token}`).digest('hex');
}

/**
 * Refus propre d'un cycle demandé pendant qu'un autre tourne (R-48, lot L2-g, arbitrage 1) — le même résultat est
 * rendu par la garde du service et par le gestionnaire quand la session est momentanément absente (échange de
 * réalignement) : un second cycle n'est jamais lancé.
 */
export function syncBusyResult(lastSeq: number | null = null): SyncRunResult {
  return {
    ok: false,
    message: 'Synchronisation déjà en cours pour cet espace : un seul cycle à la fois (réessayez dans un instant).',
    sent: 0,
    refused: 0,
    received: 0,
    receivedFailed: 0,
    waiting: 0,
    lastSeq,
  };
}

/**
 * Lien de ce poste au point (relecture croisée du 2026-10-16, constat majeur de la synchronisation) : inscription,
 * déménagement et sortie de l'équipe changent le nœud ou l'adresse que le cycle emploie. Pendant un cycle, une sortie
 * faisait détacher le nœud au point entre une requête d'envoi abandonnée (délai dépassé) et son renvoi : le renvoi était
 * refusé pour toujours (« Nœud non attribué », mémorisé au journal du point) et sa réponse écrasait l'état « gardée
 * ici » posé par la sortie. Règle : jamais de changement du lien pendant un cycle, jamais de cycle pendant un changement
 * du lien, jamais deux changements ensemble — refus dits, rien n'est changé.
 */
export const LINK_CHANGES = {
  register: 'd’inscrire ce poste',
  movePoint: 'de suivre le point à une nouvelle adresse',
  leave: 'de faire quitter l’équipe à ce poste',
} as const;

/** Refus d'un changement du lien demandé pendant un cycle (service, et gestionnaire pendant l'échange du réalignement). */
export function syncRunningRefusal(change: (typeof LINK_CHANGES)[keyof typeof LINK_CHANGES]): PosError {
  return new PosError('CONFLICT', `Synchronisation en cours pour cet espace : attendez la fin du cycle avant ${change} (rien n’est changé).`);
}

/** Refus d'inscription auprès d'un autre point (AUD-7.11, V2-7) : chemin existant à l'écran, saisies situées. */
/** D-B d'AUD-7 (g46) : poste qui a quitté un point puis vise un autre point : le curseur de réception de l'ancien ne vaut pas pour lui. */
const LEFT_POINT_MESSAGE =
  'Ce poste a quitté un autre point que celui de cette adresse : son curseur de réception ne vaut pas pour ce point, l’inscrire ferait manquer des opérations. Vos saisies non envoyées restent dans cet espace, intact sur ce poste. Pour travailler sur le point de cette adresse : assistant « Rejoindre une équipe » (section « Mise en place de l’équipe », ou accueil sans espace ouvert), dans un dossier nouveau ; ou revenez à l’adresse du point quitté.';
const OTHER_POINT_MESSAGE =
  'Cette adresse est celle d’un autre point que celui auquel ce poste est synchronisé (point réinstallé ou autre point) : l’inscrire ferait manquer des opérations. Vos saisies non envoyées restent dans cet espace, intact sur ce poste. Pour travailler sur le point de cette adresse : assistant « Rejoindre une équipe » (section « Mise en place de l’équipe », ou accueil sans espace ouvert), dans un dossier nouveau ; ou remettez l’adresse du point d’origine.';

const LINK_CHANGE_RUNNING = 'Changement du lien de ce poste au point en cours (inscription, déménagement ou sortie de l’équipe)';

const LINK_CHANGE_SUFFIX = '\u0000lien-du-poste';

/**
 * Clé d'un changement du lien en cours dans la garde partagée `syncCycles` : distincte de celle d'un cycle (le dossier
 * de l'espace lui-même), même ensemble — le gestionnaire voit l'une et l'autre quand la session est remplacée.
 */
function linkChangeKey(directory: string): string {
  return `${directory}${LINK_CHANGE_SUFFIX}`;
}

/**
 * Un cycle `syncNow` tourne-t-il dans cette application ? Clés de `syncCycles` hors changements du lien
 * (`linkChangeKey`) : un changement du lien seul n'est jamais annoncé comme « synchronisation en cours ».
 */
export function syncCycleRunning(cycles: ReadonlySet<string>): boolean {
  for (const key of cycles) if (!key.endsWith(LINK_CHANGE_SUFFIX)) return true;
  return false;
}

/** Bilan vierge d'un cycle de contenus (partagés et fichiers gérés). */
function newContentCycle(): ContentCycle {
  return { notDeposited: new Set(), retryAfterPush: false, deposited: 0, depositRefused: new Set(), received: 0, removed: 0, tokenRefused: false, filesDeposited: 0, filesReceived: 0, filesMaterialized: 0, filesPending: new Set(), filesMissing: new Set(), filesDenied: new Set() };
}

/**
 * Segment de nom sûr pour le cache `files/.copies` (REP-20261009-2230 §4) : la valeur vient d'un document de
 * copie servi par le point ou de l'appelant — jamais de confiance. Tout caractère hors `[A-Za-z0-9_-]` (dont
 * `.`, `/`, `\`, `:`) est remplacé par `_` : le segment ne peut jamais être `.`, `..`, ni traverser un dossier.
 * Un identifiant hostile devient un nom inerte et distinct, borné à 80 caractères.
 */
function safeCacheSegment(value: string): string {
  const s = value.normalize('NFKC').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  return s || '_';
}

/**
 * Borne du cache `files/.copies` (CH-56, choix réversible) : 512 Mio par défaut — plusieurs pièces de taille
 * maximale (`CONTENT_MAX_BYTES` = 128 Mio) y tiennent sans croissance non bornée. Réglable par
 * `POS_COPIES_CACHE_MAX_MIB` (mébioctets entiers, 16 à 8192) — même convention que `POS_SYNC_SWEEP_GRACE_HOURS`.
 */
export const COPIES_CACHE_DEFAULT_MAX_BYTES = 512 * 1024 * 1024;

/**
 * Borne du cache des pièces de copie lue dans l'environnement du poste : `POS_COPIES_CACHE_MAX_MIB`, entier de
 * 16 à 8192 Mio ; absent ou invalide : 512 Mio — une valeur invalide est signalée, jamais fatale.
 */
export function readCopiesCacheMaxBytes(env: NodeJS.ProcessEnv = process.env, warn: (message: string) => void = (m) => process.stderr.write(`${m}\n`)): number {
  const raw = env.POS_COPIES_CACHE_MAX_MIB;
  if (raw === undefined || raw.trim() === '') return COPIES_CACHE_DEFAULT_MAX_BYTES;
  const mib = Number(raw);
  if (!Number.isInteger(mib) || mib < 16 || mib > 8192) {
    warn(`Réglage POS_COPIES_CACHE_MAX_MIB invalide (« ${raw} » : entier entre 16 et 8192 attendu) — borne du cache des copies fixée à 512 Mio.`);
    return COPIES_CACHE_DEFAULT_MAX_BYTES;
  }
  return mib * 1024 * 1024;
}

export class SyncService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly fetchFn: FetchFn = fetch as unknown as FetchFn,
    private readonly localhostFetch: FetchFn = plainLocalhostFetch,
    /** Rejeu d'une opération reçue (port `ctx.capture.replay`, réservé au module `sync`). */
    private readonly replay: ((op: ReplayRequest) => Promise<ApiResponse>) | null = null,
    /** Modules de l'application : déclarations de réplication (concordance fondée sur les tables répliquées, LK3-3). */
    private readonly modules: readonly BackendModule[] = [],
    /**
     * Appel **de premier niveau** par le dispatcher, hors de toute opération en cours (`session.outsideOperation`) :
     * exécuteur de la file des modules (K14-8, §9.1 point 5).
     */
    private readonly topCall: ((method: string, params: unknown) => Promise<unknown>) | null = null,
    /**
     * Réalignement complet de la copie sur la portée du compte (R-48, lot L2-c ; `realignWorkspace`) : branché par
     * le module à la construction ; `null` : `syncNow` constate la dérive de portée sans réaligner (L2-b).
     */
    private readonly realigner: (() => Promise<RealignOutcome>) | null = null,
    /**
     * Cycles `syncNow` en cours par dossier d'espace, partagé entre les instances de l'application (L2-g,
     * arbitrage 1 — revue CTRL nº7 D1) : la session est remplacée pendant le réalignement, un second appel pendant
     * l'échange tombe sur la même garde. Garde en mémoire seulement — jamais un verrou fichier : elle ne survit pas
     * au processus et n'a pas à le faire (la reprise des reliquats couvre l'arrêt en cours d'échange). Porte aussi le
     * changement du lien du poste au point en cours (`linkChangeKey`, `LINK_CHANGES`).
     */
    private readonly syncCycles: Set<string> = new Set(),
    /**
     * Magasin des contenus de l'espace (`ctx.files`, C5, L4.7) : canal des fichiers gérés — dépôt, réception,
     * matérialisation et garantie du contenu avant le rejeu d'une opération qui porte une référence. `null` sans
     * magasin branché : les lignes gérées attendent (jamais un envoi sans son contenu).
     */
    private readonly files: FilesPort | null = null,
  ) {}

  /** Lecture d'un secret du coffre de ce poste ; `UNREADABLE` si le coffre ne sait plus le déchiffrer. */
  private readSecret(key: string): string | null | typeof UNREADABLE {
    try {
      return this.secrets.get(key);
    } catch {
      return UNREADABLE;
    }
  }

  /**
   * Titulaire du jeton de ce poste (lot K-14, K14V-2 ; revues MC31-K14C-1, MC32-K-1) : compte confirmé par le point à
   * l'inscription, gardé **avec le nœud dans le coffre**, valable seulement si le jeton actuel du coffre est celui de
   * cette inscription et si aucune suspension n'est posée ; sinon `null` (nouveau jeton, jeton effacé, ancien secret de
   * nœud sans titulaire). `nodeSecret` : secret du nœud déjà lu.
   */
  private holderOf(nodeSecret: { accountId?: unknown; tokenSha?: unknown }): string | null {
    try {
      if (this.stateGet('token_holder_unconfirmed') !== null) return null;
      if (typeof nodeSecret.accountId !== 'string' || typeof nodeSecret.tokenSha !== 'string') return null;
      const p = this.point();
      const stored = this.readSecret(this.secretKey);
      if (!p || stored === UNREADABLE) return null;
      const bound = readBoundSecret(stored, originOf(p.url));
      return bound.state === 'ok' && tokenDigest(bound.secret) === nodeSecret.tokenSha ? nodeSecret.accountId : null;
    } catch {
      return null;
    }
  }

  /** Nœud de ce poste lu dans le coffre (cache par session, invalidé à chaque changement). */
  private nodeCache: SyncNode | null = null;
  private nodeCacheKey = '';
  /** Sondage d'un nœud ancien sans `token_account` déjà fait depuis l'ouverture (revue MC38-K37-6). */
  private legacyProbed = false;

  private get nodeKey(): string {
    return `sync/node-${this.s.info.id}-${this.copyId()}`;
  }

  /**
   * Clé du jeton de ce poste pour cette **copie** de l'espace (coffre du poste, vue `sync/…`). Revue LK6-1 : deux copies
   * du même espace sur un poste (`sync.join` répété, restauration, dossier copié) ont chacune leur jeton et leur nœud ;
   * `sync.forget` dans l'une ne touche pas l'autre.
   */
  private get secretKey(): string {
    return `sync/point-${this.s.info.id}-${this.copyId()}`;
  }

  /**
   * Identifiant de cette copie de l'espace sur ce poste (`sync_state`, table propre au poste), lié à son dossier : une
   * copie dans un autre dossier (copie de fichiers, restauration, `sync.join`) reçoit un nouvel identifiant, donc un
   * jeton et un nœud à saisir de nouveau. Fixé à l'ouverture de l'espace (`ensureCopy`), hors de tout appel.
   */
  private copyId(): string {
    return this.stateGet('copy_id') ?? 'sans-copie';
  }

  /** À l'ouverture de l'espace : identifiant de copie créé ou renouvelé si le dossier a changé (LK6-1). */
  ensureCopy(): void {
    try {
      const dir = this.s.info.directory;
      if (this.stateGet('copy_id') && this.stateGet('copy_dir') === dir) return;
      const previous = this.stateGet('copy_id');
      this.s.tx(() => {
        this.stateSet('copy_id', randomUUID());
        this.stateSet('copy_dir', dir);
        // Copie d'un espace inscrit ailleurs (autre dossier) : jamais son nœud ni son jeton ; ses opérations en attente
        // passent « ancien nœud » (renvoyables après inscription de cette copie).
        if (previous) {
          this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'old-node', updated_at = ? WHERE state = 'pending'`, new Date().toISOString());
          this.s.db.run(`DELETE FROM sync_state WHERE key IN ('token_account', 'served_scope', 'scope_changed', 'needs_realign', 'realign_requested', 'token_issued_at', 'token_expires_at', 'token_rotate_unsupported', 'last_files')`);
        }
      });
    } catch {
      /* espace en lecture seule ou module non migré : clés par défaut */
    }
  }

  /** Espace d'équipe : lu dans les réglages du module `access` (même responsable) ; sinon rien n'est activé. */
  private isTeam(): boolean {
    try {
      return this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
    } catch {
      return false;
    }
  }

  /**
   * Transport vers une adresse du point : `localhost` en clair par `127.0.0.1` ; adresse https avec une empreinte épinglée
   * (celle de l'adresse configurée, ou `pin` pour une adresse nouvelle) : transport épinglé ; sinon validation habituelle.
   */
  private viaFor(url: string, pin: string | null = this.point()?.certificate_sha256 ?? null): FetchFn {
    if (plainLocalhostTarget(url)) return this.localhostFetch;
    // https : épinglé ou transport en flux — jamais `fetch` (corps en flux accumulé entier, lot transport-flux).
    if (url.startsWith('https:')) return pin ? pinnedFetch(pin) : httpsFetch;
    return this.fetchFn;
  }

  private point(): PointRow | null {
    return this.s.db.get<PointRow>(`SELECT url, profile, updated_at, updated_by, certificate_sha256 FROM sync_point WHERE id = 'point'`) ?? null;
  }

  private requireTeam(): void {
    if (!this.isTeam()) {
      throw new PosError('VALIDATION', 'Le point de synchronisation de l’équipe ne concerne qu’un espace d’équipe : rien n’est activé pour un espace individuel.');
    }
  }

  /** Identité du point gardée sur ce poste (inscription, jonction, déménagement ; lot K-14 §9.3, C7 (d)). */
  private pointIdKnown(): boolean {
    try {
      return this.stateGet('point_id') !== null;
    } catch {
      return false;
    }
  }

  /** Décalage de l'horloge du poste sur celle du point, mesuré au dernier envoi (revue LK3-2). */
  private clockOffset(): number | null {
    try {
      const v = this.stateGet('clock_offset_ms');
      return v === null ? null : Number(v);
    } catch {
      return null;
    }
  }

  status(): SyncStatus {
    const team = this.isTeam();
    const p = this.point();
    let token: SyncStatus['token'] = 'absent';
    if (!this.secrets.available()) token = 'unavailable';
    else if (p) {
      // Coffre illisible (trousseau changé) : état dit, jamais un rejet de l'écran (revue M3-K-5).
      const stored = this.readSecret(this.secretKey);
      token = stored === UNREADABLE ? 'unreadable' : readBoundSecret(stored, originOf(p.url)).state;
    }
    return {
      available: team,
      reason: team ? null : 'Espace individuel : rien n’est activé (aucun point de synchronisation ; passage en équipe dans « Membres et rôles »).',
      point: p
        ? {
            url: p.url,
            profile: p.profile,
            destination: destinationLabel(checkPointEndpoint(p.url)),
            updatedAt: p.updated_at,
            updatedBy: p.updated_by,
            certificateSha256: p.certificate_sha256,
          }
        : null,
      token,
      tokenExpiresAt: (() => {
        // Échéance annoncée par le point (CH-97) : ISO UTC ; `'never'` est portée par `tokenNeverExpires`, `null`
        // sinon (échéance inconnue — point ancien, ou tirage pas encore fait). Jamais lue hors de `sync_state`.
        const exp = this.stateGet('token_expires_at');
        return exp !== null && exp !== 'never' ? exp : null;
      })(),
      tokenNeverExpires: this.stateGet('token_expires_at') === 'never',
      node: this.node(),
      clockOffsetMs: this.clockOffset(),
      pointIdKnown: this.pointIdKnown(),
      status: 'simulated',
      statusLabel: `${PROVIDER_STATUS_LABELS.simulated} : projets, réunions, droits de l’équipe, conflits et pièces jointes ; l’audio et la transcription d’un enregistrement restent sur le poste tant qu’ils ne sont pas partagés`,
      needsRealign: this.stateGet('needs_realign') === '1' || this.stateGet('realign_requested') === '1',
      files: (() => {
        const raw = this.stateGet('last_files');
        if (raw === null) return null;
        try {
          return JSON.parse(raw) as SyncFilesSummary;
        } catch {
          return null;
        }
      })(),
    };
  }

  /**
   * Adresse du point. `certificateSha256` (O-3, UC42.epinglage-point) : empreinte du certificat à épingler (adresse https
   * seulement) ; `null` : aucune ; absente : celle déjà gardée pour la même origine est conservée (un nouvel
   * enregistrement de la même adresse ne retire jamais l'épinglage en silence), aucune pour une autre origine. Un
   * changement d'empreinte exige donc une nouvelle configuration explicite avec la nouvelle empreinte.
   */
  configure(url: string, profile: SyncHostingProfile, certificateSha256?: string | null): SyncStatus {
    this.requireTeam();
    // HTTPS toujours exigé hors de la boucle locale (M2-K-2, M2R1-K-2) : aucun accord « liaison non chiffrée ».
    const check = checkPointEndpoint(url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems[0] ?? 'Adresse invalide.', check.problems.map((message) => ({ path: 'url', message })));
    const before = this.point();
    const pin =
      certificateSha256 === undefined
        ? before && originOf(before.url) === originOf(check.url)
          ? before.certificate_sha256
          : null
        : certificateSha256 === null
          ? null
          : pinOf(certificateSha256);
    if (pin && !check.url.startsWith('https:')) {
      throw new PosError('VALIDATION', 'Empreinte de certificat donnée pour une adresse sans HTTPS : l’épinglage ne vaut que pour une adresse https.', [{ path: 'certificateSha256', message: 'adresse https attendue' }]);
    }
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO sync_point (id, url, profile, updated_at, updated_by, certificate_sha256) VALUES ('point', ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET url = excluded.url, profile = excluded.profile, updated_at = excluded.updated_at, updated_by = excluded.updated_by, certificate_sha256 = excluded.certificate_sha256`,
        check.url,
        profile,
        this.s.now(),
        this.s.actor.name,
        pin,
      );
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.point_configured',
        changes: [
          { field: 'url', before: before?.url ?? null, after: check.url },
          { field: 'profile', before: before?.profile ?? null, after: profile },
          // Empreinte publique du certificat (aucun secret) : son changement est tracé.
          ...((before?.certificate_sha256 ?? null) !== pin ? [{ field: 'certificateSha256', before: before?.certificate_sha256 ?? null, after: pin }] : []),
        ],
        data: { summary: `Point de synchronisation de l’équipe : ${destinationLabel(check)} (profil « ${HOSTING_PROFILES.find((x) => x.key === profile)!.label} »)` },
      });
      // Adresse (ré)enregistrée : échéance apprise pour l'ancien point oubliée — elle sera relue aux échanges ;
      // « rotation non proposée » est aussi retentée une fois (un point réinstallé à jour la porterait) — CH-97.
      this.s.db.run(`DELETE FROM sync_state WHERE key IN ('token_issued_at', 'token_expires_at', 'token_rotate_unsupported')`);
    });
    this.nodeCache = null;
    return this.status();
  }

  forget(): SyncStatus {
    const before = this.point();
    if (before) {
      this.s.tx(() => {
        this.s.db.run(`DELETE FROM sync_point WHERE id = 'point'`);
        this.s.record({ projectId: null, entityKind: 'sync_point', entityId: 'point', action: 'sync.point_forgotten', changes: [{ field: 'url', before: before.url, after: null }], data: { summary: 'Adresse du point de synchronisation oubliée' } });
      });
    }
    this.secrets.delete(this.secretKey);
    // Le nœud est effacé aussi (retour à « non inscrit ») ; la file d'envoi n'est jamais effacée (ADR-K6, K-11 (b)).
    this.secrets.delete(this.nodeKey);
    this.nodeCache = null;
    return this.status();
  }

  setToken(token: string): SyncStatus {
    this.requireTeam();
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Indiquez d’abord l’adresse du point : le jeton est lié à cette adresse.');
    const origin = originOf(p.url);
    if (!origin) throw new PosError('VALIDATION', 'Adresse du point illisible.');
    // Suspension posée **avant** l'écriture du jeton (revue MC32-K-5) : le cas inverse, suspension sans jeton écrit, est
    // prudent. Coffre du poste seulement (refus explicite si le poste ne sait pas chiffrer) ; l'historique ne dit rien du
    // jeton.
    this.unconfirmHolder();
    this.secrets.set(this.secretKey, bindSecret(token, origin));
    // Nouveau jeton : échéance apprise pour l'ancien oubliée — le prochain tirage la redemandera au point (CH-97).
    this.clearTokenLifetime();
    return this.status();
  }

  clearToken(): SyncStatus {
    this.secrets.delete(this.secretKey);
    this.unconfirmHolder();
    this.clearTokenLifetime();
    return this.status();
  }

  /** Émission et échéance apprises pour le jeton effacées (CH-97) : propres au poste, `sync_state` seulement. */
  private clearTokenLifetime(): void {
    try {
      this.s.db.run(`DELETE FROM sync_state WHERE key IN ('token_issued_at', 'token_expires_at')`);
    } catch {
      /* espace en lecture seule : la prochaine annonce du point réécrira */
    }
  }

  /**
   * Nouveau jeton (ou jeton effacé) : titulaire inconnu jusqu'à la confirmation suivante par le point (inscription,
   * jonction ou synchronisation ; revues MC31-K14C-1, MC32-K-3). `tokenAccountId` vaut alors `null` : aucun élément de
   * file n'est exécuté, aucun contenu déposé, il est gardé et présenté ; les envois sont triés par le titulaire du coffre
   * (`sendingHolder`, MC33-K-3), jamais par `token_account` (revue MC37-KF-5).
   */
  private unconfirmHolder(): void {
    this.s.tx(() => this.stateSet('token_holder_unconfirmed', '1'));
    this.nodeCache = null;
  }

  /**
   * Réception des contenus partagés et état des copies détenues pour le titulaire confirmé du jeton (lot K-14, §9.1
   * point 6) ; rend le bilan du cycle. Appelée par la synchronisation quand `CONTENT_RECEPTION_IN_CYCLE` le dit.
   */
  async receiveContents(): Promise<ContentCycle> {
    this.requireTeam();
    const cycle = newContentCycle();
    const flows = this.contentFlows(this.tokenFor());
    if (flows) await flows.receive(this.node().tokenAccountId ?? null, this.s.actor.id, cycle);
    const managed = this.managedFlows(this.tokenFor());
    if (managed) await managed.receive(this.node().tokenAccountId ?? null, this.s.actor.id, cycle);
    return cycle;
  }

  /**
   * Canal des fichiers gérés (C5, L4.7) ; `null` sans déclaration `managedFiles` ni magasin branché. Mêmes routes
   * `/v1/contents` que les contenus partagés — borne de transport `CONTENT_MAX_BYTES` (pièces jointes à 100 Mio).
   */
  private managedFlows(token: string): ManagedFiles | null {
    if (!this.files || !this.modules.some((m) => m.replication?.managedFiles?.length)) return null;
    return new ManagedFiles(this.s, this.modules, (method, sha256, projectId, body, sink, space) => this.pointRequest(method, contentPath(sha256, space ? SPACE_SCOPE : projectId), token, body, { timeoutMs: 120_000, maxBytes: CONTENT_MAX_BYTES + 64 * 1024 }, sink), this.files);
  }

  /** Flux des contenus partagés (lot K-14) ; `null` si aucun module ne déclare `sharedContent`. */
  private contentFlows(token: string): ContentFlows | null {
    if (!this.modules.some((m) => m.replication?.sharedContent)) return null;
    return new ContentFlows(
      this.s,
      this.modules,
      // Borne de transport commune (L4.7), comme les fichiers gérés : chaque module impose sa borne de producteur
      // (`sharedContent.maxContentBytes`, défaut 4 Mio) ; le partage `audio` dépose jusqu'à ~96 Mio.
      (method, sha256, projectId, body) => this.pointRequest(method, contentPath(sha256, projectId), token, body, { timeoutMs: 60_000, maxBytes: CONTENT_MAX_BYTES + 64 * 1024 }),
      // Lecture du projet décidée sur l'état d'accès répliqué de ce poste, pour le compte choisi seulement : les copies
      // ne sont reçues que pour le compte choisi, titulaire confirmé du jeton. Même décision que le point, qui ne sert un
      // contenu partagé qu'au lecteur du projet entier (`accountReadsProject`) : projets réels lus en entier
      // (`entireProjectsNow`, chantier `realign-copie-chaque-cycle`, constat CS-1 (b)) — jamais un projet détenu en
      // copie partielle ni un projet listé en résumé projeté (le point les refuserait), et aucun appel `projects.get`
      // contrôlé, qui inscrivait un refus au Journal sous le nom du titulaire. Une décision par cycle (aperçu lu une
      // fois) ; aperçu illisible : rien n'est reçu à ce cycle.
      (() => {
        let entire: Promise<Set<string>> | null = null;
        return async (accountId: string, projectId: string) => {
          if (accountId !== this.s.actor.id || !this.topCall) return false;
          entire ??= this.entireProjectsNow();
          try {
            return (await entire).has(projectId);
          } catch {
            return false;
          }
        };
      })(),
    );
  }

  /**
   * Titulaire pour le tri des envois (revue MC33-K-3) : compte de l'inscription gardé avec le nœud, valable seulement si
   * le jeton actuel du coffre est celui de l'inscription (même contrôle d'empreinte que `holderOf`) ; sinon `null`.
   */
  private sendingHolder(): string | null {
    try {
      const p = this.point();
      const origin = p ? originOf(p.url) : null;
      if (!origin) return null;
      const node = this.readSecret(this.nodeKey);
      const current = this.readSecret(this.secretKey);
      if (node === UNREADABLE || current === UNREADABLE) return null;
      const n = readBoundSecret(node, origin);
      const t = readBoundSecret(current, origin);
      if (n.state !== 'ok' || t.state !== 'ok') return null;
      const v = JSON.parse(n.secret) as { accountId?: unknown; tokenSha?: unknown };
      return typeof v.accountId === 'string' && v.tokenSha === tokenDigest(t.secret) ? v.accountId : null;
    } catch {
      return null;
    }
  }

  /**
   * Exécuteur de la file des modules (K14-8, §9.1 point 5) : chaque élément est un **appel de premier niveau** par le
   * dispatcher (schémas, contrôle d'accès, capture), hors de toute opération en cours, seulement si le compte attendu
   * est le compte choisi **et** le titulaire confirmé du jeton ; sinon gardé et présenté. Méthode hors
   * `outboxMethods`, refus ou erreur : gardé et présenté, jamais perdu. Dernier essai et dernier refus tenus par K
   * (`sync_outbox_attempts`). Le module retire l'élément dans la transaction de l'appel qui l'exécute.
   */
  private async runOutbox(): Promise<number> {
    if (!this.topCall) return 0;
    let executed = 0;
    const present = new Set<string>();
    for (const m of this.modules) {
      const d = m.replication?.sharedContent;
      if (!d || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(d.outboxTable)) continue;
      for (const r of this.s.db.all<{ id: string; method: string; params: string; account_id: string }>(`SELECT id, method, params, account_id FROM ${quoteIdent(d.outboxTable)} ORDER BY created_at, id`)) {
        present.add(r.id);
        // Compte choisi et titulaire relus avant **chaque** appel (revue MC37-KF-6).
        const holder = this.node().tokenAccountId ?? null;
        const chosen = this.s.actor.id;
        const prior = this.s.db.get<{ outcome: string }>('SELECT outcome FROM sync_outbox_attempts WHERE element_id = ?', r.id);
        let outcome: 'done' | 'kept' = 'kept';
        let error: string | null = null;
        let refusal: string | null = null;
        if (prior?.outcome === 'done') {
          // Exécuté, mais encore dans la file (le module ne l'a pas retiré) : jamais exécuté une seconde fois (MC37-KF-7).
          outcome = 'done';
          error = 'Élément exécuté mais toujours dans la file du module : gardé, jamais exécuté de nouveau.';
        } else if (!d.outboxMethods.includes(r.method)) error = 'Méthode non admise dans la file : élément gardé, jamais exécuté.';
        else if (!holder) error = 'Titulaire du jeton non confirmé par le point : élément gardé jusqu’à la confirmation.';
        else if (r.account_id !== holder || r.account_id !== chosen) error = 'Élément d’un autre compte que le compte choisi et titulaire du jeton : gardé, exécuté sous son compte seulement.';
        else {
          try {
            await this.topCall(r.method, JSON.parse(r.params) as unknown);
            outcome = 'done';
            executed += 1;
          } catch (e) {
            error = PosError.is(e) ? e.message : 'Erreur à l’exécution : élément gardé.';
            refusal = error;
          }
        }
        const now = new Date().toISOString();
        this.s.tx(() =>
          this.s.db.run(
            `INSERT INTO sync_outbox_attempts (element_id, method, tried_at, outcome, error, refused_at, refusal) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (element_id) DO UPDATE SET tried_at = excluded.tried_at, outcome = excluded.outcome, error = excluded.error,
               refused_at = COALESCE(excluded.refused_at, sync_outbox_attempts.refused_at), refusal = COALESCE(excluded.refusal, sync_outbox_attempts.refusal)`,
            r.id,
            r.method,
            now,
            outcome,
            error,
            refusal ? now : null,
            refusal,
          ),
        );
      }
    }
    // Éléments retirés de la file par leur module : leur suivi aussi (MC37-KF-8).
    this.s.tx(() => {
      for (const a of this.s.db.all<{ element_id: string }>('SELECT element_id FROM sync_outbox_attempts')) {
        if (!present.has(a.element_id)) this.s.db.run('DELETE FROM sync_outbox_attempts WHERE element_id = ?', a.element_id);
      }
    });
    return executed;
  }

  /**
   * Confirmation du titulaire du jeton **sans nouveau nœud** (revue MC32-K-3, choix réversible) : le point a rendu le
   * compte du jeton employé (`GET /v1/ops`) ; la suspension n'est levée que si ce compte est **celui de l'inscription**
   * du nœud (rotation du jeton d'un même compte) et si le jeton employé est encore le jeton actuel du coffre. Le
   * titulaire est alors réécrit dans le secret du nœud existant (`{ accountId, tokenSha }`, coffre du poste seulement).
   * Ancien secret de nœud sans titulaire (`{ node, since }`, revue MC37-KF-1) : titulaire écrit si le compte rendu est
   * celui de l'inscription lu dans `token_account` (revue MC38-K37-6). Autre compte, `token_account` absent, coffre
   * illisible : rien n'est levé (réinscription nécessaire).
   */
  private confirmHolder(accountId: string, token: string): void {
    const p = this.point();
    const origin = p ? originOf(p.url) : null;
    if (!origin) return;
    const node = this.readSecret(this.nodeKey);
    const current = this.readSecret(this.secretKey);
    if (node === UNREADABLE || current === UNREADABLE) return;
    const boundNode = readBoundSecret(node, origin);
    const boundToken = readBoundSecret(current, origin);
    if (boundNode.state !== 'ok' || boundToken.state !== 'ok' || boundToken.secret !== token) return;
    let v: { node?: unknown; accountId?: unknown };
    try {
      v = JSON.parse(boundNode.secret) as { node?: unknown; accountId?: unknown };
    } catch {
      return;
    }
    if (typeof v.node !== 'string') return;
    // Nœud à l'ancien format (sans titulaire, revue MC37-KF-1) : compte de l'inscription lu dans `token_account`
    // (écrit par cette inscription ; une archive restaurée ne peut que le faire refuser, jamais confirmer un autre compte
    // que celui du jeton actuel, rendu par le point). Sinon : suspension posée et compte de l'inscription exigés.
    if (v.accountId === undefined) {
      const registered = (JSON.parse(this.stateGet('token_account') ?? 'null') as { id?: string } | null)?.id;
      if (registered !== accountId) return;
    } else if (this.stateGet('token_holder_unconfirmed') === null || v.accountId !== accountId) return;
    this.secrets.set(this.nodeKey, bindSecret(JSON.stringify({ ...v, accountId, tokenSha: tokenDigest(token) }), origin));
    this.s.tx(() => this.s.db.run(`DELETE FROM sync_state WHERE key = 'token_holder_unconfirmed'`));
    this.nodeCache = null;
  }

  /** Essai de connexion : protocole et heure du point, rien d'autre. Le jeton n'apparaît jamais dans un message. */
  async test(): Promise<SyncTestResult> {
    this.requireTeam();
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const check = checkPointEndpoint(p.url);
    if (!check.ok || !check.url) return { ok: false, message: check.problems.join(' '), protocol: null, clockOffsetMs: null };
    const stored = this.readSecret(this.secretKey);
    if (stored === UNREADABLE) return { ok: false, message: 'Coffre du poste illisible : ressaisissez le jeton de ce poste.', protocol: null, clockOffsetMs: null };
    const bound = readBoundSecret(stored, originOf(check.url));
    if (bound.state === 'other-address') return { ok: false, message: SECRET_OTHER_ADDRESS, protocol: null, clockOffsetMs: null };
    if (bound.state === 'absent') return { ok: false, message: 'Aucun jeton sur ce poste pour ce point : saisissez-le.', protocol: null, clockOffsetMs: null };
    const scrub = (t: string) => scrubSecrets(t, [bound.secret]);
    const sentAt = Date.now();
    try {
      const target = `${check.url}/v1/health`;
      const via = this.viaFor(target);
      const res = await boundedFetch(via, { method: 'GET', url: target, headers: { authorization: `Bearer ${bound.secret}`, accept: 'application/json' } }, { timeoutMs: 10_000, maxBytes: 16 * 1024 });
      if (res.status === 401 || res.status === 403) {
        // Échéance distinguée du refus ordinaire (CH-97) : la ré-authentification est nommée, jamais « vérifiez » seul.
        if (res.headers.get(POS_REASON_HEADER) === 'token_expired') {
          return { ok: false, message: 'Le jeton de ce poste est arrivé à échéance : demandez un nouveau jeton à la personne qui administre le point, puis saisissez-le (« Jeton de ce poste »).', protocol: null, clockOffsetMs: null };
        }
        return { ok: false, message: 'Le point refuse ce jeton : vérifiez-le auprès de la personne qui l’administre.', protocol: null, clockOffsetMs: null };
      }
      if (res.status === 429) return { ok: false, message: 'Trop d’essais refusés : le point bloque temporairement ce poste.', protocol: null, clockOffsetMs: null };
      if (res.status !== 200) return { ok: false, message: scrub(`Réponse inattendue du point (HTTP ${res.status}).`), protocol: null, clockOffsetMs: null };
      let body: { protocol?: unknown; time?: unknown };
      try {
        body = JSON.parse(new TextDecoder().decode(res.body)) as typeof body;
      } catch {
        return { ok: false, message: 'Réponse illisible : ce n’est pas un point de synchronisation Project OS.', protocol: null, clockOffsetMs: null };
      }
      // Protocole 2 exigé (R-48, L2-a) : un point qui annonce encore « project-os-sync/1 » est refusé à l'essai, comme
      // à la jonction et à la synchronisation — la forme du tirage v2 ne serait pas servie à ce poste.
      if (body.protocol !== SYNC_PROTOCOL_V2) return { ok: false, message: `Protocole inconnu : « ${scrub(String(body.protocol))} » (attendu : ${SYNC_PROTOCOL_V2}). Mettez le point à jour.`, protocol: typeof body.protocol === 'string' ? body.protocol : null, clockOffsetMs: null };
      const offset = typeof body.time === 'number' ? Math.round(body.time - (sentAt + Date.now()) / 2) : null;
      return { ok: true, message: `Point joint (${destinationLabel(check)}) ; protocole ${SYNC_PROTOCOL_V2}. Synchronisation : inscription de ce poste, puis « Synchroniser maintenant ».`, protocol: SYNC_PROTOCOL_V2, clockOffsetMs: offset };
    } catch (e) {
      // Empreinte différente (revue MC35-K-E1) : point usurpé ou certificat changé, jamais « injoignable ».
      if (isPinMismatch(e)) return { ok: false, message: PIN_MISMATCH_MESSAGE, protocol: null, clockOffsetMs: null };
      if (e instanceof TransportError && e.code && UNTRUSTED_CERT_CODES.has(e.code)) return { ok: false, message: untrustedCertificateMessage(e.code), protocol: null, clockOffsetMs: null };
      const message = e instanceof TransportError ? e.message : 'Erreur de connexion.';
      return { ok: false, message: scrub(message), protocol: null, clockOffsetMs: null };
    }
  }

  /* ------------------------------------------------------------ Mission 3 : nœud, journal, réplication (C3) */

  /** Nœud de ce poste et état d'inscription (A3L-3) : lu dans le coffre seulement, jamais déduit de l'espace (A3L-2). */
  node(): SyncNode {
    // Cache valable pour un même état d'équipe et une même adresse (le coffre n'est relu qu'à leur changement).
    const key = `${this.isTeam()}|${this.point()?.url ?? ''}`;
    if (this.nodeCache && this.nodeCacheKey === key) return this.nodeCache;
    this.nodeCacheKey = key;
    const none = (state: SyncNode['state']): SyncNode => ({ state, node: null, since: null, tokenAccountId: null });
    let result: SyncNode;
    if (!this.isTeam()) result = none('individual');
    else if (!this.secrets.available()) result = none('unavailable');
    else {
      const p = this.point();
      let stored: string | null = null;
      let unreadable = false;
      try {
        stored = this.secrets.get(this.nodeKey);
      } catch {
        unreadable = true;
      }
      if (unreadable) result = none('unreadable');
      else if (!p) result = none('not-registered');
      else {
        const bound = readBoundSecret(stored, originOf(p.url));
        if (bound.state !== 'ok') result = none('not-registered');
        else {
          try {
            const v = JSON.parse(bound.secret) as { node?: unknown; since?: unknown; accountId?: unknown; tokenSha?: unknown };
            result =
              typeof v.node === 'string'
                ? {
                    state: 'registered',
                    node: v.node,
                    since: typeof v.since === 'string' ? v.since : null,
                    tokenAccountId: this.holderOf(v),
                    ...(typeof v.accountId === 'string' ? {} : { legacyNode: true }),
                  }
                : none('unreadable');
          } catch {
            result = none('unreadable');
          }
        }
      }
    }
    // W3-5 : un coffre verrouillé (« illisible ») ou indisponible n'est pas gardé en cache : il se déverrouille ou se prépare ensuite sans que l'adresse change.
    this.nodeCache = result.state === 'unreadable' || result.state === 'unavailable' ? null : result;
    return result;
  }

  private stateGet(key: string): string | null {
    return this.s.db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', key)?.value ?? null;
  }

  private stateSet(key: string, value: string): void {
    this.s.db.run('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  /**
   * Émission et échéance du jeton annoncées par le point en en-têtes (CH-97 : `x-pos-token-issued`,
   * `x-pos-token-expires`) : relevées à l'inscription et à chaque tirage dans `sync_state` — propres au poste,
   * jamais dans l'historique. `never` : jeton sans échéance (grand-père, émis avant CH-97). En-tête absent : point
   * ancien — rien n'est appris, rien n'est effacé (l'état gardé reste celui de la dernière réponse à jour).
   */
  private noteTokenLifetime(headers: { get(name: string): string | null }): void {
    const exp = headers.get(POS_TOKEN_EXPIRES_HEADER);
    if (exp === null) return;
    const iss = headers.get(POS_TOKEN_ISSUED_HEADER);
    this.s.tx(() => {
      if (exp === 'never' || Number.isFinite(Date.parse(exp))) this.stateSet('token_expires_at', exp);
      if (iss !== null && Number.isFinite(Date.parse(iss))) this.stateSet('token_issued_at', iss);
    });
  }

  /**
   * Renouvellement du jeton de ce poste auprès du point (`POST /v1/tokens/rotate`, CH-97 — décision « mono-poste
   * par compte ») : tenté au début d'un cycle, seulement quand il le faut — jamais à chaque cycle, jamais en
   * boucle silencieuse :
   * - `token_expires_at` absent : échéance jamais annoncée (point ancien, ou tirage pas encore fait) → rien ;
   * - `'never'` : jeton grand-père servi par un point à jour → renouvelé **une fois** pour lui donner une échéance ;
   * - ISO : renouvelé quand il reste moins d'un quart de sa durée de vie (fenêtre proactive) ou moins que la marge
   *   d'horloge bornée (`TOKEN_CLOCK_TOLERANCE_MS`, ±2 min — l'heure du poste est corrigée du décalage mesuré) ;
   * - point sans route de rotation (`404`) : marque posée, aucune autre tentative (un point qui annonce l'échéance
   *   porte la rotation ; le `404` couvre un point factice ou un mélange de versions) ;
   * - transport coupé : ajourné au cycle suivant, jeton actuel gardé — la synchronisation n'est pas bloquée ;
   * - refus (`403` expiré, révoqué…) : propagé — erreur normalisée, ré-authentification demandée, jamais d'essai
   *   répété qui tournerait en boucle.
   * Le nouveau jeton remplace l'ancien dans le coffre (même adresse) ; l'empreinte du nœud est réécrite : le
   * titulaire confirmé ne change pas (même compte — la rotation n'est pas un nouveau jeton d'une autre personne).
   */
  private async rotateTokenIfDue(token: string): Promise<string> {
    if (this.stateGet('token_rotate_unsupported') !== null) return token;
    const exp = this.stateGet('token_expires_at');
    let due = false;
    if (exp === 'never') due = true;
    else if (exp !== null) {
      const expiresAt = Date.parse(exp);
      if (Number.isFinite(expiresAt)) {
        const iss = this.stateGet('token_issued_at');
        const issuedAt = iss !== null ? Date.parse(iss) : NaN;
        const ttl = Number.isFinite(issuedAt) ? Math.max(expiresAt - issuedAt, 0) : 0;
        // Heure du point estimée : horloge du poste corrigée du décalage mesuré au dernier envoi (revue LK3-2).
        const remaining = expiresAt - (Date.now() - (this.clockOffset() ?? 0));
        due = remaining <= Math.max(ttl / 4, TOKEN_CLOCK_TOLERANCE_MS);
      }
      // Valeur illisible : aucune décision sur elle — le jeton est gardé, l'état sera réappris au prochain tirage.
    }
    if (!due) return token;
    let res: Awaited<ReturnType<SyncService['pointRequest']>>;
    try {
      res = await this.pointRequest('POST', '/v1/tokens/rotate', token, {});
    } catch (e) {
      // Transport seul : le renouvellement est ajourné au prochain cycle, jamais une synchronisation bloquée.
      if (PosError.is(e) && e.code === 'UNSUPPORTED') return token;
      throw e;
    }
    if (res.status === 404) {
      this.s.tx(() => this.stateSet('token_rotate_unsupported', '1'));
      return token;
    }
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    let r: { accountId: string; accountName: string; token: string; issuedAt: string; expiresAt: string };
    try {
      r = rotateTokenResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
    } catch {
      throw new PosError('UNSUPPORTED', 'Réponse du point au renouvellement du jeton illisible : synchronisation interrompue, rien n’a été échangé.');
    }
    const p = this.point()!;
    const origin = originOf(p.url)!;
    this.secrets.set(this.secretKey, bindSecret(r.token, origin));
    // Empreinte du nœud réécrite avec le nouveau jeton (même compte, même nœud) : le titulaire confirmé ne change
    // pas — la suspension `token_holder_unconfirmed` n'est pas posée (revue MC32-K-3 : rotation d'un même compte).
    const nodeStored = this.readSecret(this.nodeKey);
    if (nodeStored !== UNREADABLE && nodeStored !== null) {
      const boundNode = readBoundSecret(nodeStored, origin);
      if (boundNode.state === 'ok') {
        try {
          const v = JSON.parse(boundNode.secret) as Record<string, unknown>;
          this.secrets.set(this.nodeKey, bindSecret(JSON.stringify({ ...v, tokenSha: tokenDigest(r.token) }), origin));
        } catch {
          /* secret du nœud illisible : la confirmation du titulaire refait l'empreinte au prochain sondage */
        }
      }
    }
    this.nodeCache = null;
    this.s.tx(() => {
      this.stateSet('token_issued_at', r.issuedAt);
      this.stateSet('token_expires_at', r.expiresAt);
      // Tracé station (jamais le jeton) : le renouvellement est visible au journal, comme la configuration du point.
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.token_rotated',
        changes: [{ field: 'expiresAt', before: exp === 'never' ? null : exp, after: r.expiresAt }],
        data: { summary: `Jeton de ce poste renouvelé auprès du point (échéance ${r.expiresAt.slice(0, 10)})` },
      });
    });
    return r.token;
  }

  /** Horodatage logique suivant de ce poste (nœud du coffre). */
  private nextHlc(node: string): string {
    const raw = this.stateGet('hlc');
    let last = initialHlc(node);
    if (raw) {
      try {
        const h = parseHlc(raw);
        if (h.node === node) last = h;
        else last = { ...h, node };
      } catch {
        /* horodatage illisible : repart de l'état initial */
      }
    }
    const next = tick(last, Date.now());
    this.stateSet('hlc', formatHlc(next));
    return formatHlc(next);
  }

  /** Méthodes déclarées non captées qui ne concernent que ce poste : jamais présentées (choix du compte). */
  private static readonly SILENT_METHODS = new Set(['access.selectAccount', 'access.leaveAccount']);

  /**
   * Crochet de capture, transaction (contrat P3-1) : ouvre ou complète l'opération dans le journal, **dans la
   * transaction** (annulée avec elle). Seulement pour un poste inscrit ; jamais pour un rejeu ni hors d'un appel.
   * Identifiants du journal : ceux de l'opération (jamais `newEntityId`, consigne de la levée).
   */
  journalTransaction(tx: CaptureTransaction): void {
    // Session fermée par le réalignement (L2-c) pendant l'opération : rien à écrire sur la base close (cf.
    // `journalCallEnd`) ; la session nouvelle porte son propre service et son propre journal.
    if (this.s.isClosed) return;
    if (tx.replayed) {
      this.receiveInReplay(tx);
      return;
    }
    if (!tx.operationId || !tx.method) return;
    // Poste inscrit : journal ordinaire. Espace d'équipe avec un point configuré mais poste non inscrit (ou coffre
    // illisible) : l'écriture est journalisée pour être présentée « locale : poste non inscrit » (revue M3-K-6).
    if (this.node().state !== 'registered' && !(this.isTeam() && this.point())) return;
    const row = this.s.db.get<{ created_ids: string; transactions: number }>('SELECT created_ids, transactions FROM sync_ops WHERE id = ?', tx.operationId);
    if (row) {
      const ids = [...(JSON.parse(row.created_ids) as string[]), ...tx.createdIds];
      this.s.db.run('UPDATE sync_ops SET created_ids = ?, transactions = ?, updated_at = ? WHERE id = ?', JSON.stringify(ids), row.transactions + 1, new Date().toISOString(), tx.operationId);
      return;
    }
    // Seule entité notifiée qui n'est pas un objet (T6), lue une fois : ses changements et son identité.
    const sole = this.soleEntityOf(tx);
    // BAO-4, relance D-264 R-b2 (passage borné, constat B1 ; demande D12) : une méthode `timesheets.*` déclarée non captée n'est jamais
    // envoyée ; sa ligne locale ne garde **pas** ses paramètres (note, jour, quantité d'une personne nommée). Aucune autre méthode touchée.
    const params = tx.uncaptured !== null && tx.method.startsWith('timesheets.') ? null : tx.params;
    this.s.db.run(
      `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, transactions, updated_at, changes, base_seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?, ?, ?)`,
      tx.operationId,
      tx.method,
      params === null || params === undefined ? null : JSON.stringify(params),
      JSON.stringify(tx.createdIds),
      JSON.stringify(baseRevsOf(params)),
      tx.actor.id,
      tx.actor.name,
      tx.at,
      new Date().toISOString(),
      this.changesOf(tx, sole),
      Number(this.stateGet('last_seq') ?? '0'),
    );
    // Entité d'une écriture qui n'est pas un objet (T6) : gardée avec l'opération jusqu'à son issue au point — un refus
    // « droit retiré » rendu sans entité par le point (`params.id` absent) est présenté avec elle (capacité visée,
    // projet, résumé de la saisie) — puis, refusée avec un conflit, tant que ce conflit est ouvert : identifiant entier
    // (l'identifiant présenté est borné) et numéro de l'événement écrit ici, pour l'arbitrage (« renvoyer ma saisie »
    // seulement si la valeur de ce poste est encore la sienne). Retirée à l'issue, ou à l'arbitrage (`dropOpEntity`).
    if (sole && tx.uncaptured === null) this.stateSet(`op-entity:${tx.operationId}`, JSON.stringify({ kind: sole.kind, id: sole.id, projectId: sole.projectId, summary: sole.summary, eventSeq: sole.eventSeq }));
  }

  /**
   * Changements faits par l'auteur (C4, ADR-K9), lus dans l'événement d'historique écrit par cette transaction sur l'objet
   * visé (`params.id`) : clé, valeur avant (lue par l'auteur), valeur après. Sans objet visé par `params.id` : ceux de la
   * seule entité notifiée qui n'est pas un objet (T6 : capacité d'une ressource, date d'un jalon…, même règle au point,
   * `entityWriteConflict`). `null` sinon, ou s'ils ne tiennent pas dans la forme du fil (`syncOperationSchema` : 2000
   * clés de 200 caractères au plus) — jamais une opération que le point refuserait de lire.
   */
  private changesOf(tx: CaptureTransaction, sole: { changes: FieldChange[] } | null): string | null {
    const p = tx.params as { id?: unknown } | null;
    const notice = p && typeof p.id === 'string' ? tx.notices.find((n) => n.entityId === p.id) : undefined;
    if (notice) {
      const ev = this.s.db.get<{ changes: string }>('SELECT changes FROM events WHERE entity_id = ? AND action = ? ORDER BY seq DESC LIMIT 1', notice.entityId, notice.action);
      if (!ev) return null;
      try {
        const list = JSON.parse(ev.changes) as { field: string; before: unknown; after: unknown }[];
        return JSON.stringify(list.map((c) => ({ key: c.field, before: c.before ?? null, after: c.after ?? null })));
      } catch {
        return null;
      }
    }
    if (!sole?.changes.length || sole.changes.length > 2000 || sole.changes.some((c) => c.key.length < 1 || c.key.length > 200)) return null;
    return JSON.stringify(sole.changes);
  }

  /**
   * Seule entité notifiée par une transaction captée, si elle n'est pas un objet du noyau (genre autre que `item`) :
   * genre, identifiant, projet, changements par clé et résumé lus dans son événement. Sert aux changements de l'auteur
   * (`changesOf`) et à l'entité d'un refus « droit retiré » présenté plus tard (`op-entity:<opération>`, T6).
   *
   * Transaction sans événement (relecture du second tour, sonde S10 : capacité saisie de nouveau à sa valeur actuelle) :
   * l'entité déclarée par le module (`noteUnrecordedWrite`), seule, avec ses valeurs inchangées (`before` = `after`) et
   * son résumé ; numéro d'événement : le dernier de l'entité ici (celui de la valeur présente), base du contrôle de
   * « renvoyer ma saisie » (valeur de ce poste encore celle de la saisie refusée).
   */
  private soleEntityOf(tx: CaptureTransaction): { kind: string; id: string; projectId: string | null; changes: FieldChange[]; summary: string | null; eventSeq: number | null } | null {
    const ids = new Set(tx.notices.map((n) => n.entityId));
    if (!ids.size) {
      const silent = unrecordedWritesOf(tx.session, tx.operationId);
      const w = silent[0];
      if (!w || w.entityKind === 'item' || new Set(silent.map((x) => x.entityId)).size !== 1) return null;
      const latest = this.s.db.get<{ seq: number }>('SELECT seq FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', w.entityId)?.seq ?? null;
      return { kind: w.entityKind, id: w.entityId, projectId: w.projectId, changes: w.changes.map((c) => ({ ...c })), summary: w.summary, eventSeq: latest };
    }
    const last = tx.notices[tx.notices.length - 1];
    if (ids.size !== 1 || !last || last.entityKind === 'item') return null;
    const ev = this.s.db.get<{ seq: number; changes: string; project_id: string | null; data: string | null }>('SELECT seq, changes, project_id, data FROM events WHERE entity_id = ? AND action = ? ORDER BY seq DESC LIMIT 1', last.entityId, last.action);
    if (!ev) return null;
    try {
      const list = JSON.parse(ev.changes) as { field?: unknown; before?: unknown; after?: unknown }[];
      const data = ev.data ? (JSON.parse(ev.data) as { summary?: unknown }) : null;
      return {
        kind: last.entityKind,
        id: last.entityId,
        projectId: ev.project_id,
        changes: list.filter((c) => typeof c.field === 'string').map((c) => ({ key: c.field as string, before: c.before ?? null, after: c.after ?? null })),
        summary: typeof data?.summary === 'string' ? data.summary : null,
        eventSeq: ev.seq,
      };
    } catch {
      return null;
    }
  }

  /**
   * Crochet de capture, fin d'appel (hors de tout appel) : état final décidé sur la fin d'appel (raison finale, erreur ;
   * P31-6 : une transaction seulement ; appel interrompu gardé, jamais envoyé ni rejoué en silence).
   */
  journalCallEnd(end: CaptureCallEnd): void {
    // Session remplacée par le réalignement (L2-c) pendant son opération : son journal est fermé — l'écriture
    // est déjà reportée dans la copie nouvelle ; journaliser sur la base fermée est impossible et sans objet.
    if (end.replayed || this.s.isClosed) return;
    const row = this.s.db.get<{ id: string; account_id: string | null; account_name: string | null }>('SELECT id, account_id, account_name FROM sync_ops WHERE id = ?', end.operationId);
    if (!row) return;
    const fs = finalState(end);
    const node = this.node();
    this.s.tx(() => {
      // Méthodes du poste (règle commune du contrat) : jamais présentées, même quand une autre raison les a classées
      // avant (un jeton en paramètre : « secret »).
      if (!fs || SyncService.SILENT_METHODS.has(end.method) || matchesMethodPattern(end.method, STATION_METHOD_PATTERNS)) {
        this.s.db.run('DELETE FROM sync_ops WHERE id = ?', end.operationId);
        this.dropOpEntity(end.operationId);
        return;
      }
      if (fs.state === 'pending' && node.state !== 'registered') {
        fs.state = 'local';
        fs.reason = 'not-registered';
      }
      // Entité de l'écriture (T6) : seulement pour une opération qui partira au point (maintenant ou par renvoi).
      if (fs.state !== 'pending' && !(fs.state === 'local' && fs.reason === 'not-registered')) this.dropOpEntity(end.operationId);
      const hlc = fs.state === 'pending' && node.node ? this.nextHlc(node.node) : null;
      this.s.db.run(
        `UPDATE sync_ops SET state = ?, reason = ?, error = ?, created_ids = ?, base_revs = ?, account_id = ?, account_name = ?,
           transactions = ?, hlc = ?, node = ?, updated_at = ? WHERE id = ?`,
        fs.state,
        fs.reason,
        end.error ? JSON.stringify({ code: end.error.code, message: end.error.message }) : null,
        JSON.stringify(end.createdIds),
        JSON.stringify(baseRevsOf(end.params)),
        // Compte de l'opération (CH-80, constat B-18) : celui inscrit par la transaction fait foi — une fin
        // d'appel tardive (compte choisi changé entre-temps) n'écrase jamais l'auteur réel de l'écriture.
        row.account_id ?? end.actor.id,
        row.account_name ?? end.actor.name,
        end.transactions,
        hlc,
        node.node,
        new Date().toISOString(),
        end.operationId,
      );
    });
  }

  /** Opérations reçues en cours de rejeu : la réception est écrite dans la transaction du rejeu (revue M3-K-2). */
  private readonly receiving = new Map<string, { seq: number; method: string; accountId: string; accountName: string; refs: Record<string, string> | undefined }>();

  private receiveInReplay(tx: CaptureTransaction): void {
    if (!tx.operationId) return;
    const r = this.receiving.get(tx.operationId);
    if (!r) return;
    // Objets touchés et compte auteur de l'opération reçue (EC-56, revue EC56-1) : seule source du compte emprunté au
    // réalignement ; une écriture de réalignement n'est jamais une opération reçue, donc jamais retenue.
    for (const id of new Set(tx.notices.map((n) => n.entityId))) {
      this.s.db.run('INSERT INTO sync_received_entities (op_id, entity_id, account_id) VALUES (?, ?, ?) ON CONFLICT (op_id, entity_id) DO NOTHING', tx.operationId, id, r.accountId);
    }
    // Écriture de ce poste dont un réalignement avait retiré l'effet (`effect_absent`, T1c) : marque levée et entrée
    // annotée **dans la transaction du rejeu** (mineur 3 de la relecture de T1c) — un arrêt entre le rejeu et la suite du
    // tirage ne la fait jamais rejouer une seconde fois (au tirage suivant, elle est « connue »). Limite : un rejeu qui
    // échoue **après** une transaction validée (aucun module ne le produit aujourd'hui) laisse la marque levée ; le tirage
    // (plus bas) passe alors `sync_received` à `failed` et annote l'entrée « rejeu raté » — jamais un second rejeu.
    if (this.effectAbsent(tx.operationId)) {
      this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, tx.operationId);
      annotateRecoveryOutcome(this.s.db, tx.operationId, 'retained', { keep: true });
    }
    if (this.s.db.get('SELECT 1 AS x FROM sync_received WHERE id = ?', tx.operationId)) return;
    this.s.db.run(
      `INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, error, received_at) VALUES (?, ?, ?, ?, ?, 'applied', NULL, ?)`,
      tx.operationId,
      r.seq,
      r.method,
      r.accountName,
      r.accountId,
      new Date().toISOString(),
    );
    this.recordDivergences(tx.operationId, r.refs);
  }

  /**
   * Références lisibles : celles que le point a attribuées sont comparées à celles de ce poste ; un écart (créations
   * faites en parallèle hors ligne) est enregistré et présenté, jamais corrigé en silence (revue M3-K-1 ; numérotation
   * définitive par le point : C4, ADR-K4).
   */
  private recordDivergences(opId: string, refs: Record<string, string> | undefined): void {
    for (const [entityId, pointRef] of Object.entries(refs ?? {})) {
      const local = this.s.db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ?', entityId)?.ref ?? null;
      if (local === pointRef) continue;
      this.s.db.run(
        'INSERT INTO sync_divergences (op_id, entity_id, local_ref, point_ref, detected_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (op_id, entity_id) DO NOTHING',
        opId,
        entityId,
        local,
        pointRef,
        new Date().toISOString(),
      );
      // Présenté aussi comme conflit « référence » (C4), visible de tous sur ce poste, acquitté par « garder celle du point ».
      const projectId = this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', entityId)?.project_id ?? null;
      this.recordConflict(opId, null, `Référence ${local ?? '(aucune)'} sur ce poste, ${pointRef} au point : la référence du point fait foi (numérotation définitive : ADR-K4).`, {
        kind: 'reference',
        entityKind: 'item',
        entityId,
        projectId,
        fields: [{ key: 'ref', base: null, mine: local, theirs: pointRef }],
      });
    }
  }

  /** À l'ouverture de l'espace : une opération restée ouverte (poste arrêté) est interrompue (revue P31-6). */
  markStopped(): void {
    try {
      this.s.db.run(`UPDATE sync_ops SET state = 'interrupted', reason = 'stopped', updated_at = ? WHERE state = 'open'`, new Date().toISOString());
    } catch {
      /* espace en lecture seule : rien à marquer */
    }
  }

  /**
   * Requête au point (JSON ou octets), bornée ; jamais le jeton dans un message. `body` peut être un flux de
   * fichier (`{ stream, size }`, fichiers gérés — `duplex: 'half'`, `content-length` annoncé) ; `sink` reçoit la
   * réponse morceau par morceau sans l'accumuler. Ni flux ni destination ne sont rejouables : la reprise unique
   * d'une requête idempotente est réservée aux corps matériels.
   */
  private async pointRequest(method: 'GET' | 'POST' | 'HEAD' | 'PUT', path: string, token: string, body: unknown, limits = { timeoutMs: 30_000, maxBytes: 16 * 1024 * 1024 }, sink?: (chunk: Uint8Array) => void | Promise<void>) {
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const check = checkPointEndpoint(p.url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems.join(' '));
    const url = `${check.url}${path}`;
    const via = this.viaFor(url);
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, accept: 'application/json' };
    // Protocole 2 (L2-a) : le poste annonce « /2 » sur chaque demande ; au tirage le nœud l'accompagne pour que le
    // point compare la portée servie à ce nœud et la portée courante du compte (signal `scopeChanged`, §B.1).
    headers[POS_PROTOCOL_HEADER] = SYNC_PROTOCOL_V2;
    // Nœud annoncé au tirage **et** à la demande d'état (L2-c : le point lie la portée servie à ce nœud —
    // `authority.snapshot` ; le signal `scopeChanged` ne se répète pas après un état servi pour ce nœud).
    if (method === 'GET' && (path.startsWith('/v1/ops') || path.startsWith('/v1/snapshot'))) {
      const n = this.node();
      if (n.state === 'registered' && n.node) headers[POS_NODE_HEADER] = n.node;
    }
    // Capacités du poste (en-tête `x-pos-caps`, liste à virgules) au tirage : `link-end` (lot L5-2) et `partial-v2`
    // (REP-20261009-2230 §1 — le point sert alors `state` dans les documents `item`). Un point ancien ignore
    // l'en-tête : jamais de document `link-end`, jamais le champ `state` — le poste lit les deux formes.
    // `copies-ack` (revue du 2026-10-14, zone 2 M1) : le dernier lot de copies **appliqué** est accusé au tirage
    // suivant ; le point ne tient une copie (ou un retrait) pour remise qu'à cet accusé.
    if (method === 'GET' && path.startsWith('/v1/ops')) {
      headers[POS_CAPS_HEADER] = `${SYNC_CAP_LINK_END},${SYNC_CAP_PARTIAL_V2},${SYNC_CAP_COPIES_ACK},${SYNC_CAP_REALIGN_SIGNAL}`;
      const ack = this.stateGet('copies_ack');
      if (ack !== null) headers[POS_COPIES_ACK_HEADER] = ack;
    }
    // Contenu partagé (`PUT`, lot K-14) ou fichier géré en flux (lot transport-flux) : octets bruts ; autres : JSON.
    const streamBody = isStreamBody(body) ? body : null;
    if (body instanceof Uint8Array || streamBody) headers['content-type'] = 'application/octet-stream';
    else if (body !== undefined) headers['content-type'] = 'application/json';
    // Une reprise, une seule, d'une requête idempotente (lecture, ou envoi dédoublonné par identifiant) quand la
    // connexion réutilisée a été fermée par le point au même moment (revue LK4-5 : `UND_ERR_SOCKET`, `ECONNRESET`).
    // Ni un corps en flux (consommé) ni une réponse en flux (morceaux déjà remis) ne sont rejouables : le cycle
    // suivant de synchronisation refait la demande entière (`HEAD` d'abord), jamais une reprise partielle.
    const idempotent = (method === 'GET' || method === 'HEAD' || method === 'PUT' || path === '/v1/ops') && !streamBody && !sink;
    for (let attempt = 0; ; attempt++) {
      try {
        return await boundedFetch(
          via,
          {
            method,
            url,
            headers,
            ...(body !== undefined
              ? streamBody
                ? { bodyStream: streamBody.stream, bodyLength: streamBody.size }
                : { body: body instanceof Uint8Array ? body : JSON.stringify(body) }
              : {}),
            ...(sink ? { sink } : {}),
          },
          limits,
        );
      } catch (e) {
        if (attempt === 0 && idempotent && e instanceof TransportError && e.kind === 'network' && RETRIED_CODES.has(e.code ?? '')) continue;
        // Message exact selon la cause (revue LK3-1) : injoignable, délai dépassé, réponse trop volumineuse.
        if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_MESSAGE);
        const error = new PosError('UNSUPPORTED', transportMessage(e, [token]));
        // Délai dépassé, marqué pour l'envoi seul (`POST /v1/ops` : lot renvoyé découpé, `SYNC_PUSH`) ; message inchangé.
        if (e instanceof TransportError && e.kind === 'timeout') TIMED_OUT.add(error);
        throw error;
      }
    }
  }

  private pointError(status: number, body: Uint8Array): PosError {
    let message = status >= 500 ? `Erreur du point (HTTP ${status}) : nouvel essai possible.` : `Réponse du point (HTTP ${status}).`;
    try {
      const j = JSON.parse(new TextDecoder().decode(body)) as { message?: unknown };
      if (typeof j.message === 'string') message = j.message;
    } catch {
      /* corps illisible */
    }
    const code = status === 401 || status === 403 ? 'FORBIDDEN' : status === 409 ? 'CONFLICT' : status === 429 ? 'CONFLICT' : status >= 500 ? 'UNSUPPORTED' : 'VALIDATION';
    return new PosError(code, message);
  }

  private tokenFor(): string {
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const stored = this.readSecret(this.secretKey);
    if (stored === UNREADABLE) throw new PosError('VALIDATION', 'Coffre du poste illisible : ressaisissez le jeton de ce poste.');
    const bound = readBoundSecret(stored, originOf(p.url));
    if (bound.state === 'other-address') throw new PosError('VALIDATION', SECRET_OTHER_ADDRESS);
    if (bound.state !== 'ok') throw new PosError('VALIDATION', 'Aucun jeton de compte sur ce poste pour ce point : saisissez-le.');
    return bound.secret;
  }

  /** Jeton de ce poste pour le point (mêmes refus que les échanges ; employé par le réalignement, lot L2-c). */
  pointToken(): string {
    return this.tokenFor();
  }

  /**
   * État réduit du point pour le réalignement (R-48, L2-c, §B.1) : `GET /v1/snapshot?reduced=1`, nœud annoncé par
   * `pointRequest` (`x-pos-node`) pour que le point lie la portée servie à ce nœud. Réduit exigé : un état complet
   * (en-tête `x-pos-reduced` absent, point ancien) ne peut jamais remplacer une copie de portée — refus.
   */
  async fetchReducedSnapshot(token: string): Promise<{ body: Uint8Array; seq: number }> {
    const res = await this.pointRequest('GET', '/v1/snapshot?reduced=1', token, undefined, { timeoutMs: 300_000, maxBytes: SNAPSHOT_MAX_BYTES });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    const seq = Number(res.headers.get('x-pos-sync-seq'));
    if (!Number.isInteger(seq) || seq < 0) throw new PosError('VALIDATION', 'Réponse du point illisible : numéro d’ordre absent.');
    if (res.headers.get(POS_REDUCED_HEADER) !== '1') {
      throw new PosError('VALIDATION', 'Le point n’a pas servi un état réduit à la portée du compte : réalignement refusé, la copie précédente est conservée.');
    }
    return { body: res.body, seq };
  }

  /**
   * Historique du point pour un projet de la copie (`GET /v1/history`, REP-20261009-2230 §2 ; appel direct —
   * « Récupérer auprès du point » des vues partielles) : servi sous l'identité du compte du **jeton** de ce poste,
   * filtré événement par événement au point (même règle que `filterResult`). Le résultat est rendu, jamais rangé :
   * l'historique local reste celui des opérations reçues, un point injoignable ou ancien (404) ne dégrade rien —
   * `unavailable` avec une raison lisible. Jamais persisté (§2).
   */
  async remoteHistory(params: { projectId?: string; entityId?: string; limit?: number; before?: number }): Promise<RemoteHistoryResult> {
    this.requireTeam();
    this.requireTokenHolder();
    let token: string;
    try {
      token = this.tokenFor();
    } catch (e) {
      if (e instanceof PosError) return { source: 'unavailable', reason: e.message };
      throw e;
    }
    const q = new URLSearchParams();
    if (params.projectId) q.set('projectId', params.projectId);
    if (params.entityId) q.set('entityId', params.entityId);
    if (params.limit !== undefined) q.set('limit', String(params.limit));
    // Page suivante (CH-56) : curseur opaque `nextBefore` de la page précédente.
    if (params.before !== undefined) q.set('before', String(params.before));
    let res;
    try {
      res = await this.pointRequest('GET', `/v1/history?${q}`, token, undefined, { timeoutMs: 30_000, maxBytes: 16 * 1024 * 1024 });
    } catch (e) {
      // Point arrêté ou injoignable : indisponible, jamais une erreur — la vue garde l'historique local.
      if (e instanceof PosError && e.code === 'UNSUPPORTED') return { source: 'unavailable', reason: e.message };
      throw e;
    }
    // Point ancien sans cette route (404) : indisponible ; refus du jeton : erreur (compte à ressaisir).
    if (res.status === 404) return { source: 'unavailable', reason: 'Historique du point non proposé par cette version du point.' };
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder().decode(res.body));
    } catch {
      // Corps non-JSON (point tronqué ou intermédiaire) : indisponible, jamais une erreur brute.
      return { source: 'unavailable', reason: 'Réponse d’historique du point illisible.' };
    }
    const parsed = remoteHistoryResponseSchema.safeParse(raw);
    if (!parsed.success) return { source: 'unavailable', reason: 'Réponse d’historique du point illisible.' };
    return { source: 'point', fetchedAt: parsed.data.fetchedAt, events: parsed.data.events as unknown as HistoryEvent[], nextBefore: parsed.data.nextBefore };
  }

  /**
   * Contenu géré à la demande (`sync.fetchContent`, REP-20261009-2230 §3 ; « Récupérer » des pièces jointes
   * indisponibles) : réservé au compte qui **lit** le contenu (`contentReadableByDesignation`, décidé avant le magasin et
   * avant toute requête ; sinon `NOT_FOUND`, même message qu'un contenu absent du point) ; déjà au magasin — `present`
   * **sans aucune demande** ; sinon `GET /v1/contents/<empreinte>`
   * en flux vers un temporaire, taille et empreinte vérifiées, rangé au magasin de l'espace — `fetched`.
   * `NOT_FOUND` pour `404`/`410` du point ; erreurs lisibles sans point ni jeton (`tokenFor`), transport
   * `UNSUPPORTED` (`pointRequest`), contenu non conforme `VALIDATION` — jamais un fichier tronqué au magasin.
   */
  async fetchContent(params: { sha256: string; size: number }): Promise<{ state: 'present' | 'fetched' }> {
    this.requireTeam();
    this.requireTokenHolder();
    const ref = fileRefSchema.parse({ sha256: params.sha256, size: params.size, fileName: 'contenu' });
    if (!this.files) throw new PosError('INTERNAL', 'Magasin des contenus non branché : récupération impossible.');
    // Décision de lecture d'abord (SD-CONTENUS-EMPREINTE, CH-299) : avant le magasin et avant toute requête, le compte choisi
    // doit lire en entier un projet dont une ligne gérée désigne l'empreinte (ou la ligne est de portée espace). Sinon le
    // refus du contenu absent du point, mot pour mot, que le contenu soit au magasin de ce poste ou non : jamais un signe
    // d'existence. Décision sans trace (`entireProjectsNow`).
    const entire = await this.entireProjectsNow();
    if (!contentReadableByDesignation(this.s.db, this.modules, ref.sha256, (projectId) => entire.has(projectId))) {
      throw new PosError('NOT_FOUND', 'Contenu absent du point (jamais déposé, ou retiré).');
    }
    if (this.files.has(ref)) return { state: 'present' };
    const token = this.tokenFor();
    const managed = new ManagedFiles(
      this.s,
      this.modules,
      (method, sha256, projectId, body, sink, space) =>
        this.pointRequest(method, contentPath(sha256, space ? SPACE_SCOPE : projectId), token, body, { timeoutMs: 120_000, maxBytes: CONTENT_MAX_BYTES + 64 * 1024 }, sink),
      this.files,
    );
    const { res, staged } = await managed.fetchToStore(ref, null);
    if (staged) return { state: 'fetched' };
    if (res.status === 404 || res.status === CONTENT_GONE_STATUS) throw new PosError('NOT_FOUND', 'Contenu absent du point (jamais déposé, ou retiré).');
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    throw new PosError('VALIDATION', 'Contenu reçu du point non conforme (taille ou empreinte différentes de la référence) : rien n’est rangé.');
  }

  /**
   * Pièce jointe d'une **copie de réunion** détenue (`sync.fetchCopyAttachment`, REP-20261009-2230 §4 ; « Ouvrir »
   * et « Récupérer » de la vue invitée). Seule une pièce **listée** par la copie est demandée — une pièce non
   * listée est refusée `NOT_FOUND` sans aucune demande au point. Règle d'attribution des copies (M109-1b,
   * `requireTokenHolder`) : le titulaire du jeton seulement — un autre compte choisi sur ce poste : `FORBIDDEN`.
   * Cache propre au poste (`files/.copies/meeting-<copie>/<pièce>-<nom assaini>`, dossier déclaré
   * `stationFileDirs` — jamais transporté par la synchronisation ; une sauvegarde de l'espace le porte comme le
   * reste de `files/`) : un fichier déjà en cache s'ouvre hors ligne ; une nouvelle demande hors ligne répond
   * l'erreur de transport lisible. Une copie retirée ou remplacée sans la pièce purge son cache
   * (`purgeCopyAttachmentCache`, appelé du tirage).
   */
  async fetchCopyAttachment(params: { copyKind: 'meeting'; copyId: string; attachmentId: string }): Promise<{ absolutePath: string }> {
    this.requireTeam();
    this.requireTokenHolder();
    const doc = this.heldMeetingCopy(params.copyId);
    if (!doc) throw new PosError('NOT_FOUND', 'Aucune copie de cette réunion n’est remise à ce poste.');
    const att = doc.attachments.find((a) => a.id === params.attachmentId);
    if (!att) throw new PosError('NOT_FOUND', 'Cette pièce n’est pas listée par la copie détenue : rien n’est demandé au point.');
    const cacheFile = this.copyAttachmentPath(doc.meetingId, att.id, att.fileName);
    const dir = dirname(cacheFile);
    const prefix = `${safeCacheSegment(att.id)}-`;
    // Cache valide (taille **et empreinte** conformes à la copie détenue — revue du 2026-10-14 zone 2 m3 : une pièce
    // remplacée par une autre de même taille n'est plus servie depuis l'ancien fichier) : ouverture hors ligne,
    // jamais de demande. L'usage est horodaté (mtime) : l'éviction au quota retire les pièces les plus anciennement
    // servies (CH-56).
    try {
      if (existsSync(cacheFile) && statSync(cacheFile).size === att.size && (await sha256File(cacheFile)) === att.sha256) {
        try {
          utimesSync(cacheFile, new Date(), new Date());
        } catch {
          /* horodatage impossible (verrouillage) : le hit sert quand même */
        }
        return { absolutePath: cacheFile };
      }
      // Pièce renommée entre deux remises (même identifiant, autre nom) : ses fichiers sous l'ancien nom sont des
      // reliquats, retirés avant la récupération — le cache d'une pièce n'a jamais qu'un fichier.
      for (const name of readdirSync(dir)) {
        if (name.startsWith(prefix)) {
          try {
            unlinkSync(join(dir, name));
          } catch {
            /* occupé : rattrapé par la purge ou la demande suivante */
          }
        }
      }
    } catch {
      /* dossier absent ou cache illisible : récupération */
    }
    const token = this.tokenFor();
    mkdirSync(dir, { recursive: true });
    // Quota du dossier (CH-56) : avant la récupération, les pièces les moins récemment servies partent jusqu'à
    // ce que la nouvelle tienne — tout fichier du cache est re-téléchargeable auprès du point, jamais perdu.
    this.evictCopiesCache(att.size);
    const tmp = join(dir, `.reception-${newId()}`);
    const fd = openSync(tmp, 'w');
    const hash = createHash('sha256');
    let received = 0;
    try {
      const res = await this.pointRequest(
        'GET',
        `${CONTENT_ROUTE_PREFIX}${att.sha256}`,
        token,
        undefined,
        { timeoutMs: 120_000, maxBytes: CONTENT_MAX_BYTES + 64 * 1024 },
        (chunk) => {
          received += chunk.byteLength;
          hash.update(chunk);
          writeSync(fd, chunk);
        },
      );
      // Le corps d'erreur a transité par le même `sink` (statut fait foi ; le temporaire est retiré en `finally`).
      if (res.status === 404 || res.status === CONTENT_GONE_STATUS) throw new PosError('NOT_FOUND', 'Pièce jointe absente du point (retirée, ou jamais déposée).');
      if (res.status !== 200) throw this.pointError(res.status, new Uint8Array());
      if (received !== att.size || hash.digest('hex') !== att.sha256) throw new PosError('VALIDATION', 'Pièce reçue non conforme (taille ou empreinte différentes de la copie) : rien n’est rangé.');
      closeSync(fd);
      renameSync(tmp, cacheFile);
      return { absolutePath: cacheFile };
    } finally {
      try {
        closeSync(fd);
      } catch {
        /* descripteur déjà fermé */
      }
      try {
        unlinkSync(tmp);
      } catch {
        /* temporaire déjà rangé ou retiré */
      }
    }
  }

  /**
   * Règle de compte des lectures à la demande auprès du point (REP-20261009-2230 §2 « titulaire du jeton ou aucun
   * compte choisi », §3 « même règle de compte » ; attribution M109-1b, même décision que `meetings.guestCopies`) :
   * le compte choisi sur ce poste doit être le titulaire du jeton (`token_account`, compte de l'inscription
   * confirmée par le point) — ou aucun compte n'est choisi (auteur = profil du poste). Un autre compte de
   * l'espace choisi est refusé `FORBIDDEN` : ces lectures se font sous l'identité du titulaire, jamais sous un
   * compte dont ce poste n'a pas le jeton. Titulaire non encore confirmé (`token_account` absent) : pas de refus
   * ici — `tokenFor` refuse d'abord toute demande sans jeton, et le point tranche au moment de la requête.
   */
  private requireTokenHolder(): void {
    const holder = this.s.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'token_account'`);
    const holderId = holder ? ((JSON.parse(holder.value) as { id?: string } | null)?.id ?? null) : null;
    if (holderId !== null && holderId !== this.s.actor.id && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM access_accounts WHERE id = ?', this.s.actor.id)) {
      throw new PosError('FORBIDDEN', 'Le compte choisi sur ce poste n’est pas le titulaire du jeton de ce poste : cette récupération se fait sous l’identité du titulaire. Choisissez ce compte, ou aucun compte.');
    }
  }

  /**
   * Copie `meeting` détenue par ce poste (règle d'attribution déjà appliquée par `requireTokenHolder`) : la ligne
   * `sync_copy_documents` est relue et validée par le contrat ; une ligne illisible ou qui ne s'accorde pas à sa
   * clé refuse la lecture (`INTERNAL`, comme `meetings.guestCopies`). `null` : aucune copie de cet identifiant.
   */
  private heldMeetingCopy(copyId: string): GuestMeetingDocument | null {
    const row = this.s.db.get<{ document: string }>(`SELECT document FROM sync_copy_documents WHERE kind = 'meeting' AND id = ?`, copyId);
    if (!row) return null;
    let doc: GuestMeetingDocument;
    try {
      doc = guestMeetingDocumentSchema.parse(JSON.parse(row.document));
    } catch {
      throw new PosError('INTERNAL', `Une copie de réunion reçue est illisible sur ce poste (${copyId}).`, { meetingId: copyId });
    }
    if (doc.meetingId !== copyId) throw new PosError('INTERNAL', `Une copie de réunion reçue est illisible sur ce poste (${copyId}).`, { meetingId: copyId });
    return doc;
  }

  /**
   * Chemin du cache d'une pièce de copie de réunion : `files/.copies/meeting-<copie>/<pièce>-<nom assaini>`.
   * `meetingId` et `attachmentId` viennent d'un document servi par le point ou de l'appelant — jamais de confiance :
   * `safeCacheSegment` retire tout séparateur et tout point, un identifiant hostile ne peut ni traverser ni
   * désigner un autre dossier. Le nom affiché est assaini (jamais de `..`, de séparateur, de caractère réservé ni
   * de point final) ; l'identifiant de la pièce préfixe le nom — deux pièces homonymes ne partagent jamais un
   * fichier.
   */
  private copyAttachmentPath(meetingId: string, attachmentId: string, fileName: string): string {
    const safe = fileName
      .normalize('NFKC')
      .replace(/[<>:"\/\\|?*\u0000-\u001F]/g, '_')
      .replace(/\.{2,}/g, '_')
      .replace(/^[. ]+/, '')
      .replace(/[. ]+$/, '')
      .slice(0, 80);
    const name = safe || 'piece-jointe';
    return join(workspacePaths(this.s.info.directory).files, '.copies', `meeting-${safeCacheSegment(meetingId)}`, `${safeCacheSegment(attachmentId)}-${name}`);
  }

  /**
   * Purge du cache des pièces d'une copie de réunion (`applyCopyDocuments`, §4) : `kept === null` — copie
   * retirée, tout le dossier part ; sinon les fichiers dont la pièce n'est plus listée par la nouvelle copie.
   * Le nom en cache commence par l'identifiant assaini de la pièce suivi de `-` — l'identifiant contient
   * lui-même des `-`, la comparaison porte donc sur le préfixe entier, jamais sur un segment tronqué. Jamais
   * d'erreur remontée : un cache impossible à retirer est réessayé à la prochaine purge (le document de copie,
   * lui, est déjà remplacé — la pièce non listée n'est plus récupérable, le reliquat ne sert rien).
   */
  /**
   * Quota du dossier `.copies` (CH-56) : borne `readCopiesCacheMaxBytes()` ; avant l'écriture d'une pièce de
   * `incomingBytes`, les fichiers du cache les moins récemment servis (mtime — horodaté à chaque hit) sont
   * retirés jusqu'à ce que la nouvelle pièce tienne. Jamais d'éviction pendant une écriture (`.reception-*`
   * ignorés), jamais hors de `.copies`, jamais d'erreur remontée : un fichier impossible à retirer (verrou)
   * est sauté, la borne se rattrapera à la prochaine récupération. Une pièce évincée se re-télécharge
   * proprement auprès du point — rien n'est perdu.
   */
  private evictCopiesCache(incomingBytes: number): void {
    const root = join(workspacePaths(this.s.info.directory).files, '.copies');
    const files: { path: string; size: number; mtimeMs: number }[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        try {
          const st = statSync(p);
          if (st.isDirectory()) walk(p);
          else if (!name.startsWith('.reception-')) files.push({ path: p, size: st.size, mtimeMs: st.mtimeMs });
        } catch {
          /* entrée mouvante : ignorée */
        }
      }
    };
    try {
      walk(root);
    } catch {
      return;
    }
    const quota = readCopiesCacheMaxBytes();
    let used = files.reduce((n, f) => n + f.size, 0);
    if (used + incomingBytes <= quota) return;
    files.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const f of files) {
      if (used + incomingBytes <= quota) break;
      try {
        unlinkSync(f.path);
        used -= f.size;
      } catch {
        /* occupé : le suivant est tenté */
      }
    }
  }

  private purgeCopyAttachmentCache(meetingId: string, kept: ReadonlySet<string> | null): void {
    const dir = join(workspacePaths(this.s.info.directory).files, '.copies', `meeting-${safeCacheSegment(meetingId)}`);
    try {
      if (kept === null) {
        rmSync(dir, { recursive: true, force: true });
        return;
      }
      const prefixes = [...kept].map((id) => `${safeCacheSegment(id)}-`);
      for (const name of readdirSync(dir)) {
        if (!prefixes.some((p) => name.startsWith(p))) rmSync(join(dir, name), { force: true });
      }
    } catch {
      /* dossier absent ou occupé : rien à purger maintenant */
    }
  }

  /**
   * Opérations en attente réappliquées dans la copie réalignée (R-48, lot L2-c, §B.1) : leur effet local manquait à
   * l'état réduit du point — rejouées dans l'ordre du journal, sous leur compte auteur, identifiants imposés. Déjà
   * présente (tous les `createdIds` dans la copie : envoyée et acceptée pendant le cycle, ou effet servi) : rien à
   * rejouer. Échec : marque « à appliquer au retour » (`reason = 'at-return'`, exception à la règle de saut du
   * tirage), gardée « à envoyer » — le point la fait venir puis l'effet s'applique à sa remise. Jamais une perte
   * silencieuse : une opération qui n'a pu être ni rejouée ni gardée est dite dans le bilan.
   * Les écritures de `JUDGED_AT_REAPPLY` sont rejouées sans `source` (rejeu local, le juge de leur module décide sur la
   * copie réalignée) ; refusées, elles suivent le même chemin « à appliquer au retour » : jamais appliquées ici, gardées
   * « à envoyer », et c'est le point qui les refuse à l'envoi.
   */
  async reapplyAfterRealign(): Promise<{ applied: number; atReturn: number; present: number }> {
    const out = { applied: 0, atReturn: 0, present: 0 };
    if (!this.replay) return out;
    // Écriture renvoyable dont le réalignement a retiré l'effet (`effect_absent`, T1c, D-SD-9 A), renvoyée depuis : jamais
    // rejouée ici — son effet n'est appliqué que si le point la sert au tirage (une valeur plus récente de l'équipe n'est
    // jamais écrasée sur ce poste).
    const rows = this.s.db
      .all<{ id: string; method: string; params: string | null; created_ids: string; account_id: string; account_name: string; at: string; reason: string | null; effect_absent?: number | null }>(`SELECT * FROM sync_ops WHERE state = 'pending' ORDER BY local_seq`)
      .filter((r) => !r.effect_absent);
    const idTables = this.idKeyedTables();
    const markAtReturn = (id: string, error: { code: string; message: string }): void => {
      out.atReturn += 1;
      this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET reason = 'at-return', error = ?, updated_at = ? WHERE id = ?`, JSON.stringify(error), new Date().toISOString(), id));
    };
    for (const r of rows) {
      let createdIds: string[] = [];
      try {
        createdIds = (JSON.parse(r.created_ids) as unknown[]).filter((x): x is string => typeof x === 'string');
      } catch {
        /* `createdIds` illisible : rejeu sans identifiants imposés */
      }
      if (createdIds.length > 0 && createdIds.every((id) => idTables.some((t) => this.s.db.get(`SELECT 1 AS x FROM ${quoteIdent(t)} WHERE id = ?`, id)))) {
        // Effet déjà présent dans la copie : une marque « à appliquer au retour » d'un passage précédent (ou posée
        // à l'ouverture par la reprise L2-g) est tenue — effacée, jamais un rejeu redondant au retour du point.
        if (r.reason === 'at-return') this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET reason = NULL, error = NULL, updated_at = ? WHERE id = ? AND reason = 'at-return'`, new Date().toISOString(), r.id));
        out.present += 1;
        continue;
      }
      // Chaque opération est gardée pour soi (revue CTRL nº7, D2) : un paramètre illisible ou un rejeu qui
      // échoue en dehors de son résultat ne doit ni casser la boucle ni laisser la ligne sans marque — la
      // règle « connue » la sauterait au retour et son effet serait perdu en silence.
      let params: unknown = null;
      try {
        params = r.params === null ? null : JSON.parse(r.params);
      } catch (e) {
        markAtReturn(r.id, { code: 'VALIDATION', message: `Paramètres de l’opération illisibles (${e instanceof Error ? e.message : String(e)}).` });
        continue;
      }
      try {
        // Une écriture en attente n'a jamais été acceptée par le point : celles de `JUDGED_AT_REAPPLY` sont rejouées sans `source` (le juge décide) ; les autres restent
        // « reçues ». Deux requêtes écrites champ par champ (contrôles statiques des appels de rejeu : `rejeu-auteur-reserve`, `contrat-k14-rejeu`).
        const res = JUDGED_AT_REAPPLY.has(r.method)
          ? await this.replay({ id: r.id, method: r.method, params, createdIds, accountId: r.account_id, accountName: r.account_name, at: r.at })
          : await this.replay({ id: r.id, method: r.method, params, createdIds, accountId: r.account_id, accountName: r.account_name, at: r.at, source: 'received' });
        if (!res.ok) {
          markAtReturn(r.id, { code: res.error.code, message: res.error.message });
          continue;
        }
      } catch (e) {
        markAtReturn(r.id, { code: 'INTERNAL', message: `Rejeu interrompu après réalignement (${e instanceof Error ? e.message : String(e)}).` });
        continue;
      }
      // Rejouée : « à appliquer au retour » déjà tenue — une marque d'un échec antérieur ne survit pas.
      if (r.reason === 'at-return') this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET reason = NULL, error = NULL, updated_at = ? WHERE id = ? AND reason = 'at-return'`, new Date().toISOString(), r.id));
      out.applied += 1;
    }
    return out;
  }

  /** Tables de l'espace ayant une colonne `id` (recherche générique d'un objet déjà présent dans la copie). */
  private idKeyedTables(): string[] {
    return this.s.db
      .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND lower(substr(name, 1, 7)) <> 'sqlite_'`)
      .filter((t) => this.s.db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t.name).some((c) => c.name === 'id'))
      .map((t) => t.name);
  }

  /**
   * Inscription de ce poste (D3-1) : le point attribue le nœud, gardé dans le coffre du poste, lié à l'adresse. Permise
   * au poste d'origine (point vide) ou à un espace obtenu par `sync.join` (même numéro d'ordre), ou à un poste déjà
   * synchronisé (réinscription : nouveau nœud ; les opérations en attente de l'ancien nœud ne sont jamais renvoyées en
   * silence).
   */
  async register(opts: { confirm?: boolean } = {}): Promise<SyncStatus> {
    return this.changingLink(LINK_CHANGES.register, () => this.registerNode(opts));
  }

  /**
   * Changement du lien de ce poste au point (`LINK_CHANGES`) : refusé pendant un cycle de cet espace ou pendant un autre
   * changement ; sinon la garde est tenue jusqu'à sa fin — un cycle demandé entre-temps est refusé (`syncNow`). Vérifié
   * avant tout échange avec le point : un refus ne change rien.
   */
  private async changingLink<T>(change: (typeof LINK_CHANGES)[keyof typeof LINK_CHANGES], run: () => Promise<T>): Promise<T> {
    const directory = this.s.info.directory;
    if (this.syncCycles.has(directory)) throw syncRunningRefusal(change);
    const key = linkChangeKey(directory);
    if (this.syncCycles.has(key)) throw new PosError('CONFLICT', `${LINK_CHANGE_RUNNING} : attendez sa fin avant ${change} (rien n’est changé).`);
    this.syncCycles.add(key);
    try {
      return await run();
    } finally {
      this.syncCycles.delete(key);
    }
  }

  private async registerNode(opts: { confirm?: boolean }): Promise<SyncStatus> {
    this.requireTeam();
    if (!this.secrets.available()) throw new PosError('UNSUPPORTED', 'Coffre du poste indisponible : le nœud de ce poste ne peut pas être gardé ; inscription impossible.');
    // Réinscription d'un poste inscrit dont le nœud est lisible (revue LK3-9) : jamais sans confirmation explicite.
    const current = this.node();
    if (current.state === 'registered' && !opts.confirm) {
      throw new PosError(
        'VALIDATION',
        `Ce poste est déjà inscrit au point (nœud ${current.node}). Une réinscription lui attribue un nouveau nœud : ses opérations en attente passent « ancien nœud » et ne sont renvoyées que sur demande. Confirmez la réinscription.`,
      );
    }
    const token = this.tokenFor();
    // Autre point à cette adresse (point réinstallé sans son fichier d'identité, ou autre point ; V2-7) : identité lue
    // **sans jeton** avant l'inscription — aucun nœud attribué par l'autre point, jeton jamais présenté. Même garde que
    // plus bas pour un point qui ne répond pas à l'identité.
    const pointBefore = this.point();
    const leftBefore = this.stateGet('point_id') === null ? this.stateGet('left_point_id') : null;
    const knownBefore = this.stateGet('point_id') ?? leftBefore;
    if (pointBefore && knownBefore !== null && this.stateGet('last_seq') !== null) {
      const seen = await this.identityAt(checkPointEndpoint(pointBefore.url).url ?? pointBefore.url, pointBefore.certificate_sha256);
      if (seen && seen !== knownBefore) throw new PosError('VALIDATION', `${leftBefore !== null ? LEFT_POINT_MESSAGE : OTHER_POINT_MESSAGE} Rien n’a été envoyé à ce point.`);
    }
    // Protocole 2 exigé (L2-a) : santé lue avant l'inscription — un point « project-os-sync/1 » ne sert pas le tirage
    // scopé ; un nœud inscrit auprès de lui ne pourrait pas synchroniser. Même refus que `syncNow`.
    await this.assertPointV2(token);
    // Compte choisi sur ce poste, vérifié par le point avant d'attribuer un nœud (LK4-8) ; sans compte choisi (juste
    // après `sync.join`), le jeton seul décide.
    const chosen = this.s.db.get<{ id: string; name: string }>('SELECT id, name FROM access_accounts WHERE id = ?', this.s.actor.id);
    const res = await this.pointRequest('POST', '/v1/register', token, chosen ? { expectedAccountId: chosen.id } : {});
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    // Échéance du jeton servie en en-tête (CH-97) : apprise dès l'inscription — la décision de renouvellement du
    // premier cycle la trouve déjà posée.
    this.noteTokenLifetime(res.headers);
    const r = registerResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
    const lastSeq = this.stateGet('last_seq');
    if (lastSeq === null && r.seq > 0) {
      throw new PosError(
        'VALIDATION',
        `Le point a déjà reçu ${plural(r.seq, 'opération', 'opérations')} : cet espace ne correspond plus à son état. Vos saisies non envoyées restent dans cet espace, intact sur ce poste. Pour reprendre l’état du point : assistant « Rejoindre une équipe » (section « Mise en place de l’équipe », ou accueil sans espace ouvert), dans un dossier nouveau.`,
      );
    }
    // Compte choisi sur ce poste ≠ titulaire du jeton (revue LK3-9) : seul le titulaire inscrit le poste. Sans compte
    // choisi (juste après `sync.join`), le jeton seul décide. Le choix du compte n'est pas authentifié (LIMIT_NOTICE).
    if (chosen && chosen.id !== r.accountId) {
      throw new PosError(
        'FORBIDDEN',
        `Le jeton de ce poste appartient au compte « ${r.accountName} » ; le compte choisi sur ce poste est « ${chosen.name} » : seul le titulaire du jeton inscrit ce poste. Choisissez ce compte, ou saisissez votre propre jeton.`,
      );
    }
    // Autre point que celui de ce poste (AUD-7) : le curseur de réception d'un point ne vaut pas pour un autre ; l'inscrire
    // ferait ne jamais recevoir ses premières opérations. Refusé comme `movePoint` ; rejoindre l'espace depuis son état.
    const leftPoint = this.stateGet('point_id') === null ? this.stateGet('left_point_id') : null;
    const knownPoint = this.stateGet('point_id') ?? leftPoint;
    if (lastSeq !== null && knownPoint !== null && r.pointId && r.pointId !== knownPoint) {
      throw new PosError('VALIDATION', leftPoint !== null ? LEFT_POINT_MESSAGE : `${OTHER_POINT_MESSAGE} Ce point a déjà attribué un nœud à ce poste avec le jeton saisi (celui de ce point) : au retour sur le point d’origine, ressaisissez le jeton de ce compte.`);
    }
    const concordant = lastSeq === null;
    if (concordant) this.assertConcordance(r.lastEventId, r.replicated);
    const p = this.point()!;
    const since = new Date().toISOString();
    // Titulaire gardé avec le nœud dans le coffre (revue MC32-K-1) : compte confirmé par le point et empreinte du jeton
    // employé (coffre du poste seulement, jamais dans l'espace, une sauvegarde ou l'historique) ; coffre et titulaire ne
    // divergent plus, même après une restauration dans le même dossier.
    this.secrets.set(this.nodeKey, bindSecret(JSON.stringify({ node: r.node, since, accountId: r.accountId, tokenSha: tokenDigest(token) }), originOf(p.url)!));
    this.nodeCache = null;
    this.s.tx(() => {
      if (r.pointId) {
        this.stateSet('point_id', r.pointId);
        this.s.db.run(`DELETE FROM sync_state WHERE key = 'left_point_id'`);
      }
      if (lastSeq === null) this.stateSet('last_seq', String(r.seq));
      this.stateSet('token_account', JSON.stringify({ id: r.accountId, name: r.accountName }));
      // Titulaire confirmé par le point (MC31-K14C-1).
      this.s.db.run(`DELETE FROM sync_state WHERE key = 'token_holder_unconfirmed'`);
      // Portée servie enregistrée sous un AUTRE compte (réinscription sans nouvelle jonction, revue de cohérence L1) :
      // périmée — elle décrit la copie reçue pour l'ancien compte ; effacée comme à `leave()` ou au changement de
      // copie (`ensureCopy`). Une jonction la réécrit (`noteServedScope`).
      const servedScope = this.stateGet('served_scope');
      if (servedScope !== null) {
        let servedAccount: unknown = undefined;
        try {
          servedAccount = (JSON.parse(servedScope) as { accountId?: unknown }).accountId;
        } catch {
          /* valeur illisible : périmée de même */
        }
        if (servedAccount !== r.accountId) this.s.db.run(`DELETE FROM sync_state WHERE key = 'served_scope'`);
      }
      this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'old-node', updated_at = ? WHERE state = 'pending' AND node IS NOT ? `, since, r.node);
      // Inscription d'origine concordante (revue LK3-4) : les écritures « poste non inscrit » sont déjà dans l'état
      // initial du point (mêmes tables répliquées) ; elles sont closes, jamais renvoyées.
      if (concordant) this.s.db.run(`UPDATE sync_ops SET reason = 'in-point-state', updated_at = ? WHERE state = 'local' AND reason = 'not-registered'`, since);
    });
    return this.status();
  }

  /**
   * Concordance du poste d'origine avec l'état initial du point (revues M3-K-6, LK3-3), **fondée sur les écritures
   * répliquées** : le contenu des tables `replicatedTables` déclarées par les modules doit être le même ici et au point
   * (empreintes). Une écriture propre au poste (export, secret, choix du compte…) ne fait donc jamais refuser. Sinon
   * l'inscription est refusée, en mots ; les tables différentes et les écritures faites après le dernier événement du point sont nommées dans les détails.
   */
  private assertConcordance(lastEventId: string | null, pointTables: Record<string, string>): void {
    const differing = differingTables(replicatedFingerprints(this.s.db, this.modules), pointTables);
    if (!differing.length) return;
    const ref = lastEventId ? this.s.db.get<{ seq: number }>('SELECT seq FROM events WHERE id = ?', lastEventId) : { seq: 0 };
    if (!ref) {
      // Message en mots (W4-2, equipe-3) : les tables restent dans les détails, pour l'assistance.
      throw new PosError('VALIDATION', `Cet espace ne correspond pas à l’état initial du point : le dernier événement du point est introuvable ici (copie plus ancienne de cet espace, ou archive d’une autre copie) : inscription refusée. ${this.refusalGesture()}`, { differingTables: differing });
    }
    const after = this.s.db
      .all<{ action: string; entity_id: string; entity_kind: string }>('SELECT action, entity_id, entity_kind FROM events WHERE seq > ? ORDER BY seq', ref.seq)
      // Historique propre au poste : actions du poste et genres `stationEventKinds` (K14L-16), jamais comptés.
      .filter((e) => !isStationHistory(e, new Set(stationDataOf(this.modules).eventKinds)));
    throw new PosError(
      'VALIDATION',
      `${plural(after.length, 'écriture faite', 'écritures faites')} sur ce poste après l’état initial du point ${after.length > 1 ? 'ne sont pas' : 'n’est pas'} au point (comptes, rôles, projets ou autres données créés depuis le lancement du point) : inscription refusée pour ne pas les perdre. ${this.refusalGesture()}`,
      // Écritures nommées dans les détails (W4-2, equipe-4 ; levée M3-K-6) : action et élément touché, vingt au plus.
      { writesAfterPointState: after.length, writes: after.slice(0, 20).map((e) => `${e.action} (${e.entity_kind} ${e.entity_id})`), differingTables: differing },
    );
  }

  /** Le point de ce poste existe-t-il ici (point lancé par « Point sur ce poste ») ? Table propre au poste du module d'hébergement. */
  private pointIsOnThisStation(): boolean {
    try {
      return this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM hosting_local_point')!.n > 0;
    } catch {
      return false; // module d'hébergement absent : le point n'est pas sur ce poste
    }
  }

  /**
   * Geste proposé à une personne dont l'inscription est refusée (W4-2, equipe-1) : il dépend d'où est le point. Sur ce
   * poste : l'oublier puis le recréer, et refaire l'adresse et les jetons (un point recréé reçoit une autre adresse et un
   * autre jeton d'amorçage). Ailleurs (serveur du réseau, nuage, autre poste) : « Point sur ce poste » n'y peut rien ;
   * la personne qui l'héberge refait l'état initial. Dans les deux cas, rejoindre l'espace depuis l'état du point reste dit.
   */
  private refusalGesture(): string {
    const general = 'Sinon, rejoignez l’espace depuis l’état du point (les écritures de ce poste ne seront alors pas reprises).';
    if (this.pointIsOnThisStation()) {
      return `Dans « Point sur ce poste », arrêtez le point, choisissez « Oublier ce point », puis créez-le de nouveau avec un dossier neuf : il repartira de l’état actuel de l’espace. Ensuite, dans « Mise en place de l’équipe », enregistrez la nouvelle adresse et émettez de nouveau les jetons des comptes, avant d’inscrire ce poste. ${general}`;
    }
    return `Le point n’est pas sur ce poste : faites refaire l’état initial du point, à partir d’une sauvegarde actuelle de cet espace, par la personne qui héberge le point ; elle vous donnera la nouvelle adresse et un nouveau jeton. ${general}`;
  }

  /**
   * Après une restauration par `sync.join` : numéro d'ordre de l'état reçu. Les données propres au poste (tables et
   * dossiers déclarés par tous les modules, `sync_*` compris) ont été retirées avant l'ouverture (`station.ts`, LK3-7).
   */
  prepareJoined(seq: number): void {
    this.s.tx(() => {
      this.stateSet('last_seq', String(seq));
      this.stateSet('joined_seq', String(seq));
      // Nouvelle copie (L2-b) : un éventuel signal de portée de l'ancienne copie ne la concerne plus — tout repart de
      // la portée servie par cette jonction (`noteServedScope`).
      this.s.db.run(`DELETE FROM sync_state WHERE key IN ('scope_changed', 'needs_realign', 'realign_requested')`);
    });
  }

  /**
   * Portée de l'état servi au poste qui rejoint (R-48, ADR-K11 §A.6 ; lot L1) : appelée par `sync.join` après
   * l'inscription confirmée. Le compte est le titulaire du jeton confirmé par le point ; les projets sont ceux gardés
   * dans la copie reçue — une copie réduite contient exactement les projets lus par le compte (table `projects`,
   * portée `project` sur sa clé) ; `reduced` dit que le point a posé l'en-tête `x-pos-reduced` (un point ancien
   * ignore `?reduced=1`, sert l'état complet : portée alors non réduite, `reduced` faux). Gardée dans `sync_state`
   * (propre au poste, effacée à chaque jonction) ; le tirage filtré par compte et le réalignement réduit s'en
   * serviront (suites de L1 et L2). Poste non inscrit : rien d'enregistré.
   */
  noteServedScope(reduced: boolean): void {
    const accountId = this.node().tokenAccountId;
    if (!accountId) return;
    const projects = this.s.db.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id);
    this.stateSet('served_scope', JSON.stringify({ accountId, projects, reduced }));
  }

  /* ------------------------------------------------------------ Lot L2 : protocole 2 et portée de la copie */

  /**
   * Santé du point lue et protocole 2 exigé (R-48, L2-a) — demande légère et gratuite, faite avant tout échange
   * coûteux (archive de `sync.join`) ou avant toute synchronisation (`syncNow`) : un point qui annonce encore
   * « project-os-sync/1 » est refusé, avec la version qu'il annonce dite, jamais « injoignable ».
   */
  private async assertPointV2(token: string): Promise<void> {
    const res = await this.pointRequest('GET', '/v1/health', token, undefined, { timeoutMs: 10_000, maxBytes: 16 * 1024 });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    let protocol: unknown = null;
    try {
      protocol = (JSON.parse(new TextDecoder().decode(res.body)) as { protocol?: unknown }).protocol;
    } catch {
      protocol = null;
    }
    if (protocol !== SYNC_PROTOCOL_V2) {
      throw new PosError(
        'UNSUPPORTED',
        `Protocole du point : « ${String(protocol ?? 'illisible').slice(0, 80)} » ; ce poste exige « ${SYNC_PROTOCOL_V2} ». Le point parle une version ancienne : mettez-le à jour ; la synchronisation est refusée, l’espace reste utilisable.`,
      );
    }
  }

  /** Projets présents dans la copie locale (témoin de la portée servie, extensions du tirage comprises). */
  private copyProjects(): Set<string> {
    return new Set(this.s.db.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id));
  }

  /**
   * Projets retirés de cette copie par un réalignement (trace `sync.realigned`, L2-d) et jamais revenus : la copie
   * courante borne l'ensemble — un projet regagné ensuite n'y est plus.
   */
  private absentProjects(): Set<string> {
    const out = new Set<string>();
    for (const r of this.s.db.all<{ data: string | null }>(`SELECT data FROM events WHERE action = 'sync.realigned'`)) {
      try {
        const d = JSON.parse(r.data ?? '{}') as { removed?: unknown };
        if (d && Array.isArray(d.removed)) for (const p of d.removed) if (typeof p === 'string') out.add(p);
      } catch {
        /* trace illisible : ignorée */
      }
    }
    const present = this.copyProjects();
    for (const p of present) out.delete(p);
    return out;
  }

  /** Borne du garde-fou d'envoi (L2-d) : `null` tant qu'aucun projet n'a été retiré de la copie. */
  private sendScopeGuard(): { absent: Set<string>; present: Set<string> } | null {
    const absent = this.absentProjects();
    return absent.size ? { absent, present: this.copyProjects() } : null;
  }

  /**
   * Objets désignés par une opération (mêmes sources que la preuve hors-portée du réalignement, `realign.ts` :
   * créés, révisés, paramètres textuels — un niveau d'objet inclus pour `scope.projectId` des accès).
   */
  private opCandidateIds(r: { created_ids: string; base_revs: string; params: string | null }): Set<string> {
    const out = new Set<string>();
    try {
      for (const id of JSON.parse(r.created_ids) as unknown[]) if (typeof id === 'string') out.add(id);
    } catch {
      /* json mal formé : ignoré */
    }
    try {
      const b = JSON.parse(r.base_revs) as Record<string, unknown> | null;
      if (b && typeof b === 'object') for (const id of Object.keys(b)) if (id.length <= ID_MAX_LENGTH) out.add(id);
    } catch {
      /* idem */
    }
    try {
      const p = r.params === null ? null : (JSON.parse(r.params) as Record<string, unknown> | null);
      if (p && typeof p === 'object') {
        for (const v of Object.values(p)) {
          if (typeof v === 'string' && v.length <= ID_MAX_LENGTH) out.add(v);
          else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
            for (const v2 of Object.values(v)) if (typeof v2 === 'string' && v2.length <= ID_MAX_LENGTH) out.add(v2);
          }
        }
      }
    } catch {
      /* idem */
    }
    return out;
  }

  /**
   * Écriture qui porte sur un projet retiré de la copie, sans objet gardé prouvable (L2-d, arbitrage 1) : jamais
   * envoyée — ni par `resend`, ni par un envoi ultérieur — elle est marquée `out-of-scope` au journal. Preuves de
   * garde (envoyable, le point décide) : projet présent, objet créé par une autre écriture encore « à envoyer »,
   * ligne résolue vers un projet présent. Objets neutres (identifiant non résolu, ligne de portée espace ou de
   * compte) : ne bloquent ni ne débloquent — une telle écriture sans preuve d'absence part, le point reste
   * l'autorité en cas de doute, jamais une perte silencieuse.
   */
  private opBearsOnlyOnAbsent(opId: string, r: { created_ids: string; base_revs: string; params: string | null }, guard: { absent: Set<string>; present: Set<string> } | null): boolean {
    if (!guard) return false;
    // Déjà revenue du point (`sync_received`, propre ou appliquée) : livrée — la retransmission après réponse
    // perdue est le chemin d'idempotence (P31-10), jamais une écriture nouvelle hors de portée ; le point déduplique.
    if (this.s.db.get('SELECT 1 AS x FROM sync_received WHERE id = ?', opId)) return false;
    const candidates = this.opCandidateIds(r);
    if (![...candidates].some((id) => guard.absent.has(id))) return false;
    // Objets créés par d'autres écritures encore « à envoyer » (création en route : le point les aura avant) — les
    // créés de l'opération jugée ne prouvent rien : l'opération porte sur son projet, pas sur ce qu'elle crée.
    const creating = new Set<string>();
    for (const o of this.s.db.all<{ id: string; created_ids: string }>(`SELECT id, created_ids FROM sync_ops WHERE state = 'pending'`)) {
      if (o.id === opId) continue;
      try {
        for (const v of JSON.parse(o.created_ids) as unknown[]) if (typeof v === 'string') creating.add(v);
      } catch {
        /* json mal formé : ignoré */
      }
    }
    const lookup = scopedLookup(this.s.db, this.modules);
    let onAbsent = false;
    for (const id of candidates) {
      if (guard.absent.has(id)) {
        onAbsent = true;
        continue;
      }
      if (guard.present.has(id) || creating.has(id)) return false;
      for (const [table, { scope, key }] of lookup) {
        for (const row of this.s.db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
          const scopes = rowScopesOf(this.s.db, scope, row);
          if (scopes === null) continue;
          if (scopes.some((sc) => sc.kind === 'project' && guard.present.has(sc.projectId))) return false;
          if (scopes.some((sc) => sc.kind === 'project' && !guard.present.has(sc.projectId))) onAbsent = true;
        }
      }
    }
    return onAbsent;
  }

  /**
   * Documents de copie du tirage (protocole 2, L2-f) : `copyDocument` est gardé ou remplacé entier par
   * (genre, identifiant), `withdraw` retire ; table propre au poste, lecture seule. Les copies de réunion sont
   * servies par le point depuis le lot L4.4 (`meetingCopies`, autorité) et lues par `meetings.listInvited` et
   * `meetings.getGuestCopy` (L4.5).
   *
   * Lot L5-2 (« remis avec extrémité », gel §D2/D3) : un document `link-end` n'est jamais rangé dans
   * `sync_copy_documents` — son genre n'y est pas admis (migration `sync.0014`, gelée) : il est posé
   * **directement** dans `links` + `link_ends` par écriture non captée (file `pending_link_ends`, vidée en fin de
   * tirage quand les objets reçus par le tirage lui-même sont posés) ; un `withdraw` `link-end` l'emporte sur une
   * remise encore en file du même lien puis retire la ligne `links` — l'extrémité part par CASCADE.
   */
  private applyCopyDocuments(copies: readonly CopyDocument[]): void {
    this.s.tx(() => {
      for (const c of copies) {
        if (c.kind === 'withdraw') {
          if (c.copyKind === 'link-end') {
            this.dropPendingLinkEnd(c.id);
            this.s.db.run(`DELETE FROM links WHERE id = ?`, c.id);
            continue;
          }
          this.s.db.run(`DELETE FROM sync_copy_documents WHERE kind = ? AND id = ?`, c.copyKind, c.id);
          // Cache des pièces de la copie retirée (REP-20261009-2230 §4) : tout le dossier de la copie part.
          if (c.copyKind === 'meeting') this.purgeCopyAttachmentCache(c.id, null);
        } else if (c.kind === 'link-end') {
          this.queueLinkEnd(c);
        } else {
          this.s.db.run(
            `INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (kind, id) DO UPDATE SET seq = excluded.seq, document = excluded.document, received_at = excluded.received_at`,
            c.kind,
            c.id,
            c.seq,
            JSON.stringify(c.document),
            new Date().toISOString(),
          );
          // Copie de réunion remplacée (§4) : le cache des pièces qui ne sont plus listées part — une pièce
          // toujours listée garde son fichier (ouverture hors ligne possible tant que la copie la liste).
          if (c.kind === 'meeting') this.purgeCopyAttachmentCache(c.id, new Set(c.document.attachments.map((a) => a.id)));
        }
      }
    });
  }

  /**
   * Documents `link-end` reçus et en attente de pose (`sync_state.pending_link_ends`, lot L5-2) : un document
   * n'est posé que si la ligne `links` tient ses clés étrangères dans la copie — projet du lien et objet source
   * présents (l'objet peut arriver par une opération du même tirage, rejouée après les copies). La file est
   * durable (propre au poste, effacée à la jonction), bornée par la file des liens servables ; vidée en fin de
   * tirage par `flushPendingLinkEnds`.
   */
  private pendingLinkEnds(): Extract<CopyDocument, { kind: 'link-end' }>[] {
    const raw = this.stateGet('pending_link_ends');
    if (!raw) return [];
    try {
      const v = JSON.parse(raw) as unknown;
      if (!Array.isArray(v)) return [];
      return v.filter((d): d is Extract<CopyDocument, { kind: 'link-end' }> => d !== null && typeof d === 'object' && (d as { kind?: unknown }).kind === 'link-end');
    } catch {
      return [];
    }
  }

  private writePendingLinkEnds(rest: readonly CopyDocument[]): void {
    if (!rest.length) this.s.db.run(`DELETE FROM sync_state WHERE key = 'pending_link_ends'`);
    else this.stateSet('pending_link_ends', JSON.stringify(rest));
  }

  /** Un document `link-end` remplace entier la remise en attente de même identifiant (même règle que la pose). */
  private queueLinkEnd(doc: Extract<CopyDocument, { kind: 'link-end' }>): void {
    this.writePendingLinkEnds([...this.pendingLinkEnds().filter((d) => d.id !== doc.id), doc]);
  }

  /** Un retrait `link-end` l'emporte sur toute remise encore en file du même lien. */
  private dropPendingLinkEnd(linkId: string): void {
    const pending = this.pendingLinkEnds();
    if (pending.some((d) => d.id === linkId)) this.writePendingLinkEnds(pending.filter((d) => d.id !== linkId));
  }

  /**
   * Pose des documents `link-end` en file (fin du tirage, lot L5-2 — gel §D3) : insertion directe **non captée**
   * de la ligne `links` et de son extrémité `link_ends` — jamais de rejeu `links.create` (l'objet cible n'a pas
   * d'existence dans la copie ; `items.get` échouerait) ; un document dont les clés étrangères ne tiennent pas
   * encore (projet du lien ou objet source absents) reste en file — l'objet arrive au tirage suivant ou au
   * réalignement, jamais de pose incomplète.
   */
  private flushPendingLinkEnds(): void {
    const pending = this.pendingLinkEnds();
    if (!pending.length) return;
    this.s.tx(() => {
      const rest: typeof pending = [];
      for (const doc of pending) {
        const { link, end } = doc.document;
        const ready =
          this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM projects WHERE id = ?`, link.projectId) !== undefined &&
          this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM items WHERE id = ?`, link.fromId) !== undefined;
        if (!ready) {
          rest.push(doc);
          continue;
        }
        this.s.db.run(
          `INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET project_id = excluded.project_id, from_id = excluded.from_id, to_id = excluded.to_id,
             kind = excluded.kind, created_at = excluded.created_at, created_by = excluded.created_by`,
          link.id,
          link.projectId,
          link.fromId,
          link.toId,
          link.kind,
          link.createdAt,
          link.createdBy,
        );
        this.s.db.run(
          `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (link_id) DO UPDATE SET item_id = excluded.item_id, project_id = excluded.project_id, ref = excluded.ref,
             title = excluded.title, state_label = excluded.state_label, category = excluded.category, deleted = excluded.deleted,
             computed_at = excluded.computed_at`,
          link.id,
          end.itemId,
          end.projectId,
          end.ref,
          end.title,
          end.stateLabel,
          end.category,
          end.deleted ? 1 : 0,
          end.computedAt,
        );
      }
      this.writePendingLinkEnds(rest);
    });
  }

  /** Portée servie enregistrée à la jonction (`served_scope`, L1) — `reduced` est ignoré par la comparaison. */
  private servedScopeStored(): { accountId: string; projects: string[] } | null {
    const raw = this.stateGet('served_scope');
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as { accountId?: unknown; projects?: unknown };
      if (typeof v.accountId !== 'string' || !Array.isArray(v.projects) || !v.projects.every((p) => typeof p === 'string')) return null;
      return { accountId: v.accountId, projects: v.projects as string[] };
    } catch {
      return null;
    }
  }

  /**
   * Garde-fou de la copie réduite (protocole 2, L2-b) : une opération tirée n'est rejouée que si **toutes** les
   * portées qu'elle porte tiennent dans la copie — `workspace` : toujours ; `account` : compte du jeton confirmé
   * (titulaire inconnu : le filtre du point fait seul foi — admission) ; `project` : projet dans la copie, ou qui y
   * entre par cette opération même (`createdIds` : `projects.create` le porte). Liste vide : « origine seule » (§A.5),
   * jamais remise — retenue ici aussi.
   */
  private admitPulledOp(op: PulledOpV2): boolean {
    if (!op.scopes.length) return false;
    const holder = this.node().tokenAccountId ?? null;
    const known = this.copyProjects();
    for (const id of op.createdIds) known.add(id);
    return op.scopes.every((s) => (s.kind === 'workspace' ? true : s.kind === 'account' ? holder === null || s.accountId === holder : known.has(s.projectId)));
  }

  /**
   * Projets **réels** de cette copie (table `projects`) que le compte choisi lit **en entier** — ce que le point sert
   * comme projets réels : `readableProjectsOf` du point, soit `accountReadsProject` (« Lire un projet » accordé par une
   * permission sans règle de portée « espace » ou « projet »). Chantier `realign-copie-chaque-cycle` (constat CS-1 des
   * relectures de la fiche `uc08-visibilite`).
   *
   * - **Décision sans trace** : lue dans l'aperçu des permissions du compte choisi (`access.myPermissions`, toujours
   *   permis, aucun refus inscrit), réception `entire` de chaque projet (`ProjectReach`, calcul partagé entre le poste
   *   et le point, ADR-K11 v4 §A.1 : même règle que `accountReadsProject`, essai d'équivalence dans
   *   `sync-portee-copie-stable.test.ts`). Jamais d'appel `projects.get` contrôlé : sur un projet listé en résumé
   *   projeté, il inscrivait un refus au Journal sous le nom du titulaire (CS-1 (b), (c)). Un seul aperçu, quel que soit
   *   le nombre de projets (et aucun appel `projects.list`).
   * - **Copies exclues** : un projet détenu seulement en copie partielle (`sync_copy_documents`) est ouvert en lecture
   *   sur ce poste par la permission dérivée « copie », mais le point ne le compte jamais dans la portée servie (règle B
   *   du lot L5-3) ni ne sert ses contenus partagés ; il est gouverné par son propre mécanisme (documents servis et
   *   retirés au tirage). L'aperçu ne décrit la réception que des projets réels ; le filtre par `projects` le garde.
   * - **Aperçu sans compte** (mode individuel, ou aucun compte choisi) : décision de « Lire un projet » sur l'espace —
   *   tous les projets réels en mode individuel (le propriétaire a toutes les capacités), aucun sans compte choisi.
   *
   * Lève si l'aperçu est illisible : l'appelant décide (comparaison sans conclusion, contenu non reçu à ce cycle).
   */
  private async entireProjectsNow(): Promise<Set<string>> {
    if (!this.topCall) throw new PosError('INTERNAL', 'Exécuteur des appels de premier niveau absent : lecture des projets non décidable.');
    const mine = (await this.topCall('access.myPermissions', {})) as {
      account?: { id: string } | null;
      capabilities?: { method: string; decision: string }[];
      reach?: { projectId: string | null; reach: string }[];
    };
    const real = this.copyProjects();
    if (!mine.account) {
      const decision = mine.capabilities?.find((x) => x.method === 'projects.get')?.decision;
      return decision === 'granted' || decision === 'always' ? real : new Set();
    }
    if (!Array.isArray(mine.reach)) throw new PosError('INTERNAL', 'Aperçu des permissions sans réception par projet : lecture des projets non décidable.');
    const out = new Set<string>();
    for (const e of mine.reach) if (e.reach === 'entire' && e.projectId !== null && real.has(e.projectId)) out.add(e.projectId);
    return out;
  }

  /**
   * Portée courante du titulaire du jeton sur ce poste (L2-b), comparée à la portée servie : projets réels de la copie
   * que le compte lit en entier (`entireProjectsNow` — décision sans trace, copies partielles exclues, comme la portée
   * servie du point). Seuls les projets réels de la copie sont candidats : la comparaison locale détecte la **perte**
   * d'un projet servi ; le **gain** d'un projet jamais servi en réel — projet absent du poste, ou détenu seulement en
   * copie partielle (la permission dérivée « copie » ne dit pas ici si la lecture est devenue entière) — est détecté par
   * le signal du point (`noteScopeChange`), qui fait foi. Avant ce correctif, les copies étaient comptées comme
   * « lues » : la comparaison voyait un gain à chaque synchronisation et le poste se réalignait à chaque cycle (CS-1 (a)).
   * `null` : la portée courante n'est pas décidable ici (autre compte choisi que le titulaire, exécuteur absent,
   * permissions illisibles) — la comparaison locale ne conclut pas, sans jamais inventer une perte ni un gain.
   */
  private async readableProjectsNow(accountId: string): Promise<Set<string> | null> {
    if (!this.topCall || accountId !== this.s.actor.id) return null;
    try {
      return await this.entireProjectsNow();
    } catch {
      /* permissions illisibles : portée courante inconnue — la comparaison locale ne conclut pas */
      return null;
    }
  }

  /**
   * Comparaison de la portée servie à cette copie et de la portée courante du compte (L2-b) — le déclencheur du
   * réalignement (L2-c, non fait ici) : le signal rendu par le point (`scopeChanged`) fait foi ; sans signal, la
   * comparaison locale porte sur la portée de la copie (projets présents, extensions du tirage et portée persistée à
   * la jonction comprises) contre celle que le compte lit. Différence : signal consigné dans `sync_state`
   * (`scope_changed`, idempotent — le même signal n'est jamais réécrit) et dans l'historique (`sync.scope_changed`),
   * et `needs_realign` posé ; retour à l'égalité : le signal est clos (`sync.scope_restored`) et l'indicateur retiré.
   * Rend : la dérive est ouverte (réalignement requis).
   */
  private async noteScopeChange(pointSignal: ScopeChanged | null): Promise<boolean> {
    const holder = this.node().tokenAccountId ?? null;
    let signal: { served: ServedScope; current: ServedScope; source: ScopeChangeRecord['source'] } | null = pointSignal
      ? { ...pointSignal, source: 'point' }
      : null;
    if (!signal && holder) {
      const served = new Set(this.copyProjects());
      const stored = this.servedScopeStored();
      if (stored?.accountId === holder) for (const p of stored.projects) served.add(p);
      const current = await this.readableProjectsNow(holder);
      if (current !== null && !(served.size === current.size && [...served].every((p) => current.has(p)))) {
        signal = {
          served: { accountId: holder, projects: [...served].sort() },
          current: { accountId: holder, projects: [...current].sort() },
          source: 'poste',
        };
      }
    }
    const open = this.openScopeChange();
    if (!signal) {
      if (open) this.closeScopeChange(open);
      // Demande du point (opération mixte, 9A) : gardée à part, la fermeture d'un signal de portée ne l'efface pas.
      return this.stateGet('needs_realign') === '1' || this.stateGet('realign_requested') === '1';
    }
    const unchanged =
      open !== null &&
      open.source === signal.source &&
      open.served.accountId === signal.served.accountId &&
      open.current.accountId === signal.current.accountId &&
      open.served.projects.join('') === [...signal.served.projects].sort().join('') &&
      open.current.projects.join('') === [...signal.current.projects].sort().join('');
    if (!unchanged) {
      const record: ScopeChangeRecord = {
        served: { accountId: signal.served.accountId, projects: [...signal.served.projects].sort() },
        current: { accountId: signal.current.accountId, projects: [...signal.current.projects].sort() },
        detectedAt: new Date().toISOString(),
        resolvedAt: null,
        source: signal.source,
      };
      this.s.tx(() => {
        this.stateSet('scope_changed', JSON.stringify(record));
        this.stateSet('needs_realign', '1');
        this.s.record({
          projectId: null,
          entityKind: 'sync_point',
          entityId: 'point',
          action: 'sync.scope_changed',
          changes: [
            { field: 'served', before: null, after: JSON.stringify(record.served) },
            { field: 'current', before: null, after: JSON.stringify(record.current) },
          ],
          data: {
            summary: `Portée de la copie différente de celle lue par le compte (signal ${record.source === 'point' ? 'du point' : 'de ce poste'}) : servie {${record.served.projects.join(', ') || '—'}} ; courante {${record.current.projects.join(', ') || '—'}}. Réalignement requis (lot L2-c).`,
          },
        });
      });
    }
    return true;
  }

  /**
   * Réalignement demandé par le point (MC88-U-9, décision 9A) : une opération écrivant des lignes d'un projet lu par le
   * compte a été retenue (ligne « origine seule ») — sans réalignement, la copie diverge du point. `realign_requested`
   * posé (le réalignement suit en fin de synchronisation, comme pour un changement de portée), trace à l'historique.
   * Clé distincte de `needs_realign` (revue indépendante du 2026-10-15) : le point ne renvoie plus la demande une fois
   * le curseur passé, et la fermeture d'un ancien signal de portée retire `needs_realign` ; seul un réalignement
   * réussi (`realign.ts`), une jonction ou un départ la retirent.
   */
  private noteRealignRequired(seqs: number[]): void {
    this.s.tx(() => {
      this.stateSet('realign_requested', '1');
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.realign_required',
        data: { summary: `Réalignement demandé par le point : ${plural(seqs.length, 'opération retenue', 'opérations retenues')} (une ligne réservée au poste d’origine) ${seqs.length > 1 ? 'écrivaient' : 'écrivait'} aussi des données d’un projet lu par ce compte (n° ${seqs.slice(0, 5).join(', ')}${seqs.length > 5 ? '…' : ''}).`, seqs },
      });
    });
  }

  /**
   * Changement de la façon de compter d'une répétition refusé définitivement par le point (R1 de la relance 1 de CAL-l, D-186) : même demande de réalignement que
   * `noteRealignRequired` (`realign_requested`, réalignement en fin de cette synchronisation, trace à l'historique). La copie reprend l'état du point ; l'écriture refusée,
   * déjà `refused`, va au dossier de récupération (`RecoveryPlanner.addOperations`).
   */
  private noteModeChangeRefused(count: number): void {
    this.s.tx(() => {
      this.stateSet('realign_requested', '1');
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.realign_required',
        data: { summary: `Réalignement demandé : le point a refusé ${plural(count, 'changement', 'changements')} de la façon de compter de ce poste ; la copie reprend l’état du point.`, modeChangesRefused: count },
      });
    });
  }

  /** Signal de portée actuellement ouvert (`sync_state.scope_changed`, `resolvedAt` nul) ; `null` sinon. */
  private openScopeChange(): ScopeChangeRecord | null {
    const raw = this.stateGet('scope_changed');
    if (!raw) return null;
    try {
      const v = JSON.parse(raw) as ScopeChangeRecord;
      return v && typeof v === 'object' && v.resolvedAt === null ? v : null;
    } catch {
      return null;
    }
  }

  /** Égalité de portées rétablie : le signal ouvert est clos (gardé, daté) et `needs_realign` retiré — historique tracé. */
  private closeScopeChange(open: ScopeChangeRecord): void {
    this.s.tx(() => {
      this.stateSet('scope_changed', JSON.stringify({ ...open, resolvedAt: new Date().toISOString() }));
      this.s.db.run(`DELETE FROM sync_state WHERE key = 'needs_realign'`);
      this.s.record({
        projectId: null,
        entityKind: 'sync_point',
        entityId: 'point',
        action: 'sync.scope_restored',
        changes: [{ field: 'current', before: JSON.stringify(open.current), after: JSON.stringify(open.served) }],
        data: { summary: 'Portée de la copie et portée lue par le compte de nouveau égales : signal de changement clos.' },
      });
    });
  }

  /**
   * Synchronisation : envoie les opérations en attente de ce nœud (compte du jeton), puis reçoit et rejoue les
   * opérations du point sous leur compte auteur (revalidées par l'autorité). Idempotence (revue P31-10) : une
   * opération déjà appliquée n'est jamais rejouée ; un doublon reçu par le point est signalé, pas rejoué.
   *
   * Sérialisation (R-48, lot L2-g, arbitrage 1 — revue CTRL nº7 D1) : un seul cycle par espace à la fois, garde en
   * mémoire `syncCycles` — un second appel pendant un cycle (réalignement compris : il est appelé par `syncNow`)
   * rend un refus propre sans lancer un second cycle.
   */
  async syncNow(resend: readonly string[] = []): Promise<SyncRunResult> {
    const directory = this.s.info.directory;
    if (this.syncCycles.has(directory)) return syncBusyResult(Number(this.stateGet('last_seq') ?? '0'));
    // Changement du lien du poste au point en cours (`LINK_CHANGES`) : aucun cycle — une sortie a peut-être déjà détaché
    // le nœud au point ; les opérations restent « à envoyer » ou « gardées ici », jamais refusées pour ce motif.
    if (this.syncCycles.has(linkChangeKey(directory))) {
      return { ...syncBusyResult(Number(this.stateGet('last_seq') ?? '0')), message: `${LINK_CHANGE_RUNNING} : synchronisation non lancée ; réessayez à la fin de ce changement.` };
    }
    this.syncCycles.add(directory);
    try {
      return await this.syncNowCycle(resend);
    } finally {
      this.syncCycles.delete(directory);
    }
  }

  private async syncNowCycle(resend: readonly string[] = []): Promise<SyncRunResult> {
    this.requireTeam();
    const node = this.node();
    if (node.state !== 'registered' || !node.node) {
      return { ok: false, message: node.state === 'unreadable' ? 'Coffre du poste illisible : le poste est traité comme non inscrit (file conservée, non envoyée). Réinscrivez ce poste.' : 'Poste non inscrit au point.', sent: 0, refused: 0, received: 0, receivedFailed: 0, waiting: 0, lastSeq: null };
    }
    let token = this.tokenFor();
    // Protocole 2 exigé (R-48, L2-a ; arbitrage 2) : la santé du point est lue avant tout autre échange — un point
    // qui parle encore « project-os-sync/1 » refuse la synchronisation. L'espace, lui, s'ouvre et reste utilisable.
    try {
      await this.assertPointV2(token);
      // Renouvellement du jeton (CH-97) : seulement à l'échéance proche ou pour un jeton grand-père — le jeton
      // employé par le reste du cycle est celui rendu (nouveau si renouvelé). Un refus lève ici : même chemin
      // qu'un jeton refusé à la santé (copies masquées, message normalisé, jamais de boucle).
      token = await this.rotateTokenIfDue(token);
    } catch (e) {
      const message = PosError.is(e) ? e.message : 'Synchronisation interrompue.';
      // Jeton refusé par le point dès la santé (revue MC38-K37-5) : même règle qu'en cours de cycle — les copies
      // reçues de contenus partagés sont masquées sur ce poste (décision locale) jusqu'à un jeton valable.
      if (PosError.is(e) && e.code === 'FORBIDDEN' && message !== PIN_MISMATCH_MESSAGE) {
        const masked = this.contentFlows(token)?.maskHeld() ?? 0;
        if (masked) return { ok: false, message: `${message} ${plural(masked, 'copie de contenus partagés masquée', 'copies de contenus partagés masquées')} jusqu’à un jeton valable.`, sent: 0, refused: 0, received: 0, receivedFailed: 0, waiting: 0, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
      }
      return { ok: false, message, sent: 0, refused: 0, received: 0, receivedFailed: 0, waiting: 0, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
    }
    const retired = this.retireOtherNodes(node.node);
    // Tri des envois par le titulaire **du coffre** (revue MC33-K-3) : compte de l'inscription gardé avec le nœud, si le
    // jeton actuel est celui de l'inscription ; jamais `token_account`, qui peut venir d'une archive restaurée. Nouveau
    // jeton pas encore confirmé : le point est d'abord interrogé (confirmation sans nouveau nœud, MC32-K-3).
    let sender = this.sendingHolder();
    // Nœud à l'ancien format (`{ node, since }`, revue MC37-KF-1) : le point est aussi interrogé, et le titulaire écrit
    // avec le nœud s'il est le compte de l'inscription.
    // Sans `token_account`, un nœud ancien ne peut pas être confirmé : un seul sondage par ouverture (revue MC38-K37-6).
    const legacyProbe = node.legacyNode && (this.stateGet('token_account') !== null || !this.legacyProbed);
    if (!sender && (this.stateGet('token_holder_unconfirmed') !== null || legacyProbe)) {
      if (node.legacyNode) this.legacyProbed = true;
      try {
        const probe = await this.pointRequest('GET', `/v1/ops?after=${Number.MAX_SAFE_INTEGER}`, token, undefined, { timeoutMs: 30_000, maxBytes: 64 * 1024 });
        if (probe.status === 200) {
          this.noteTokenLifetime(probe.headers);
          const holder = probe.headers.get(POS_ACCOUNT_HEADER);
          if (holder) this.confirmHolder(holder, token);
        }
      } catch {
        /* point injoignable : l'envoi échouera de même, message ci-dessous */
      }
      sender = this.sendingHolder();
    }
    // Borne du garde-fou d'envoi (L2-d) : projets retirés de la copie par un réalignement ; `null` sinon.
    const sendGuard = this.sendScopeGuard();
    // Renvoi explicite (M3-K-7) : opérations capturables gardées locales (ancien nœud, poste non inscrit) remises en
    // attente sous le nœud actuel, avec un nouvel horodatage.
    if (resend.length) {
      this.s.tx(() => {
        for (const id of resend) {
          const row = this.s.db.get<{ reason: string | null; params: string | null; created_ids: string; base_revs: string }>(
            `SELECT reason, params, created_ids, base_revs FROM sync_ops WHERE id = ? AND state = 'local'`,
            id,
          );
          if (!row || (row.reason !== 'old-node' && row.reason !== 'not-registered')) continue;
          // Hors de portée (L2-d, arbitrage 1) : une écriture portant sur un projet retiré de cette copie n'est
          // jamais renvoyée — marquée `out-of-scope` (visible au journal), jamais remise « à envoyer ».
          if (this.opBearsOnlyOnAbsent(id, row, sendGuard)) {
            this.s.db.run(`UPDATE sync_ops SET reason = 'out-of-scope', updated_at = ? WHERE id = ?`, new Date().toISOString(), id);
            continue;
          }
          this.s.db.run(`UPDATE sync_ops SET state = 'pending', reason = NULL, node = ?, hlc = ?, updated_at = ? WHERE id = ?`, node.node, this.nextHlc(node.node!), new Date().toISOString(), id);
        }
      });
    }
    // Horloge du poste corrigée (revues LK3-2, LK4-7) : une opération datée après l'heure actuelle de ce poste a été
    // saisie pendant que l'horloge avançait. Son heure est ramenée, avant l'envoi, à l'heure actuelle **au plus**, et
    // jamais après celle de l'opération locale suivante (l'ordre des heures suit l'ordre des saisies) ; l'heure
    // d'origine est gardée (`origin_at`, présentée au journal, jamais effacée).
    const nowIso = this.s.now();
    this.s.tx(() => {
      const first = this.s.db.get<{ n: number | null }>(`SELECT MIN(local_seq) AS n FROM sync_ops WHERE state = 'pending' AND at > ?`, nowIso)?.n;
      if (first === null || first === undefined) return;
      let bound = nowIso;
      for (const r of this.s.db.all<{ id: string; at: string; state: string }>('SELECT id, at, state FROM sync_ops WHERE local_seq >= ? ORDER BY local_seq DESC', first)) {
        if (r.at <= nowIso) {
          if (r.at < bound) bound = r.at;
          continue;
        }
        if (r.state !== 'pending') continue;
        this.s.db.run(
          `UPDATE sync_ops SET at = ?, origin_at = COALESCE(origin_at, ?), error = ?, updated_at = ? WHERE id = ?`,
          bound,
          r.at,
          JSON.stringify({ code: 'CLOCK', message: `Heure d’origine ${r.at} postérieure à l’heure actuelle du poste (horloge corrigée) : envoyée à ${bound}.` }),
          new Date().toISOString(),
          r.id,
        );
      }
    });
    let sent = 0;
    let refused = 0;
    /** Changements de la façon de compter refusés définitivement par le point pendant ce cycle (R1 de la relance 1 de CAL-l) : la copie est réalignée. */
    let modeChangesRefused = 0;
    let modeChangesNoted = 0;
    let received = 0;
    let receivedFailed = 0;
    /** Opérations sur les documents que ce poste (plus ancien) ne connaît pas : dites à l'écran, jamais seulement tracées (DOC-1a, D-51). */
    let unknownDocumentOps = 0;
    let waiting = 0;
    let resetProposals = 0;
    let awaitingContent = 0;
    let executed = 0;
    let scopeDrift = false;
    let heldScope = 0;
    let heldContent = 0;
    let outOfScopeMarked = 0;
    let copyDocs = 0;
    const cycle = newContentCycle();
    try {
      const flows = this.contentFlows(token);
      const managed = this.managedFlows(token);
      const accepted = new Set<string>();
      // Publications rendues en doublon d'une issue « appliquée » après une requête abandonnée **de cette phase d'envoi**
      // (relecture croisée du 2026-10-16) : le point les a appliquées pendant cet envoi — leur contenu est contrôlé aussitôt
      // comme pour `accepted`, mais elles ne sont pas « en attente » (`unsent`) : un `410` n'est jamais redéposé.
      const resent = new Set<string>();
      // Opérations envoyées dans une requête abandonnée (délai dépassé) pendant cette phase d'envoi.
      const abandoned = new Set<string>();
      const publishMethods = new Set(this.modules.flatMap((m) => m.replication?.sharedContent?.methods.publish ?? []));
      // 1. Envoi, par lots bornés (revue M3-K-17) ; une opération trop volumineuse seule est présentée, jamais bloquante.
      // Deux passes au plus : un dépôt refusé pour un projet encore inconnu du point (créé hors ligne) est refait après
      // l'envoi des opérations qui précèdent la publication (revue MC37-KF-2).
      // Envoi découpé sur délai dépassé (`SYNC_PUSH`) : taille admise du prochain lot, délais dépassés et échéance gardés
      // pour toute la phase d'envoi, deux passes comprises. Échéance armée à la première requête d'envoi (`0` avant) :
      // les dépôts de contenus qui précèdent n'y comptent pas (relecture croisée du 2026-10-16).
      const pushing = { room: SYNC_PUSH.maxOps, requests: 0, timeouts: 0, singleTimeouts: 0, deadline: 0 };
      for (let pass = 0; pass < 2; pass++) {
      const sentBefore = sent;
      cycle.notDeposited.clear();
      cycle.retryAfterPush = false;
      cycle.filesPending.clear();
      // Refus de dépôt (`403 no_write_access`, T3a) : verdict de la passe, comme `filesPending` — un contenu refusé
      // à la première passe puis déposé à la seconde n'est pas dit « non déposé » au bilan.
      cycle.filesDenied?.clear();
      awaitingContent = 0;
      const rows = this.s.db.all<OpRow>(`SELECT * FROM sync_ops WHERE state = 'pending' AND node = ? ORDER BY local_seq LIMIT 2000`, node.node);
      const mine = rows.filter((r) => sender !== null && r.account_id === sender);
      // Contenus publiés déposés **avant** l'envoi (§9.1 point 9, K-14), sous le titulaire du coffre seulement (MC37-KD-3) :
      // une publication dont le contenu n'est pas au point attend, avec les opérations suivantes (ordre gardé) ; un refus
      // définitif ne retient rien (la publication part, le point décide, MC37-KD-2).
      // Publications en attente d'envoi (seules « non acceptées », revue MC38-K37-1) ; publications refusées par le point :
      // plus aucun dépôt (MC38-K37-3).
      const publications = (state: 'pending' | 'refused') =>
        new Set(
          this.s.db
            .all<{ created_ids: string; method: string }>(`SELECT created_ids, method FROM sync_ops WHERE state = ?`, state)
            .filter((r) => publishMethods.has(r.method))
            .flatMap((r) => JSON.parse(r.created_ids) as string[]),
        );
      const unsent = publications('pending');
      // Dépôts de cette passe hors de l'échéance d'envoi : une seconde passe la repousse de leur durée.
      const depositsFrom = Date.now();
      if (flows) await flows.deposit(cycle, { holder: sender, unsent, refused: publications('refused') });
      // Fichiers gérés (C5, L4.7) : contenus des lignes détenues déposés avant l'envoi — une opération qui porte une
      // référence attend tant que son contenu n'est pas confirmé au point (`filesPending`, ordre gardé). Le dépôt
      // couvre aussi les références des opérations en attente (`mine`, L4.7b : une pièce retirée avant l'envoi n'a
      // plus de ligne) ; une référence définitivement absente des deux côtés est « introuvable », jamais retenue.
      if (managed) await managed.deposit(cycle, { holder: sender, mine });
      if (pushing.deadline) pushing.deadline += Date.now() - depositsFrom;
      const toOp = (r: OpRow): SyncOperation => ({
        id: r.id,
        method: r.method,
        params: r.params === null ? null : JSON.parse(r.params),
        createdIds: JSON.parse(r.created_ids) as string[],
        baseRevs: JSON.parse(r.base_revs) as Record<string, number>,
        accountId: r.account_id,
        accountName: r.account_name,
        hlc: r.hlc ?? formatHlc(initialHlc(node.node!)),
        at: r.at,
        node: node.node!,
        ...(r.changes ? { changes: JSON.parse(r.changes) as FieldChange[] } : {}),
        ...(r.base_seq !== null ? { baseSeq: r.base_seq } : {}),
      });
      // Opérations à envoyer, dans l'ordre du poste, avec leur taille JSON ; les lots sont formés au fil de l'envoi.
      const queue: { row: OpRow; bytes: number }[] = [];
      for (const r of mine) {
        // Écriture hors de la portée de cette copie (L2-d, arbitrage 1) : portant sur un projet retiré par un
        // réalignement, sans objet gardé prouvable — jamais envoyée, gardée au journal sous « hors de votre portée ».
        if (this.opBearsOnlyOnAbsent(r.id, r, sendGuard)) {
          this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'out-of-scope', updated_at = ? WHERE id = ?`, new Date().toISOString(), r.id));
          outOfScopeMarked += 1;
          continue;
        }
        const fileRefWait = managed !== null && (() => {
          try {
            return managed.blocksSend(r.params === null ? null : JSON.parse(r.params), cycle);
          } catch {
            return false;
          }
        })();
        if (awaitingContent || fileRefWait || (publishMethods.has(r.method) && (JSON.parse(r.created_ids) as string[]).some((id) => cycle.notDeposited.has(id)))) {
          awaitingContent += 1;
          continue;
        }
        const bytes = Buffer.byteLength(JSON.stringify(toOp(r)));
        if (bytes > MAX_BATCH_BYTES) {
          this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'too-large', updated_at = ? WHERE id = ?`, new Date().toISOString(), r.id));
          continue;
        }
        queue.push({ row: r, bytes });
      }
      // Lots formés dans l'ordre du poste : au plus `pushing.room` opérations (`MAX_PUSH_OPS` d'ordinaire, limite du
      // point) et `MAX_BATCH_BYTES` octets — même découpage qu'avant tant qu'aucun délai n'est dépassé. Délai dépassé
      // (recette Windows, sync-relance-lk3 L20 : le point rejoue une opération après l'autre, chacune validée sur disque, et
      // ne répond qu'à la fin du lot) : rien n'est écrit ici, et le même début de file repart en un lot réduit de moitié —
      // les opérations déjà traitées par le point reviennent en doublons (issue d'origine, P31-10), les autres n'y ont
      // aucune trace (le point s'arrête entre deux opérations dès le départ du poste). Bornes et retour à la taille
      // ordinaire : `SYNC_PUSH`.
      for (let at = 0; at < queue.length; ) {
        const part: OpRow[] = [];
        for (let size = 0; at + part.length < queue.length && part.length < pushing.room; ) {
          const next = queue[at + part.length]!;
          if (part.length && size + next.bytes > MAX_BATCH_BYTES) break;
          part.push(next.row);
          size += next.bytes;
        }
        if (pushing.deadline && Date.now() > pushing.deadline) {
          throw new PosError('UNSUPPORTED', `Envoi interrompu après ${plural(pushing.requests, 'requête', 'requêtes')} au point (${Math.round(SYNC_PUSH.phaseMs / 60_000)} min dépassées) : à reprendre (synchronisez de nouveau ; ce qui est envoyé est gardé, le reste reste « à envoyer »).`);
        }
        if (!pushing.deadline) pushing.deadline = Date.now() + SYNC_PUSH.phaseMs;
        pushing.requests += 1;
        const started = Date.now();
        let res: Awaited<ReturnType<SyncService['pointRequest']>>;
        try {
          res = await this.pointRequest('POST', '/v1/ops', token, { node: node.node, ops: part.map(toOp) }, { timeoutMs: SYNC_PUSH.timeoutMs, maxBytes: 16 * 1024 * 1024 });
        } catch (e) {
          if (!(e instanceof PosError && TIMED_OUT.has(e))) throw e;
          for (const r of part) abandoned.add(r.id);
          pushing.timeouts += 1;
          // Une opération seule, deux fois de suite sans réponse à temps : le découpage ne peut plus rien — échec dit.
          pushing.singleTimeouts = part.length === 1 ? pushing.singleTimeouts + 1 : 0;
          const seconds = Math.round(SYNC_PUSH.timeoutMs / 1000);
          if (pushing.singleTimeouts >= 2) {
            throw new PosError('UNSUPPORTED', `Le point n’a pas répondu à temps, même pour une seule opération (deux fois de suite, ${seconds} s chacune) : point surchargé, arrêté ou disque trop lent. Rien n’est perdu : les opérations non confirmées restent « à envoyer » ; synchronisez de nouveau plus tard.`);
          }
          if (pushing.timeouts > SYNC_PUSH.retries) {
            throw new PosError('UNSUPPORTED', `Le point n’a pas répondu à temps (${plural(pushing.timeouts, 'dépassement', 'dépassements')} du délai de ${seconds} s pendant cet envoi) : envoi interrompu, à reprendre (synchronisez de nouveau ; ce qui est envoyé est gardé, le reste reste « à envoyer »).`);
          }
          pushing.room = Math.max(1, Math.floor(part.length / 2));
          continue;
        }
        const elapsed = Date.now() - started;
        if (res.status !== 200) throw this.pointError(res.status, res.body);
        const out = readPointResponse(pushResponseSchema, res.body, 'à l’envoi');
        pushing.singleTimeouts = 0;
        // Retour progressif à la taille ordinaire : lot plein (limité par `room`), neuf (aucun doublon : la réponse à un
        // renvoi est rapide parce que le point a déjà traité ses opérations, elle ne mesure rien) et rendu en moins d'un
        // quart du délai — le double tient alors dans la moitié du délai pour un coût fixe par requête plus un coût par
        // opération, quelle que soit la part de chacun.
        if (part.length === pushing.room && elapsed <= SYNC_PUSH.timeoutMs / 4 && !out.results.some((r) => r.status === 'duplicate')) {
          pushing.room = Math.min(SYNC_PUSH.maxOps, pushing.room * 2);
        }
        at += part.length;
        const now = new Date().toISOString();
        const offset = Date.parse(this.s.now()) - Date.parse(out.pointTime);
        let held = 0;
        // Publication acceptée par cet envoi (`accepted`, `resent`) : contrôle de présence de son contenu rendu échu dans
        // la transaction de la réponse — fait après la boucle d'envoi ; si l'envoi échoue avant, le cycle suivant le fait
        // (sinon une présence notée avant l'acceptation le reportait d'une heure, relecture du 2026-10-16). `410` : jamais
        // redéposé hors de ce cycle (publication plus « en attente »).
        const presenceDue = (into: Set<string>, id: string) => {
          into.add(id);
          this.s.db.run(`UPDATE sync_content_deposits SET tried_at = ? WHERE share_id = ? AND state = 'present'`, new Date(0).toISOString(), id);
        };
        this.s.tx(() => {
          if (Number.isFinite(offset)) this.stateSet('clock_offset_ms', String(offset));
          for (const r of out.results) {
            const op = part.find((m) => m.id === r.id);
            if (!op) continue;
            if (r.status === 'retry') {
              // Réponse transitoire (horloge en avance, LK3-2) : gardée « à envoyer », motif présenté ; aucun refus.
              held += 1;
              this.s.db.run(`UPDATE sync_ops SET error = ?, updated_at = ? WHERE id = ?`, JSON.stringify({ code: r.code, message: r.message }), now, r.id);
            } else if (r.status === 'applied' || (r.status === 'duplicate' && r.original === 'applied')) {
              sent += 1;
              // Contrôle immédiat seulement pour une publication acceptée par cet envoi, jamais pour un doublon (accusé
              // perdu : le partage peut déjà être retiré ailleurs, revue MC38-K37-2).
              if (r.status === 'applied' && publishMethods.has(op.method)) for (const id of JSON.parse(op.created_ids) as string[]) presenceDue(accepted, id);
              // Doublon d'une publication envoyée dans une requête abandonnée de cette phase : acceptée par cet envoi.
              if (r.status === 'duplicate' && abandoned.has(r.id) && publishMethods.has(op.method)) for (const id of JSON.parse(op.created_ids) as string[]) presenceDue(resent, id);
              this.s.db.run(`UPDATE sync_ops SET state = 'applied', point_seq = ?, error = NULL, updated_at = ? WHERE id = ?`, r.seq, now, r.id);
              this.dropOpEntity(r.id);
              // Écriture renvoyable dont l'effet a été retiré de ce poste par un réalignement (T1c, D-SD-9 A) : `applied`, ou
              // doublon servi après l'état de cette copie → la marque reste, le tirage la rejoue à son passage ; doublon déjà
              // dans l'état servi (`seq` ≤ dernier numéro tiré) → rien n'est appliqué, marque levée, « déjà retenue ailleurs ».
              if (this.effectAbsent(r.id)) {
                if (r.status === 'duplicate') {
                  if (r.seq !== null && r.seq <= Number(this.stateGet('last_seq') ?? '0')) {
                    this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, r.id);
                    annotateRecoveryOutcome(this.s.db, r.id, 'retained-elsewhere');
                  } else annotateRecoveryOutcome(this.s.db, r.id, 'retained-elsewhere');
                }
              } else {
                // Écriture déjà versée au dossier (en attente sur un projet perdu au réalignement) puis acceptée par le
                // point (droit rendu entre-temps) : entrée annotée « retenue », jamais retirée ; sans entrée : rien.
                annotateRecoveryOutcome(this.s.db, r.id, 'retained', { keep: true });
              }
              if (r.seq !== null) {
                this.s.db.run(
                  `INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, received_at) VALUES (?, ?, ?, ?, ?, 'own', ?) ON CONFLICT (id) DO NOTHING`,
                  r.id,
                  r.seq,
                  op.method,
                  op.account_name,
                  op.account_id,
                  now,
                );
              }
              this.recordDivergences(r.id, r.refs);
            } else {
              refused += 1;
              // Refus d'origine rendu à l'identique à une reprise (doublon), conflit compris (revue MC10-K-3).
              const error = r.status === 'refused' ? { code: r.code, message: r.message } : { code: r.code ?? 'CONFLICT', message: r.message ?? 'Opération déjà refusée par le point.' };
              this.s.db.run(`UPDATE sync_ops SET state = 'refused', error = ?, updated_at = ? WHERE id = ?`, JSON.stringify(error), now, r.id);
              // Changement de la façon de compter de répétition refusé **définitivement** par le point (`VALIDATION` : jamais `INTERNAL`, jamais un refus présenté par
              // un conflit, jamais `FORBIDDEN`) : l'écriture locale resterait sinon chez son auteur et la répétition compterait de deux façons (R1 de la relance 1 de
              // CAL-l, D-186). Le réalignement existant reprend l'état du point ; l'écriture refusée va au dossier de récupération. Un réglage de la même répétition encore
              // en attente au réalignement n'y ramène pas la façon de compter refusée : il est rejoué avec le juge (`JUDGED_AT_REAPPLY`, `reapplyAfterRealign`).
              if (error.code === 'VALIDATION' && !r.conflict && isModeChangeOperation(op.method, paramsOf(op.params))) modeChangesRefused += 1;
              // Renvoi refusé d'une écriture dont l'effet a été retiré par un réalignement (T1c) : rien n'est appliqué, marque
              // levée, entrée annotée (jamais retirée).
              if (this.effectAbsent(r.id)) {
                this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, r.id);
                annotateRecoveryOutcome(this.s.db, r.id, 'refused', { message: error.code });
              }
              if ((r.status === 'refused' || r.status === 'duplicate') && r.conflict) {
                // Entité qui n'est pas un objet (T6) : conflit présenté avec l'entité de l'écriture et un texte lisible.
                const shown = this.withOpEntity(r.id, r.conflict, error.message);
                this.recordConflict(r.id, op.account_id, shown.message, shown.detail);
              }
              // Entité gardée tant qu'un conflit ouvert de cette opération la présente (arbitrage) ; sinon retirée (conflit
              // rattaché à un conflit déjà ouvert de la même entité, refus sans conflit).
              if (!this.s.db.get(`SELECT 1 AS x FROM sync_conflicts WHERE op_id = ? AND state = 'open'`, r.id)) this.dropOpEntity(r.id);
              if ((r.status === 'refused' || r.status === 'duplicate') && error.code === 'FORBIDDEN' && op.method === 'proposals.accept' && r.conflict && r.conflict.kind !== 'right-removed') {
                // Droit retiré : l'effet resté ici est présenté par le conflit du point ; le motif l'est aussi (MC19-K-2).
                const pid = (JSON.parse(op.params ?? '{}') as { id?: unknown }).id;
                const project = typeof pid === 'string' ? (this.s.db.get<{ project_id: string }>('SELECT project_id FROM proposals WHERE id = ?', pid)?.project_id ?? null) : null;
                if (typeof pid === 'string') this.recordConflict(r.id, op.account_id, error.message, { kind: 'right-removed', entityKind: 'proposal', entityId: pid, projectId: project, fields: [] });
              }
              if (op.method === 'proposals.accept') {
                const id = (JSON.parse(op.params ?? '{}') as { id?: unknown }).id;
                // Acceptation faite hors ligne refusée par le point (choix de la coordination MC18-K-1, réversible) : remise
                // « en attente » ici (méthode de R, K-15), dans la transaction du refus (MC19-K-6) ; jamais une proposition
                // dont la décision vient déjà du point (MC19-K-1).
                const local = typeof id === 'string' ? this.s.db.get<{ status: string; decision_operation: string | null }>('SELECT status, decision_operation FROM proposals WHERE id = ?', id) : undefined;
                if (typeof id === 'string' && local?.status === 'accepted' && !local.decision_operation) {
                  this.s.proposals.resetReplicatedDecision({ id, pointOperationId: r.id, decidedBy: { accountId: null, name: 'Point de synchronisation : acceptation de ce poste refusée' }, at: now });
                  resetProposals += 1;
                }
              }
            }
          }
        });
        waiting += held;
        if (modeChangesRefused > modeChangesNoted) {
          this.noteModeChangeRefused(modeChangesRefused - modeChangesNoted);
          modeChangesNoted = modeChangesRefused;
        }
        // Ordre du poste gardé : après une opération en attente, les lots suivants attendent aussi le prochain envoi.
        if (held) {
          waiting += queue.length - at;
          break;
        }
      }
      if (!(cycle.retryAfterPush && sent > sentBefore)) break;
      }
      // Publications acceptées pendant ce cycle : présence de leur contenu contrôlée aussitôt (un dépôt fait avant
      // l'acceptation, pour un texte d'un partage retiré, est retiré par le point, MC36-KP-7 : déposé de nouveau ici).
      // Publications rendues en doublon après une requête abandonnée de cet envoi (`resent`) : contrôle échu (`presenceDue` ;
      // présence notée avant l'envoi, quand le texte était encore désigné par un partage arrêté depuis) — `404` : déposé ;
      // `410` : jamais.
      if (flows && (accepted.size || resent.size)) await flows.deposit(cycle, { holder: sender, unsent: accepted, only: new Set([...accepted, ...resent]) });
      // 2. Réception, par réponses bornées en octets par le point (revue LK3-1) : nouvelle demande tant que le numéro
      // d'ordre reçu avance et reste en deçà du dernier numéro du point ; bornée en nombre de réponses et en durée
      // (revue LK4-6 : un point défectueux ne fait jamais tourner le poste sans fin). Forme du protocole 2 (L2-a) :
      // `ops[].scopes` portée servie de chaque opération, `copies` (documents de copie servis par le point, L4.4), `scopeChanged`.
      const deadline = Date.now() + SYNC_LIMITS.pullMs;
      let pointSignal: ScopeChanged | null = null;
      for (let rounds = 0; ; rounds++) {
        if (rounds >= SYNC_LIMITS.pullRounds || Date.now() > deadline) {
          throw new PosError('UNSUPPORTED', `Réception interrompue après ${plural(rounds, 'réponse', 'réponses')} du point : à reprendre (synchronisez de nouveau ; ce qui est reçu est gardé).`);
        }
        const after = Number(this.stateGet('last_seq') ?? '0');
        const res = await this.pointRequest('GET', `/v1/ops?after=${after}`, token, undefined, { timeoutMs: 120_000, maxBytes: PULL_MAX_BYTES });
        if (res.status !== 200) throw this.pointError(res.status, res.body);
        const pull = readPointResponse(pullResponseV2Schema, res.body, 'à la réception');
        // Échéance du jeton servie en en-tête (CH-97) : relevée à chaque tirage, la décision de renouvellement est
        // prise au début du cycle suivant.
        this.noteTokenLifetime(res.headers);
        // Confirmation du titulaire sans nouveau nœud (MC32-K-3) : compte du jeton rendu en en-tête (MC36-KS-1).
        const holder = res.headers.get(POS_ACCOUNT_HEADER);
        if (holder) this.confirmHolder(holder, token);
        // Signal de changement de portée rendu par le point (ADR-K11 §B.1) : consigné après le tirage, ci-dessous.
        if (pull.scopeChanged) pointSignal = pull.scopeChanged;
        // Opération mixte retenue au point pour ce compte (MC88-U-9, décision 9A) : demande consignée **dès sa réception**
        // (contre-revue du 2026-10-15) — le point ne la renvoie plus une fois le curseur passé, et un tour suivant ou la
        // fin de ce tirage peut échouer après que `last_seq` a avancé.
        if (pull.realignRequired) this.noteRealignRequired([...pull.realignRequired.seqs].sort((x, y) => x - y));
        // Documents de copie du protocole 2 (L2-f) : appliqués dans l'ordre servi, y compris quand le tour ne rend
        // aucune opération — remplacement entier par (genre, identifiant), `withdraw` retire. Table propre au poste.
        if (pull.copies.length) {
          this.applyCopyDocuments(pull.copies);
          copyDocs += pull.copies.length;
        }
        // Accusé du lot appliqué (copies-ack) : porté au tirage suivant ; sans lot servi, plus rien à accuser.
        this.s.tx(() => {
          if (pull.copiesBatch !== undefined) this.stateSet('copies_ack', pull.copiesBatch);
          else this.s.db.run(`DELETE FROM sync_state WHERE key = 'copies_ack'`);
        });
        if (!pull.ops.length) {
          // Tirage filtré par compte (R-48, lot L1) : le dernier numéro appliqué du point est au-delà et rien n'est
          // servi — les opérations qui suivent sont toutes hors de la portée du compte ; le poste saute ces numéros
          // (admis au tirage, protocole 2 §A) au lieu de les redemander à chaque synchronisation. Un point non filtré
          // (ancien) rend `last <= after` ici : rien n'est adopté.
          if (pull.last > after) this.s.tx(() => this.stateSet('last_seq', String(pull.last)));
          // Lot de copies appliqué (copies-ack) : un tour de plus porte son accusé au point tout de suite — sinon la
          // remise ne serait notée qu'à la synchronisation suivante. Sans lot servi, la réception est finie.
          if (pull.copiesBatch !== undefined) continue;
          break;
        }
        let stopped = false;
        for (const op of pull.ops) {
          // Portée de l'opération servie (protocole 2) : hors de la copie → retenue, jamais rejouée — le point ne
          // remet qu'à l'intersection « portée servie à ce nœud » ∩ « portée courante » ; ce garde-fou tient la copie
          // quand le nœud n'est pas suivi au point (liaison perdue, inscription ancienne, reprise après incident).
          if (!this.admitPulledOp(op)) {
            heldScope += 1;
            stopped = true;
            break;
          }
          // « À appliquer au retour » (L2-c) : écriture de ce poste revenue du point après réalignement — reçue
          // comme une opération nouvelle malgré sa ligne au journal ; sa marque est effacée au rejeu ci-dessous.
          const atReturn = this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_ops WHERE id = ? AND reason = 'at-return'`, op.id);
          // Écriture de ce poste dont un réalignement a retiré l'effet (`effect_absent`, T1c, D-SD-9 A) : rejouée à son
          // passage malgré sa ligne au journal, qu'elle vienne de ce nœud (renvoi accepté) ou d'un autre dossier (même
          // identifiant, envoyée après l'état servi de cette copie) ; jamais tenue pour « connue ».
          const absent = this.effectAbsent(op.id);
          const known = !atReturn && !absent && this.s.db.get<{ x: number }>('SELECT 1 AS x FROM sync_received WHERE id = ? UNION SELECT 1 FROM sync_ops WHERE id = ?', op.id, op.id);
          if (!known) {
            // Référence de fichier portée par l'opération (C5, L4.7) : son contenu est requis au magasin avant le
            // rejeu — reçu du point ici, sinon l'opération attend et le tirage s'arrête sur elle (ordre gardé) ;
            // jamais un rejeu sans le contenu, jamais un échec silencieux (`FilesPort.materialize`, « retry »).
            if (managed && !(await managed.ensureForOp(op.params, cycle, op.method))) {
              heldContent += 1;
              stopped = true;
              break;
            }
            this.receiving.set(op.id, { seq: op.seq, method: op.method, accountId: op.accountId, accountName: op.accountName, refs: op.refs });
            let r: ApiResponse;
            try {
              r = this.replay
                ? // Opération acceptée au point : « le point fait foi » (MC34-M-3) ; les modules n'y refont pas les contrôles de
                  // l'état local (`callInfo().replaySource === 'received'`). La portée transmise par l'opération est propagée
                  // (L3.3) : une cible couverte ne refait ni décision, ni délégation, ni existence.
                  await this.replay({ id: op.id, method: op.method, params: op.params, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at, source: 'received', scopes: op.scopes })
                : ({ ok: false, error: { code: 'UNSUPPORTED', message: 'Rejeu indisponible.' } } as ApiResponse);
              // Réalignement (C4, ADR-K9) : l'état du point fait foi. Une opération reçue que ce poste ne peut pas appliquer
              // à cause de sa propre écriture non retenue (révision dépassée, objet supprimé ici seulement) est rejouée sur la
              // révision locale, après restauration locale si besoin ; la valeur de ce poste reste dans le conflit.
              if (!r.ok && this.replay) r = await this.realign(op, r);
            } finally {
              this.receiving.delete(op.id);
            }
            const row = this.s.db.get<{ outcome: string }>('SELECT outcome FROM sync_received WHERE id = ?', op.id);
            if (!row) {
              // Aucune transaction validée : échec (présenté) ou opération sans écriture.
              this.s.tx(() => {
                this.s.db.run(
                  `INSERT INTO sync_received (id, point_seq, method, account_name, account_id, outcome, error, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                  op.id,
                  op.seq,
                  op.method,
                  op.accountName,
                  op.accountId,
                  r.ok ? 'applied' : 'failed',
                  r.ok ? null : JSON.stringify({ code: r.error.code, message: r.error.message }),
                  new Date().toISOString(),
                );
              });
            }
            if (atReturn && r.ok) {
              // L'opération est arrivée du point et a été rejouée : « à appliquer au retour » tenu — marque effacée
              // sur la ligne « own » du journal ; `sync_received` (écrite par le rejeu ou juste au-dessus) garde l'issue.
              // Un échec garde la marque : l'effet reste à appliquer, dit au journal.
              this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET reason = NULL, updated_at = ? WHERE id = ? AND reason = 'at-return'`, new Date().toISOString(), op.id));
            }
            if (absent) {
              if (r.ok) {
                // Effet appliqué : marque levée, entrée annotée (« retenue ailleurs » déjà posée au renvoi : gardée). Déjà fait
                // dans la transaction du rejeu (`receiveInReplay`) ; ici pour un rejeu sans aucune écriture (effet déjà là).
                this.s.tx(() => {
                  this.s.db.run(`UPDATE sync_ops SET effect_absent = 0 WHERE id = ?`, op.id);
                  annotateRecoveryOutcome(this.s.db, op.id, 'retained', { keep: true });
                });
              } else {
                // Rejeu raté : la marque reste, l'échec est consigné (ligne « own » de la réception passée à `failed`, avec son
                // motif) et compté « reçue non appliquée » — jamais compté reçu ; entrée annotée, rien n'est retiré. (Rejeu
                // raté **après** une transaction validée — aucun module ne le produit pour une opération reçue aujourd'hui :
                // la marque a été levée par cette transaction, l'effet est en partie là ; l'entrée dit « rejeu raté ».)
                this.s.tx(() => {
                  this.s.db.run(`UPDATE sync_received SET outcome = 'failed', error = ? WHERE id = ?`, JSON.stringify({ code: r.error.code, message: r.error.message }), op.id);
                  annotateRecoveryOutcome(this.s.db, op.id, 'replay-failed', { message: r.error.message });
                });
              }
            }
            if (absent ? r.ok : row || r.ok) received += 1;
            else {
              receivedFailed += 1;
              if (!r.ok && r.error.code === 'UNSUPPORTED' && op.method.startsWith('documents.record')) unknownDocumentOps += 1;
            }
            if (r.ok) this.notePointState(op);
          }
          this.s.tx(() => {
            this.stateSet('last_seq', String(op.seq));
            // Horodatage logique : l'heure du point avance celle de ce poste (ADR-K3).
            try {
              const last = parseHlc(this.stateGet('hlc') ?? formatHlc(initialHlc(node.node!)));
              this.stateSet('hlc', formatHlc(receive(last, parseHlc(op.hlc), Date.now())));
            } catch {
              /* horodatage distant illisible : l'horloge locale est gardée */
            }
          });
        }
        // Une opération retenue hors copie arrête le tirage : les opérations suivantes dépendent d'elle (ordre gardé) ;
        // elles seront relues à la prochaine synchronisation (ou après le réalignement, L2-c).
        if (stopped) break;
        const reached = Number(this.stateGet('last_seq') ?? '0');
        if (reached <= after || reached >= pull.last) break;
      }
      // Extrémités de liens reçues ce tirage (lot L5-2) : posées après le rejeu des opérations — un objet source
      // arrivé par ce tirage rend la pose possible ; ce qui ne peut tenir ses clés étrangères reste en file.
      this.flushPendingLinkEnds();
      // Changement de portée (R-48, L2-b) : signal rendu par le point, ou différence relevée ici entre la portée de la
      // copie et celle que le compte lit — consigné (`sync_state.scope_changed`, historique) ; `needs_realign` posé.
      // Aucun réalignement à ce lot (L2-c) : la copie n'est jamais retirée ni refaite en cours de route.
      scopeDrift = await this.noteScopeChange(pointSignal);
      // 3. Contenus reçus et état des copies (réponse K-20, option (a)), puis fichiers gérés (réception et pose
      // au chemin déclaré, L4.7), puis file des modules.
      if (flows && CONTENT_RECEPTION_IN_CYCLE) await flows.receive(this.node().tokenAccountId ?? null, this.s.actor.id, cycle);
      if (managed && CONTENT_RECEPTION_IN_CYCLE) await managed.receive(this.node().tokenAccountId ?? null, this.s.actor.id, cycle);
      executed = await this.runOutbox();
    } catch (e) {
      const message = PosError.is(e) ? e.message : 'Synchronisation interrompue.';
      // Jeton refusé par le point (revue MC38-K37-5) : copies reçues masquées sur ce poste (décision locale, sans réseau),
      // jusqu'à une synchronisation sous un jeton valable.
      if (PosError.is(e) && e.code === 'FORBIDDEN' && message !== PIN_MISMATCH_MESSAGE) {
        const masked = this.contentFlows(token)?.maskHeld() ?? 0;
        if (masked) return { ok: false, message: `${message} ${plural(masked, 'copie de contenus partagés masquée', 'copies de contenus partagés masquées')} jusqu’à un jeton valable.`, sent, refused, received, receivedFailed, waiting, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
      }
      return { ok: false, message, sent, refused, received, receivedFailed, waiting, lastSeq: Number(this.stateGet('last_seq') ?? '0') };
    }
    const pendingOther = this.s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)?.n ?? 0;
    const parts = [plural(sent, 'opération envoyée', 'opérations envoyées'), `${plural(refused, 'refusée', 'refusées')} par le point`, plural(received, 'reçue et appliquée', 'reçues et appliquées')];
    if (receivedFailed) parts.push(`${plural(receivedFailed, 'reçue non appliquée', 'reçues non appliquées')} ici`);
    if (unknownDocumentOps) parts.push('Ce poste doit être mis à jour : une opération sur les documents n’a pas pu être appliquée');
    if (cycle.deposited) parts.push(`${plural(cycle.deposited, 'contenu partagé déposé', 'contenus partagés déposés')} au point`);
    // T3a (`sync-documents`) : fichiers joints dont le dépôt a reçu `403 no_write_access` — motif vrai, jamais « jeton
    // refusé ». Les écritures retenues derrière le premier qui en porte un (ordre gardé, suivantes comprises) sont
    // dites ici, pas sous « en attente du dépôt du contenu partagé » ; « chaque cycle qui reçoit ce refus le dit ».
    let deniedHeld = 0;
    if (cycle.filesDenied?.size) {
      const denied = cycle.filesDenied;
      const carries = (r: { params: string | null }) => {
        try {
          return fileRefsOf(r.params === null ? null : JSON.parse(r.params)).some((ref) => denied.has(ref.sha256));
        } catch {
          return false;
        }
      };
      const held = sender === null ? [] : this.s.db.all<{ params: string | null; account_name: string | null }>(`SELECT params, account_name FROM sync_ops WHERE state = 'pending' AND node = ? AND account_id = ? ORDER BY local_seq LIMIT 2000`, node.node, sender);
      const first = held.findIndex(carries);
      if (first >= 0) deniedHeld = Math.min(held.length - first, awaitingContent);
      // T3a-f (poste à plusieurs comptes) : la fin de ligne dépend de toute écriture en attente du poste (tout compte)
      // qui porte un contenu refusé — l'écriture d'un autre compte n'est pas un contenu « perdu au point ». Le décompte
      // `deniedHeld` reste celui du titulaire (seul dont les écritures partent dans ce cycle) ; le compte nommé reste le
      // titulaire dont le dépôt est refusé, jamais le compte de l'écriture trouvée. Borne `LIMIT 2000`, la même que la
      // boucle d'envoi (`SELECT * FROM sync_ops … LIMIT 2000` en tête de passe) : au-delà de 2000 écritures en attente
      // du poste, une écriture porteuse non lue fait dire à tort « aucune écriture en attente ne les porte » ; aucune
      // donnée n'est perdue (l'écriture reste gardée, le dépôt est essayé de nouveau à chaque synchronisation).
      const carried = first >= 0 || this.s.db.all<{ params: string | null }>(`SELECT params FROM sync_ops WHERE state = 'pending' AND node = ? ORDER BY local_seq LIMIT 2000`, node.node).some(carries);
      // Compte nommé s'il est connu : nom gardé avec l'écriture retenue, sinon nom du titulaire au registre des comptes
      // de ce poste (contenu d'une ligne présente, sans écriture en attente qui le porte).
      let who = first >= 0 ? held[first]!.account_name : null;
      if (!who && sender !== null) {
        try {
          who = this.s.db.get<{ name: string }>('SELECT name FROM access_accounts WHERE id = ?', sender)?.name ?? null;
        } catch {
          who = null;
        }
      }
      // Aucune écriture en attente du poste ne porte un contenu refusé (ligne déjà acceptée dont le point a perdu le
      // contenu) : rien « à envoyer » — le dépôt est seulement essayé de nouveau à chaque synchronisation.
      const tail =
        carried
          ? `les écritures qui les portent restent à envoyer${deniedHeld ? ` (${plural(deniedHeld, 'écriture retenue', 'écritures retenues')}, suivantes comprises)` : ''}`
          : 'aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque synchronisation)';
      // DOC-2 : refus de dépôt d'un fichier d'espace (modèle de document) — le motif n'est pas un projet.
      const spaceOnly = [...denied].every((sha) => cycle.spaceDenied?.has(sha));
      const account = who ? `le compte « ${who} »` : 'le compte de ce poste';
      parts.push(
        spaceOnly
          ? `${plural(denied.size, 'fichier de modèle non déposé', 'fichiers de modèle non déposés')} : ${account} ne peut pas déposer de modèle dans l’espace de l’équipe au point ; ${tail}`
          : `${plural(denied.size, 'fichier joint non déposé', 'fichiers joints non déposés')} : ${account} n’écrit pas dans ce projet au point ; ${tail}`,
      );
    }
    if (awaitingContent - deniedHeld > 0) parts.push(`${awaitingContent - deniedHeld} en attente du dépôt du contenu partagé (nouvel essai à la prochaine synchronisation)`);
    if (cycle.depositRefused.size) parts.push(`${plural(cycle.depositRefused.size, 'dépôt de contenu partagé refusé', 'dépôts de contenu partagé refusés')} : motif au journal`);
    if (cycle.received) parts.push(plural(cycle.received, 'contenu partagé reçu', 'contenus partagés reçus'));
    if (cycle.removed) parts.push(plural(cycle.removed, 'copie retirée', 'copies retirées'));
    if (cycle.filesDeposited) parts.push(`${plural(cycle.filesDeposited, 'fichier joint déposé', 'fichiers joints déposés')} au point`);
    if (cycle.filesReceived) parts.push(plural(cycle.filesReceived, 'fichier joint reçu', 'fichiers joints reçus'));
    if (cycle.filesMaterialized) parts.push(`${plural(cycle.filesMaterialized, 'pièce jointe posée', 'pièces jointes posées')} dans l’espace`);
    // DOC-1a : fichier déjà présent dans le Dossier des documents partagé mais d'un autre contenu que la version reçue.
    if (cycle.filesAltered?.size) parts.push(`${plural(cycle.filesAltered.size, 'fichier du dossier partagé d’un autre contenu', 'fichiers du dossier partagé d’un autre contenu')} que la version reçue : ${cycle.filesAltered.size > 1 ? 'gardés tels quels, jamais écrasés' : 'gardé tel quel, jamais écrasé'}`);
    // D233-RECEPTION-SIGNAL : versions non posées ou non vérifiées à leur place (`locate`) : dites, sans rien refuser ni promettre.
    if (cycle.filesNotPlaced?.size) {
      const n = cycle.filesNotPlaced.size;
      parts.push(`${plural(n, 'version non posée à sa place', 'versions non posées à leur place')} : ${n > 1 ? 'modifications gardées' : 'modification gardée'}, détail dans Fichiers`);
    }
    if (cycle.filesUnverified?.size) {
      const n = cycle.filesUnverified.size;
      parts.push(`${plural(n, 'version non vérifiée à sa place', 'versions non vérifiées à leur place')} : rien n’a été écrasé, détail dans Fichiers`);
    }
    // DOC-2 : le point ne connaît pas encore les fichiers d'espace (modèles de document) : écritures gardées, rien n'est perdu.
    if (cycle.spaceUnsupported) parts.push('le point de synchronisation doit être mis à jour pour recevoir les modèles de document : écritures gardées en attente, rien n’est perdu');
    // L4.7b (arbitrage REP-20261009-1920) : contenu définitivement absent des deux côtés — synchronisé sans lui, dit.
    if (cycle.filesMissing.size) parts.push(`${plural(cycle.filesMissing.size, 'fichier joint introuvable', 'fichiers joints introuvables')} au point et sur ce poste : ${cycle.filesMissing.size > 1 ? 'écritures synchronisées' : 'écriture synchronisée'} sans le fichier`);
    // FIN-A, F1 : compteurs des fichiers joints du dernier cycle gardés pour l'écran (`sync.status().files`), propres au poste.
    this.s.tx(() =>
      this.stateSet(
        'last_files',
        JSON.stringify(
          summarizeFiles(
            { deposited: cycle.filesDeposited, received: cycle.filesReceived, materialized: cycle.filesMaterialized, pending: cycle.filesPending, missing: cycle.filesMissing, denied: cycle.filesDenied, spaceDenied: cycle.spaceDenied, altered: cycle.filesAltered, notPlaced: cycle.filesNotPlaced, notPlacedUnlettered: cycle.filesNotPlacedUnlettered, unverified: cycle.filesUnverified },
            new Date().toISOString(),
          ),
        ),
      ),
    );
    if (heldContent) parts.push(`${plural(heldContent, 'opération reçue', 'opérations reçues')} en attente de ${heldContent > 1 ? 'leur fichier' : 'son fichier'} (nouvel essai à la prochaine synchronisation)`);
    if (cycle.tokenRefused) parts.push('jeton refusé pour les contenus partagés : copies masquées');
    if (executed) parts.push(plural(executed, 'élément de file exécuté', 'éléments de file exécutés'));
    // R1 de la relance 1 de CAL-l : la phrase est décidée plus bas, après le réalignement (relance 2, Q3) ; sa place est gardée ici.
    const modeSaidAt = modeChangesRefused ? parts.length : -1;
    // Revue LK6-b2 : les opérations passées « ancien nœud » par cette synchronisation sont dites.
    if (retired) parts.push(`${plural(retired, 'saisie sous un autre nœud, gardée', 'saisies sous un autre nœud, gardées')} ici (à renvoyer depuis le journal)`);
    if (waiting) {
      const offset = this.clockOffset();
      parts.push(`${plural(waiting, 'gardée', 'gardées')} à envoyer : horloge de ce poste${offset !== null ? ` en avance de ${Math.round(offset / 60_000)} min` : ''} sur le point, à corriger`);
    }
    // Opérations gardées pour l'horloge ou le dépôt d'un contenu : dites une seule fois (revue MC37-KD-10).
    if (pendingOther - waiting - awaitingContent > 0) parts.push(`${pendingOther - waiting - awaitingContent} en attente (autre compte ou ancien nœud)`);
    // Objets du point absents de ce poste (MC16-K-8) : dits à chaque synchronisation tant qu'ils manquent, même après
    // « prendre acte ».
    if (resetProposals) parts.push(`${plural(resetProposals, 'proposition acceptée', 'propositions acceptées')} ici, ${resetProposals > 1 ? 'refusées' : 'refusée'} par le point : ${resetProposals > 1 ? 'remises' : 'remise'} en attente sur ce poste`);
    // Statut d'un objet que le workflow de ce poste interdit de réaligner (MC16-K-4, MC18-K-1) : dit à chaque
    // synchronisation tant qu'il dure, même après « prendre acte ».
    const statusGaps = this.statusGaps();
    if (statusGaps) parts.push(`${plural(statusGaps, 'objet', 'objets')} au statut différent de celui du point (conflit pris en acte, statut non réalignable ici)`);
    const missing = this.missingPointObjects();
    if (missing) parts.push(`${plural(missing, 'objet du point absent', 'objets du point absents')} de ce poste (les opérations reçues sur eux n’y sont pas appliquées ; rejoindre de nouveau l’espace les fait venir)`);
    // Portée (L2-b) : opérations retenues hors de la copie et différence de portée consignée — dits, jamais masqués.
    if (heldScope) parts.push(`${plural(heldScope, 'opération du point retenue', 'opérations du point retenues')} : hors de la portée de cette copie`);
    if (outOfScopeMarked) parts.push(`${plural(outOfScopeMarked, 'écriture hors de votre portée gardée', 'écritures hors de votre portée gardées')} au journal (jamais envoyées)`);
    if (copyDocs) parts.push(plural(copyDocs, 'document de copie du point appliqué', 'documents de copie du point appliqués'));
    // Réalignement de la copie sur la portée du compte (R-48, lot L2-c, §B.1) : exécuté ici, après envoi et tirage —
    // le dossier courant est remplacé par la copie préparée (état réduit du point + données propres au poste
    // reportées). `this.s` est fermé par l'échange : tout accès à la session est fait avant ; `lastSeq` et le drapeau
    // sont ceux rendus par le réalignement.
    let lastSeq = Number(this.stateGet('last_seq') ?? '0');
    // Signal de portée du point ouvert à cet instant : lu ici, avant le réalignement (la phrase de portée du bilan en dépend quand un changement de la façon de
    // compter est refusé dans ce cycle, et la session est fermée ensuite).
    const scopeSignalOpen = modeChangesRefused > 0 && this.openScopeChange() !== null;
    let realigned: boolean | undefined;
    let recovered: number | undefined;
    if (scopeDrift && this.realigner) {
      try {
        const rr = await this.realigner();
        realigned = rr.realigned;
        if (rr.recovered !== undefined) recovered = rr.recovered;
        if (rr.message) parts.push(rr.message);
        if (rr.realigned) {
          scopeDrift = false;
          lastSeq = rr.lastSeq ?? lastSeq;
        }
      } catch (e) {
        realigned = false;
        parts.push(`réalignement interrompu : ${PosError.is(e) ? e.message : 'erreur interne'} — la copie précédente est conservée`);
      }
    }
    // Relance 2, Q3 : « la copie reprend l'état du point » n'est dit que si le réalignement de ce cycle a abouti ; sinon la copie garde encore le changement.
    if (modeSaidAt >= 0) {
      parts.splice(
        modeSaidAt,
        0,
        realigned === true
          ? `${plural(modeChangesRefused, 'changement de la façon de compter refusé', 'changements de la façon de compter refusés')} par le point : la copie reprend l’état du point, l’écriture refusée est gardée dans le dossier de récupération`
          : `${plural(modeChangesRefused, 'changement de la façon de compter refusé', 'changements de la façon de compter refusés')} par le point : ce poste garde encore le changement refusé ; la copie reprendra l’état du point au prochain réalignement réussi (essayé à chaque synchronisation), et l’écriture refusée ira alors au dossier de récupération`,
      );
    }
    // Un réalignement demandé par ce seul refus (aucun signal de portée du point) est déjà dit ci-dessus : pas de seconde phrase, fausse ici, sur la portée.
    // Aucun accès à la session ici : un réalignement refusé après la fermeture de l'espace l'a rouvert sous une autre session (`scopeSignalOpen` est lu avant).
    if (scopeDrift && !(modeChangesRefused && !scopeSignalOpen)) parts.push('portée de la copie différente de celle que le compte lit au point : réalignement de la copie requis');
    return { ok: true, message: `${parts.join(', ')}.`, sent, refused, received, receivedFailed, waiting, lastSeq, ...(scopeDrift ? { needsRealign: true } : {}), ...(realigned === undefined ? {} : { realigned }), ...(recovered === undefined ? {} : { recovered }) };
  }

  /** Marque `effect_absent` d'une écriture de ce poste (T1c) ; faux sans la colonne (espace non migré). */
  private effectAbsent(opId: string): boolean {
    try {
      return !!this.s.db.get<{ x: number }>(`SELECT 1 AS x FROM sync_ops WHERE id = ? AND effect_absent = 1`, opId);
    } catch {
      return false;
    }
  }

  /** Nombre d'objets créés au point et absents de ce poste (conflits « objet présent d'un seul côté », MC16-K-8). */
  private missingPointObjects(): number {
    const missing = new Set<string>();
    for (const r of this.s.db.all<{ entity_id: string; fields: string }>(`SELECT entity_id, fields FROM sync_conflicts WHERE kind = 'deleted-modified'`)) {
      const exists = (JSON.parse(r.fields) as ConflictDetail['fields']).find((f) => f.key === 'exists');
      if (exists?.theirs === true && !this.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', r.entity_id) && this.stateGet(`deleted-at-point:${r.entity_id}`) !== '1') missing.add(r.entity_id);
    }
    return missing.size;
  }

  /**
   * Dernier statut connu du point pour un objet (MC19-K-3) : noté à chaque changement de statut reçu et appliqué ici
   * (transition, acceptation d'une proposition de transition) ; sert à éteindre l'alerte d'écart quand le point rejoint
   * ce poste.
   */
  private notePointState(op: SyncOperation): void {
    const q = (op.params ?? {}) as { id?: unknown; to?: unknown };
    let itemId: string | null = null;
    let state: string | null = null;
    if (op.method === 'items.transition' && typeof q.id === 'string' && typeof q.to === 'string') [itemId, state] = [q.id, q.to];
    if (op.method === 'proposals.accept' && typeof q.id === 'string') {
      const p = this.s.db.get<{ kind: string; target_item_id: string | null; to_state: string | null }>('SELECT kind, target_item_id, to_state FROM proposals WHERE id = ?', q.id);
      if (p?.kind === 'transition' && p.target_item_id && p.to_state) [itemId, state] = [p.target_item_id, p.to_state];
    }
    if (itemId && state) this.s.tx(() => this.stateSet(`point-state:${itemId}`, state));
  }

  /**
   * Objets dont un conflit de statut a été pris en acte et dont le statut ici est encore celui de ce poste (`mine`),
   * différent de celui du point (MC18-K-1).
   */
  private statusGaps(): number {
    const gaps = new Set<string>();
    for (const r of this.s.db.all<{ entity_id: string; fields: string }>(`SELECT entity_id, fields FROM sync_conflicts WHERE kind = 'transition-invalid' AND state = 'resolved' AND resolution = 'acknowledge'`)) {
      const f = (JSON.parse(r.fields) as ConflictDetail['fields']).find((x) => x.key === 'state');
      if (!f || f.mine === f.theirs) continue;
      const here = this.s.db.get<{ state: string; deleted_at: string | null }>('SELECT state, deleted_at FROM items WHERE id = ?', r.entity_id);
      // Statut actuel du point (MC19-K-3) : le dernier reçu, sinon celui constaté au conflit.
      const pointState = this.stateGet(`point-state:${r.entity_id}`) ?? (typeof f.theirs === 'string' ? f.theirs : null);
      if (here && !here.deleted_at && here.state === f.mine && pointState !== here.state) gaps.add(r.entity_id);
    }
    return gaps.size;
  }

  /**
   * Opérations « à envoyer » saisies sous un autre nœud que celui du coffre (revue LK5-1 : deux copies du même espace
   * sur un poste partagent la clé du nœud ; la dernière inscription l'emporte) : passées « ancien nœud », renvoyables
   * sur demande, jamais envoyées en silence sous un autre nœud ni laissées en attente sans motif.
   */
  private retireOtherNodes(current: string): number {
    return this.s.tx(() => this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'old-node', updated_at = ? WHERE state = 'pending' AND node IS NOT ?`, new Date().toISOString(), current).changes);
  }

  /** Réalignement d'une opération reçue sur un objet du noyau (C4) ; rend le résultat du nouvel essai, ou le premier. */
  private async realign(op: PulledOpV2, first: ApiResponse): Promise<ApiResponse> {
    if (first.ok || !this.replay) return first;
    const code = first.error.code;
    // Objet du point absent de ce poste, supprimé ensuite au point (MC17-K-4) : l'état concorde (absent des deux côtés),
    // il n'est plus compté « absent de ce poste » ; restauré ensuite au point (MC18-K-4) : de nouveau compté absent. Le
    // conflit d'origine n'est jamais réécrit (repère à part, propre au poste).
    const target = (op.params as { id?: unknown } | null)?.id;
    if ((op.method === 'items.delete' || op.method === 'items.restore') && typeof target === 'string' && !this.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', target)) {
      const known = this.s.db
        .all<{ fields: string }>(`SELECT fields FROM sync_conflicts WHERE kind = 'deleted-modified' AND entity_id = ?`, target)
        .some((r) => (JSON.parse(r.fields) as ConflictDetail['fields']).some((f) => f.key === 'exists' && f.theirs === true));
      if (known) {
        this.s.tx(() => this.stateSet(`deleted-at-point:${target}`, op.method === 'items.delete' ? '1' : '0'));
        return op.method === 'items.delete' ? ({ ok: true, data: null } as ApiResponse) : first;
      }
    }
    // Proposition reçue (modification ou transition) déjà acceptée par le point, refusée ici pour révision de base dépassée
    // (révision locale décalée par une écriture de ce poste non retenue, ou un arbitrage) : rejouée sur la révision
    // locale, pour que son acceptation, reçue ensuite, s'applique ici (revue MC12-K-2).
    if (op.method === 'proposals.create' && code === 'CONFLICT') {
      const q = op.params as { kind?: unknown; itemId?: unknown; baseRev?: unknown } | null;
      if (!q || (q.kind !== 'update' && q.kind !== 'transition') || typeof q.itemId !== 'string') return first;
      const item = this.s.db.get<{ rev: number; deleted_at: string | null }>('SELECT rev, deleted_at FROM items WHERE id = ?', q.itemId);
      if (!item || item.deleted_at || item.rev === q.baseRev) return first;
      return this.replay({ id: op.id, method: op.method, params: { ...(op.params as object), baseRev: item.rev }, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at, source: 'received', scopes: op.scopes });
    }
    // Acceptation reçue d'une proposition périmée ici (objet modifié sur ce poste depuis la réception de la proposition) :
    // jamais un échec silencieux (revue MC13-K-2) ; les clés dont la valeur ici diffère de celle du point sont présentées.
    if ((op.method === 'proposals.accept' || op.method === 'proposals.reject') && code === 'CONFLICT') return this.alignReceivedDecision(op, first);
    const p = op.params as { id?: unknown; rev?: unknown } | null;
    if (!['items.update', 'items.transition', 'items.delete', 'items.restore'].includes(op.method) || !p || typeof p.id !== 'string') return first;
    if (code !== 'CONFLICT' && code !== 'IMMUTABLE') return first;
    const local = this.s.db.get<{ rev: number; deleted_at: string | null }>('SELECT rev, deleted_at FROM items WHERE id = ?', p.id);
    if (!local) return first;
    let rev = local.rev;
    if (local.deleted_at && op.method !== 'items.delete' && op.method !== 'items.restore') {
      // Supprimé ici seulement (suppression de ce poste non retenue par le point) : restauré localement d'abord.
      const restored = await this.replay({ id: newId(), method: 'items.restore', params: { id: p.id, rev }, createdIds: [], accountId: op.accountId, accountName: op.accountName, at: op.at, source: 'received', scopes: op.scopes });
      if (!restored.ok) return first;
      rev = this.s.db.get<{ rev: number }>('SELECT rev FROM items WHERE id = ?', p.id)!.rev;
    }
    if (typeof p.rev === 'number' && p.rev === rev) return first;
    // Même statut déjà atteint ici (transition identique des deux côtés) : rien à rejouer, l'état concorde.
    const to = (op.params as { to?: unknown }).to;
    if (op.method === 'items.transition' && this.s.db.get<{ state: string }>('SELECT state FROM items WHERE id = ?', p.id)?.state === to) {
      return { ok: true, data: null } as ApiResponse;
    }
    return this.replay({ id: op.id, method: op.method, params: { ...(op.params as object), rev }, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at, source: 'received', scopes: op.scopes });
  }

  /**
   * Décision d'une proposition reçue du point que ce poste n'a pas pu rejouer (revues MC14-K-2, MC15-K-1, MC15-K-2,
   * QA-07) : la décision du point fait foi et est enregistrée ici, jamais une proposition « en attente » (donc rejetable)
   * alors que l'équipe l'a décidée. Rejet local contraire : la proposition est remise en attente puis l'acceptation est
   * rejouée (contenu appliqué). Sinon la décision est enregistrée (événement « décision reçue du point », MC15-K-4) et
   * l'effet est présenté : valeurs du point contre valeurs d'ici (modification, y compris une acceptation faite aussi
   * ici avec un autre contenu), statut (transition), objet créé au point absent d'ici (création). Une décision contraire
   * de ce poste est présentée (`proposal-decision`). Écritures par les méthodes du noyau de R (K-15) :
   * `resetReplicatedDecision`, `recordReplicatedDecision`. Une décision du point de même statut qu'une décision déjà
   * prise ici ne remplace rien (MC18-R-2).
   */
  private async alignReceivedDecision(op: PulledOpV2, first: ApiResponse): Promise<ApiResponse> {
    const q = (op.params ?? {}) as { id?: unknown; note?: unknown };
    if (typeof q.id !== 'string' || !this.replay) return first;
    const prop = this.s.db.get<{ id: string; status: string; kind: string; target_item_id: string | null; project_id: string; decision_operation: string | null }>(
      'SELECT id, status, kind, target_item_id, project_id, decision_operation FROM proposals WHERE id = ?',
      q.id,
    );
    if (!prop) return first;
    // Décision de cette opération du point déjà enregistrée ici (reprise après un arrêt) : rien à présenter (MC19-K-5).
    if (prop.decision_operation === op.id) return first;
    const point = op.method === 'proposals.accept' ? 'accepted' : 'rejected';
    const previous = prop.status;
    // Même décision prise ici et au point (deux acceptations hors ligne) : contenus éventuellement différents (MC15-K-1) ;
    // l'opération du point est portée ici par la méthode de R, sans rien remplacer (MC19-K-1, règle MC19-R-2).
    if (previous === point) {
      if (point === 'accepted') this.presentReceivedEffect(op, 'acceptée aussi sur ce poste, avec un autre contenu');
      this.s.proposals.recordReplicatedDecision({
        id: prop.id,
        status: point,
        decidedBy: { accountId: op.accountId, name: op.accountName },
        decidedAt: op.at,
        pointOperationId: op.id,
        note: typeof q.note === 'string' ? q.note : null,
        resultItemId: point === 'accepted' && prop.kind !== 'create' ? prop.target_item_id : null,
      });
      return first;
    }
    const decision = () => {
      if (previous === 'pending') return;
      const was = previous === 'accepted' ? 'acceptée' : 'rejetée';
      const now = point === 'accepted' ? 'acceptée' : 'rejetée';
      this.recordConflict(op.id, null, `Décision de l’équipe : proposition ${now} au point par ${op.accountName} ; elle avait été ${was} sur ce poste, décision refusée au point (une proposition n’est décidée qu’une fois). La décision de l’équipe est appliquée ici.`, {
        kind: 'proposal-decision',
        entityKind: 'proposal',
        entityId: prop.id,
        projectId: prop.project_id,
        fields: [{ key: 'status', base: 'pending', mine: previous, theirs: point }],
      });
    };
    if (point === 'accepted' && previous === 'rejected') {
      this.s.proposals.resetReplicatedDecision({ id: prop.id, pointOperationId: op.id, decidedBy: { accountId: op.accountId, name: op.accountName }, at: op.at });
      const again = await this.replay({ id: op.id, method: op.method, params: op.params, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at, source: 'received', scopes: op.scopes });
      if (again.ok) {
        decision();
        return again;
      }
      // Rejeu impossible : la décision du point est enregistrée ci-dessous (jamais laissée « en attente », MC15-K-6).
    }
    // Acceptation de ce poste refusée par le point puis remise en attente (MC18-K-1) : dite comme telle.
    const reset = this.s.db.get<{ data: string | null }>(`SELECT data FROM events WHERE entity_id = ? AND action = 'reset_from_point' ORDER BY seq DESC LIMIT 1`, prop.id);
    const wasAccepted = previous === 'pending' && !!reset && (JSON.parse(reset.data ?? '{}') as { replaced?: string }).replaced === 'accepted';
    const why = wasAccepted ? 'acceptée aussi sur ce poste, avec un autre contenu ; remise en attente ici après le refus du point' : previous === 'pending' ? 'objet modifié sur ce poste depuis sa réception' : 'rejetée sur ce poste';
    if (point === 'accepted') this.presentReceivedEffect(op, why);
    // Objet créé au point absent d'ici (création) : décision enregistrée sans objet résultat.
    const result = point === 'accepted' ? (prop.kind === 'create' ? null : prop.target_item_id) : null;
    // Décision du point enregistrée par la méthode du noyau de R (K-15, MC18-K-6) : historique au nom du décideur du point
    // (`recordedAs`), idempotente sur l'opération du point.
    this.s.proposals.recordReplicatedDecision({
      id: prop.id,
      status: point,
      decidedBy: { accountId: op.accountId, name: op.accountName },
      decidedAt: op.at,
      pointOperationId: op.id,
      note: typeof q.note === 'string' ? q.note : null,
      resultItemId: result,
    });
    decision();
    return first;
  }

  /**
   * Effet d'une acceptation reçue que ce poste n'a pas pu appliquer (MC13-K-2, MC15-K-1, MC15-K-2), présenté :
   * modification → valeurs du point (contenu de la proposition et modifications de l'acceptation) contre valeurs d'ici ;
   * transition → statut ; création → objet créé au point absent d'ici. Visible de tous les comptes du poste.
   */
  private presentReceivedEffect(op: SyncOperation & { seq: number }, why: string): void {
    const q = op.params as { id?: unknown; overrides?: { title?: unknown; fields?: Record<string, unknown> } } | null;
    if (!q || typeof q.id !== 'string') return;
    const prop = this.s.db.get<{ kind: string; target_item_id: string | null; payload: string; expected: string | null; to_state: string | null; project_id: string }>(
      'SELECT kind, target_item_id, payload, expected, to_state, project_id FROM proposals WHERE id = ?',
      q.id,
    );
    if (!prop) return;
    const by = `acceptée au point par ${op.accountName}`;
    if (prop.kind === 'create') {
      const created = op.createdIds[0];
      if (!created || this.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', created)) return;
      this.recordConflict(op.id, null, `Proposition de création ${by} (${why}) : l’objet créé au point est absent de ce poste (la synchronisation ne le recopie pas ici : rejoindre de nouveau l’espace le fait venir).`, {
        kind: 'deleted-modified',
        entityKind: 'item',
        entityId: created,
        projectId: prop.project_id,
        fields: [{ key: 'exists', base: null, mine: false, theirs: true }],
      });
      return;
    }
    if (!prop.target_item_id) return;
    const item = this.s.db.get<{ title: string; phase: string | null; state: string; fields: string; deleted_at: string | null }>(
      'SELECT title, phase, state, fields, deleted_at FROM items WHERE id = ?',
      prop.target_item_id,
    );
    if (!item) return;
    const expected = (prop.expected ? JSON.parse(prop.expected) : {}) as { title?: unknown; fields?: Record<string, unknown>; state?: unknown };
    if (prop.kind === 'transition') {
      if (!prop.to_state || prop.to_state === item.state) return;
      this.recordConflict(op.id, null, `Proposition de changement de statut ${by}, non appliquée ici (${why}). Statut du point : ${stateLabelOf(this.s, prop.target_item_id, prop.to_state)} ; statut ici : ${stateLabelOf(this.s, prop.target_item_id, item.state)}. Arbitrage à faire sur ce poste.`, {
        kind: 'transition-invalid',
        entityKind: 'item',
        entityId: prop.target_item_id,
        projectId: prop.project_id,
        fields: [{ key: 'state', base: expected.state ?? null, mine: item.state, theirs: prop.to_state }],
      });
      return;
    }
    if (prop.kind !== 'update') return;
    const payload = JSON.parse(prop.payload) as { title?: unknown; fields?: Record<string, unknown> };
    const point: Record<string, unknown> = {};
    const overrides = q.overrides ?? {};
    if (overrides.title !== undefined || expected.title !== undefined) point.title = overrides.title ?? payload.title;
    for (const [k, v] of Object.entries({ ...(payload.fields ?? {}), ...(overrides.fields ?? {}) })) point[`fields.${k}`] = v;
    const here = JSON.parse(item.fields) as Record<string, unknown>;
    const local = (key: string) => (key === 'title' ? item.title : (here[key.slice('fields.'.length)] ?? null));
    const base = (key: string) => (key === 'title' ? (expected.title ?? null) : (expected.fields?.[key.slice('fields.'.length)] ?? null));
    const fields = Object.entries(point)
      .filter(([key, v]) => !sameValue(local(key), v))
      .map(([key, v]) => ({ key, base: base(key), mine: local(key), theirs: v ?? null }));
    if (!fields.length) return;
    const shown = (v: unknown) => (typeof v === 'string' ? `« ${v} »` : JSON.stringify(v));
    this.recordConflict(
      op.id,
      null,
      (fs) => `Proposition ${by}, non appliquée ici (${why}). ${fs.length > 1 ? 'Valeurs' : 'Valeur'} du point : ${fs.map((f) => `${f.key} = ${shown(f.theirs)}`).join(', ')} ; ${fs.length > 1 ? 'valeurs' : 'valeur'} ici : ${fs.map((f) => `${f.key} = ${shown(f.mine)}`).join(', ')}. Arbitrage à faire sur ce poste.`,
      { kind: 'same-field', entityKind: 'item', entityId: prop.target_item_id, projectId: prop.project_id, fields },
    );
  }

  /**
   * Écriture de réalignement de ce poste sur le point (« garder celle du point », revue MC12-K-3), quand le compte choisi
   * n'écrit plus dans le projet : rejouée localement **comme la réception**, jamais captée ni envoyée. Contrôle d'accès du
   * rejeu : compte auteur de la dernière **opération reçue du point** qui a touché cet objet (journal de réception, EC-56,
   * revue EC56-1 : jamais un réalignement antérieur, donc jamais un arbitre sans droit). Historique : auteur distinct
   * (`actorId`/`actorName`, EC-56), le compte qui arbitre, avec la mention « réalignement sur le point (sans droit
   * d'écriture) » (MC13-K-3) ; `accountName` garde ce même texte (colonnes d'auteur du contenu inchangées). Limite : un
   * objet reçu avant la version qui tient ce journal n'a pas d'auteur connu (« prendre acte » reste offert).
   */
  async realignAsPoint(method: string, params: Record<string, unknown>, entityId: string): Promise<ApiResponse> {
    // Réalignement d'un objet du noyau seulement (revue MC35-KR-3) : la source `received` ne couvre jamais une autre
    // méthode choisie par ce poste.
    if (!method.startsWith('items.')) return { ok: false, error: { code: 'FORBIDDEN', message: 'Réalignement réservé aux objets du noyau.' } } as ApiResponse;
    const author = this.s.db.get<{ account_id: string }>(
      'SELECT account_id FROM sync_received_entities WHERE entity_id = ? AND account_id <> ? ORDER BY seq DESC LIMIT 1',
      entityId,
      this.s.actor.id,
    );
    if (!this.replay || !author) return { ok: false, error: { code: 'FORBIDDEN', message: 'Aucun auteur d’une valeur du point sur cet objet.' } } as ApiResponse;
    const mention = `${this.s.actor.name} — réalignement sur le point (sans droit d’écriture)`;
    // Jamais repris d'une opération reçue : l'auteur inscrit est toujours le compte qui arbitre sur ce poste.
    return this.replay({ id: newId(), method, params, createdIds: [], accountId: author.account_id, accountName: mention, actorId: this.s.actor.id, actorName: mention, source: 'received' });
  }

  /** Identité d'un point lue sans jeton (`/v1/identity`, C7 (d)) ; `null` si l'adresse ne répond pas en point. */
  private async identityAt(url: string, pin: string | null): Promise<string | null> {
    const target = `${url}/v1/identity`;
    const via = this.viaFor(target, pin);
    try {
      const res = await boundedFetch(via, { method: 'GET', url: target, headers: { accept: 'application/json' } }, { timeoutMs: 10_000, maxBytes: 4096 });
      if (res.status !== 200) return null;
      const body = identityResponseSchema.safeParse(JSON.parse(new TextDecoder().decode(res.body)));
      return body.success && body.data.protocol === SYNC_PROTOCOL_V2 ? body.data.pointId : null;
    } catch (e) {
      // Empreinte différente (O-3) : dit tel quel, jamais « ne répond pas ».
      if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_MESSAGE);
      // Certificat non reconnu (revue MC42-S-3, choix R-42 ; principe de MC38-P-4) : même message qu'à la configuration
      // et à la jonction, jamais « ne répond pas comme un point ».
      if (e instanceof TransportError && e.code && UNTRUSTED_CERT_CODES.has(e.code)) throw new PosError('UNSUPPORTED', untrustedCertificateMessage(e.code));
      return null;
    }
  }

  /**
   * Point déménagé (C7 (d), ADR-K10) : l'identité du point est lue à la nouvelle adresse **sans jeton** ; égale à celle
   * vue à l'inscription (ou lue à l'adresse actuelle), l'adresse change et le jeton et le nœud sont reliés de nouveau à
   * la nouvelle origine, sans réinscription ; sinon refus exact (jamais le jeton envoyé à un autre point).
   */
  async movePoint(url: string, profile?: SyncHostingProfile, certificateSha256?: string | null): Promise<SyncStatus> {
    return this.changingLink(LINK_CHANGES.movePoint, () => this.movePointLinked(url, profile, certificateSha256));
  }

  private async movePointLinked(url: string, profile?: SyncHostingProfile, certificateSha256?: string | null): Promise<SyncStatus> {
    this.requireTeam();
    const current = this.point();
    if (!current) throw new PosError('VALIDATION', 'Aucun point configuré : configurez l’adresse du point.');
    const check = checkPointEndpoint(url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems[0] ?? 'Adresse invalide.', check.problems.map((message) => ({ path: 'url', message })));
    // D-B d'AUD-7 (g46) : après « Quitter le point », l'identité du point quitté fait foi (jamais celle lue à l'adresse
    // saisie depuis, qui pourrait être celle d'un autre point).
    const known = this.stateGet('point_id') ?? this.stateGet('left_point_id') ?? (await this.identityAt(checkPointEndpoint(current.url).url ?? current.url, current.certificate_sha256));
    // Empreinte à la nouvelle adresse (O-3) : celle donnée, sinon celle déjà épinglée (même certificat attendu) ; `null` :
    // aucune (MC35-K-E8).
    const pin = certificateSha256 === null ? null : certificateSha256 !== undefined ? pinOf(certificateSha256) : current.certificate_sha256;
    if (pin && !check.url.startsWith('https:')) {
      throw new PosError(
        'VALIDATION',
        certificateSha256 === undefined
          ? 'Une empreinte de certificat est épinglée pour l’adresse actuelle ; elle ne vaut que pour une adresse https. Pour suivre le point à une adresse sans HTTPS, retirez l’empreinte (champ vidé, « aucune empreinte »).'
          : 'Empreinte de certificat pour une adresse sans HTTPS : l’épinglage ne vaut que pour une adresse https.',
        [{ path: 'certificateSha256', message: 'adresse https attendue' }],
      );
    }
    if (!known) throw new PosError('VALIDATION', 'Identité du point actuel inconnue sur ce poste (inscription antérieure, point injoignable) : déménagement impossible à vérifier ; rejoignez l’espace à la nouvelle adresse.');
    const found = await this.identityAt(check.url, pin);
    if (!found) throw new PosError('UNSUPPORTED', 'La nouvelle adresse ne répond pas comme un point de synchronisation Project OS : rien n’est changé.');
    if (found !== known) {
      throw new PosError('VALIDATION', 'La nouvelle adresse est un autre point (identité différente) : rien n’est changé, aucun jeton n’y est envoyé. Pour un point créé depuis une archive, rejoignez l’espace de nouveau.');
    }
    const oldOrigin = originOf(current.url);
    const newOrigin = originOf(check.url)!;
    const token = this.readSecret(this.secretKey);
    const node = this.readSecret(this.nodeKey);
    this.configure(check.url, profile ?? current.profile, pin);
    // Jeton et nœud reliés à la nouvelle origine (même point : vérifié ci-dessus).
    for (const [key, stored] of [[this.secretKey, token], [this.nodeKey, node]] as const) {
      if (typeof stored !== 'string') continue;
      const bound = readBoundSecret(stored, oldOrigin);
      if (bound.state === 'ok') this.secrets.set(key, bindSecret(bound.secret, newOrigin));
    }
    this.s.tx(() => {
      this.stateSet('point_id', found);
      this.s.db.run(`DELETE FROM sync_state WHERE key = 'left_point_id'`);
    });
    this.nodeCache = null;
    return this.status();
  }

  /**
   * Remises d'un contenu partagé (lot K-14, §9.3) : `HEAD` du couple (empreinte, projet) au point. Présent : `200` ;
   * absent, retiré ou non lisible par ce compte : `404` ou `410`, `present: false`. Nombre de remises : en-tête
   * `x-pos-deliveries` (déposant ou administrateur) ; `null` si le point ne le dit pas.
   */
  async contentDeliveries(sha256: string, projectId: string): Promise<{ deliveries: number | null; present: boolean }> {
    this.requireTeam();
    const res = await this.pointRequest('HEAD', `${CONTENT_ROUTE_PREFIX}${sha256}?projectId=${encodeURIComponent(projectId)}`, this.tokenFor(), undefined, { timeoutMs: 30_000, maxBytes: 4096 });
    if (res.status === 404 || res.status === CONTENT_GONE_STATUS) return { deliveries: null, present: false };
    // Refus du jeton (revue MC31-K14C-4) : jamais lu comme « absent » (un nouveau dépôt n'est fondé que sur `present`) ;
    // un `HEAD` n'a pas de corps : motif lu dans l'en-tête `x-pos-reason`.
    if (res.status === 401 || res.status === 403) {
      const reason = res.headers.get(POS_REASON_HEADER);
      const why =
        reason === 'account_disabled'
          ? 'compte désactivé au point'
          : reason === 'token_refused'
            ? 'jeton révoqué ou jeton d’un autre point'
            : reason === 'token_expired'
              ? 'jeton arrivé à échéance (CH-97) : un nouveau jeton du compte est à demander et saisir'
              : 'jeton révoqué, compte désactivé ou jeton d’un autre point';
      throw new PosError('FORBIDDEN', `Le point refuse le jeton de ce poste (${why}) : remises inconnues, rien n’est déposé de nouveau.`);
    }
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    const n = Number(res.headers.get(POS_DELIVERIES_HEADER));
    return { deliveries: res.headers.get(POS_DELIVERIES_HEADER) !== null && Number.isInteger(n) && n >= 0 ? n : null, present: true };
  }

  /**
   * Sortie de ce poste (C7 (e), ADR-K10) : le point détache le nœud (s'il répond), puis nœud, jeton et adresse sont
   * effacés ici ; les opérations non envoyées restent présentées (« poste non inscrit »), jamais perdues.
   */
  async leave(): Promise<{ status: SyncStatus; message: string }> {
    // Jamais pendant un cycle (relecture croisée du 2026-10-16) : les opérations « gardées ici » le restent.
    return this.changingLink(LINK_CHANGES.leave, () => this.leaveTeam());
  }

  private async leaveTeam(): Promise<{ status: SyncStatus; message: string }> {
    this.requireTeam();
    const node = this.node();
    // Coffre indisponible ou illisible (revue MC30-K-2) : le nœud n'est pas lu, il peut rester attribué au point. Coffre
    // lisible mais sans nœud alors que l'espace a été inscrit au point (`token_account`, écrit à l'inscription ; recette
    // Windows RW-K-1 : coffre d'un autre poste ou réinitialisé, espace copié dans le même dossier) : le nœud existe au
    // point et n'est pas détaché, jamais « aucun nœud à détacher ». Le nœud lui-même n'est jamais déduit de l'espace
    // (A3L-2) : seul le message en dépend.
    const registeredHere = node.state === 'not-registered' && this.stateGet('token_account') !== null;
    // Nœud toujours dans le coffre mais lié à une autre adresse de point (adresse changée par `sync.configure` vers un
    // autre point, revue MC56-K-1) : ni « absent », ni attribué au point de l'adresse actuelle.
    const current = this.point();
    const storedNode = node.state === 'not-registered' ? this.readSecret(this.nodeKey) : null;
    // Secret du nœud malformé (revue MC57-K-2) : illisible, jamais « lié à une autre adresse ».
    const malformed = typeof storedNode === 'string' && !isBindingShape(storedNode);
    const otherAddress = !malformed && typeof storedNode === 'string' && readBoundSecret(storedNode, current ? originOf(current.url) : null).state === 'other-address';
    let told =
      node.state === 'unavailable' || node.state === 'unreadable' || malformed
        ? 'nœud de ce poste illisible ici : non détaché au point s’il était inscrit ; son administrateur peut révoquer le jeton de ce compte'
        : otherAddress
          ? 'nœud de ce poste lié à une autre adresse de point : non détaché à cette adresse-là ; son administrateur peut révoquer le jeton de ce compte'
          : registeredHere
            ? 'nœud de ce poste absent du coffre de ce poste alors que l’espace a été inscrit au point : non détaché au point ; son administrateur peut révoquer le jeton de ce compte'
            : 'aucun nœud à détacher';
    if (node.state === 'registered' && node.node) {
      try {
        const res = await this.pointRequest('POST', '/v1/leave', this.tokenFor(), { node: node.node });
        // Réponse lue (revue MC11-K-4) : `left: false` = le point n'avait pas ce nœud attribué à ce compte.
        let left: boolean | null = null;
        if (res.status === 200) {
          try {
            const body = JSON.parse(new TextDecoder().decode(res.body)) as { left?: unknown };
            left = typeof body.left === 'boolean' ? body.left : null;
          } catch {
            left = null;
          }
        }
        told =
          res.status !== 200
            ? `le point n’a pas détaché le nœud (HTTP ${res.status})`
            : left === true
              ? 'nœud détaché au point'
              : left === false
                ? 'le point n’avait pas ce nœud attribué à ce compte (rien à détacher)'
                : 'réponse du point illisible : détachement du nœud non confirmé';
      } catch (e) {
        told = `le point n’a pas été prévenu (${PosError.is(e) ? e.message : 'erreur de connexion'}) : son administrateur peut révoquer le jeton de ce compte`;
      }
    }
    const waiting = this.s.tx(() => {
      const n = this.s.db.run(`UPDATE sync_ops SET state = 'local', reason = 'not-registered', updated_at = ? WHERE state = 'pending'`, new Date().toISOString()).changes;
      // D-B d'AUD-7 (option 1, ORCH, g46) : l'identité du point quitté est gardée ; le curseur `last_seq` reste celui de ce
      // point, donc une inscription auprès d'un autre point sera refusée comme pour un point réinstallé.
      const leftPoint = this.stateGet('point_id');
      if (leftPoint !== null) this.stateSet('left_point_id', leftPoint);
      this.s.db.run(`DELETE FROM sync_state WHERE key IN ('token_account', 'point_id', 'served_scope', 'scope_changed', 'needs_realign', 'realign_requested', 'token_issued_at', 'token_expires_at', 'token_rotate_unsupported', 'last_files')`);
      return n;
    });
    // Copies reçues de contenus partagés retirées du poste (chemin (3) de K14-10, décision R-46 C ; dit avant la
    // confirmation à l'écran C7 (e)).
    const copies = this.modules.some((m) => m.replication?.sharedContent) ? new ContentFlows(this.s, this.modules, () => Promise.reject(new Error('hors ligne')), () => Promise.resolve(false)).removeReceived() : 0;
    this.forget();
    return {
      status: this.status(),
      message: `Ce poste a quitté l’équipe : ${told} ; ${plural(waiting, 'opération non envoyée gardée', 'opérations non envoyées gardées')} ici, ${waiting > 1 ? 'présentées' : 'présentée'} au journal ; ${plural(copies, 'copie de contenus partagés reçue', 'copies de contenus partagés reçues')} ${copies > 1 ? 'retirées' : 'retirée'} de ce poste.`,
    };
  }

  /** Conflit constaté par le point pour une opération de ce poste (C4) : enregistré, présenté jusqu'à son arbitrage. */
  private recordConflict(opId: string, accountId: string | null, message: string | ((fields: ConflictDetail['fields']) => string), d: ConflictDetail): void {
    const text = (fields: ConflictDetail['fields']) => (typeof message === 'string' ? message : message(fields));
    // Un seul conflit ouvert par clé divergente d'un objet (revue MC14-K-1) : une clé déjà présentée par un conflit ouvert
    // de même sorte sur le même objet y est rattachée ; seules les autres clés forment un nouveau conflit, dont le message
    // ne cite que ses clés (MC15-K-5). Valeur du point au rattachement (MC15-K-3) : un conflit né d'un refus du point à
    // l'envoi d'une opération de ce poste porte l'état du point le plus récent ; une opération reçue (plus ancienne dans
    // l'ordre du point) ne remplace pas sa valeur. Le message du conflit existant est complété, jamais perdu (MC15-K-5).
    if (d.kind === 'same-field' || d.kind === 'proposal-decision') {
      let remaining = d.fields;
      const newIsOwn = !!this.s.db.get('SELECT 1 AS x FROM sync_ops WHERE id = ?', opId);
      const open = this.s.db.all<{ id: string; op_id: string; fields: string; message: string }>(
        `SELECT id, op_id, fields, message FROM sync_conflicts WHERE state = 'open' AND kind = ? AND entity_id = ? AND (account_id IS NULL OR ? IS NULL OR account_id = ?) ORDER BY detected_at, id`,
        d.kind,
        d.entityId,
        accountId,
        accountId,
      );
      for (const row of open) {
        const fields = JSON.parse(row.fields) as ConflictDetail['fields'];
        const keys = new Set(fields.map((f) => f.key));
        const shared = remaining.filter((f) => keys.has(f.key));
        if (!shared.length) continue;
        const existingIsOwn = !!this.s.db.get('SELECT 1 AS x FROM sync_ops WHERE id = ?', row.op_id);
        const keepTheirs = existingIsOwn && !newIsOwn;
        // Entité qui n'est pas un objet (T6, sonde R5 de la relecture du tour 2) : deux saisies refusées de ce poste sur la
        // même clé forment un seul conflit ; « la vôtre » y devient la plus récente (dernière intention, proposée par
        // « Saisir… »), la base reste celle de la première. Objets du noyau : règle MC14-K-1 inchangée.
        const latestMine = newIsOwn && existingIsOwn && d.entityKind !== 'item';
        const merged = fields.map((f) => {
          const n = shared.find((x) => x.key === f.key);
          if (!n || keepTheirs) return f;
          return latestMine ? { ...f, mine: n.mine, theirs: n.theirs } : { ...f, theirs: n.theirs };
        });
        // Texte composé avec les valeurs gardées (MC16-K-2) : la carte ne se contredit pas.
        const added = text(shared.map((f) => (keepTheirs ? { ...f, theirs: fields.find((x) => x.key === f.key)?.theirs ?? f.theirs } : f)));
        const composed = row.message.includes(added) ? row.message : `${row.message} — ${added}`;
        this.s.db.run('UPDATE sync_conflicts SET fields = ?, message = ? WHERE id = ?', JSON.stringify(merged), composed, row.id);
        remaining = remaining.filter((f) => !keys.has(f.key));
      }
      if (!remaining.length) return;
      d = { ...d, fields: remaining };
    }
    // Statut du point constaté par ce conflit : dernier statut connu du point pour l'objet (MC19-K-3).
    const pointState = d.kind === 'transition-invalid' ? d.fields.find((f) => f.key === 'state')?.theirs : undefined;
    if (typeof pointState === 'string') this.stateSet(`point-state:${d.entityId}`, pointState);
    this.s.db.run(
      `INSERT INTO sync_conflicts (id, op_id, kind, message, entity_kind, entity_id, project_id, fields, account_id, detected_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (op_id, kind, entity_id) DO NOTHING`,
      newId(),
      opId,
      d.kind,
      text(d.fields),
      d.entityKind,
      d.entityId,
      d.projectId,
      JSON.stringify(d.fields),
      accountId,
      new Date().toISOString(),
    );
  }

  /**
   * Conflits de synchronisation de ce poste (C4) : ceux du compte choisi, et les écarts de références (visibles de tous
   * sur ce poste), les plus récents d'abord.
   */
  conflicts(state: 'open' | 'resolved', limit: number): SyncConflict[] {
    return this.s.db
      .all<ConflictRow>('SELECT * FROM sync_conflicts WHERE state = ? AND (account_id IS NULL OR account_id = ?) ORDER BY detected_at DESC, id LIMIT ?', state, this.s.actor.id, limit)
      .map((r) => this.withRecoveryItem(toConflict(r, this.originParams(r))));
  }

  /** Conflit reporté par un réalignement (T1c) : entrée du dossier de récupération qui garde la valeur de ce poste. */
  private withRecoveryItem(c: SyncConflict): SyncConflict {
    if (c.resolution !== 'realigned') return c;
    let id: string | null = null;
    try {
      id = this.s.db.get<{ id: string }>(`SELECT id FROM sync_recovery_items WHERE kind = 'refused-value' AND origin_operation_id = ? AND item_key = ?`, c.opId, c.id)?.id ?? null;
    } catch {
      id = null;
    }
    return { ...c, recoveryItemId: id };
  }

  /** Conflit ouvert du compte choisi (ou écart de référence), avec ses choix d'arbitrage. */
  conflict(id: string): SyncConflict {
    const row = this.s.db.get<ConflictRow>('SELECT * FROM sync_conflicts WHERE id = ?', id);
    if (!row || (row.account_id !== null && row.account_id !== this.s.actor.id)) throw new PosError('NOT_FOUND', 'Conflit introuvable pour le compte choisi sur ce poste.');
    return toConflict(row, this.originParams(row));
  }

  /**
   * Opération d'origine d'un conflit d'une entité qui n'est pas un objet (T6) : écriture de ce poste refusée par le point,
   * gardée au journal — méthode, paramètres, heure, base causale et changements lus par l'auteur. Base de la nouvelle
   * saisie d'arbitrage (« même champ ») et du renvoi (« droit retiré »). Conflit « droit retiré » : seulement pour une
   * écriture dont l'entité est gardée (`op-entity`), hors objets du noyau et propositions, sans objet créé — jamais une
   * création renvoyée, jamais une décision de proposition rejouée. `null` sinon, ou pour une opération absente du journal.
   */
  entityOrigin(c: { kind: string; entityKind: string; opId: string }): { method: string; params: Record<string, unknown>; at: string; baseSeq: number | null; changes: FieldChange[] | null } | null {
    if (c.entityKind === 'item') return null;
    if (c.kind !== 'same-field' && !(c.kind === 'right-removed' && this.opEntity(c.opId))) return null;
    const r = this.s.db.get<{ method: string; params: string | null; at: string; base_seq: number | null; changes: string | null; created_ids: string }>('SELECT method, params, at, base_seq, changes, created_ids FROM sync_ops WHERE id = ?', c.opId);
    if (!r?.params) return null;
    if (c.kind === 'right-removed' && (r.method.startsWith('items.') || r.method.startsWith('proposals.') || r.created_ids !== '[]')) return null;
    try {
      const params = JSON.parse(r.params) as unknown;
      if (!params || typeof params !== 'object' || Array.isArray(params)) return null;
      const changes = r.changes ? (JSON.parse(r.changes) as FieldChange[]) : null;
      return { method: r.method, params: params as Record<string, unknown>, at: r.at, baseSeq: r.base_seq, changes: Array.isArray(changes) ? changes : null };
    } catch {
      return null;
    }
  }

  private originParams(r: ConflictRow): Record<string, unknown> | null | undefined {
    if (r.entity_kind === 'item' || (r.kind !== 'same-field' && r.kind !== 'right-removed')) return undefined;
    return this.entityOrigin({ kind: r.kind, entityKind: r.entity_kind, opId: r.op_id })?.params ?? null;
  }

  /** Dernier numéro local du journal des opérations (nouvelle saisie d'arbitrage : une opération a-t-elle été captée ?). */
  lastLocalSeq(): number {
    return Number(this.s.db.get<{ n: number | null }>('SELECT MAX(local_seq) AS n FROM sync_ops')?.n ?? 0);
  }

  /** Dernier numéro du point reçu par ce poste (`last_seq`), 0 avant toute réception. */
  receivedSeq(): number {
    return Number(this.stateGet('last_seq') ?? '0');
  }

  /**
   * Entité d'un conflit d'écriture (T6), gardée avec son opération tant que le conflit est ouvert (identifiant entier,
   * numéro de l'événement écrit par l'écriture refusée), et dernier événement de cette entité sur ce poste.
   */
  conflictEntity(c: { opId: string }): { kind: string; id: string; projectId: string | null; eventSeq: number | null; latest: { seq: number; at: string } | null } | null {
    const e = this.opEntity(c.opId);
    if (!e) return null;
    const latest = this.s.db.get<{ seq: number; at: string }>('SELECT seq, at FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', e.id) ?? null;
    return { kind: e.kind, id: e.id, projectId: e.projectId, eventSeq: e.eventSeq, latest };
  }

  /** Entité d'une écriture gardée avec son opération (T6) jusqu'à son issue au point, ou jusqu'à l'arbitrage de son conflit. */
  private opEntity(opId: string): { kind: string; id: string; projectId: string | null; summary: string | null; eventSeq: number | null } | null {
    const raw = this.stateGet(`op-entity:${opId}`);
    if (!raw) return null;
    try {
      const e = JSON.parse(raw) as { kind?: unknown; id?: unknown; projectId?: unknown; summary?: unknown; eventSeq?: unknown };
      if (typeof e.kind !== 'string' || typeof e.id !== 'string') return null;
      return {
        kind: e.kind,
        id: e.id,
        projectId: typeof e.projectId === 'string' ? e.projectId : null,
        summary: typeof e.summary === 'string' ? e.summary : null,
        eventSeq: typeof e.eventSeq === 'number' ? e.eventSeq : null,
      };
    } catch {
      return null;
    }
  }

  private dropOpEntity(opId: string): void {
    this.s.db.run('DELETE FROM sync_state WHERE key = ?', `op-entity:${opId}`);
  }

  /**
   * Entité d'une écriture d'arbitrage (T6 : « saisir », « renvoyer ma saisie ») reportée de l'écriture refusée `fromOpId`
   * sur les opérations captées depuis `sinceLocalSeq` qui n'en ont pas — une capacité réécrite à sa valeur actuelle est
   * captée sans événement, donc sans entité lue à la capture. Un nouveau refus « droit retiré » de cette saisie est ainsi
   * présenté avec la capacité visée, et renvoyable comme le premier. Numéro d'événement : le dernier de l'entité ici.
   * Résumé de la saisie refusée gardé pour un renvoi (même saisie) seulement (`withSummary`).
   */
  carryOpEntity(fromOpId: string, sinceLocalSeq: number, withSummary: boolean): void {
    const e = this.opEntity(fromOpId);
    if (!e) return;
    const latest = this.s.db.get<{ seq: number }>('SELECT seq FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', e.id)?.seq ?? e.eventSeq;
    this.s.tx(() => {
      for (const r of this.s.db.all<{ id: string }>(`SELECT id FROM sync_ops WHERE local_seq > ? AND state IN ('pending', 'local')`, sinceLocalSeq)) {
        if (!this.stateGet(`op-entity:${r.id}`)) this.stateSet(`op-entity:${r.id}`, JSON.stringify({ kind: e.kind, id: e.id, projectId: e.projectId, summary: withSummary ? e.summary : null, eventSeq: latest }));
      }
    });
  }

  /**
   * Conflit d'une écriture de ce poste sur une entité qui n'est pas un objet (T6), tel qu'il est présenté : un refus
   * « droit retiré » rendu par le point sans entité (aucun `params.id`) reçoit celle de l'écriture (genre, identifiant
   * borné, projet) ; le texte nomme le projet et reprend le résumé de la saisie, et dit ce qui reste possible. Tout
   * autre conflit est rendu tel quel.
   */
  private withOpEntity(opId: string, d: ConflictDetail, message: string): { detail: ConflictDetail; message: string } {
    const e = this.opEntity(opId);
    if (!e) return { detail: d, message };
    let detail = d;
    if (d.kind === 'right-removed' && !d.entityId) detail = { ...d, entityKind: e.kind.slice(0, 40), entityId: boundedEntityId(e.id), projectId: d.projectId ?? e.projectId };
    if (detail.entityKind === 'item' || detail.entityId !== boundedEntityId(e.id) || (detail.kind !== 'same-field' && detail.kind !== 'right-removed')) return { detail, message };
    const projectId = detail.projectId ?? e.projectId;
    const project = projectId ? this.s.db.get<{ name: string }>('SELECT name FROM projects WHERE id = ?', projectId)?.name : undefined;
    const what = [project ? `Projet « ${project} »` : null, e.summary ? `votre saisie : « ${e.summary} »` : null].filter(Boolean).join(' — ');
    // Rejeu d'un autre sens (règle 2 d'`analyzeEntityWrite`, défaut R7) : aucune écriture reçue ne remplace la saisie ici.
    const context = detail.kind === 'same-field' && detail.fields.some((f) => isContextKey(f.key));
    const hint = context
      ? 'Votre saisie reste sur ce poste, non synchronisée : aucune écriture reçue du point ne la remplace (la valeur du point n’y est pas appliquée). Pour la garder, saisissez-la de nouveau une fois la méthode du point reçue (« Saisir… » quand il est offert, sinon dans l’écran habituel) : elle est alors enregistrée selon cette méthode et envoyée à la prochaine synchronisation. « Prendre acte » la laisse sur ce poste seulement.'
      : detail.kind === 'same-field'
        ? 'La valeur du point est appliquée sur ce poste à la réception. Pour garder la vôtre, saisissez-la de nouveau (« Saisir… » quand il est offert, sinon dans l’écran habituel) : cette nouvelle saisie est envoyée à la prochaine synchronisation.'
        : 'Votre saisie reste sur ce poste, non synchronisée : « Renvoyer ma saisie » la refait par une saisie ordinaire, envoyée au point, une fois votre droit d’écriture rendu (sinon, prenez acte : l’écart reste sur ce poste seulement ; une nouvelle saisie de la même valeur dans l’écran habituel est envoyée aussi).';
    return { detail, message: `${message}${what ? ` ${what.charAt(0).toUpperCase()}${what.slice(1)}.` : ''} ${hint}` };
  }

  /** Arbitrage enregistré (qui, quand, choix) ; les écritures éventuelles ont déjà été faites et journalisées. */
  markResolved(id: string, choice: 'mine' | 'theirs' | 'manual' | 'acknowledge'): SyncConflict {
    const now = new Date().toISOString();
    this.s.tx(() => {
      this.s.db.run(`UPDATE sync_conflicts SET state = 'resolved', resolution = ?, resolved_by = ?, resolved_at = ? WHERE id = ? AND state = 'open'`, choice, this.s.actor.name, now, id);
      // Autres conflits ouverts sur le même objet et les mêmes clés (revue MC14-K-1) : ces clés sont arbitrées par ce
      // choix ; elles en sont retirées, et un conflit qui n'a plus de clé est clos avec le même choix (jamais une clé
      // arbitrée deux fois en sens contraires).
      const row = this.s.db.get<{ entity_id: string; fields: string }>('SELECT entity_id, fields FROM sync_conflicts WHERE id = ?', id);
      if (!row) return;
      const keys = new Set((JSON.parse(row.fields) as ConflictDetail['fields']).map((f) => f.key));
      if (!keys.size) return;
      for (const other of this.s.db.all<{ id: string; fields: string }>(`SELECT id, fields FROM sync_conflicts WHERE state = 'open' AND entity_id = ? AND id <> ? AND (account_id IS NULL OR account_id = ?)`, row.entity_id, id, this.s.actor.id)) {
        const fields = JSON.parse(other.fields) as ConflictDetail['fields'];
        const left = fields.filter((f) => !keys.has(f.key));
        if (left.length === fields.length) continue;
        if (left.length) this.s.db.run('UPDATE sync_conflicts SET fields = ? WHERE id = ?', JSON.stringify(left), other.id);
        else this.s.db.run(`UPDATE sync_conflicts SET state = 'resolved', resolution = ?, resolved_by = ?, resolved_at = ? WHERE id = ?`, choice, `${this.s.actor.name} (mêmes champs qu’un autre conflit arbitré)`, now, other.id);
      }
    });
    // Entités des écritures (T6) gardées pour l'arbitrage : retirées dès qu'aucun conflit ouvert ne les présente plus.
    this.s.tx(() => {
      for (const r of this.s.db.all<{ op_id: string }>(`SELECT DISTINCT op_id FROM sync_conflicts c WHERE c.state = 'resolved' AND NOT EXISTS (SELECT 1 FROM sync_conflicts o WHERE o.op_id = c.op_id AND o.state = 'open') AND EXISTS (SELECT 1 FROM sync_state k WHERE k.key = 'op-entity:' || c.op_id)`)) this.dropOpEntity(r.op_id);
    });
    return this.conflict(id);
  }

  /**
   * Écriture d'arbitrage faite par un appel imbriqué (non capté : méthode du poste) : journalisée ici comme une opération
   * de l'auteur, à envoyer, avec ses changements lus dans l'historique (C4). Le point la contrôle comme toute opération.
   */
  journalResolution(method: string, params: Record<string, unknown>, entityId: string, explicit?: FieldChange[]): void {
    const node = this.node();
    const ev = this.s.db.get<{ changes: string; action: string }>('SELECT changes, action FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', entityId);
    // Changements de l'arbitrage donnés explicitement (valeur du point → valeur choisie) : l'écriture locale peut n'avoir
    // rien changé ici (valeur déjà présente), mais elle doit s'appliquer au point.
    const changes = explicit
      ? JSON.stringify(explicit)
      : ev
        ? JSON.stringify((JSON.parse(ev.changes) as { field: string; before: unknown; after: unknown }[]).map((c) => ({ key: c.field, before: c.before ?? null, after: c.after ?? null })))
        : null;
    const registered = node.state === 'registered' && !!node.node;
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, reason, transactions, updated_at, changes, node, hlc, base_seq)
         VALUES (?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
        newId(),
        method,
        JSON.stringify(params),
        JSON.stringify(baseRevsOf(params)),
        this.s.actor.id,
        this.s.actor.name,
        this.s.now(),
        registered ? 'pending' : 'local',
        registered ? null : 'not-registered',
        new Date().toISOString(),
        changes,
        registered ? node.node : null,
        registered ? this.nextHlc(node.node!) : null,
        Number(this.stateGet('last_seq') ?? '0'),
      ),
    );
  }

  /**
   * Contenus (C5 partie protocole) : dépôt d'octets au point, rattachés à un projet (empreinte calculée ici, vérifiée
   * par le point). Sera utilisé par le port des fichiers des modules (contrat de C5, coordination) et par le partage des
   * enregistrements (ADR-K8) ; aucune donnée n'est jamais mise dans le journal des opérations.
   */
  async putContent(bytes: Uint8Array, projectId: string): Promise<{ sha256: string; size: number }> {
    // Borne de transport commune : la borne propre à chaque partage est imposée par son module en amont
    // (`sharedContent.maxContentBytes` et la borne de la sorte dans `recordingShares.publish`).
    if (bytes.length > CONTENT_MAX_BYTES) throw new PosError('VALIDATION', `Contenu trop volumineux (limite : ${CONTENT_MAX_BYTES} octets) : refusé avant l’envoi.`);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const res = await this.contentRequest('PUT', sha256, projectId, bytes);
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    return { sha256, size: bytes.length };
  }

  /** Lecture d'un contenu au point (droit de lecture du projet vérifié par le point) ; empreinte vérifiée ici. */
  async getContent(sha256: string, projectId?: string): Promise<Uint8Array> {
    const res = await this.contentRequest('GET', sha256, projectId ?? null, undefined);
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    if (createHash('sha256').update(res.body).digest('hex') !== sha256) throw new PosError('VALIDATION', 'Contenu reçu altéré (empreinte différente) : écarté.');
    return res.body;
  }

  private async contentRequest(method: 'PUT' | 'GET', sha256: string, projectId: string | null, body: Uint8Array | undefined) {
    const p = this.point();
    if (!p) throw new PosError('VALIDATION', 'Aucune adresse de point configurée.');
    const check = checkPointEndpoint(p.url);
    if (!check.ok || !check.url) throw new PosError('VALIDATION', check.problems.join(' '));
    const token = this.tokenFor();
    const url = `${check.url}${CONTENT_ROUTE_PREFIX}${sha256}${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`;
    const via = this.viaFor(url);
    try {
      return await boundedFetch(
        via,
        { method, url, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/octet-stream' } : {}) }, ...(body ? { body } : {}) },
        { timeoutMs: 120_000, maxBytes: CONTENT_MAX_BYTES + 64 * 1024 },
      );
    } catch (e) {
      if (isPinMismatch(e)) throw new PosError('FORBIDDEN', PIN_MISMATCH_MESSAGE);
      throw new PosError('UNSUPPORTED', transportMessage(e, [token]));
    }
  }

  /** Opération refusée de ce poste remise « à envoyer » avec des paramètres corrigés (code de projet, C4). */
  resendWith(opId: string, patch: Record<string, unknown>): void {
    const row = this.s.db.get<OpRow>(`SELECT * FROM sync_ops WHERE id = ? AND state = 'refused'`, opId);
    if (!row) throw new PosError('NOT_FOUND', 'Opération refusée introuvable sur ce poste.');
    const node = this.node();
    if (node.state !== 'registered' || !node.node) throw new PosError('VALIDATION', 'Poste non inscrit au point : inscrivez-le avant de renvoyer.');
    const params = { ...(JSON.parse(row.params ?? '{}') as Record<string, unknown>), ...patch };
    // Nouvelle opération (nouvel identifiant : le point garde le refus de l'ancienne, idempotence P31-10) ; l'ancienne
    // reste refusée, présentée.
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, state, transactions, updated_at, changes, node, hlc, base_seq)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, NULL, ?, ?, ?)`,
        newId(),
        row.method,
        JSON.stringify(params),
        row.created_ids,
        row.base_revs,
        row.account_id,
        row.account_name,
        this.s.now(),
        new Date().toISOString(),
        node.node,
        this.nextHlc(node.node!),
        Number(this.stateGet('last_seq') ?? '0'),
      ),
    );
  }

  /** Journal de ce poste, pour la présentation (« écrit localement, non synchronisé », refus, interruptions). */
  journal(limit = 200): SyncJournal {
    // Lecture seule (revue LK6-3) : aucun retrait ici ; les méthodes du poste (dont cet appel) ne sont jamais présentées.
    const station = (m: string) => matchesMethodPattern(m, STATION_METHOD_PATTERNS);
    // Filtré par compte (CH-80, constat B-17) : seules les opérations du compte choisi sont présentées — jamais
    // celles d'un autre compte. Les sections sans compte (divergences, dépôts, file d'envoi, réalignement) sont
    // des lignes opérationnelles du poste : conservées. Poste sans compte (mode individuel) : pas de filtre.
    const acc = this.s.actor;
    const mine = acc.id ? ' AND account_id = ?' : '';
    const args = acc.id ? [acc.id] : [];
    const counts = { open: 0, pending: 0, applied: 0, refused: 0, local: 0, interrupted: 0 } as SyncJournal['counts'];
    for (const r of this.s.db.all<{ state: JournalState; method: string }>(`SELECT state, method FROM sync_ops WHERE 1=1${mine}`, ...args)) if (!station(r.method)) counts[r.state] += 1;
    const rows = this.s.db
      .all<OpRow>(`SELECT * FROM sync_ops WHERE (state <> 'applied' OR origin_at IS NOT NULL)${mine} ORDER BY local_seq DESC LIMIT ?`, ...args, limit + 20)
      .filter((r) => !station(r.method))
      .slice(0, limit);
    const entries: SyncJournalEntry[] = rows.map((r) => {
      const reason = r.reason as JournalReason;
      return {
        id: r.id,
        method: r.method,
        state: r.state,
        stateLabel: JOURNAL_STATE_LABELS[r.state],
        reason,
        reasonLabel: reason ? JOURNAL_REASON_LABELS[reason] : null,
        accountName: r.account_name,
        at: r.at,
        transactions: r.transactions,
        error: r.error ? (JSON.parse(r.error) as { code: string; message: string }) : null,
        pointSeq: r.point_seq,
        originAt: r.origin_at,
        resendable: r.state === 'local' && (reason === 'old-node' || reason === 'not-registered'),
      };
    });
    // Opérations reçues du point (B-17) : celles d'un autre compte ne sont jamais montrées au compte choisi.
    // `account_id` est porté à l'écriture depuis `sync.0015` (CH-99) : le filtre s'applique à l'identifiant —
    // deux comptes homonymes ne partagent plus leurs lignes. Repli documenté sur le nom pour les lignes sans
    // identifiant (écrites avant la migration et non remplies : auteur non déductible) — la collision entre
    // homonymes ne subsiste que pour ces lignes anciennes ; une ligne sans identifiant ni nom correspondant
    // n'est montrée à personne.
    const receivedFilter = acc.name ? ' AND (account_id = ? OR (account_id IS NULL AND account_name = ?))' : '';
    const receivedArgs = acc.name ? [acc.id, acc.name] : [];
    const failed = this.s.db
      .all<{ id: string; method: string; account_name: string; account_id: string | null; point_seq: number; error: string }>(`SELECT id, method, account_name, account_id, point_seq, error FROM sync_received WHERE outcome = 'failed'${receivedFilter} ORDER BY point_seq`, ...receivedArgs)
      .map((r) => ({ id: r.id, method: r.method, accountName: r.account_name, accountId: r.account_id, pointSeq: r.point_seq, error: JSON.parse(r.error) as { code: string; message: string } }));
    // Compteur des opérations appliquées du point : ligne opérationnelle du poste (sans détail par compte),
    // jamais filtrée — comme `lastSeq`, les divergences, les dépôts et la file d'envoi ci-dessous.
    const applied = this.s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_received WHERE outcome = 'applied'`)?.n ?? 0;
    const last = this.stateGet('last_seq');
    const divergences = this.s.db
      .all<{ op_id: string; entity_id: string; local_ref: string | null; point_ref: string; detected_at: string }>('SELECT op_id, entity_id, local_ref, point_ref, detected_at FROM sync_divergences ORDER BY id')
      .map((d) => ({ opId: d.op_id, entityId: d.entity_id, localRef: d.local_ref, pointRef: d.point_ref, detectedAt: d.detected_at }));
    const deposits = this.s.db
      .all<{ share_id: string; state: 'refused' | 'retry'; error: string | null; tried_at: string }>(`SELECT share_id, state, error, tried_at FROM sync_content_deposits WHERE state <> 'present' ORDER BY tried_at`)
      .map((r) => ({ shareId: r.share_id, state: r.state, error: r.error, triedAt: r.tried_at }));
    const outbox = this.s.db
      .all<{ element_id: string; method: string; outcome: 'done' | 'kept'; error: string | null; tried_at: string; refusal: string | null }>(
        'SELECT element_id, method, outcome, error, tried_at, refusal FROM sync_outbox_attempts WHERE error IS NOT NULL ORDER BY tried_at',
      )
      .map((r) => ({ elementId: r.element_id, method: r.method, outcome: r.outcome, error: r.error, triedAt: r.tried_at, refusal: r.refusal }));
    // Dernier réalignement de la copie (L2-d, arbitrage 2) : présenté au journal — écritures hors portée gardées.
    const realignRow = this.s.db.get<{ at: string; data: string | null }>(`SELECT at, data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1`);
    const realigned = (() => {
      if (!realignRow) return null;
      try {
        const d = JSON.parse(realignRow.data ?? '{}') as { removed?: unknown; added?: unknown; ops?: { outOfScope?: unknown } };
        const count = (v: unknown) => (Array.isArray(v) ? v.length : 0);
        return { at: realignRow.at, removed: count(d.removed), added: count(d.added), outOfScope: typeof d.ops?.outOfScope === 'number' ? d.ops.outOfScope : 0 };
      } catch {
        return { at: realignRow.at, removed: 0, added: 0, outOfScope: 0 };
      }
    })();
    return { counts, entries, received: { applied, failed }, divergences, lastSeq: last === null ? null : Number(last), contents: { deposits, outbox }, realigned };
  }

  /** Opération locale qui a créé une entité (`sync.operationState { createdId }`, revue MC38-M-2). */
  operationStateByCreated(createdId: string): SyncOperationState {
    const r = this.s.db.get<{ id: string }>(
      'SELECT id FROM sync_ops WHERE EXISTS (SELECT 1 FROM json_each(sync_ops.created_ids) WHERE value = ?) ORDER BY local_seq DESC LIMIT 1',
      createdId,
    );
    return r ? this.operationState(r.id) : { id: createdId, state: 'unknown', refusal: null };
  }

  /**
   * Lecture groupée `sync.operationStates` (revues MC43-M-1 (3), MC44-K-3, choix R-42) : pour chaque identifiant créé
   * demandé, l'opération locale la plus récente qui l'a créé, en **un seul parcours** de `sync_ops` (même règle que
   * `operationStateByCreated`).
   */
  operationStatesByCreated(createdIds: readonly string[]): SyncOperationStates {
    // Objet sans prototype (revue MC44-K-2) : un identifiant tel que « constructor » a sa réponse comme les autres.
    const byCreatedId = Object.create(null) as Record<string, SyncOperationState>;
    const rows = this.s.db.all<{ created: string; id: string; state: SyncOperationState['state']; error: string | null }>(
      `SELECT c.value AS created, o.id, o.state, o.error FROM sync_ops o, json_each(o.created_ids) c
        WHERE c.value IN (SELECT value FROM json_each(?)) ORDER BY o.local_seq DESC`,
      JSON.stringify([...new Set(createdIds)]),
    );
    for (const r of rows) if (!Object.hasOwn(byCreatedId, r.created)) byCreatedId[r.created] = { id: r.id, state: r.state, refusal: refusalOf(r.state, r.error) };
    for (const c of createdIds) if (!Object.hasOwn(byCreatedId, c)) byCreatedId[c] = { id: c, state: 'unknown', refusal: null };
    return { byCreatedId };
  }

  /** État d'une opération locale et son dernier refus (`sync.operationState`, revue MC36-M-2). */
  operationState(id: string): SyncOperationState {
    const r = this.s.db.get<{ state: SyncOperationState['state']; error: string | null }>('SELECT state, error FROM sync_ops WHERE id = ?', id);
    if (!r) return { id, state: 'unknown', refusal: null };
    return { id, state: r.state, refusal: refusalOf(r.state, r.error) };
  }

  /** Jeton d'un compte émis par le point (jeton d'amorçage du premier administrateur, jamais conservé). */
  async issueAccountToken(accountId: string, bootstrapToken: string): Promise<{ accountId: string; accountName: string; token: string }> {
    this.requireTeam();
    const res = await this.pointRequest('POST', '/v1/tokens', bootstrapToken, { accountId });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    return tokenResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body)));
  }

  async revokeAccountToken(accountId: string, bootstrapToken: string): Promise<{ accountId: string; revoked: boolean }> {
    this.requireTeam();
    const res = await this.pointRequest('POST', '/v1/tokens/revoke', bootstrapToken, { accountId });
    if (res.status !== 200) throw this.pointError(res.status, res.body);
    // Réponse du point lue (MC11-P-3) : `revoked: false` quand aucun jeton de ce compte n'était actif.
    let revoked = false;
    try {
      revoked = (JSON.parse(new TextDecoder().decode(res.body)) as { revoked?: unknown }).revoked === true;
    } catch {
      throw new PosError('VALIDATION', 'Réponse du point illisible : révocation non confirmée.');
    }
    return { accountId, revoked };
  }

}

/** Paramètres d'une opération du journal (JSON), `null` si absents ou illisibles. */
function paramsOf(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Écritures en attente rejouées **avec leur juge** après un réalignement (`reapplyAfterRealign` ; correctif d'ORCH à l'intégration de la relance 2 de CAL-l, constats
 * `q1-q3-1` et `q1-q3-2` de la revue g30). Une écriture « en attente » n'a jamais été acceptée par le point : la rejouer comme une opération « reçue » sauterait, pour ces
 * deux méthodes, le juge de la façon de compter d'une répétition (`automations/service.ts`, `decides`), et un réglage fait sur une façon de compter que le point vient
 * de refuser la ramènerait dans la copie réalignée — quels que soient l'instant de sa saisie, son compte, ou la carte qui porte alors une échéance qui se répète.
 * Elles sont donc rejouées sans `source` (rejeu local : `replaySource` nul, le juge décide sur l'état du point, les contrôles restent entiers). Refusée : « à appliquer
 * au retour », gardée « à envoyer », jamais appliquée ici — le point la refuse à l'envoi. Valable : réappliquée comme toute autre écriture. Toute autre méthode garde
 * `source: 'received'`.
 */
// Intégration D-260 (relectures de la relance 3 de BAO-22 et de SONDAGES) : les écritures d'une analyse, et la modification ou
// l'ouverture d'un sondage, rejouées comme « reçues » sautaient le contrôle de révision et prenaient la révision de l'opération + 1 ;
// après un réalignement, l'écriture suivante pouvait écraser au point une modification jamais vue (ou ouvrir un questionnaire que le
// point a changé). Rejouées avec leur juge, elles restent « à appliquer au retour » si la révision du point a changé.
// Relecture de la relance 4 de SONDAGES (constat I2) : de même la clôture nominative et le retrait d'un sondage, dont la relance 4 contrôle la révision.
const JUDGED_AT_REAPPLY: ReadonlySet<string> = new Set([
  'automation.saveRepeat',
  'automation.setDueRepeat',
  'analysis.update',
  'analysis.archive',
  'analysis.restore',
  'survey.update',
  'survey.open',
  'survey.close',
  'survey.remove',
]);

/** Longueur maximale d'un identifiant désigné par une opération (même borne que `realign.ts` et le point, L2-d). */
const ID_MAX_LENGTH = 64;

/** Taille maximale d'un envoi (octets JSON) et nombre d'opérations par envoi (revue M3-K-17 ; limite du point : 8 Mio). */
const MAX_BATCH_BYTES = 4 * 1024 * 1024;
/** Réponse de réception admise par le poste : au-delà de la taille visée par le point (8 Mio) plus une opération. */
const PULL_MAX_BYTES = 48 * 1024 * 1024;

/** Taille maximale de l'état du point reçu (même borne que `sync.join` ; réalignement L2-c). */
const SNAPSHOT_MAX_BYTES = 1024 * 1024 * 1024;

/** Bornes de la réception (revue LK4-6) ; réglables pour les essais seulement. */
export const SYNC_LIMITS = { pullRounds: 2000, pullMs: 30 * 60_000 };

/**
 * Envoi au point (`POST /v1/ops`) découpé sur délai dépassé (recette Windows windows-2022, sync-relance-lk3 L20 :
 * `{ ok: false }` au lieu de `{ ok: true, sent: 205 }`) ; réglable pour les essais seulement.
 * Constat (vérifié sous Linux, 150 ms injectés par `fsync`) : le point rejoue chaque opération dans sa transaction validée
 * sur disque et ne répond qu'à la fin du lot ; 200 opérations dépassaient le délai de la requête, le cycle échouait.
 * - `timeoutMs` : délai de **chaque** requête d'envoi, inchangé (30 s, comme les autres requêtes au point) ;
 * - délai dépassé : le même début de file repart en un lot réduit de moitié (au moins une opération) ; une opération
 *   seule qui dépasse encore le délai deux fois de suite arrête l'envoi (message dit) ;
 * - réponse rapide (moins d'un quart du délai) d'un lot plein et neuf : taille doublée, jusqu'à `MAX_PUSH_OPS` ;
 * - `retries` : délais dépassés admis pendant un envoi ; `phaseMs` : durée de la phase d'envoi (échéance armée à la
 *   première requête d'envoi, vérifiée avant chaque requête ; les dépôts de contenus n'y comptent pas — relecture croisée
 *   du 2026-10-16) ; au-delà, envoi interrompu, « à reprendre » ;
 * - `maxOps` : taille ordinaire d'un lot, `MAX_PUSH_OPS` (limite du point, protocole) ; abaissée par les essais seulement,
 *   pour éprouver la même logique à petite échelle sur un disque lent (jamais au-delà de `MAX_PUSH_OPS`).
 * Sans dépassement, lots et requêtes sont ceux d'avant (taille ordinaire `MAX_PUSH_OPS`, jamais réduite sans dépassement).
 */
export const SYNC_PUSH = { timeoutMs: 30_000, retries: 16, phaseMs: 30 * 60_000, maxOps: MAX_PUSH_OPS };

/** Erreurs de `pointRequest` dues au délai dépassé (reconnues par l'envoi seul ; message inchangé). */
const TIMED_OUT = new WeakSet<PosError>();

/** Causes réseau d'une connexion réutilisée fermée par le point : une reprise d'une requête idempotente (LK4-5). */
const RETRIED_CODES = new Set(['UND_ERR_SOCKET', 'ECONNRESET']);

/** Workflow de l'objet (méthode de son projet sur ce poste), ou `null`. */
function itemWorkflow(session: WorkspaceSession, itemId: string): { workflow: WorkflowDef; typeKey: string } | null {
  try {
    const row = session.db.get<{ project_id: string; type_key: string }>('SELECT project_id, type_key FROM items WHERE id = ?', itemId);
    if (!row) return null;
    const workflow = findWorkflow(session.projects.methodOf(session.projects.get(row.project_id)), row.type_key);
    return workflow ? { workflow, typeKey: row.type_key } : null;
  } catch {
    return null;
  }
}

/** Libellé d'un statut d'objet (workflow de sa méthode), sinon sa clé (revue MC20-K-3 : messages lisibles). */
export function stateLabelOf(session: WorkspaceSession, itemId: string, key: string): string {
  return itemWorkflow(session, itemId)?.workflow.states.find((st) => st.key === key)?.label ?? key;
}

/**
 * Passage du statut du point au statut visé, évalué sur ce poste comme le point le ferait (revues MC20-K-3, MC21-K-3) :
 * workflow de l'objet (transition prévue **et** ses conditions sur les valeurs actuelles de l'objet) et règles du type.
 * `allowed` faux : raisons des faits ; le commentaire exigé n'empêche pas (il est joint à l'envoi). `null` : inconnu.
 */
export function passageCheck(session: WorkspaceSession, itemId: string, from: string, to: string): { allowed: boolean; reasons: string[]; commentRequired: boolean } | null {
  try {
    const row = session.db.get<{ project_id: string; type_key: string; title: string; fields: string }>('SELECT project_id, type_key, title, fields FROM items WHERE id = ?', itemId);
    if (!row) return null;
    const def = session.projects.methodOf(session.projects.get(row.project_id));
    const type = findType(def, row.type_key);
    const workflow = findWorkflow(def, row.type_key);
    if (!type || !workflow) return null;
    const fields = JSON.parse(row.fields) as FieldValues;
    const check = checkTransition(workflow, { title: row.title, state: from, fields }, to, type.fields, row.type_key, itemLinkedResolver(session, def, { id: itemId, projectId: row.project_id }));
    if (!check.allowed) return { allowed: false, reasons: check.reasons, commentRequired: false };
    const rules = evaluateRules(type, { title: row.title, state: to, fields }).errors;
    if (rules.length) return { allowed: false, reasons: rules.map((e) => e.message), commentRequired: false };
    return { allowed: true, reasons: [], commentRequired: check.commentRequired };
  } catch {
    return null;
  }
}

/**
 * Réponse du point lue (revue MC17-K-3) : une réponse illisible (JSON invalide, ou conflit d'une sorte connue mais mal
 * formé) est dite avec sa cause, jamais « Synchronisation interrompue. » seule. Protocole 2 : le poste exige
 * « project-os-sync/2 » annoncé à la santé (L2-a) et lit les formes v2 (`pullResponseV2Schema` au tirage).
 */
function readPointResponse<T>(schema: { parse(v: unknown): T }, body: Uint8Array, step: string): T {
  try {
    return schema.parse(JSON.parse(new TextDecoder().decode(body)));
  } catch (e) {
    const first = e && typeof e === 'object' && 'issues' in e ? (e as { issues: { path: (string | number)[]; message: string }[] }).issues[0] : undefined;
    const where = first ? ` (${first.path.join('.') || 'réponse'} : ${first.message})` : '';
    throw new PosError('VALIDATION', `Réponse du point illisible ${step}${where} : versions différentes du point et de ce poste ? Rien n’est perdu ici ; mettez le point et ce poste à la même version.`);
  }
}

/** Message exact d'un échec de transport vers le point (revue LK3-1), jamais le jeton. */
/** Causes TLS d'un certificat refusé par la validation habituelle (revue MC38-P-4, MC36-KE-6). */
const UNTRUSTED_CERT_CODES = new Set(['DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID']);

/** Dernier refus du point d'après la ligne du journal (`sync.operationState`). */
function refusalOf(state: string, error: string | null): SyncOperationState['refusal'] {
  let refusal: SyncOperationState['refusal'] = null;
  if (state === 'refused' && error) {
    try {
      const e = JSON.parse(error) as { code?: unknown; message?: unknown };
      refusal = { code: typeof e.code === 'string' ? e.code : 'CONFLICT', message: typeof e.message === 'string' ? e.message : 'Refusée par le point.' };
    } catch {
      refusal = { code: 'CONFLICT', message: 'Refusée par le point.' };
    }
  } else if (state === 'refused') refusal = { code: 'CONFLICT', message: 'Refusée par le point.' };
  return refusal;
}

/** Message d'un certificat du point non reconnu (aucun envoi : la connexion a été refusée avant toute requête). */
export function untrustedCertificateMessage(code: string): string {
  return `Certificat du point non reconnu (${code}) : certificat autosigné, d’une autorité interne, expiré ou à un autre nom. Rien n’a été envoyé. Si l’administrateur du point vous a donné l’empreinte de son certificat, saisissez-la dans « Empreinte du certificat du point ».`;
}

export function transportMessage(e: unknown, secrets: readonly string[]): string {
  if (!(e instanceof TransportError)) return 'Point injoignable : erreur de connexion.';
  if (isPinMismatch(e)) return PIN_MISMATCH_MESSAGE;
  if (e.code && UNTRUSTED_CERT_CODES.has(e.code)) return untrustedCertificateMessage(e.code);
  const detail = scrubSecrets(e.message, secrets);
  if (e.kind === 'timeout') return `Le point n’a pas répondu à temps : ${detail}`;
  if (e.kind === 'too_large') return `Réponse du point trop volumineuse pour ce poste : ${detail}`;
  return `Point injoignable : ${detail}`;
}

const UNREADABLE = Symbol('coffre illisible');

/**
 * Signal `scopeChanged` consigné sur le poste (`sync_state.scope_changed`, L2-b) : portée servie à la copie contre
 * portée lue par le compte, à l'ouverture du signal ; `resolvedAt` nul tant que la dérive est ouverte. `source` :
 * « point » (rendu dans la réponse v2, nœud suivi) ou « poste » (comparaison locale seule).
 */
interface ScopeChangeRecord {
  served: { accountId: string; projects: string[] };
  current: { accountId: string; projects: string[] };
  detectedAt: string;
  resolvedAt: string | null;
  source: 'point' | 'poste';
}

interface ConflictRow {
  id: string;
  op_id: string;
  kind: SyncConflictKind;
  message: string;
  entity_kind: string;
  entity_id: string;
  project_id: string | null;
  fields: string;
  account_id: string | null;
  detected_at: string;
  state: 'open' | 'resolved';
  resolution: 'mine' | 'theirs' | 'manual' | 'acknowledge' | 'realigned' | null;
  resolved_by: string | null;
  resolved_at: string | null;
}

/** Choix d'arbitrage offerts par sorte (C4, ADR-K9). */
const CONFLICT_CHOICES: Record<SyncConflictKind, SyncConflict['choices']> = {
  // « Prendre acte » toujours possible (revue MC12-K-3) : aucun conflit sans issue, même sans droit d'écriture.
  'same-field': ['mine', 'theirs', 'manual', 'acknowledge'],
  'deleted-modified': ['mine', 'theirs', 'acknowledge'],
  'transition-invalid': ['mine', 'theirs', 'acknowledge'],
  // Aucun réalignement possible depuis ce poste (revue MC10-K-4) : « prendre acte », jamais « garder celle du point ».
  reference: ['acknowledge'],
  'project-code': ['manual', 'acknowledge'],
  'document-version': ['acknowledge'],
  'right-removed': ['acknowledge'],
  // Décision du point déjà enregistrée ici (QA-07) : rien d'autre à faire que prendre acte.
  'proposal-decision': ['acknowledge'],
};

function toConflict(r: ConflictRow, origin?: Record<string, unknown> | null): SyncConflict {
  return {
    id: r.id,
    opId: r.op_id,
    kind: r.kind,
    // Objet présent d'un seul côté (clé `exists`, MC16-K-3) : libellé propre, sans nouvelle sorte au contrat.
    kindLabel: (JSON.parse(r.fields) as SyncConflict['fields']).some((f) => f.key === 'exists') ? 'objet présent d’un seul côté' : CONFLICT_KIND_LABELS[r.kind],
    message: r.message,
    entityKind: r.entity_kind,
    entityId: r.entity_id,
    projectId: r.project_id,
    fields: JSON.parse(r.fields) as SyncConflict['fields'],
    detectedAt: r.detected_at,
    state: r.state,
    resolution: r.resolution,
    resolvedBy: r.resolved_by,
    resolvedAt: r.resolved_at,
    choices: choicesOf(r, origin),
  };
}

/**
 * Clés d'un conflit « même champ » d'une entité qui n'est pas un objet que « Saisir » fait saisir (T6) : celles qui sont
 * des paramètres de l'écriture d'origine, hors clés du contexte. Les autres clés présentées sont relues par la méthode
 * au moment de la nouvelle saisie (unité et période d'une capacité, par exemple), jamais saisies.
 */
export function enterableKeys(fields: readonly { key: string }[], origin: Record<string, unknown>): string[] {
  return fields.filter((f) => !isContextKey(f.key) && Object.prototype.hasOwnProperty.call(origin, f.key)).map((f) => f.key);
}

/**
 * Choix d'un conflit : ceux de sa sorte, sauf pour un objet présent d'un seul côté (MC15-K-2) : présent ici seulement →
 * « garder celle du point » (le retirer ici) ou prendre acte ; présent au point seulement → prendre acte.
 *
 * Entité qui n'est pas un objet (T6 : conflit « même champ » d'un autre genre qu'`item`) : seuls les choix qui écrivent
 * vraiment. « Garder la mienne » et « garder celle du point » réécrivent un objet du noyau : jamais offerts. « Saisir »
 * refait l'écriture d'origine par un appel ordinaire, capté et envoyé (nouvelle opération), quand au moins une clé
 * présentée par le conflit est un paramètre de cette écriture (`enterableKeys` : la valeur saisie ; les autres clés,
 * relues par la méthode — unité et période d'une capacité, clés du contexte —, ne sont jamais saisies) ; « prendre
 * acte » est toujours offert.
 *
 * Refus « droit retiré » d'une écriture d'une entité qui n'est pas un objet (opération d'origine connue, `entityOrigin`) :
 * « garder la mienne » (« Renvoyer ma saisie ») refait cette écriture par un appel ordinaire, mêmes paramètres, une fois
 * le droit rendu (sonde R6 de la relecture du tour 2 ; une capacité réécrite à sa valeur actuelle est captée) ;
 * « prendre acte » garde l'écart sur ce poste seulement, non synchronisé (contrat `SyncConflict.choices`) — une nouvelle
 * saisie de la même valeur, plus tard, part encore au point.
 */
function choicesOf(r: ConflictRow, origin?: Record<string, unknown> | null): SyncConflict['choices'] {
  const fields = JSON.parse(r.fields) as SyncConflict['fields'];
  const exists = fields.find((f) => f.key === 'exists');
  if (exists) return exists.theirs === false ? ['theirs', 'acknowledge'] : ['acknowledge'];
  if (r.kind === 'same-field' && r.entity_kind !== 'item') return origin && enterableKeys(fields, origin).length > 0 ? ['manual', 'acknowledge'] : ['acknowledge'];
  if (r.kind === 'right-removed' && r.entity_kind !== 'item' && origin) return ['mine', 'acknowledge'];
  return CONFLICT_CHOICES[r.kind];
}

interface OpRow {
  local_seq: number;
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
  base_revs: string;
  account_id: string;
  account_name: string;
  at: string;
  hlc: string | null;
  node: string | null;
  state: JournalState;
  reason: string | null;
  transactions: number;
  error: string | null;
  point_seq: number | null;
  origin_at: string | null;
  changes: string | null;
  base_seq: number | null;
}

/** Valeur du coffre à la forme d'un secret lié à une adresse (`bindSecret`), quelle que soit l'adresse (revue MC57-K-2). */
function isBindingShape(stored: string): boolean {
  try {
    const b = JSON.parse(stored) as { v?: unknown; secret?: unknown; origin?: unknown } | null;
    return !!b && b.v === 1 && typeof b.secret === 'string' && typeof b.origin === 'string';
  } catch {
    return false;
  }
}
