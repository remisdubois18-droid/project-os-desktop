/**
 * Règle d'usage des connexions (fiche `connecteurs-familles` §2.18, tranche CF0 ; complétée en CF1a) — responsable :
 * Chantier M. Une forme que la version ne traite pas est refusée **partout et avant toute requête** : à la création, à
 * la modification (même d'un simple libellé), au test, au réglage de la politique, à l'analyse, à l'application et à
 * l'exécution par politique. Lire et retirer une connexion inutilisable restent permis (`list`, `get`, `syncs`,
 * `getSync`, `archive`, `setSecret`, `clearSecret`, `catalog`).
 *
 * Pourquoi : une source est rangée comme un tableur d'échange sur le transport `webdav` (les contraintes figées de la
 * base interdisent un genre nouveau) ; seul `remote.kind` la distingue d'un fichier WebDAV. Sans cette règle, la version
 * lirait une connexion `rest` comme un fichier WebDAV (`GET`, puis `PUT` si le corps se lit comme un tableur).
 *
 * Refus, dans l'ordre :
 * 1. genre réseau non traité par la version : ni `webdav`, ni `caldav`, ni un genre de source dont le module déclare
 *    `capabilities.implemented` (CF1a : `rest` seul, `sources/rest.ts`) ;
 * 2. équivalence du sens du tableur : un genre de source ⇔ (`kind = 'spreadsheet'` et `spreadsheet.direction` égal à une
 *    valeur **traitée par la version**, par comparaison exacte) ; un sens sur une connexion locale, WebDAV ou CalDAV est
 *    refusé ; CF1a traite `incoming` (CF-W ajoutera `both`) ; `calendar.direction` (agenda ICS) est hors de cette règle ;
 * 3. source entrante : tout maître vaut « la source » (`file`) ;
 * 4. `remote.source` présent ⇔ `remote.kind = 'rest'` ;
 * 5. entrée de catalogue absente ou non activable (`designed`) ;
 * 6. (CF1a) source REST : descripteur absent du contexte, version différente, valeur de paramètre ou de filtre manquante,
 *    inconnue ou hors motif, valeur de paramètre égale à « . » ou « .. » (`sourceValuesProblem`). Le descripteur jugé est
 *    celui que rend `ctx.descriptorOf`, le même que lit la lecture de la source (`service.ts`). CONN-JT2 (D-JT-3) :
 *    l'authentification rangée est l'une de celles du descripteur (« aucune » reste admise : aucun secret ne part) ; `key-token` (clé d'API et jeton) ne vaut que pour une
 *    source REST (refusé avant la règle 5 pour tout autre genre).
 *    CF-FINALISATION E7-0 (correction 11 de la relecture de la conception de T7, écart E10) : le descripteur jugé est celui
 *    de la **voie** choisie par la connexion (`remote.source.variant`, `descriptorForSource` : voie absente, inconnue ou
 *    demandée à un connecteur à une voie → refus) ; blocs `session` et `oauth` seulement d'un descripteur fourni avec
 *    l'application ; voie à bloc `oauth` jamais en http (même avec l'accord explicite) ; l'authentification rangée est
 *    l'une de celles de la voie ; « aucune » refusée pour une voie à session ou OAuth ; `session-key` et `oauth2`, comme
 *    `key-token`, ne valent que pour une source REST, et sont refusés tant que le moteur ne les traite pas
 *    (`UNTREATED_SOURCE_AUTHS` : E7-1 pour `session-key`, E7-2 pour `oauth2`).
 *
 * Les valeurs sont lues telles que rangées (JSON de la base, jamais validé à la lecture) : la règle ne suppose aucune
 * forme et refuse tout ce qu'elle ne reconnaît pas.
 */
import { SOURCE_REMOTE_KINDS, type ConnectorKind } from '../../../core/contracts/api/connectors';
import { AUTH_LABELS } from '../../../core/connectors/auth-labels';
import { connectorActivatable } from '../../../core/connectors/catalog';
import { sourceValuesProblem } from '../../../core/connectors/descriptor';
import { descriptorForSource, type AnySourceDescriptor } from '../../../core/connectors/descriptor-variants';
import { isLoopbackHost } from '../../../core/providers/endpoint';
import type { AvailableDescriptor } from './descriptor-source';
import { sourceOf } from './sources/index';

/** Genres réseau de fichier traités par cette version (règle 1) ; les genres de source sont traités selon leur module. */
export const TREATED_REMOTE_KINDS: readonly string[] = ['webdav', 'caldav'];
/** Valeurs de `spreadsheet.direction` traitées par cette version (règle 2) : `incoming` (CF1a) ; CF-W ajoutera `both`. */
export const TREATED_SOURCE_DIRECTIONS: readonly string[] = ['incoming'];

/** Authentifications d'une source REST seulement (jamais un fichier WebDAV ni un agenda CalDAV). */
export const SOURCE_ONLY_AUTHS: readonly string[] = ['key-token', 'session-key', 'oauth2'];
/**
 * Authentifications du contrat que le moteur ne traite pas encore (E7-0) : refusées avant toute requête. `session-key`
 * est traité depuis D-347 (`session-key.ts`), `oauth2` depuis D-585 (`tool-login.ts`) : la liste est vide.
 */
export const UNTREATED_SOURCE_AUTHS: readonly string[] = [];

/** Adresse de ce poste (serveur simulé des essais) : rien ne passe sur le réseau. */
function isLoopbackUrl(url: string): boolean {
  try {
    return isLoopbackHost(new URL(url.trim()).hostname);
  } catch {
    return false;
  }
}

/** Règle 1 : genre réseau traité par la version (fichier WebDAV, agenda CalDAV, ou source dont le module est traité). */
export function treatedRemoteKind(kind: string): boolean {
  return TREATED_REMOTE_KINDS.includes(kind) || !!sourceOf(kind)?.capabilities.implemented;
}

/** Accès de la règle au catalogue (remplaçable dans les essais du moteur). */
export interface UsageContext {
  /** L'entrée de catalogue existe et son état permet l'usage. */
  activatable(entryId: string): boolean;
  /** Entrée de catalogue qui porte un descripteur REST ; `null` : aucune. */
  entryOfDescriptor(descriptorId: string): string | null;
  /**
   * Descripteur disponible (règle 6 et lecture de la source), `null` : aucun. Facultatif : sans lui, toute source REST
   * est refusée (`DEFAULT_USAGE_CONTEXT`, contextes d'essai de CF0).
   */
  descriptorOf?(descriptorId: string): AvailableDescriptor | null;
}

export const DEFAULT_USAGE_CONTEXT: UsageContext = {
  activatable: connectorActivatable,
  entryOfDescriptor: () => null,
};

const NOTHING_DONE = 'Rien n’est lu ni écrit.';
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSourceKind = (k: string) => (SOURCE_REMOTE_KINDS as readonly string[]).includes(k);
const shown = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v) ?? String(v));
/** Nom d'une authentification dans un motif : celui du formulaire (liste unique `AUTH_LABELS`). */
const authName = (v: unknown) => `« ${typeof v === 'string' && Object.hasOwn(AUTH_LABELS, v) ? AUTH_LABELS[v as keyof typeof AUTH_LABELS] : shown(v)} »`;

/**
 * Motif du refus d'usage d'une connexion, ou `null` si la version la traite. `remote` : configuration réseau rangée ou
 * demandée (`null` pour un fichier local) ; `config` : configuration du genre (`{ spreadsheet }` ou `{ calendar }`).
 * `create` et `update` passent les valeurs **après fusion** avec la connexion rangée.
 */
export function usageProblem(kind: ConnectorKind | string, remote: unknown, config: unknown, ctx: UsageContext = DEFAULT_USAGE_CONTEXT): string | null {
  const net = remote === null || remote === undefined ? null : isRecord(remote) ? remote : {};
  const remoteKind = net ? (typeof net.kind === 'string' ? net.kind : shown(net.kind)) : null;
  const sheet = isRecord(config) && isRecord(config.spreadsheet) ? config.spreadsheet : null;

  // 1. Genre réseau non traité par la version (tout genre inconnu compris).
  if (remoteKind !== null && !treatedRemoteKind(remoteKind)) {
    return `Le connecteur « ${remoteKind} » n’est pas encore testé : il ne peut pas être utilisé. ${NOTHING_DONE}`;
  }

  // 2. Équivalence du sens du tableur (comparaison exacte ; `calendar.direction` hors de la règle).
  const source = remoteKind !== null && isSourceKind(remoteKind);
  const hasDirection = !!sheet && 'direction' in sheet && sheet.direction !== undefined;
  if (source) {
    if (kind !== 'spreadsheet' || !sheet) return `Une source « ${remoteKind} » se décrit comme un tableur entrant : connexion inutilisable. ${NOTHING_DONE}`;
    if (!hasDirection) return `Une source « ${remoteKind} » est toujours entrante : connexion inutilisable. ${NOTHING_DONE}`;
    if (!TREATED_SOURCE_DIRECTIONS.includes(sheet.direction as string)) {
      return `Le sens « ${shown(sheet.direction)} » n’est pas traité par cette version : connexion inutilisable. ${NOTHING_DONE}`;
    }
  } else if (hasDirection) {
    return `Un sens d’échange (« ${shown(sheet!.direction)} ») ne vaut que pour une source d’enregistrements (REST, CardDAV, Git, LDAP, flux), pas pour un fichier d’échange ni un agenda : connexion inutilisable. ${NOTHING_DONE}`;
  }

  // 3. Source entrante : la source est maître de tous ses champs.
  if (source && sheet!.direction === 'incoming') {
    const fields = Array.isArray(sheet!.fields) ? sheet!.fields : [];
    if (fields.some((f) => !isRecord(f) || f.master !== 'file')) return `Source entrante : la source est maître de tous les champs. ${NOTHING_DONE}`;
  }

  // 4. `remote.source` présent ⇔ source REST.
  const hasSource = !!net && 'source' in net && net.source !== undefined;
  if (remoteKind === 'rest' && !hasSource) return `Une source REST désigne son descripteur : connexion inutilisable. ${NOTHING_DONE}`;
  if (remoteKind !== 'rest' && hasSource) return `Seule une source REST désigne un descripteur : connexion inutilisable. ${NOTHING_DONE}`;

  // « Clé et jeton » (CONN-JT2), « clé d'accès personnelle » et « connexion par la page de l'outil » (E7-0) : seulement
  // pour une source REST ; ces secrets ne partent jamais vers un serveur de fichiers ni un agenda.
  if (net && typeof net.auth === 'string' && SOURCE_ONLY_AUTHS.includes(net.auth) && remoteKind !== 'rest') {
    return `L’authentification ${authName(net.auth)} ne vaut que pour une source REST dont le connecteur l’offre : connexion inutilisable. ${NOTHING_DONE}`;
  }

  // 5. Entrée de catalogue de la connexion : absente ou non activable → refus.
  let entry: string | null;
  if (remoteKind === null) entry = kind === 'spreadsheet' ? 'file-spreadsheet' : kind === 'calendar' ? 'file-calendar' : null;
  else if (remoteKind === 'rest') {
    const descriptor = isRecord(net!.source) && typeof net!.source.descriptor === 'string' ? net!.source.descriptor : null;
    entry = descriptor ? ctx.entryOfDescriptor(descriptor) : null;
  } else entry = remoteKind;
  if (!entry || !ctx.activatable(entry)) return `Ce connecteur n’est pas encore testé : il ne peut pas être utilisé. ${NOTHING_DONE}`;

  // 6. Source REST : descripteur disponible, même version, valeurs conformes (CF1a).
  if (remoteKind === 'rest') {
    const descriptor = (net!.source as Record<string, unknown>).descriptor as string;
    const available = ctx.descriptorOf?.(descriptor) ?? null;
    if (!available) return `Le descripteur « ${descriptor} » n’est pas disponible dans cette version : connexion inutilisable. ${NOTHING_DONE}`;
    // E7-0 (écart E10) : descripteur de la voie choisie (plat : tel quel). Le type d'`AvailableDescriptor` reste plat
    // jusqu'à E7-1 ; la forme est reconnue ici sans rien supposer.
    const resolved = descriptorForSource(available.descriptor as AnySourceDescriptor, net!.source, available.origin);
    if (resolved.problem !== null) return resolved.problem;
    const d = resolved.descriptor;
    // Correction 13 (seconde défense) : blocs d'accès seulement d'un descripteur fourni avec l'application.
    if ((d.session || d.oauth) && available.origin !== 'fourni') return `Ce connecteur ouvre une session ou une connexion par la page de l’outil : réservé aux connecteurs fournis avec l’application. Connexion inutilisable. ${NOTHING_DONE}`;
    // Correction 2 : OAuth jamais en http, même avec l'accord explicite d'une liaison non chiffrée ; ce poste (boucle locale) excepté.
    if (d.oauth && !(typeof net!.url === 'string' && (/^https:\/\//i.test(net!.url.trim()) || (/^http:\/\//i.test(net!.url.trim()) && isLoopbackUrl(net!.url))))) {
      return `La connexion par la page de l’outil n’est faite qu’en https : saisissez l’adresse en https://. Connexion inutilisable. ${NOTHING_DONE}`;
    }
    // D-JT-3 (CONN-JT2) : l'authentification rangée est l'une de celles du descripteur (le formulaire n'offre qu'elles ; un
    // appel direct ou une forme rangée ne le contourne pas). « Aucune » reste admise pour un descripteur sans bloc d'accès :
    // aucun secret ne part, et des connexions sans authentification existent (essais du coffre de CF-Ta) ; point ouvert à
    // la fiche CONN-JT2. E7-0 (correction 11) : « aucune » refusée pour une voie à session ou OAuth.
    const offered: readonly string[] = d.auth;
    if (net!.auth === 'none' && (d.session || d.oauth)) {
      return `L’authentification ${authName('none')} ne vaut pas pour ce connecteur : il demande ${offered.map(authName).join(', ')}. Connexion inutilisable. ${NOTHING_DONE}`;
    }
    if (net!.auth !== 'none' && (typeof net!.auth !== 'string' || !offered.includes(net!.auth))) {
      return `L’authentification ${authName(net!.auth)} n’est pas offerte par ce connecteur (offerte : ${offered.map(authName).join(', ')}) : connexion inutilisable. ${NOTHING_DONE}`;
    }
    if (typeof net!.auth === 'string' && UNTREATED_SOURCE_AUTHS.includes(net!.auth)) {
      return `L’authentification ${authName(net!.auth)} n’est pas encore traitée par cette version : rien ne part vers l’outil. Connexion inutilisable. ${NOTHING_DONE}`;
    }
    const problem = sourceValuesProblem(d, net!.source);
    if (problem) return problem;
  }
  return null;
}
