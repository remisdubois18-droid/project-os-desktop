/**
 * CONTRAT PARTAGÉ — capture des opérations pour la synchronisation entre postes (pré-câblage P3-1, D3-2 du moment A des
 * missions 3 ; demandes de K, ADR-K6 point 5 ; réponse K-11). Responsable : coordination.
 *
 * Une **opération** est un appel d'API **de premier niveau** validé (méthode et paramètres validés), jamais une liste de
 * changements de lignes : elle est rejouée par le même dispatcher, sous le compte auteur, avec les mêmes contrôles
 * (accès, workflow, validation). Les appels imbriqués (`ctx.app.call`) ne sont pas des opérations : leurs effets et
 * leurs identifiants créés appartiennent à l'appel de premier niveau.
 *
 * Lot de contrat K-14 et C5 (2026-10-02, `docs/CONTRACTS.md` §9) : références de fichier capturables (`FileRef`,
 * `FILE_REF_PARAM`, `fileRefsOf`) et états communs du contenu partagé hors du journal des opérations
 * (`SHARED_CONTENT_STATES`, `SHARED_COPY_STATES`), lus par le poste et le point sans connaître les noms d'un module.
 * **Aucun texte partagé** (transcription, citation, titre de réunion) **dans les paramètres d'une opération** : il voyage
 * par le canal des contenus du point (K).
 */
import { z } from 'zod';
import { isPortableSegment } from '../domain/archive-paths';

/**
 * Opération échangée entre les postes et le point (type unique ; `SyncOperation` de K s'aligne sur lui ou en dérive).
 * `baseRevs` : révision lue de chaque entité modifiée, quand elle est connue (les méthodes de modification portent
 * `rev` dans leurs paramètres validés ; K la tire de là ; la détection des conflits est C4, ADR-0013). Exceptions :
 * `proposals.create` (modification, transition) porte `itemId` et `baseRev` ; `proposals.accept` modifie l'objet visé
 * sans `rev` dans ses paramètres (la révision de base est celle de la proposition).
 */
export interface CapturedCall {
  /** Identifiant de l'opération (UUID v7 de l'appel de premier niveau) : idempotence. */
  id: string;
  method: string;
  /** Paramètres validés, forme JSON (jamais d'octets : une méthode à octets n'est pas captée). */
  params: unknown;
  /** Identifiants des entités créées, dans l'ordre de création, appels imbriqués compris. */
  createdIds: string[];
  baseRevs: Record<string, number>;
  /**
   * Compte auteur : toujours un compte (seul le mode équipe capte et rejoue ; même type que `ReplayRequest.accountId`,
   * revue P31-17). Produit par le module `sync` à partir de `CaptureCallEnd`, jamais par le noyau.
   */
  accountId: string;
  accountName: string;
  /** Horodatage logique hybride, posé par le module `sync` (nœud du coffre du poste) ; `null` avant. */
  hlc: string | null;
  /** Heure du poste à la capture. */
  at: string;
}

/**
 * Méthodes du poste, **jamais captées ni rejouées** (D3-2, A3L-8) : réglages et fenêtres du poste, espace ouvert,
 * profil, archives et restauration, synchronisation elle-même. Un module ajoute les siennes par sa déclaration
 * `replication.uncapturedMethods` (ex. choix du compte sur le poste) ; les secrets du coffre ont leur propre règle
 * (`SECRET_METHOD_PATTERNS`). Motif : nom exact ou `<espace>.*`. Limite connue (revue P31-8) : `workspace.rename` écrit
 * `workspace_meta` (répliquée) sans être captée : le nom de l'espace reste propre à chaque poste tant qu'il n'est pas
 * rendu capturable.
 */
export const STATION_METHOD_PATTERNS: readonly string[] = ['app.*', 'profile.*', 'workspace.*', 'shell.*', 'backup.*', 'sync.*', 'vault.*'];

/**
 * Méthodes **internes** (anciennes méthodes de rejeu du module `sync`, retiré ; capture et rejeu retirés, D-313, D-428) :
 * aucun chemin ne les appelle plus. Un appel direct — d'un écran ou d'un gestionnaire — est refusé par le dispatcher
 * (`FORBIDDEN`) : l'acceptation humaine d'un aperçu (règle 5 de `docs/CONTRACTS.md`) ne se contourne pas par une méthode
 * appelable. Liste de noms exacts ou de motifs (`matchesMethodPattern`) ; REP-IMP. Retrait des gestionnaires et des schémas :
 * reste ouvert (D-428, lot 3).
 */
export const REPLAY_ONLY_METHODS: readonly string[] = [
  'imports.apply',
  // Référence de base portée (S3 de `COLLAB_CONFLITS`) : `baselines.capture` se journalise sous cette méthode.
  'baselines.apply',
  // Documents entre postes (DOC-0, `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` §3.2) : contrats posés, aucun gestionnaire encore.
  'documents.recordCreation',
  'documents.recordVersion',
  'documents.recordTemplate',
  'documents.recordTemplateVersion',
  'packs.record',
  // Clôture d'un sondage anonyme (SONDAGES, D-258) : `survey.close` se journalise sous cette méthode, synthèse figée comprise.
  'survey.recordClosing',
  // Point d'avancement (BAO-7, D-259) : `report.create` se journalise sous cette méthode, cliché compris.
  'report.record',
];

/**
 * Noms de paramètres qui désignent un **chemin local** du poste (fichier ou dossier) : une méthode dont les paramètres
 * validés de premier niveau en contiennent un n'est **jamais captée** (le chemin n'existe pas sur les autres postes ; le
 * fichier suivra la synchronisation des fichiers, C5). Règle de nommage pour tout contrat : un chemin local s'appelle
 * `path`, `paths`, `directory`, `destination` ou se termine par `Path`.
 */
export const LOCAL_PATH_PARAM = /^(path|paths|directory|destination)$|Path$/;

/**
 * Méthodes qui portent un **secret** (clé, jeton, mot de passe du coffre du poste) : jamais captées ; le crochet reçoit
 * leurs transactions **sans les paramètres** (revue P31-1). Motifs `*.nom` : cette méthode dans tout espace.
 */
export const SECRET_METHOD_PATTERNS: readonly string[] = ['*.setKey', '*.clearKey', '*.setSecret', '*.clearSecret', '*.setToken', '*.clearToken', 'providers.connectClaude'];

/**
 * Noms de paramètres qui désignent un secret : une méthode dont les paramètres validés de premier niveau en contiennent
 * un n'est jamais captée et ses paramètres ne sont jamais transmis au crochet. Règle de nommage pour tout contrat : un
 * secret s'appelle `secret`, `token`, `password`, `passphrase`, `apiKey` ou se termine par `Secret`, `Token`,
 * `Password`, `Passphrase`.
 */
export const SECRET_PARAM = /^(secret|token|password|passphrase|apiKey)$|(Secret|Token|Password|Passphrase)$/;

/**
 * Raison pour laquelle un appel n'est pas capturable (le crochet reçoit quand même ses transactions) :
 * - `station` : méthode du poste ; `declared` : déclarée non captée par son module ; `undeclared` : module sans
 *   déclaration de réplication (capture **sur déclaration explicite seulement**, revue P31-2) ;
 * - `external` : effet hors de l'espace ou non déterministe (assistant, service distant, code d'extension), déclarée par
 *   son module : jamais rejouée ;
 * - `secret` : secret du poste (paramètres jamais transmis) ; `binary` : octets (paramètres jamais transmis) ;
 * - `local-path` : chemin local du poste ; `outside-call` : écriture hors d'un appel d'API.
 */
export type UncapturedReason = 'station' | 'declared' | 'undeclared' | 'external' | 'secret' | 'binary' | 'local-path' | 'outside-call';

/** Raisons pour lesquelles les paramètres ne sont jamais transmis au crochet de capture. */
export const PARAMS_WITHHELD: readonly UncapturedReason[] = ['secret', 'binary'];

/** Vrai si `method` correspond à l'un des motifs (`nom.exact`, `espace.*` ou `*.nom`). */
export function matchesMethodPattern(method: string, patterns: readonly string[]): boolean {
  return patterns.some((p) => {
    if (p.endsWith('.*')) return method.startsWith(p.slice(0, -1));
    if (p.startsWith('*.')) return method.endsWith(p.slice(1));
    return method === p;
  });
}

/** Clés de premier niveau d'un paramètre qui désignent un secret (voir `SECRET_PARAM`). */
export function secretKeys(params: unknown): string[] {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return [];
  return Object.keys(params as Record<string, unknown>).filter((k) => SECRET_PARAM.test(k));
}

/** Vrai si une valeur contient des octets (`Uint8Array`, `ArrayBuffer`, vues typées), en profondeur bornée. */
export function containsBinary(value: unknown, depth = 0): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return true;
  if (depth >= 8) return false;
  if (Array.isArray(value)) return value.some((v) => containsBinary(v, depth + 1));
  return Object.values(value as Record<string, unknown>).some((v) => containsBinary(v, depth + 1));
}

/** Clés de premier niveau d'un paramètre qui désignent un chemin local (voir `LOCAL_PATH_PARAM`). */
export function localPathKeys(params: unknown): string[] {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return [];
  return Object.keys(params as Record<string, unknown>).filter((k) => LOCAL_PATH_PARAM.test(k));
}

/* ------------------------------------------------------------------ Fichiers synchronisés par empreinte (C5) */

/** Empreinte SHA-256 en hexadécimal minuscule (64 caractères) : clé d'un contenu (magasin de l'espace et du point). */
export const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * Caractères refusés dans le nom d'une référence (K14L-6) : séparateurs de chemin, caractères interdits sous Windows
 * (`<>:"|?*`, dont `:` des flux NTFS), caractères de contrôle, et caractères de sens d'écriture qui maquillent un nom
 * (U+202A à U+202E, U+2066 à U+2069, ainsi que U+200E, U+200F et U+061C).
 */
const UNSAFE_FILE_NAME = /[<>:"/\\|?*\u0000-\u001f\u007f\u200b-\u200f\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/;

/**
 * Caractères invisibles d'un nom affiché : contrôle et sens d'écriture (`UNSAFE_FILE_NAME`, sauf les caractères visibles
 * `<>:"/\\|?*`), et points de code ignorables (Unicode `Default_Ignorable_Code_Point` : U+00AD, U+034F, U+180E, U+200C,
 * U+200D, U+2060 à U+206F, étiquettes U+E0000 à U+E0FFF…), invisibles et ignorés par certains systèmes de fichiers (revue
 * MC48-K-4). Les jointures U+200C et U+200D restent refusées, emoji composés compris (choix réversible de la
 * coordination, revue MC49-C-11).
 */
const INVISIBLE_IN_NAME = /[\u0000-\u001f\u007f\u061c\u2028\u2029\u202a-\u202e]|\p{Default_Ignorable_Code_Point}/u;
/** Moitié isolée d'une paire UTF-16 : seule, elle n'est pas un caractère (revue MC50-CO-1). */
const LONE_SURROGATE = /^[\uD800-\uDFFF]$/;
/** Sélecteur de variante (propriété Unicode `Variation_Selector` : U+180B à U+180D, U+180F, U+FE00 à U+FE0F, U+E0100 à U+E01EF). */
const VARIATION_SELECTOR = /^\p{Variation_Selector}$/u;
/** Caractère qu'un sélecteur de variante peut suivre : pictogramme (emoji), idéogramme ou lettre mongole (revue MC49-C-3). */
const VARIATION_BASE = /^(?:\p{Extended_Pictographic}|\p{Ideographic}|(?=\p{L})\p{Script=Mongolian})$/u;

/**
 * `name` sans ses caractères invisibles (`INVISIBLE_IN_NAME`) : un sélecteur de variante n'est gardé que juste après un
 * pictogramme, un idéogramme ou une lettre mongole, et un seul à la fois (`❤\uFE0F` garde le sien ; `facture\uFE0F` et
 * `\uFE0Ffacture` le perdent ; revue MC49-C-3). Les moitiés isolées de paires UTF-16 sont retirées (revue MC50-CO-1).
 * Seule source de cette règle (revue MC49-C-2) : `isSafeFileRefName` l'applique, et le magasin des contenus de K doit
 * l'employer pour rendre un nom affiché conforme avant `portableFileName` (relance MC50, revue MC50-CO-3). Les
 * caractères visibles interdits sous Windows (`<>:"/\\|?*`) ne sont pas retirés ici.
 */
export function withoutInvisibleChars(name: string): string {
  let out = '';
  let previous: string | undefined;
  for (const c of name) {
    if (VARIATION_SELECTOR.test(c)) {
      if (previous !== undefined && VARIATION_BASE.test(previous)) out += c;
      previous = undefined;
      continue;
    }
    if (INVISIBLE_IN_NAME.test(c) || LONE_SURROGATE.test(c)) continue;
    out += c;
    previous = c;
  }
  return out;
}

/**
 * Vrai si `name` est un nom affiché acceptable pour une référence venue d'un autre poste : sans espace de bord, sans
 * caractère de `UNSAFE_FILE_NAME`, sans caractère invisible (`withoutInvisibleChars` le rend inchangé : aucun point de
 * code ignorable, sélecteur de variante seulement juste après un pictogramme, un idéogramme ou une lettre mongole, aucune
 * moitié isolée de paire UTF-16), et
 * portable sous Windows, macOS et Linux (`isPortableSegment` de `src/core/domain/archive-paths.ts` : ni `.`, ni `..`,
 * ni point ou espace final, ni nom réservé de Windows comme `CON` ou `nul.txt`). Même ainsi, `fileName` n'est
 * **jamais** un segment de chemin (`FilesPort.materialize`). Règle figée au branchement de `ModuleContext.files`
 * (revues MC49-C-7 et MC50-CO-5) : ne plus la modifier, ni pour la resserrer ni pour l'élargir, sans version du contrat
 * ou tolérance au rejeu.
 */
export function isSafeFileRefName(name: string): boolean {
  return (
    name.trim() === name &&
    !UNSAFE_FILE_NAME.test(name) &&
    withoutInvisibleChars(name) === name &&
    isPortableSegment(name)
  );
}

/**
 * Référence **capturable** d'un fichier (C5, `analyse-2026-09-30-decoupage-C4-C7.md` §3.3) : le contenu est d'abord
 * déposé dans le magasin de l'espace (`ModuleContext.files.stage`, dépôt non capté), puis un appel capturable porte la
 * référence, **jamais un chemin local**. `fileName` est le nom affiché (sans dossier) ; le chemin où le fichier est
 * rangé dans l'espace est choisi par le module (`materialize`). `size` en octets.
 */
export interface FileRef {
  /** Empreinte SHA-256 du contenu (`SHA256_HEX`). */
  sha256: string;
  size: number;
  /** Nom affiché (`isSafeFileRefName`), 1 à 255 caractères ; jamais un segment de chemin. */
  fileName: string;
  /** Type annoncé (`type/sous-type`), facultatif, jamais une preuve du format. */
  mediaType?: string;
}

/** Schéma d'une référence de fichier, à employer tel quel par tout contrat qui porte un paramètre `FILE_REF_PARAM`. */
export const fileRefSchema = z.strictObject({
  sha256: z.string().regex(SHA256_HEX, 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).'),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  fileName: z
    .string()
    .min(1)
    .max(255)
    .refine(isSafeFileRefName, 'Nom de fichier portable attendu (sans dossier, caractère interdit, point final ni nom réservé).'),
  mediaType: z
    .string()
    .max(255)
    .regex(/^[A-Za-z0-9][\w.+-]*\/[A-Za-z0-9][\w.+-]*$/, 'Type de média attendu (type/sous-type).')
    .optional(),
});

/**
 * Noms de paramètres qui portent une **référence de fichier** : `fileRef` ou un nom terminé par `FileRef` (une
 * référence), `fileRefs` ou un nom terminé par `FileRefs` (une liste). Règle de nommage pour tout contrat ; **premier
 * niveau seulement**, comme les autres règles de ce fichier (une référence imbriquée n'est pas vue par la
 * synchronisation : refusée par le test de contrat). Une méthode qui porte une référence de premier niveau **reste
 * capturable** (ce n'est ni un chemin local ni des octets) ; règle écrite : `sync` garantit la présence du contenu au
 * point avant d'y faire accepter l'opération, et sur le poste avant de la rejouer ; sinon réponse transitoire
 * (`retry`), jamais un échec silencieux.
 */
export const FILE_REF_PARAM = /^fileRefs?$|FileRefs?$/;

/** Vrai si `value` est une référence de fichier valable (`fileRefSchema`). */
export function isFileRef(value: unknown): value is FileRef {
  return fileRefSchema.safeParse(value).success;
}

/**
 * Références de fichier des paramètres validés d'un appel, **premier niveau seulement** (clés `FILE_REF_PARAM`), dans
 * l'ordre des clés puis des listes. Une valeur non conforme n'est pas rendue : le schéma de la méthode emploie
 * `fileRefSchema` (vérifié par le test de contrat) et l'appel a été validé avant.
 */
export function fileRefsOf(params: unknown): FileRef[] {
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return [];
  const out: FileRef[] = [];
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (!FILE_REF_PARAM.test(key)) continue;
    for (const v of Array.isArray(value) ? value : [value]) if (isFileRef(v)) out.push(v);
  }
  return out;
}

/* ------------------------------------------------------------------ Contenu partagé hors du journal (ADR-K8, K-14) */

/**
 * États d'une ligne de la table répliquée des partages (`SharedContentDeclaration.sharesTable`), écrits par le module
 * dans ses gestionnaires captés : `active` (après `publish`), `stopped` (arrêt : copies gardées et signalées),
 * `consent_withdrawn` (retrait d'accord, rangé avec l'arrêt : choix prudent K14-9 d'ici la réponse R-46 B), `purged`
 * (suppression partout), `retired` (copie échue, R-31). Effets : `SHARED_CONTENT_STATE_EFFECTS`.
 */
export const SHARED_CONTENT_STATES = ['active', 'stopped', 'consent_withdrawn', 'purged', 'retired'] as const;
export type SharedContentState = (typeof SHARED_CONTENT_STATES)[number];

/**
 * États d'une copie détenue sur un poste (`SharedContentDeclaration.contentTable`, colonne `state`) : `pending` (copie
 * attendue, contenu pas encore reçu), `held` (contenu présent, lisible), `masked` (jeton refusé : contenu gardé, jamais
 * montré, jusqu'à un jeton valable), `stopped` (partage arrêté : gardée et signalée), `consent_withdrawn` (accord
 * retiré : gardée et signalée, suppression proposée à l'auteur), `expired` (copie échue sous une règle non
 * automatique : présentée, retirée par une application explicite).
 */
export const SHARED_COPY_STATES = ['pending', 'held', 'masked', 'stopped', 'consent_withdrawn', 'expired'] as const;
export type SharedCopyState = (typeof SHARED_COPY_STATES)[number];

/**
 * Effet de l'état d'un partage, lu par le point et par le poste **dans la ligne répliquée** (K14-1 (a)) :
 * - `point` : `kept` (contenu servi aux lecteurs) ou `removed` (retiré au rejeu de la méthode, **seulement si aucun
 *   autre partage `active` ni aucun fichier géré ne désigne le même couple (empreinte, projet)**, K14-3) ;
 * - `copies` : `held` (copie servie et détenue), `kept` (copie gardée, état `copyState`, signalée), `deleted` (copie
 *   supprimée partout ; poste hors ligne : à la reconnexion).
 */
export const SHARED_CONTENT_STATE_EFFECTS: Readonly<
  Record<SharedContentState, { point: 'kept' | 'removed'; copies: 'held' | 'kept' | 'deleted'; copyState: SharedCopyState | null }>
> = {
  active: { point: 'kept', copies: 'held', copyState: 'held' },
  stopped: { point: 'removed', copies: 'kept', copyState: 'stopped' },
  consent_withdrawn: { point: 'removed', copies: 'kept', copyState: 'consent_withdrawn' },
  purged: { point: 'removed', copies: 'deleted', copyState: null },
  retired: { point: 'removed', copies: 'deleted', copyState: null },
};

/* ------------------------------------------------------------------ File des appels nés hors d'un appel (K14-8, K14L-3) */

/** Élément de la file (`SharedContentDeclaration.outboxTable`), tel que le module le lit (paramètres décodés). */
export interface OutboxElement {
  method: string;
  params: unknown;
  /** Compte attendu pour l'exécution (colonne `account_id`) : titulaire du jeton du poste au moment de l'ajout. */
  accountId: string;
}

/** Forme canonique d'une valeur JSON : clés d'objet triées, valeurs `undefined` retirées (comme `JSON.stringify`). */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v as Record<string, unknown>).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v,
  );
}

/**
 * Vrai si l'appel en cours correspond à l'élément de file : même méthode, mêmes paramètres (forme canonique, ordre des
 * clés indifférent) et **compte choisi = compte attendu de l'élément** (K14L-3, option (b)). Règle d'une méthode « file
 * seulement » à l'origine (appel non rejoué) : le gestionnaire exige un élément correspondant et le retire dans sa
 * transaction ; sinon refus `FORBIDDEN`, cause `queue_only`. Reste de risque écrit (`docs/CONTRACTS.md` §9.1, point 5) :
 * le même compte qui reproduit l'élément en appel direct l'exécute plus tôt, sans aucun droit nouveau. Paramètres
 * comparés par égalité au sens de JSON (clés triées ; `-0` et `0`, `undefined` et absence confondus), puisque l'élément
 * est relu depuis du JSON (K14V-6).
 */
export function outboxCallMatches(element: OutboxElement, call: { method: string; params: unknown; accountId: string | null }): boolean {
  return (
    call.accountId !== null &&
    element.accountId === call.accountId &&
    element.method === call.method &&
    canonicalJson(element.params) === canonicalJson(call.params)
  );
}
