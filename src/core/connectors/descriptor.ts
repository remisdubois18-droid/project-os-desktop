/**
 * Descripteur d'une source REST (fiche `connecteurs-familles` §2.4, tranche CF1a) : une **donnée** validée par un schéma,
 * jamais du code. Pointeurs JSON (RFC 6901) bornés, aucune expression. Le descripteur dit où lire (chemin sous l'adresse
 * de base, paramètres, requête), comment paginer et comment convertir chaque enregistrement en ligne d'un tableau
 * (identifiant distant, puis une colonne par pointeur).
 *
 * Deux couches pour l'adresse (§2.4, « Deux couches ») : `resourceUrl` **construit et encode** l'adresse de la première
 * page sous la racine de l'adresse de base, sans la contrôler ; le contrôle (même origine, sous le chemin de base) est
 * fait par l'échange du service (`exchange`, `remote.ts`) avant tout envoi. `resourceUrl` refuse seulement, en seconde
 * défense, un segment du chemin qui vaut « . » ou « .. » une fois les valeurs substituées (la règle 6 de la règle d'usage,
 * `sourceValuesProblem`, les refuse d'abord).
 *
 * Lecture seule : une clé `write` est refusée (l'écriture d'une source est la tranche CF-W). Noyau pur : n'importe que
 * `src/core/**` et `zod`.
 *
 * CF-FINALISATION E7-0 (note de conception de T7 du 2026-12-05, § 4, corrections 9 à 13 de sa relecture ;
 * D-285) — ajouts **facultatifs**, `formatVersion` inchangé, descripteurs existants valides tels quels :
 * - bloc `session` (ouverture par une clé d'accès personnelle, en-tête du jeton de session rendu, fermeture) avec
 *   l'authentification générique `session-key`, et bloc `oauth` (octroi par **code d'autorisation seul**, jamais par mot
 *   de passe) avec `oauth2` ; l'un ou l'autre, jamais les deux, **réservés aux descripteurs fournis avec l'application**
 *   (`parseDescriptor(…, { origin: 'fourni' })`, `providedSourceDescriptorSchema`) ; un descripteur de l'espace ne peut
 *   pas les porter (`restSourceDescriptorSchema`) ;
 * - leurs chemins sont **relatifs** à la racine de l'adresse saisie (lettres, chiffres, « . _ ~ - » et « / », ni « : »,
 *   ni « % », ni « . » ou « .. » en segment) : `accessUrl` les résout et refuse, en seconde défense, toute adresse hors
 *   de l'origine et du chemin de base ; l'échange du service les contrôle de nouveau avant l'envoi (`allowedUrl`, E7-1) ;
 * - `oauth` jamais en http : adresse suggérée en https seulement (la règle d'usage refuse une connexion en http) ;
 * - genres de pagination `range-param` et `start-limit` (`paging.ts`) ;
 * - noms d'authentification identiques à `WEBDAV_AUTHS` (`DESCRIPTOR_AUTHS`, correction 10).
 * Les **voies** d'un même outil (`variants`) sont dans `descriptor-variants.ts` : chaque voie se résout en un descripteur
 * plat validé par ce schéma.
 */
import { z } from 'zod';
import { WEBDAV_AUTHS } from '../contracts/api/connectors';
import { PosError } from '../contracts/errors';
import { canonicalJson } from '../domain/canonical';
import type { CsvTable } from '../imports/csv';
import { CONNECTOR_FAMILIES } from './catalog';

/** Colonne des identifiants distants d'une source : la seule clé d'une ligne (jamais le titre, jamais une référence). */
export const SOURCE_ID_COLUMN = 'Identifiant';
/**
 * Longueur maximale d'une cellule lue : au-delà, la valeur est coupée. Les coupures des **colonnes reliées** sont comptées
 * (`recordsOfPage`, `cut`), puis signalées par l'analyse (avertissement, hors de l'empreinte d'application) : une différence
 * au-delà de cette longueur ne se voit pas (relecture 2, défaut 7). Une colonne non reliée n'est jamais synchronisée : sa
 * coupure n'est ni comptée ni signalée (relecture 3, défaut 2). L'identifiant n'est jamais coupé (`SOURCE_ID_MAX`, refus).
 */
export const SOURCE_CELL_MAX = 10_000;
/** Longueur maximale d'un identifiant distant. */
export const SOURCE_ID_MAX = 200;

const NOTHING = 'Rien n’est lu ni écrit.';
const sourceKey = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/, 'Clé invalide : minuscules, chiffres, « - » et « _ », 64 caractères au plus.');
/** Pointeur JSON (RFC 6901) borné : 200 caractères et 16 segments au plus ; `~` seulement dans `~0` et `~1`. */
const POINTER = /^(?:\/(?:[^~/]|~[01])*)*$/;
const pointer = z
  .string()
  .max(200)
  .regex(POINTER, 'Pointeur JSON invalide (RFC 6901).')
  .refine((p) => p.split('/').length <= 17, 'Pointeur JSON trop profond (16 segments au plus).');

/**
 * Motif d'une valeur saisie : expression régulière bornée, compilable **sous la forme qu'emploie le navigateur** pour
 * l'attribut HTML `pattern` (`^(?:motif)$`, drapeau `v`) ; la règle 6 la compile de même (`fullMatch`). Un motif
 * permis en `u` mais refusé en `v` (trait d'union non échappé dans une classe, comme `[a-z0-9-]`) serait ignoré par le
 * formulaire : il est refusé ici (relecture 1 de CF1a, défaut 7).
 */
export function patternCompiles(p: string): boolean {
  try {
    new RegExp(`^(?:${p})$`, 'v');
    return true;
  } catch {
    return false;
  }
}
const pattern = z
  .string()
  .min(1)
  .max(200)
  .refine(patternCompiles, 'Motif invalide : expression régulière attendue, compilable avec le drapeau « v » du navigateur (échappez « - » dans une classe : « [a-z0-9\\-] »).');
const descriptorValue = z.strictObject({ key: sourceKey, label: z.string().trim().min(1).max(100), pattern });

/** En-têtes fixes jamais permis : ils porteraient un secret ou changeraient la destination (comparaison sans casse). */
export function forbiddenHeader(name: string): boolean {
  const n = name.trim().toLowerCase();
  return n === 'authorization' || n === 'cookie' || n === 'host' || n.startsWith('proxy-');
}

/**
 * En-têtes de contrôle de la requête, jamais choisis comme porteurs du jeton (en plus de ceux de `forbiddenHeader`) :
 * ils règlent le cadrage du message ou le contenu attendu, pas l'authentification.
 */
const CONTROL_HEADERS = new Set(['content-length', 'transfer-encoding', 'connection', 'upgrade', 'content-type', 'accept', 'user-agent']);

/** Nom d'en-tête interdit comme porteur du jeton (`tokenHeader`) : ceux de `forbiddenHeader` et les en-têtes de contrôle. */
export function forbiddenTokenHeader(name: string): boolean {
  return forbiddenHeader(name) || CONTROL_HEADERS.has(name.trim().toLowerCase());
}

/** « {clé} » d'un paramètre dans une valeur de la requête (D-JT-5) ; toute autre accolade (JSON d'un filtre…) reste telle quelle. */
const QUERY_PARAM = /\{([a-z][a-z0-9_-]*)\}/g;

const COLUMN_KINDS = ['text', 'date', 'datetime', 'list', 'url'] as const;
/** Genres de pagination ; `range-param` et `start-limit` (E7-0) lisent le total dans l'en-tête `Content-Range`. */
const PAGINATION_KINDS = ['link-header', 'next-page-header', 'offset-total', 'body-cursor', 'odata-next-link', 'range-param', 'start-limit'] as const;
/** Genres lus par `Content-Range` : fenêtre demandée par le moteur, jamais par la requête du descripteur. */
export const CONTENT_RANGE_KINDS = ['range-param', 'start-limit'] as const;
/** Paramètres de requête réservés à la fenêtre des genres `Content-Range` (comparaison sans casse). */
const WINDOW_PARAMS = ['range', 'start', 'limit'];
/** Champs de pagination propres aux autres genres, refusés avec un genre `Content-Range`. */
const OTHER_PAGING_FIELDS = ['cursorPointer', 'nextLinkPointer', 'totalPointer', 'offsetParam', 'cursorParam', 'fullPageIsNotEnd'] as const;

/**
 * Authentifications d'un descripteur : `WEBDAV_AUTHS` sans « none », même ordre (correction 10 : un seul nom par genre,
 * à l'écran, au coffre et dans le descripteur ; `usable.ts` les compare).
 */
export const DESCRIPTOR_AUTHS = WEBDAV_AUTHS.filter((a): a is Exclude<(typeof WEBDAV_AUTHS)[number], 'none'> => a !== 'none') as unknown as readonly [
  Exclude<(typeof WEBDAV_AUTHS)[number], 'none'>,
  ...Exclude<(typeof WEBDAV_AUTHS)[number], 'none'>[],
];

/** Origine d'un descripteur : `fourni` (livré avec l'application) ; toute autre valeur (CF-S : `espace`) n'est pas fournie. */
export interface DescriptorOrigin {
  origin?: string | undefined;
}
const PROVIDED_ONLY = 'réservé aux connecteurs fournis avec l’application (jamais un descripteur de l’Espace de travail).';

/**
 * Chemin d'accès relatif (blocs `session` et `oauth`) : segments de lettres, chiffres et « . _ ~ - », séparés par « / »,
 * « / » final permis ; ni « / » en tête, ni « : » (schéma), ni « % » (segment encodé), ni « ? », « # », « \ », espace.
 */
const ACCESS_PATH = /^[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)*\/?$/;
const DOT_SEGMENT_RE = /^\.{1,2}$/;
const accessPathOk = (p: string) => ACCESS_PATH.test(p) && !p.split('/').some((seg) => DOT_SEGMENT_RE.test(seg));
const accessPath = z
  .string()
  .min(1)
  .max(200)
  .refine(accessPathOk, 'Chemin d’accès invalide : relatif à l’adresse de l’outil (lettres, chiffres, « . _ ~ - » et « / »), sans « / » en tête, sans « : », « % », « ? », « # », ni segment « . » ou « .. ».');
const headerName = z.string().regex(/^[A-Za-z0-9-]{1,64}$/, 'Nom d’en-tête invalide.');

/**
 * Schémas d'ouverture de session (`Authorization: <schéma> <clé>`, ouverture seulement) : liste fermée. Jamais `Basic`
 * avec un mot de passe (D-JT-4) ; un schéma de plus est un ajout explicite au contrat.
 */
export const SESSION_SCHEMES = ['user_token'] as const;

/** Bloc `session` (note § 4.2) : ouverture, jeton de session rendu (pointeur et en-tête de renvoi), fermeture. */
const sessionBlock = z.strictObject({
  open: z.strictObject({ path: accessPath, scheme: z.enum(SESSION_SCHEMES) }),
  token: z.strictObject({ pointer, header: headerName }),
  /** En-tête du jeton d'application, envoyé seulement si le coffre en porte un (jamais dans l'adresse). */
  appTokenHeader: headerName.optional(),
  close: z.strictObject({ path: accessPath }),
});

/** Bloc `oauth` (note § 4.3, D-285) : code d'autorisation seul, client confidentiel, retour en boucle locale. */
const oauthBlock = z.strictObject({
  grant: z.enum(['authorization-code'], { error: 'Seul l’octroi par code d’autorisation est permis (D-285) : l’octroi par mot de passe et tout autre octroi sont refusés.' }),
  authorizePath: accessPath,
  tokenPath: accessPath,
  scopes: z.array(z.string().regex(/^[A-Za-z0-9._:-]{1,64}$/, 'Portée invalide : un mot sans espace.')).min(1).max(10),
  /** Chemin de l'adresse de retour en boucle locale (`http://127.0.0.1:<port libre><chemin>`), écrit par le moteur. */
  redirectPath: z
    .string()
    .regex(/^\/[A-Za-z0-9._~-]{1,64}(?:\/[A-Za-z0-9._~-]{1,64}){0,3}$/, 'Chemin de retour invalide : « /segment », sans hôte, sans requête.')
    .refine((p) => !p.split('/').some((seg) => DOT_SEGMENT_RE.test(seg)), 'Chemin de retour invalide : ni « . » ni « .. ».'),
  /** Le secret du client part dans le corps de la demande de jetons, jamais dans une adresse. */
  clientAuth: z.enum(['secret-in-body']),
  /**
   * Refus d'un jeton dit autrement que par 401 (D-1267 : GLPI 11 répond 400 « Invalid OAuth token ») : statut, et valeur attendue à ce
   * pointeur du corps. Elle n'est jamais reprise dans un message.
   */
  tokenRefused: z.strictObject({ status: z.number().int().min(400).max(499), pointer, value: z.string().min(1).max(200) }).optional(),
});

const restSourceObject = z.strictObject({
    format: z.literal('project-os/connector-descriptor'),
    formatVersion: z.literal(1),
    id: sourceKey,
    /** Entier ; augmente à tout changement de colonnes ou de pointeurs. */
    version: z.number().int().min(1),
    label: z.string().trim().min(1).max(200),
    family: z.enum(CONNECTOR_FAMILIES),
    alsoFamilies: z.array(z.enum(CONNECTOR_FAMILIES)).max(6).optional(),
    baseUrl: z.strictObject({
      suggested: z.string().max(2000).nullable(),
      hint: z.string().max(500),
      /** Segments d'une page de l'outil, copiés avec son adresse (D-1267 : GLPI, « /front/central.php ») : l'adresse gardée s'arrête avant. */
      cutAt: z.array(z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/)).min(1).max(10).optional(),
    }),
    auth: z.array(z.enum(DESCRIPTOR_AUTHS)).min(1).max(3),
    tokenHint: z.string().max(500),
    /**
     * Nom (jamais une valeur) de l'en-tête qui porte le jeton du coffre à la place de `Authorization: Bearer` (par exemple
     * `X-Redmine-API-Key`, `PRIVATE-TOKEN`). Permis seulement avec `auth` contenant `bearer`.
     */
    tokenHeader: z.string().regex(/^[A-Za-z0-9-]{1,64}$/, 'Nom d’en-tête invalide.').optional(),
    headers: z
      .record(z.string().regex(/^[A-Za-z0-9-]{1,64}$/, 'Nom d’en-tête invalide.'), z.string().max(500).regex(/^[^\r\n]*$/, 'Valeur d’en-tête sur une seule ligne.'))
      .refine((h) => Object.keys(h).length <= 20, '20 en-têtes au plus.')
      .refine((h) => !Object.keys(h).some(forbiddenHeader), 'En-tête interdit dans un descripteur : Authorization, Cookie, Host et Proxy-* ne sont jamais fixés par un descripteur.')
      .optional(),
    resource: z.strictObject({
      /** Chemin sous l'adresse de base ; `{clé}` est remplacé par la valeur encodée du paramètre. */
      path: z
        .string()
        .min(1)
        .max(500)
        .regex(/^[^?#\\\s]+$/, 'Chemin invalide : ni « ? », ni « # », ni espace.')
        .refine((p) => !p.includes('://'), 'Le chemin est relatif à l’adresse de base.')
        .refine((p) => !p.split('/').some((s) => s === '.' || s === '..'), 'Le chemin ne contient ni « . » ni « .. ».'),
      params: z.array(descriptorValue).max(10),
      query: z.record(z.string().min(1).max(64), z.string().max(500)).refine((q) => Object.keys(q).length <= 20, '20 paramètres de requête au plus.'),
      filters: z.array(descriptorValue).max(10).optional(),
      /**
       * Lecture en deux temps (D-585, GLPI 11) : l'outil rend d'abord la liste des **liens** d'un projet (`path`, enregistrements
       * à `at`, numéro lié à `id`), puis les enregistrements par paquets de numéros. « {ids} » dans `template` devient la
       * liste des numéros du paquet, séparés par des virgules. Seulement avec une pagination `start-limit`.
       */
      linkedIds: z
        .strictObject({
          path: z.string().min(1).max(500).regex(/^[^?#\\\s:]+$/, 'Chemin invalide : ni « ? », ni « # », ni « : », ni espace.').refine((p) => !p.split('/').some((x) => x === '.' || x === '..'), 'Le chemin ne contient ni « . » ni « .. ».'),
          at: pointer,
          id: pointer,
          param: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/),
          template: z.string().max(200).includes('{ids}', 'Le gabarit porte « {ids} ».'),
        })
        .optional(),
    }),
    pagination: z.strictObject({
      kind: z.enum(PAGINATION_KINDS),
      pageSize: z.number().int().min(1).max(1000),
      cursorPointer: pointer.optional(),
      nextLinkPointer: pointer.optional(),
      /** Format interne jusqu'à CF-X (`offset-total`) : pointeur du total dans le corps. */
      totalPointer: pointer.optional(),
      /** Format interne jusqu'à CF-X : paramètre de requête du décalage (`offset-total`, défaut `offset`). */
      offsetParam: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/).optional(),
      /** Format interne jusqu'à CF-X : paramètre de requête du curseur (`body-cursor`, défaut : dernier segment du pointeur). */
      cursorParam: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/).optional(),
      /**
       * « Une page pleine sans page suivante n'est pas une fin sûre » (CONN-JT2, relance 1) : pour un outil qui plafonne sa
       * réponse à `pageSize` enregistrements sans annoncer de suite, une réponse qui atteint ce plafond est refusée (lecture
       * peut-être incomplète) au lieu de passer pour la fin de la liste. Absent ou faux : comportement ordinaire.
       */
      fullPageIsNotEnd: z.boolean().optional(),
    }),
    records: z.strictObject({
      at: pointer,
      id: pointer,
      skipIf: z.array(pointer).max(10).optional(),
      columns: z
        .array(
          z.strictObject({
            label: z.string().trim().min(1).max(100),
            pointer,
            as: z.enum(COLUMN_KINDS),
            listItem: pointer.optional(),
            /**
             * Libellés d'une valeur codée (D-347 : GLPI rend son statut, sa priorité ou son type en nombre) : valeur lue
             * (texte ou nombre, comparée en texte) → libellé écrit dans la colonne ; une valeur absente de la liste reste
             * telle quelle. Seulement pour une colonne `text`, et seulement pour des codes **fixés par le code de l'outil**,
             * jamais des noms qu'un administrateur peut changer (ceux-là sont lus, jamais codés).
             */
            labels: z
              .record(z.string().regex(/^[A-Za-z0-9_.-]{1,40}$/, 'Code de valeur invalide : 40 lettres, chiffres, « . _ - » au plus.'), z.string().trim().min(1).max(100))
              .refine((l) => Object.keys(l).length >= 1 && Object.keys(l).length <= 60, 'De 1 à 60 libellés de valeur.')
              .optional(),
            /**
             * Texte rendu avec « & », « < » et « > » codés (D-1267 : GLPI 10) : décodé quand il n'en porte aucun tel quel. `path` : suite de
             * noms (« Réseau > Wi-Fi »), dont le séparateur « > » n'est jamais codé. Colonne `text`.
             */
            coded: z.enum(['text', 'path']).optional(),
          }),
        )
        .min(1)
        .max(50),
      /**
       * Liste absente acceptée comme vide **seulement** si la valeur à ce pointeur vaut le nombre 0 (D-347 : la recherche
       * de GLPI omet la liste quand rien ne répond, et dit `totalcount: 0`). Toute autre réponse sans liste reste un refus :
       * une réponse inattendue n'est jamais lue comme « plus rien dans l'outil ».
       */
      absentIfZero: pointer.optional(),
    }),
    docsUrl: z.string().max(500),
    checkedAgainst: z.string().max(200),
    /**
     * Codes d'erreur de l'outil (D-347, facultatif) : pointeur du code dans le corps d'une réponse en échec, et texte
     * **écrit par le descripteur** pour chaque code connu (liste fermée). Le texte de l'outil n'est jamais repris ; un code
     * inconnu laisse le motif ordinaire (statut HTTP).
     */
    errorCodes: z
      .strictObject({
        pointer,
        messages: z
          .record(z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/, 'Code d’erreur invalide : majuscules, chiffres et « _ ».'), z.string().trim().min(1).max(400).regex(/^[^\r\n]*$/, 'Texte sur une seule ligne.'))
          .refine((m) => Object.keys(m).length >= 1 && Object.keys(m).length <= 40, 'De 1 à 40 codes d’erreur.'),
      })
      .optional(),
    /** Accès par session (E7-0, facultatif) : seulement avec `auth = ['session-key']`, descripteur fourni. */
    session: sessionBlock.optional(),
    /** Accès OAuth (E7-0, facultatif) : seulement avec `auth = ['oauth2']`, descripteur fourni, jamais en http. */
    oauth: oauthBlock.optional(),
  });

type DescriptorShape = z.infer<typeof restSourceObject>;

/** Règles croisées du descripteur ; `provided` : descripteur fourni avec l'application (blocs d'accès permis). */
function refineDescriptor(d: DescriptorShape, ctx: z.RefinementCtx, provided: boolean): void {
  {
    if (d.tokenHeader !== undefined) {
      if (forbiddenTokenHeader(d.tokenHeader)) ctx.addIssue({ code: 'custom', path: ['tokenHeader'], message: 'En-tête interdit pour porter le jeton : Authorization, Cookie, Host, Proxy-* et les en-têtes de contrôle de la requête.' });
      if (!d.auth.includes('bearer')) ctx.addIssue({ code: 'custom', path: ['tokenHeader'], message: 'Un en-tête de jeton suppose l’authentification « bearer ».' });
      if (Object.keys(d.headers ?? {}).some((h) => h.toLowerCase() === d.tokenHeader!.toLowerCase())) ctx.addIssue({ code: 'custom', path: ['tokenHeader'], message: 'L’en-tête du jeton est déjà un en-tête fixe du descripteur.' });
      // « key-token » (CONN-JT2) : l'en-tête des deux secrets est composé par l'échange, jamais nommé par un descripteur.
      if (d.auth.includes('key-token')) ctx.addIssue({ code: 'custom', path: ['tokenHeader'], message: 'Un en-tête de jeton ne vaut pas avec l’authentification « key-token » : l’en-tête de la clé et du jeton est composé par l’échange.' });
    }
    const keys = new Set(d.resource.params.map((p) => p.key));
    if (d.resource.linkedIds && d.pagination.kind !== 'start-limit') ctx.addIssue({ code: 'custom', path: ['resource', 'linkedIds'], message: 'La lecture en deux temps suppose une pagination « start-limit ».' });
    for (const m of d.resource.path.matchAll(/\{([^}]*)\}/g)) {
      if (!keys.has(m[1]!)) ctx.addIssue({ code: 'custom', path: ['resource', 'path'], message: `Paramètre « ${m[1]} » du chemin non déclaré.` });
    }
    // D-JT-5 (CONN-JT2) : « {clé} » dans une valeur de la requête désigne un paramètre déclaré (même forme de clé que le chemin).
    for (const [name, value] of Object.entries(d.resource.query)) {
      for (const m of value.matchAll(QUERY_PARAM)) {
        if (!keys.has(m[1]!)) ctx.addIssue({ code: 'custom', path: ['resource', 'query', name], message: `Paramètre « ${m[1]} » de la requête non déclaré.` });
      }
    }
    const labels = new Set<string>([SOURCE_ID_COLUMN.toLowerCase()]);
    for (const c of d.records.columns) {
      const l = c.label.trim().toLowerCase();
      if (labels.has(l)) ctx.addIssue({ code: 'custom', path: ['records', 'columns'], message: `Colonne « ${c.label} » en double (ou nommée comme la colonne des identifiants).` });
      labels.add(l);
    }
    d.records.columns.forEach((c, i) => {
      if (c.coded && c.as !== 'text') ctx.addIssue({ code: 'custom', path: ['records', 'columns', i, 'coded'], message: `Colonne « ${c.label} » : des signes codés ne valent que pour une colonne « text ».` });
      if (c.labels !== undefined && c.as !== 'text') ctx.addIssue({ code: 'custom', path: ['records', 'columns', i, 'labels'], message: `Colonne « ${c.label} » : des libellés de valeur ne valent que pour une colonne « text ».` });
    });
    if (d.pagination.kind === 'body-cursor' && !d.pagination.cursorPointer) ctx.addIssue({ code: 'custom', path: ['pagination'], message: 'Pagination par curseur : `cursorPointer` est obligatoire.' });
    if (d.pagination.kind === 'offset-total' && !d.pagination.totalPointer) ctx.addIssue({ code: 'custom', path: ['pagination'], message: 'Pagination par décalage : `totalPointer` est obligatoire.' });
  }
  // E7-0 : fenêtre des genres `Content-Range` fixée par le moteur (`paging.ts`), jamais par la requête ; champs des autres
  // genres refusés (ils seraient ignorés en silence).
  if ((CONTENT_RANGE_KINDS as readonly string[]).includes(d.pagination.kind)) {
    for (const name of Object.keys(d.resource.query)) {
      if (WINDOW_PARAMS.includes(name.toLowerCase())) ctx.addIssue({ code: 'custom', path: ['resource', 'query', name], message: `Paramètre « ${name} » réservé à la fenêtre de pagination « ${d.pagination.kind} » : posé par le moteur, jamais par le descripteur.` });
    }
    for (const f of OTHER_PAGING_FIELDS) {
      if (d.pagination[f] !== undefined) ctx.addIssue({ code: 'custom', path: ['pagination', f], message: `« ${f} » ne vaut pas avec la pagination « ${d.pagination.kind} ».` });
    }
  }
  // E7-0 (correction 11 côté descripteur) : authentification cohérente avec le bloc d'accès.
  if (d.auth.includes('oauth2') && !d.oauth) ctx.addIssue({ code: 'custom', path: ['auth'], message: 'L’authentification « oauth2 » n’est pas encore traitée par cette version sans bloc « oauth » d’un connecteur fourni avec l’application : jeton ou identifiant seulement.' });
  if (d.auth.includes('session-key') && !d.session) ctx.addIssue({ code: 'custom', path: ['auth'], message: 'L’authentification « session-key » suppose un bloc « session » (ouverture, jeton, fermeture).' });
  if (d.session && !(d.auth.length === 1 && d.auth[0] === 'session-key')) ctx.addIssue({ code: 'custom', path: ['auth'], message: 'Un bloc « session » suppose l’authentification « session-key » seule.' });
  if (d.oauth && !(d.auth.length === 1 && d.auth[0] === 'oauth2')) ctx.addIssue({ code: 'custom', path: ['auth'], message: 'Un bloc « oauth » suppose l’authentification « oauth2 » seule.' });
  if (d.session && d.oauth) ctx.addIssue({ code: 'custom', path: ['oauth'], message: 'Un descripteur porte un bloc « session » ou un bloc « oauth », jamais les deux.' });
  // Correction 13 : blocs d'accès réservés aux descripteurs fournis avec l'application.
  if (!provided) {
    if (d.session) ctx.addIssue({ code: 'custom', path: ['session'], message: `Bloc « session » ${PROVIDED_ONLY}` });
    if (d.oauth) ctx.addIssue({ code: 'custom', path: ['oauth'], message: `Bloc « oauth » ${PROVIDED_ONLY}` });
  }
  if (d.session) {
    const fixed = Object.keys(d.headers ?? {}).map((h) => h.toLowerCase());
    const tokenHeader = d.session.token.header.toLowerCase();
    if (forbiddenTokenHeader(tokenHeader)) ctx.addIssue({ code: 'custom', path: ['session', 'token', 'header'], message: 'En-tête interdit pour porter le jeton de session : Authorization, Cookie, Host, Proxy-* et les en-têtes de contrôle de la requête.' });
    if (fixed.includes(tokenHeader)) ctx.addIssue({ code: 'custom', path: ['session', 'token', 'header'], message: 'L’en-tête du jeton de session est déjà un en-tête fixe du descripteur.' });
    const app = d.session.appTokenHeader?.toLowerCase();
    if (app !== undefined) {
      if (forbiddenTokenHeader(app)) ctx.addIssue({ code: 'custom', path: ['session', 'appTokenHeader'], message: 'En-tête interdit pour porter le jeton d’application : Authorization, Cookie, Host, Proxy-* et les en-têtes de contrôle de la requête.' });
      if (app === tokenHeader) ctx.addIssue({ code: 'custom', path: ['session', 'appTokenHeader'], message: 'Le jeton d’application et le jeton de session partent dans deux en-têtes distincts.' });
      if (fixed.includes(app)) ctx.addIssue({ code: 'custom', path: ['session', 'appTokenHeader'], message: 'L’en-tête du jeton d’application est déjà un en-tête fixe du descripteur.' });
    }
  }
  // Correction 2 : OAuth jamais en http.
  if (d.oauth && d.baseUrl.suggested !== null && !/^https:\/\//i.test(d.baseUrl.suggested.trim())) {
    ctx.addIssue({ code: 'custom', path: ['baseUrl', 'suggested'], message: 'Un connecteur à bloc « oauth » ne suggère qu’une adresse en https : la connexion par la page de l’outil n’est jamais faite en http.' });
  }
}

/** Schéma d'un descripteur de l'espace (ou d'origine inconnue) : blocs `session` et `oauth` refusés (correction 13). */
export const restSourceDescriptorSchema = restSourceObject.superRefine((d, ctx) => refineDescriptor(d, ctx, false));
/** Schéma d'un descripteur fourni avec l'application : blocs `session` et `oauth` permis. */
export const providedSourceDescriptorSchema = restSourceObject.superRefine((d, ctx) => refineDescriptor(d, ctx, true));

/** Schéma selon l'origine : `fourni` seulement pour un descripteur livré avec l'application. */
export function descriptorSchemaFor(opts: DescriptorOrigin = {}): typeof restSourceDescriptorSchema {
  return opts.origin === 'fourni' ? providedSourceDescriptorSchema : restSourceDescriptorSchema;
}

/** Objet du descripteur sans les règles croisées (base du schéma des voies, `descriptor-variants.ts`). */
export const restSourceDescriptorObject = restSourceObject;

export type RestSourceDescriptor = z.infer<typeof restSourceDescriptorSchema>;
export type DescriptorPagination = RestSourceDescriptor['pagination'];

/**
 * Lecture validée d'un descripteur (texte JSON ou objet) par un schéma : valeur validée, ou refus `VALIDATION` avec le
 * motif du premier écart en message et chaque écart en détail. Une clé `write` est refusée avec son propre motif.
 */
export function parseWithSchema<T>(schema: z.ZodType<T>, json: unknown): T {
  let value: unknown = json;
  if (typeof json === 'string') {
    try {
      value = JSON.parse(json);
    } catch {
      throw new PosError('VALIDATION', 'Descripteur de connecteur refusé : texte JSON illisible.');
    }
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value) && 'write' in value) {
    throw new PosError('VALIDATION', 'Descripteur de connecteur refusé : l’écriture vers une source (« write ») n’est pas traitée par cette version ; un descripteur décrit une lecture seule.');
  }
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const issues = r.error.issues.map((i) => ({ message: `${i.path.join('.') || '(racine)'} : ${i.message}` }));
  throw new PosError('VALIDATION', `Descripteur de connecteur refusé : ${issues[0]!.message}`, issues);
}

/**
 * Lecture d'un descripteur plat (texte JSON ou objet). Sans `{ origin: 'fourni' }`, les blocs `session` et `oauth` sont
 * refusés (correction 13) : seul un descripteur livré avec l'application peut les porter.
 */
export function parseDescriptor(json: unknown, opts: DescriptorOrigin = {}): RestSourceDescriptor {
  return parseWithSchema(descriptorSchemaFor(opts), json);
}

/**
 * Adresse d'accès (ouverture et fermeture de session, autorisation, jetons) : chemin relatif d'un bloc `session` ou
 * `oauth`, résolu sous la **racine** de l'adresse saisie (chemin de base terminé par « / »). Seconde défense : refus
 * `VALIDATION` si le chemin n'a pas la forme d'un chemin d'accès ou si l'adresse obtenue sort de l'origine ou du chemin
 * de base (l'échange du service la contrôle de nouveau avant l'envoi). L'adresse saisie ne porte ni requête ni fragment.
 */
export function accessUrl(base: string, path: string): string {
  const refused = new PosError('VALIDATION', `Adresse refusée : le chemin d’accès « ${path.slice(0, 200)} » sortirait de l’adresse de l’outil saisie. ${NOTHING}`);
  if (!accessPathOk(path)) throw refused;
  let root: URL;
  try {
    const b = base.trim();
    root = new URL(b.endsWith('/') ? b : `${b}/`);
  } catch {
    throw new PosError('VALIDATION', `Adresse de l’outil illisible. ${NOTHING}`);
  }
  if (root.search !== '' || root.hash !== '' || root.username !== '' || root.password !== '') throw refused;
  const url = new URL(path, root);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.search !== '' || url.hash !== '') throw refused;
  return url.toString();
}

/** Adresse saisie d'un outil, sans la page copiée avec elle (`baseUrl.cutAt`). */
export function toolAddress(entered: string, d: Pick<RestSourceDescriptor, 'baseUrl'> | undefined): string {
  const url = entered.trim();
  if (!d?.baseUrl.cutAt || !URL.canParse(url)) return url;
  const u = new URL(url);
  // Un identifiant dans l'adresse est refusé plus loin, avec son motif : l'adresse reste telle quelle.
  if (u.username || u.password) return url;
  const segments = u.pathname.replace(/\/+$/, '').split('/');
  // Un dossier (« front ») n'est une page de l'outil que suivi d'un fichier : un outil peut être installé dans un dossier de ce nom.
  const page = segments.findLastIndex((x, i) => d.baseUrl.cutAt!.includes(x) && (x.includes('.') || i < segments.length - 1));
  // Page d'un complément (« /plugins/<nom>/front/… ») : l'outil est deux dossiers plus haut.
  const at = page >= 2 && d.baseUrl.cutAt.includes(segments[page - 2]!) ? page - 2 : page;
  return at < 0 ? url : `${u.origin}${segments.slice(0, at).join('/')}`;
}

/** Valeur désignée par un pointeur JSON (RFC 6901 : `~1` vaut « / », `~0` vaut « ~ ») ; `undefined` si absente. */
export function pointerGet(doc: unknown, ptr: string): unknown {
  if (ptr === '') return doc;
  let cur: unknown = doc;
  for (const raw of ptr.split('/').slice(1)) {
    const token = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    if (Array.isArray(cur)) {
      if (!/^(0|[1-9][0-9]*)$/.test(token)) return undefined;
      cur = cur[Number(token)];
    } else if (cur !== null && typeof cur === 'object') {
      if (!Object.prototype.hasOwnProperty.call(cur, token)) return undefined;
      cur = (cur as Record<string, unknown>)[token];
    } else return undefined;
    if (cur === undefined) return undefined;
  }
  return cur;
}

/** Valeurs rangées d'une source (`remote.source`) : paramètres du chemin, filtres facultatifs. */
export interface SourceValuesInput {
  params: Record<string, string>;
  filters?: Record<string, string> | undefined;
}

const DOT_SEGMENT = /^\.{1,2}$/;

/**
 * Adresse de la première page : chemin du descripteur résolu sous la **racine** de l'adresse de base (le chemin de base
 * terminé par « / », ajouté s'il manque), valeurs des paramètres encodées par `encodeURIComponent`, requête du
 * descripteur (où « {clé} » d'un paramètre déclaré est remplacé par sa valeur, D-JT-5) et filtres renseignés ajoutés. Ne contrôle ni l'origine ni le chemin de base (c'est l'échange du service).
 * Seconde défense : `INTERNAL` si un segment du chemin vaut « . » ou « .. » une fois les valeurs substituées.
 */
export function resourceUrl(base: string, d: { resource: Pick<RestSourceDescriptor['resource'], 'path' | 'params' | 'query' | 'filters'> }, values: SourceValuesInput): string {
  const path = d.resource.path.replace(/\{([a-z][a-z0-9_-]*)\}/g, (_m, k: string) => encodeURIComponent(values.params[k] ?? ''));
  if (path.split('/').some((seg) => DOT_SEGMENT.test(seg))) {
    throw new PosError('INTERNAL', 'Adresse de la source refusée : un segment du chemin vaut « . » ou « .. ». Rien n’est lu ni écrit.');
  }
  const root = base.trim();
  const url = new URL(path.replace(/^\/+/, ''), root.endsWith('/') ? root : `${root}/`);
  // D-JT-5 : « {clé} » d'un paramètre déclaré, remplacé par sa valeur **brute** en une seule passe (une valeur saisie n'est
  // jamais relue comme un gabarit) ; l'encodage est celui de `URLSearchParams`, une seule fois.
  const declared = new Set(d.resource.params.map((p) => p.key));
  for (const [k, v] of Object.entries(d.resource.query)) url.searchParams.set(k, v.replace(QUERY_PARAM, (m, key: string) => (declared.has(key) ? values.params[key] ?? '' : m)));
  for (const f of d.resource.filters ?? []) {
    const v = values.filters?.[f.key];
    if (v !== undefined && v !== '') url.searchParams.set(f.key, v);
  }
  return url.toString();
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Même forme et même drapeau que l'attribut HTML `pattern` du formulaire (`^(?:motif)$`, drapeau `v`). */
const fullMatch = (p: string, v: string): boolean => new RegExp(`^(?:${p})$`, 'v').test(v);

/**
 * Règle 6 de la règle d'usage (§2.18) : valeurs rangées d'une source contre son descripteur. Version différente, clé
 * inconnue, valeur manquante ou hors motif, valeur de paramètre égale à « . » ou « .. » → motif ; `null` : valeurs
 * conformes. `source` est lu tel que rangé (JSON jamais validé à la lecture).
 */
export function sourceValuesProblem(d: Pick<RestSourceDescriptor, 'version' | 'resource'>, source: unknown): string | null {
  if (!isRecord(source)) return `Valeurs de la source illisibles : connexion inutilisable. ${NOTHING}`;
  if (source.version !== d.version) return `Le connecteur a changé : vérifiez les correspondances (descripteur en version ${d.version}, connexion réglée en version ${typeof source.version === 'number' ? source.version : '?'}). ${NOTHING}`;
  const params = isRecord(source.params) ? source.params : null;
  if (!params) return `Valeurs des paramètres de la source illisibles : connexion inutilisable. ${NOTHING}`;
  const declared = new Map(d.resource.params.map((p) => [p.key, p]));
  for (const k of Object.keys(params)) if (!declared.has(k)) return `Paramètre « ${k} » inconnu de ce connecteur : connexion inutilisable. ${NOTHING}`;
  for (const p of d.resource.params) {
    const v = params[p.key];
    if (typeof v !== 'string' || v === '') return `Valeur manquante pour « ${p.label} » : connexion inutilisable. ${NOTHING}`;
    if (DOT_SEGMENT.test(v)) return `Valeur refusée pour « ${p.label} » : « . » et « .. » désignent un autre chemin. ${NOTHING}`;
    if (!fullMatch(p.pattern, v)) return `Valeur de « ${p.label} » hors de la forme attendue (${p.pattern}) : connexion inutilisable. ${NOTHING}`;
  }
  if (source.filters !== undefined) {
    if (!isRecord(source.filters)) return `Valeurs des filtres de la source illisibles : connexion inutilisable. ${NOTHING}`;
    const filters = new Map((d.resource.filters ?? []).map((f) => [f.key, f]));
    for (const [k, v] of Object.entries(source.filters)) {
      const f = filters.get(k);
      if (!f) return `Filtre « ${k} » inconnu de ce connecteur : connexion inutilisable. ${NOTHING}`;
      if (typeof v !== 'string') return `Valeur du filtre « ${f.label} » illisible : connexion inutilisable. ${NOTHING}`;
      if (v !== '' && !fullMatch(f.pattern, v)) return `Valeur du filtre « ${f.label} » hors de la forme attendue (${f.pattern}) : connexion inutilisable. ${NOTHING}`;
    }
  }
  return null;
}

/** Colonnes du tableau d'une source : l'identifiant distant, puis une colonne par pointeur du descripteur. */
export function descriptorHeaders(d: Pick<RestSourceDescriptor, 'records'>): string[] {
  return [SOURCE_ID_COLUMN, ...d.records.columns.map((c) => c.label)];
}

/** Enregistrement reçu sans identifiant lisible : `title` est son premier texte, vide s'il n'en a pas. */
export interface SourceUnread {
  title: string;
}

/** Enregistrements d'une page, en lignes (identifiant, puis colonnes) ; `skipped` : enregistrements écartés par `skipIf`. */
export interface PageRecords {
  rows: string[][];
  skipped: number;
  /** Cellules des colonnes reliées coupées à `SOURCE_CELL_MAX` caractères (les autres colonnes sont coupées sans compte). */
  cut: number;
}

function scalarText(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return canonicalJson(v);
}

const CODED_SIGNS: Readonly<Record<string, string>> = { '&#38;': '&', '&#60;': '<', '&#62;': '>' };
const CODED = /&#(?:38|60|62);/g;
/** Texte d'un outil qui code toujours ces trois signes : un seul, écrit tel quel, dit que l'outil ne les code pas. */
const decodeSigns = (s: string, kind: 'text' | 'path'): string => (/[&<>]/.test((kind === 'path' ? s.replaceAll(' > ', ' ') : s).replace(CODED, '')) ? s : s.replace(CODED, (m) => CODED_SIGNS[m]!));

function cellOf(value: unknown, { as, listItem, labels, coded }: RestSourceDescriptor['records']['columns'][number]): string {
  if (value === undefined || value === null) return '';
  switch (as) {
    case 'text': {
      const s = coded ? decodeSigns(scalarText(value), coded) : scalarText(value);
      return labels !== undefined && Object.prototype.hasOwnProperty.call(labels, s.trim()) ? labels[s.trim()]! : s;
    }
    case 'list': {
      const items = Array.isArray(value) ? value : [value];
      return items
        .map((it) => scalarText(listItem !== undefined ? pointerGet(it, listItem) : it).trim())
        .filter((s) => s !== '')
        .join('; ');
    }
    case 'date': {
      const s = scalarText(value).trim();
      return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
    }
    default:
      return scalarText(value);
  }
}

/**
 * Lignes d'une page : la liste désignée par `records.at`, chaque enregistrement écarté si l'un des pointeurs de `skipIf`
 * désigne une valeur vraie, identifiant distant en texte (chaîne ou nombre, jamais vide), colonnes converties selon
 * `as`, cellules bornées ; `cut` ne compte que les cellules coupées des colonnes reliées (`linked`, libellés : celles de la
 * forme canonique). Réponse sans liste : refus `VALIDATION` (rien n'est conclu). Enregistrement sans identifiant lisible : nommé à
 * `unread` et laissé de côté (D-1021) ; sans `unread`, même refus.
 */
export function recordsOfPage(d: Pick<RestSourceDescriptor, 'records'>, body: unknown, linked: readonly string[], unread?: (r: SourceUnread) => void): PageRecords {
  const found = pointerGet(body, d.records.at);
  // D-347 : liste absente lue comme vide seulement si l'outil dit lui-même « 0 » au pointeur du descripteur.
  const list = found === undefined && d.records.absentIfZero !== undefined && pointerGet(body, d.records.absentIfZero) === 0 ? [] : found;
  if (!Array.isArray(list)) throw new PosError('VALIDATION', `Réponse de la source inattendue : aucune liste d’enregistrements à « ${d.records.at || '/'} ». Rien n’est conclu ni écrit.`);
  const rows: string[][] = [];
  let skipped = 0;
  let cut = 0;
  const counted = d.records.columns.map((c) => linked.includes(c.label));
  const bound = (s: string, i: number) => {
    if (s.length <= SOURCE_CELL_MAX) return s;
    if (counted[i]) cut++;
    return `${s.slice(0, SOURCE_CELL_MAX - 1)}…`;
  };
  const cellsOf = (rec: unknown) => d.records.columns.map((c, i) => bound(cellOf(pointerGet(rec, c.pointer), c), i));
  for (const rec of list) {
    if ((d.records.skipIf ?? []).some((p) => {
      const v = pointerGet(rec, p);
      return v !== undefined && v !== null && v !== false;
    })) {
      skipped++;
      continue;
    }
    const raw = pointerGet(rec, d.records.id);
    const id = typeof raw === 'string' ? raw : typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : '';
    if (id === '' || id.length > SOURCE_ID_MAX) {
      if (unread) {
        unread({ title: d.records.columns.map((c) => (c.as === 'text' ? cellOf(pointerGet(rec, c.pointer), c).trim() : '')).find((x) => x !== '')?.slice(0, 200) ?? '' });
        continue;
      }
      throw new PosError('VALIDATION', `Réponse de la source inattendue : un enregistrement n’a pas d’identifiant lisible à « ${d.records.id} ». Rien n’est conclu ni écrit.`);
    }
    rows.push([id, ...cellsOf(rec)]);
  }
  return { rows, skipped, cut };
}

/** Comparaison par code de caractère (indépendante de la langue du poste). */
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Tableau d'une source et sa **forme canonique** (§2.3, « Empreinte d'une source ») : lignes triées par identifiant
 * distant (comparaison par code de caractère ; à identifiant égal, par contenu), rang (`line`) = rang dans cet ordre
 * (l'en-tête est la ligne 1). La forme canonique réduit chaque ligne à l'identifiant et aux colonnes reliées (`linked`),
 * en JSON à clés triées : l'ordre des pages et les colonnes non reliées n'y entrent pas.
 */
export function sourceTable(headers: string[], rows: string[][], linked: readonly string[]): { table: CsvTable; canonical: string } {
  const sorted = [...rows].sort((a, b) => byCode(a[0]!, b[0]!) || byCode(JSON.stringify(a), JSON.stringify(b)));
  const table: CsvTable = { headers, headerLine: 1, rows: sorted.map((cells, i) => ({ line: i + 2, cells, issue: null })), emptyLines: 0, issues: [] };
  return { table, canonical: canonicalSource(headers, sorted, linked) };
}

/** Forme canonique seule (voir `sourceTable`) : identifiant et colonnes reliées, lignes triées, JSON à clés triées. */
export function canonicalSource(headers: string[], rows: string[][], linked: readonly string[]): string {
  const keep = headers.map((h, i) => ({ h, i })).filter(({ h, i }) => i === 0 || linked.includes(h));
  const reduced = rows.map((cells) => Object.fromEntries(keep.map(({ h, i }) => [h, cells[i] ?? ''])));
  const key = (r: Record<string, string>) => r[headers[0]!] ?? '';
  reduced.sort((a, b) => byCode(key(a), key(b)) || byCode(canonicalJson(a), canonicalJson(b)));
  return canonicalJson(reduced);
}
