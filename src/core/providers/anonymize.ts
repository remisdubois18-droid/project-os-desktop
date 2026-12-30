/**
 * Masquage avant l'envoi à une IA en ligne (chantier IA-ANON, étape 1 ; UC-41 ; D-255, D-256) — fonctions **pures** :
 * rien n'est lu, écrit ni envoyé ici.
 *
 * `maskText` remplace dans un texte les noms connus, les adresses de courriel, les téléphones, les montants, les IBAN et
 * les adresses postales reconnues par des **étiquettes stables** (« Personne 1 », « Courriel 1 », « Téléphone 1 »,
 * « Montant A », « Adresse 1 », « IBAN 1 »), numérotées dans l'ordre de première apparition : même texte et mêmes noms connus, même
 * texte masqué et même table (l'aperçu et l'envoi se recalculent à l'identique). La **table de correspondance** rendue
 * n'existe qu'en mémoire, le temps d'une demande : l'appelant ne la garde, ne l'écrit et ne l'envoie jamais.
 * `unmaskText` et `unmaskReply` retraduisent une réponse sur le poste.
 *
 * Règles :
 * - le texte est d'abord mis en **forme composée** (NFC) : un texte en accents décomposés serait sinon mal reconnu ;
 * - **même personne, même étiquette** : l'appelant passe les écritures d'une même personne dans un même groupe (regroupées
 *   par la liste des personnes, `personResolver`) ; l'étiquette est retraduite par la première écriture du groupe ;
 * - **chercher un nom dans un texte** n'est pas comparer deux noms : la recherche se fait en mots entiers sur la forme de
 *   `normalizeLabel` (`domain/text.ts`, règle existante CH-12 : casse, accents, ponctuation), pour qu'une variante de casse
 *   d'un nom connu ne parte jamais en clair ; aucune règle de comparaison nouvelle. Le nom le plus long d'abord ; les mots
 *   d'un nom connu écrits dans un autre ordre (« MARTIN Jean », « Martin, Jean ») sont reconnus aussi ;
 * - un nom d'une ou deux lettres n'est pas cherché (il masquerait des mots ordinaires) ; un **mot seul** d'un nom connu
 *   est masqué à partir de quatre lettres (réponse du propriétaire, 2026-11-19 : « Oui, 4 lettres et + » — « Martin »
 *   oui, « Roy » non) : le nom de famille seulement — le **dernier mot** du nom (ou ce qui suit le premier mot, « de La
 *   Tour »), sauf si l'écriture enregistrée le marque autrement, par des capitales (« MARTIN Jean ») ou une virgule
 *   (« Martin, Jean ») ; aucune autre supposition (décision de l'orchestrateur, relance 3 : « Martin Jean » écrit sans
 *   marque fait prendre « Jean » pour le nom de famille — limite écrite au guide). Un mot seul reçoit **sa propre
 *   étiquette**, retraduite par le mot **tel qu'il était écrit**, jamais par le nom entier d'une personne (relance 2) ;
 * - **D-344** (constat SEC-08, US-050) : le **prénom** seul (le premier mot, ou les mots non marqués comme nom de famille,
 *   et chaque partie d'un prénom composé) est masqué aussi à partir de quatre lettres, quelle que soit sa casse, comme le
 *   nom de famille : « Martin » de « Martin Jean » inscrit sans marque ne part plus en clair (sur-masquage accepté :
 *   « claire » pour « Claire Dupuis »). Un nom **annoncé par une civilité** (« M. Dupont », « madame de Villiers »,
 *   « MM. Dupont et Durand ») est tenu pour une personne même hors liste, puis cherché partout dans le texte, écrit avec
 *   une capitale (`civilityNames`). Rappel mesuré sur un corpus de référence
 *   (`tests/fixtures/anonymisation/corpus.ts`, `docs/qualite/MESURE_ANONYMISATION.md`) ;
 * - montants : tout nombre suivi ou précédé d'une devise (casse indifférente ; milliers séparés par une espace, un point,
 *   une virgule ou une apostrophe), et tout nombre égal à un montant connu du projet ; un autre nombre (date, quantité,
 *   référence) reste ;
 * - zones protégées, jamais masquées : les textes exacts passés dans `protect` (références citées « [A-12] », balises du
 *   délimiteur), les dates et les étiquettes déjà écrites. Une donnée qui **chevauche** une zone protégée ou une autre
 *   donnée est **rognée**, jamais abandonnée : ce qui dépasse est masqué ;
 * - un texte qui porte déjà « Personne 3 » ou « Montant B » : les étiquettes neuves commencent après, celles du texte ne
 *   sont ni retraduites ni signalées ; mais « Téléphone 06 12 34 56 78 », « Adresse 12 rue Victor Hugo » ou « Personne
 *   12 500 € » ne sont pas des étiquettes : dès qu'une donnée reconnue déborde de la portée de l'étiquette, la donnée est
 *   masquée en entier. « Montant HT », « Montant TTC », « Montant TVA » et « MONTANT DU… » ne sont jamais des étiquettes.
 *   Une étiquette inconnue dans une réponse reste telle quelle, avec une mention ; une **forme voisine** d'une étiquette
 *   (« personne 1 », « Personne n°1 », « Montant a ») aussi : jamais retraduite, toujours rendue comme inconnue. Du français
 *   ordinaire n'en est pas une (relance 3) : pluriel, liste numérotée après un point, nombre décimal, « Montant : 1 200 ».
 */
import { foldText, normalizeLabel } from '../domain/text';
import { looksSecret, saidHits, shapeHits, type SaidValue } from './anonymize-shapes';
import { GAP, readSigns } from './anonymize-signs';
import { extractJsonObject } from './assistants';

export const MASK_KINDS = ['person', 'email', 'phone', 'amount', 'address', 'iban', 'identifier', 'health', 'secret', 'word'] as const;
export type MaskKind = (typeof MASK_KINDS)[number];

/** Ce que le poste sait et doit masquer : écritures groupées par personne, montants du projet. */
export interface KnownData {
  /** Un groupe par personne : son nom d'abord, puis ses autres écritures. */
  people: readonly (readonly string[])[];
  /** Montants connus du projet (valeurs des champs de montant). */
  amounts: readonly number[];
  /**
   * Noms reconnus **entiers seulement**, jamais par un de leurs mots : participants et intervenants des réunions, qui peuvent être
   * une équipe (« Équipe technique »). Un nom d'un seul mot n'est reconnu qu'écrit avec une majuscule.
   */
  wholeNames?: readonly string[];
  /** Mots d'un nom écrit dans un titre ou une liste de personnes (D-1265) : chacun est reconnu seul, écrit avec une capitale. */
  nameWords?: readonly string[];
  /** Valeurs déjà reconnues (secret, date de naissance, contact…) : masquées aussi là où plus rien ne les annonce (D-845). */
  said?: readonly SaidValue[];
  /** Mots que la personne a demandé de toujours masquer (D-1012), tels qu'elle les a écrits. */
  words?: readonly string[];
  /** Nom et code des projets interdits aux IA en ligne (D-1010), masqués dans les données ; jamais dans les consignes fixes. */
  hidden?: { names: readonly string[]; codes: readonly string[] };
}

export const NO_KNOWN_DATA: KnownData = { people: [], amounts: [] };

export interface MaskOptions {
  /** Textes exacts jamais masqués (références citées avec leurs crochets, balises du délimiteur). */
  protect?: readonly string[];
  /**
   * Position (dans le texte en forme composée) avant laquelle **rien n'est masqué** : la structure d'une méthode envoyée
   * avant la question de la personne (assistant « Administration », relance 2). Les étiquettes déjà écrites avant cette
   * position restent respectées (les étiquettes neuves commencent après elles).
   */
  from?: number;
  /** Portée des échanges rappelés (texte composé) : toute valeur de `said` y est masquée, même un mot ordinaire ou un montant (D-845). */
  recalled?: readonly [number, number] | null;
}

/** Une étiquette posée, dans l'ordre du texte, avec l'écriture exacte qu'elle remplace (jamais gardée ni envoyée). */
export interface MaskSpan {
  label: string;
  original: string;
  /** Position de l'écriture remplacée dans le texte en forme composée (NFC) : début compris, fin exclue (mesure du rappel, D-344). */
  start: number;
  end: number;
}

/** Résultat d'un masquage. `table` ne doit jamais être gardée, écrite ni envoyée. */
export interface TextMask {
  text: string;
  /** Étiquette → texte d'origine (pour une personne : son nom). */
  table: ReadonlyMap<string, string>;
  /** Étiquettes déjà écrites dans le texte d'origine (ni retraduites, ni signalées). */
  literals: ReadonlySet<string>;
  /** Formes voisines d'une étiquette déjà écrites dans le texte d'origine (« personne 1 ») : pas « inconnues » dans une réponse. */
  nearLiterals: ReadonlySet<string>;
  /** Chaque étiquette posée, dans l'ordre du texte, avec l'écriture exacte remplacée (texte d'origine d'une citation). */
  spans: readonly MaskSpan[];
  /** Nombre d'étiquettes distinctes posées, par genre. */
  counts: Record<MaskKind, number>;
}

const PREFIX: Readonly<Record<MaskKind, string>> = { person: 'Personne', email: 'Courriel', phone: 'Téléphone', amount: 'Montant', address: 'Adresse', iban: 'IBAN', identifier: 'Identifiant', health: 'Santé', secret: 'Secret', word: 'Masqué' };
const zeroCounts = (): Record<MaskKind, number> => ({ person: 0, email: 0, phone: 0, amount: 0, address: 0, iban: 0, identifier: 0, health: 0, secret: 0, word: 0 });
const NAME_MIN_CHARS = 3;
/** Réponse du propriétaire (2026-11-19) : un nom de famille seul est masqué à partir de quatre lettres (« Martin » oui, « Roy » non). */
export const SURNAME_MIN_LETTERS = 4;
const NAME_MAX_WORDS = 12;

const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const WORD = /[\p{L}\p{N}]+/gu;
/**
 * Entre deux mots d'un même nom : un à trois signes qui ne sont ni lettre, ni chiffre, ni fin de ligne, ni séparateur de
 * données, ni « _ » (relance 3 : la clé technique « chef_projet » n'est pas le compte « Chef Projet »).
 */
const NAME_GAP = /^[^\p{L}\p{N}\n\r|_]{1,3}$/u;
/** Entre deux mots d'un nom écrit dans un autre ordre (« MARTIN Jean », « Martin, Jean ») : espace, virgule, trait d'union ou apostrophe seulement (jamais un point : « …Martin. Jean… » sont deux phrases ; jamais « _ »). */
const PERMUTED_GAP = /^[ \u00A0\u202F,'’-]{1,3}$/u;

/** Espace, espace insécable, espace fine insécable. */
const SP = String.raw`   `;
/** Courriel : lettres accentuées comprises (« hélène@société-modèle.example ») ; commencé en tête d'un mot seulement (SEC-N19 : sinon une longue suite de lettres sans « @ » était relue depuis chaque lettre). */
const EMAIL = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
/** Même motif, essayé seulement juste à la fin d'un courriel déjà trouvé (« a@b.fr_marie@x.fr » : deux courriels collés). */
const EMAIL_AT = new RegExp(EMAIL.source.replace(/^\(\?<!\[[^\]]*\]\)/u, ''), 'uy');
const DATE = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;
/**
 * Téléphones : dix chiffres français quel que soit le groupement (« 06 12 34 56 78 », « 0612 345 678 »), numéro spécial
 * au zéro détaché (« 0 800 123 456 » ; une suite « 0 5 10 15 20 25 » n'en est pas un),
 * zéro ou indicatif entre parenthèses (« (0)6 12 34 56 78 », « (06) 12 34 56 78 »), forme +33, forme internationale générale avec parenthèses (« +44 (0)20 7946 0958 », « +1 (555) 123-4567 »).
 */
const PHONE_SEP = String.raw`[${SP}.-]`;
const PHONE = new RegExp(
  String.raw`(?:\+|00)33${PHONE_SEP}?\(?0?\)?${PHONE_SEP}?[1-9](?:${PHONE_SEP}?\d){8}|\+\d{1,3}(?:${PHONE_SEP}?\(?\d{1,4}\)?){2,6}|0${PHONE_SEP}8\d{2}(?:${PHONE_SEP}?\d{3}){2}|0[1-9](?:${PHONE_SEP}?\d){8}|\((?:0\)${PHONE_SEP}?[1-9]|0[1-9]\))(?:${PHONE_SEP}?\d){8}`,
  'g',
);
/** Un numéro international compte au moins huit chiffres (sinon « +1 2 3 » serait un téléphone). */
const PHONE_MIN_DIGITS = 8;
/**
 * IBAN : deux lettres, deux chiffres, puis des groupes de quatre signes, collés ou séparés d'une espace (insécable ou
 * non), d'un tiret ou d'un point (relance 3). Un groupe sans chiffre n'est accepté qu'en capitales (« NWBK ») : le mot
 * ordinaire qui suit n'est pas avalé ; en minuscules (« gb29 nwbk 6016… »), seulement en premier groupe (code de la
 * banque) et suivi d'un groupe qui porte un chiffre. Aucun contrôle de clé : dans le doute, la suite est masquée.
 */
const IBAN_SEP = String.raw`[${SP}.-]?`;
const IBAN = new RegExp(
  String.raw`[A-Za-z]{2}\d{2}(?:${IBAN_SEP}[a-z]{4}(?=${IBAN_SEP}[A-Za-z0-9]{0,3}\d))?(?:${IBAN_SEP}(?:(?=[A-Za-z0-9]{0,3}\d)[A-Za-z0-9]{4}|[A-Z]{4})){2,7}(?:${IBAN_SEP}(?=[A-Za-z0-9]{0,2}\d)[A-Za-z0-9]{1,3})?`,
  'g',
);
/**
 * Nombre écrit : milliers séparés par une espace (insécable ou non), un point, une virgule ou une apostrophe
 * (« 12 500 », « 12.500,00 », « 1,234.56 », « 12'500 »), puis décimales ; sinon chiffres et décimales.
 */
const NUMBER = String.raw`\d{1,3}(?:[${SP}.,'’]\d{3})+(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
/** Multiples collés à la devise (« k€ », « M€ », « Md€ », « Mds € ») et écrits en mots (« million d'euros », « milliards de dollars »). */
const SCALE = String.raw`(?:k|mds?|mrds?|m)`;
const SCALE_WORDS = String.raw`(?:millions?|milliards?|milliers?)[${SP}](?:d['’][${SP}]?|de[${SP}])`;
/** Devises, sans égard à la casse (« Euros », « EUROS », « eur », « chf », « dollars », « francs »). */
const CURRENCY = String.raw`(?:${SCALE}?[${SP}]?€|${SCALE}?[${SP}]?(?:eur|euros?)\b|${SCALE_WORDS}(?:euros?|dollars?|francs?(?:[${SP}](?:suisses?|cfa))?)\b|dollars?\b|francs?(?:[${SP}](?:suisses?|cfa))?\b|livres?[${SP}]sterling\b|\$|usd\b|£|gbp\b|chf\b)`;
/**
 * Nombre suivi de sa devise (SEC-N19, durée proportionnelle à la taille du texte) : jamais commencé au milieu d'une suite
 * de chiffres, et sept groupes de milliers au plus (jusqu'au milliard de milliards) ; sans ces bornes, une longue suite
 * de « 000 » ou de chiffres collés était relue depuis chaque groupe.
 */
const NUMBER_BEFORE_CURRENCY = String.raw`\d{1,3}(?:[${SP}.,'’]\d{3}){1,6}(?!\d)(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;
const AMOUNT_AFTER = new RegExp(String.raw`-?(?<!\d)(?:${NUMBER_BEFORE_CURRENCY})[${SP}]?${CURRENCY}(?:[${SP}](?:HT|TTC)\b)?`, 'gi');
const AMOUNT_BEFORE = new RegExp(String.raw`(?:€|\$|£|(?:eur|usd|gbp|chf)\b)[${SP}]?(?:${NUMBER})`, 'gi');
const BARE_NUMBER = new RegExp(NUMBER, 'g');
/** Multiple (millier, million, milliard) et devise d'un montant écrit, nombre retiré : « k », « m », « g » puis « $ », « £ », « f » (euro : rien). */
function amountUnit(written: string, number: string): { factor: number; mark: string } {
  const rest = written.replace(number, ' ').toLowerCase();
  const scale = /milliard|m(?:r?d)s?[\s  ]?(?:€|eur)/.test(rest) ? 'g' : /million|m[\s  ]?(?:€|eur)/.test(rest) ? 'm' : /millier|k[\s  ]?(?:€|eur)/.test(rest) ? 'k' : '';
  const currency = /\$|usd|dollar/.test(rest) ? '$' : /£|gbp|livre/.test(rest) ? '£' : /chf|franc/.test(rest) ? 'f' : '';
  return { factor: scale === 'g' ? 1e9 : scale === 'm' ? 1e6 : scale === 'k' ? 1e3 : 1, mark: `${scale}${currency}` };
}
const STREET_TYPES = String.raw`rue|avenue|av\.|boulevard|bd|place|chemin|impasse|allée|route|quai|cours|square|passage|faubourg`;
/** Numéro facultatif (groupe 1) : une voie sans numéro n'est une adresse que suivie d'un code postal et d'une ville. */
const STREET = new RegExp(String.raw`(?:(\d{1,4})(?:[ ]?(?:bis|ter))?,?[ ]+)?(?:${STREET_TYPES})[ ]+`, 'giu');
const STREET_PARTICLES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'aux', 'au', 'à', 'sur', 'sous', 'en', 'et', 'd', 'l']);
/** Code postal et ville : après une espace, une virgule, un tiret ou un saut de ligne ; la ville en capitales ou non. */
const POSTCODE_CITY = /^(?:[ ]*(?:,|\r?\n|[-–—])[ ]*(?:\r?\n[ ]*)?|[ ]+)\d{5}(?!\d)[ ]+\p{L}[\p{L}'’-]*(?:[ -]\p{Lu}[\p{L}'’-]*)*/u;
const STREET_WORD = /^([ ]?)([\p{L}][\p{L}'’-]*)/u;
/** Quantième ou date dans le nom d'une voie (« rue du 8 Mai 1945 », « place du 1er Mai », « avenue du 11 Novembre »). */
const STREET_DAY = /^([ ]?)\d{1,2}(?:er)?[ ]+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)(?![\p{L}])(?:[ ]+\d{4}(?!\d))?/iu;
const STREET_DAY_PARTICLES = new Set(['du', 'de', 'des']);
/** Voie écrite sans capitales : quatre mots au plus après le genre de voie (sur-masquage accepté plutôt qu'un nom laissé). */
const STREET_LOWER_MAX = 4;

/**
 * Identifiants d'une personne (SEC-N14, D-378), étiquette « Identifiant n » :
 * - numéro de sécurité sociale (NIR) : sexe, année, mois (01-12, ou 20 et plus pour un mois inconnu), département
 *   (« 2A », « 2B » compris), commune, rang, puis la clé facultative ; groupes collés ou séparés d'une espace ou d'un point ;
 * - plaque d'immatriculation au format actuel (« AB-123-CD », « AB 123 CD »), en capitales, sans I, O ni U ;
 * - numéro de poste téléphonique interne (« poste 4512 », « poste n° 312 ») ;
 * - date de naissance : une date annoncée par « né le », « née le », « né(e) le », « date de naissance », « DDN » (une autre
 *   date reste, protégée comme aujourd'hui).
 * Dans le doute (une suite de 13 ou 15 chiffres qui a la forme d'un NIR), la suite est masquée.
 */
const ID_SEP = String.raw`[${SP}.]?`;
const NIR = new RegExp(
  String.raw`(?<![\p{L}\p{N}])[12]${ID_SEP}\d{2}${ID_SEP}(?:0[1-9]|1[0-2]|[2-9]\d)${ID_SEP}(?:\d{2}|2[AaBb])${ID_SEP}\d{3}${ID_SEP}\d{3}(?:${ID_SEP}\d{2})?(?![\p{L}\p{N}])`,
  'gu',
);
const PLATE = /(?<![\p{L}\p{N}])[A-HJ-NP-TV-Z]{2}[- \u00A0\u202F]\d{3}[- \u00A0\u202F][A-HJ-NP-TV-Z]{2}(?![\p{L}\p{N}])/gu;
const EXTENSION_NUMBER = /(?<![\p{L}\p{N}])[Pp]oste[ \u00A0\u202F]*(?:n[°º][ \u00A0\u202F]*)?\d{3,5}(?![\p{L}\p{N}])/gu;
const MONTHS = String.raw`janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre`;
/** Date écrite en lettres (« 14 mars 1985 », « 1er juin 1990 ») : prise seulement comme date de naissance. */
const LONG_DATE = new RegExp(String.raw`\b\d{1,2}(?:er)?[${SP}]+(?:${MONTHS})[${SP}]+\d{4}\b`, 'giu');
/** Date à points (« 12.03.1985 ») : prise seulement comme date de naissance. */
const DOTTED_DATE = /\b\d{1,2}\.\d{1,2}\.\d{4}\b/g;
/** Annonce d'une date de naissance, juste avant la date. */
const BIRTH_CONTEXT = /(?:\bné(?:e|s|es)?(?:[(]e[)])?[ \u00A0\u202F]+(?:le|en)|\bnaissance|\bDDN|\bd\.d\.n\.)[ \u00A0\u202F]*(?::[ \u00A0\u202F]*)?(?:le[ \u00A0\u202F]+)?$/iu;
const isBirthDate = (text: string, at: number): boolean => BIRTH_CONTEXT.test(text.slice(Math.max(0, at - 40), at));

interface Hit {
  start: number;
  end: number;
  kind: MaskKind;
  /** Identité de la donnée : deux occurrences de même clé reçoivent la même étiquette. */
  key: string;
  /** Texte de retraduction imposé (nom de la personne) ; sinon l'écriture de la première occurrence. */
  original?: string;
}

interface Span {
  start: number;
  end: number;
}


/* ------------------------------------------------------------------ Santé et secrets (constat FDP-06, audit du 21/12/2026) */

/**
 * Expression tolérante aux accents et à la casse : « arret maladie », « dépression » ou « DEPRESSION » sont reconnus comme
 * « arrêt maladie », « dépression ». Les espaces d'une expression admettent un tiret et les espaces insécables.
 */
function tolerant(term: string): string {
  // Une espace admet le pluriel du mot qui la précède (« arrêts maladie », « congés de maladie »).
  const VARIANTS: Readonly<Record<string, string>> = { a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôö]', u: '[uùûü]', c: '[cç]', ' ': '(?:es?|s|x)?[ \u00A0\u202F-]+', '-': '[ \u00A0\u202F-]?', "'": "['’]" };
  return [...term].map((ch) => VARIANTS[ch] ?? ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
}

/**
 * Mentions de santé courantes dans un compte rendu (donnée sensible, RGPD art. 9) : expressions écrites sans accent, au
 * singulier ou au pluriel, au masculin ou au féminin (« e », « es », « s », « x » facultatifs en fin de mot). Masquées par « Santé n » : l'IA ne lit pas
 * la nature de l'absence ou de la situation. Un mot seul trop large (« santé », « hôpital », « médecin ») n'est pas pris :
 * « le service santé », « l'hôpital de jour » restent ; seules les expressions qui disent l'état d'une personne le sont.
 */
const HEALTH_TERMS: readonly string[] = [
  'arret maladie', 'arret de travail', 'arret medical', 'conge maladie', 'conge de maladie', 'conge de longue maladie', 'conge longue maladie',
  'conge de longue duree', 'conge longue duree', 'conge de grave maladie', 'conge pathologique', 'conge maternite', 'maladie professionnelle',
  'maladie', 'malade', 'accident du travail', 'accident de service', 'accident de trajet', 'mi-temps therapeutique', 'temps partiel therapeutique',
  'invalidite', 'inaptitude', 'inapte', 'handicap', 'handicape', 'situation de handicap', 'travailleur handicape', 'rqth', 'hospitalisation',
  'hospitalise', 'chirurgie', 'operation chirurgicale', 'depression', 'depressif', 'depressive', 'burn-out', 'burnout', 'epuisement professionnel',
  'cancer', 'chimiotherapie', 'diabete', 'vih', 'sida', 'grossesse', 'est enceinte', 'fausse couche', 'certificat medical', 'dossier medical',
  'suivi medical', 'traitement medical', 'raison medicale', 'raisons medicales', 'motif medical', 'motifs medicaux', 'raison de sante',
  'raisons de sante', 'probleme de sante', 'problemes de sante', 'souci de sante', 'soucis de sante', 'etat de sante', 'suivi psychologique',
  'psychiatrique', 'psychiatre', 'addiction', 'alcoolisme', 'allergie', 'pathologie', 'troubles musculo-squelettiques', 'convalescence',
];
/** Le plus long d'abord : « congé de longue maladie » avant « maladie ». */
const HEALTH = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${[...HEALTH_TERMS].sort((a, b) => b.length - a.length).map((t) => `${tolerant(t)}(?:es?|s|x)?`).join('|')})(?![\p{L}\p{N}])`,
  'giu',
);

/**
 * Secret annoncé (mot de passe, clé, jeton) : la **valeur** qui suit l'annonce est masquée (« Secret n »), l'annonce reste
 * (« mot de passe : Secret 1 »). Après « : », « = » ou entre guillemets, toute valeur de trois signes et plus est prise ;
 * sans signe d'affectation (« le mot de passe est Soleil2026! »), seulement une valeur qui ne ressemble pas à un mot
 * ordinaire (chiffre, signe, ou capitale après la première lettre) : « mot de passe oublié » reste lisible.
 */
/** Code d'une porte ou d'une alarme : seulement une valeur qui porte un chiffre (« Revue de code du portail : terminée » reste, D-1265). */
const DOOR_CODE = String.raw`codes?[ \u00A0\u202F]+(?:de l['’]|d['’]|(?:de la|du|de|des)[ \u00A0\u202F]+)?(?:alarme|portail|porte|coffre|entr[ée]e|immeuble)`;
const DOOR_CODE_SAID = new RegExp(`^${DOOR_CODE}`, 'iu');
const SECRET_INTRO = [
  'mots? de passe', 'mdp', 'passwords?', 'passwd', 'pwd', 'passphrase', 'phrases? de passe', "codes? d['’]acc[eè]s", 'codes? pin',
  String.raw`(?:codes?|cl[ée]s?)[ \u00A0\u202F]+(?:d['’]|de l['’]|(?:de la|du|de|des)[ \u00A0\u202F]+)?(?:wi-?fi|wpa2?)`, DOOR_CODE, 'digicodes?',
  'codes? confidentiels?', "cl[ée]s? d['’]api", 'cl[ée]s? api', 'api[ _-]?keys?', "jetons?(?: d['’]acc[eè]s)?", 'tokens?', 'secrets?(?: client)?',
  'client[ _-]?secrets?', "cl[ée]s? (?:secr[eè]tes?|priv[ée]es?|de chiffrement|d['’]activation|de licence)",
].join('|');
/** Espace sur la ligne (espace, tabulation, espaces insécables), jamais un saut de ligne. */
const HS = String.raw`[^\S\r\n]`;
/** Jusqu'à quatre mots entre l'annonce et l'affectation (« mot de passe du compte admin : … », « mot de passe Wi-Fi invité = … »). */
const SECRET_WORDS = String.raw`(?:${HS}+[^\s:=]+){0,4}?`;
/**
 * Trois formes, chacune ancrée sur un signe fixe (durée proportionnelle à la taille, SEC-N19) : affectation « : » ou « = »
 * (la valeur peut suivre à la ligne) ; « est » ou « vaut » après quelques mots ; valeur juste après l'annonce.
 */
const SECRET_HEAD = String.raw`(?<![\p{L}\p{N}])(?:${SECRET_INTRO})`;
const SECRET_TAIL = String.raw`(?<quote>["«“'‘]${HS}*)?(?<value>\S+)`;
const SECRET_SAID: readonly RegExp[] = [
  String.raw`${SECRET_HEAD}${SECRET_WORDS}\s*(?<assign>[:=])\s*${SECRET_TAIL}`,
  String.raw`${SECRET_HEAD}${SECRET_WORDS}${HS}+(?:est|vaut|is)${HS}+${SECRET_TAIL}`,
  String.raw`${SECRET_HEAD}${HS}+${SECRET_TAIL}`,
].map((source) => new RegExp(source, 'giu'));
/** Formes connues de clés et de jetons, reconnues même sans annonce (clés d'API courantes, jeton JWT, clé privée PEM). */
const SECRET_SHAPES = new RegExp(
  [
    String.raw`(?<![\w-])sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}`,
    String.raw`(?<![\w-])gh[pousr]_[A-Za-z0-9]{20,}`,
    String.raw`(?<![\w-])github_pat_[A-Za-z0-9_]{20,}`,
    String.raw`(?<![\w-])xox[abprs]-[A-Za-z0-9-]{10,}`,
    String.raw`(?<![\w-])AKIA[0-9A-Z]{16}(?![\w])`,
    String.raw`(?<![\w-])AIza[0-9A-Za-z_-]{35}`,
    String.raw`(?<![\w-])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}`,
    String.raw`-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]{0,10000}?-----END [A-Z ]{0,40}PRIVATE KEY-----`,
    // Clé coupée avant sa fin (D-1265) : l'annonce et les blocs de lettres et de chiffres qui la suivent.
    String.raw`-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----(?:(?:\s|\\[nr])*(?:Proc-Type|DEK-Info):[^\n\\]{0,100}){0,3}(?:(?:\s|\\[nr])*[A-Za-z0-9+/=]{16,}(?:(?:\s|\\[nr])+[A-Za-z0-9+/=]{16,})*(?:(?:\s|\\[nr])+[A-Za-z0-9+/]{1,64}={1,2})?)?`,
  ].join('|'),
  'g',
);
/** Longueur maximale d'une valeur entre guillemets. */
const SECRET_QUOTED_MAX = 200;
/** Signes de ponctuation qui ferment une phrase ou une parenthèse après la valeur : pas dans le secret. */
const SECRET_TRAIL = /[.,;:)\]»”"'’]+$/u;

function healthHits(text: string): Hit[] {
  return [...text.matchAll(HEALTH)].map((m) => ({ start: m.index, end: m.index + m[0].length, kind: 'health', key: normalizeLabel(m[0]).replace(/(?:es?|s|x)$/u, '') }));
}

function secretHits(text: string): Hit[] {
  const hits: Hit[] = [];
  // Les trois formes, dans l'ordre : une annonce déjà prise par une forme plus précise (« mot de passe Wi-Fi : … ») ne l'est
  // pas une seconde fois par la suivante (« Wi-Fi » n'est pas la valeur).
  const announced = new Set<number>();
  for (const m of SECRET_SAID.flatMap((re) => [...text.matchAll(re)])) {
    if (announced.has(m.index)) continue;
    const g = m.groups!;
    const assigned = g.assign !== undefined || g.quote !== undefined;
    const start = m.index + m[0].length - g.value!.length;
    let value = g.value!;
    if (g.quote !== undefined) {
      // Valeur entre guillemets : jusqu'au guillemet fermant, sur la même ligne (espaces compris, « "Soleil 2026" »).
      const close = /["»”'’]|\r|\n/u.exec(text.slice(start, start + SECRET_QUOTED_MAX));
      value = text.slice(start, start + (close ? close.index : Math.min(SECRET_QUOTED_MAX, text.length - start))).replace(/[ \u00A0\u202F]+$/u, '');
    } else value = value.replace(SECRET_TRAIL, '');
    // Un « ! » ou un « ? » final fait souvent partie d'un mot de passe (« Admin2026! ») : gardé dans la valeur, mais pas compté
    // pour juger si elle ressemble à un mot ordinaire (« mot de passe oublié ? » reste lisible).
    const core = value.replace(/[!?]+$/u, '');
    if (core.length < 3) continue;
    if (!assigned && !looksSecret(core)) continue;
    if (DOOR_CODE_SAID.test(m[0]) && !/\d/.test(value)) continue;
    hits.push({ start, end: start + value.length, kind: 'secret', key: value });
    announced.add(m.index);
  }
  for (const m of text.matchAll(SECRET_SHAPES)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'secret', key: m[0] });
  return hits;
}

/** Premier rang d'un tableau trié dont la valeur atteint `value` (recherche dichotomique). */
function firstAtLeast(sorted: readonly number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Données reconnues indexées par leur début (SEC-N19) : dit en temps logarithmique si l'une d'elles **enjambe** une
 * position (commence avant, finit après). Une donnée déborde d'une portée exactement quand elle enjambe son début ou sa fin.
 */
function straddles(spans: readonly Span[]): (at: number) => boolean {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  const starts = sorted.map((h) => h.start);
  const maxEnd: number[] = [];
  let reach = -Infinity;
  for (const h of sorted) maxEnd.push((reach = Math.max(reach, h.end)));
  return (at) => {
    const before = firstAtLeast(starts, at);
    return before > 0 && maxEnd[before - 1]! > at;
  };
}

/** Portées réunies : triées, sans chevauchement ni contact (deux portées qui se touchent n'en font qu'une). */
function merged(spans: readonly [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [s, e] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/**
 * Lectures possibles d'un nombre écrit, la plus probable d'abord. Espaces et apostrophes sont des séparateurs de
 * milliers ; avec un point **et** une virgule, le dernier des deux est la décimale ; un seul signe suivi d'exactement
 * trois chiffres se lit comme des milliers (« 12.500 » → 12500), avec la lecture décimale en second (12.5).
 */
function numberReadings(written: string): string[] {
  const s = written.replace(/[   '’]/g, '');
  const canon = (v: string): string => {
    const n = Number(v);
    return Number.isFinite(n) ? String(n) : v;
  };
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last < 0) return [canon(s)];
  const mark = s[last]!;
  const other = mark === '.' ? ',' : '.';
  const decimal = canon(`${s.slice(0, last).replace(/[.,]/g, '')}.${s.slice(last + 1)}`);
  const grouped = canon(s.replace(/[.,]/g, ''));
  if (s.includes(other)) return [decimal];
  if (s.split(mark).length > 2) return [grouped];
  return s.length - last - 1 === 3 ? [grouped, decimal] : [decimal];
}

/** Forme d'un nombre écrit (identité d'un montant) : sa lecture la plus probable. */
const canonicalNumber = (written: string): string => numberReadings(written)[0]!;

const letters = (n: number): string => {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const lettersIndex = (s: string): number => [...s].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0);

/**
 * Mots courants après « Montant » qui ne sont jamais des étiquettes (« Montant HT », « Montant TTC », « MONTANT DU DEVIS ») :
 * une étiquette neuve ne prend jamais ces lettres, et une réponse qui les porte n'est pas dite « inconnue ».
 */
const AMOUNT_WORDS = ['HT', 'TTC', 'TVA', 'DE', 'DU', 'DES', 'EN', 'ET', 'EST', 'AU', 'AUX', 'LE', 'LA', 'LES', 'PAR', 'NET', 'SUR', 'UN', 'UNE', 'QUI', 'QUE', 'OU', 'SI', 'NE', 'SE', 'CE', 'IL', 'ON', 'NON', 'OUI', 'DUS', 'MAX', 'MIN', 'EUR', 'USD', 'CHF', 'GBP'] as const;
/** Étiquette numérotée : rang sans zéro initial (« Téléphone 06 » n'en est pas une). */
const LABEL_NUMBERED = /(Personne|Courriel|Téléphone|Adresse|IBAN|Identifiant|Santé|Secret|Masqué)[  ]([1-9]\d{0,8})(?![\p{L}\p{N}])/gu;
const LABEL_LETTERED = new RegExp(String.raw`Montant[  ](?!(?:${AMOUNT_WORDS.join('|')})(?![\p{L}\p{N}]))([A-Z]{1,3})(?![\p{L}\p{N}])`, 'gu');
const kindOfPrefix = (prefix: string): MaskKind => MASK_KINDS.find((k) => PREFIX[k] === prefix)!;
/** Genre d'une étiquette posée (« Secret 2 » → `secret`). */
export const maskKindOf = (label: string): MaskKind => kindOfPrefix(label.split(/[ \u00A0\u202F]/)[0]!);
const labelOf = (kind: MaskKind, rank: number) => `${PREFIX[kind]} ${kind === 'amount' ? letters(rank) : rank}`;
/**
 * Texte coupé avant d'être masqué : le mot de la coupe s'en va entier, sinon son début partirait en clair (D-1012). Une suite de plus de cent
 * signes sans espace n'est pas un mot.
 */
export function cutBeforeMask(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  return /\S/u.test(text[max]!) ? head.replace(/(?<!\S)\S{1,100}$/u, '') : head;
}
/** Rang suivant d'un genre ; pour un montant, saute les rangs dont les lettres sont un mot courant (« HT »). */
function nextRank(kind: MaskKind, rank: number): number {
  let next = rank + 1;
  while (kind === 'amount' && (AMOUNT_WORDS as readonly string[]).includes(letters(next))) next += 1;
  return next;
}

interface WrittenLabel {
  start: number;
  end: number;
  kind: MaskKind;
  rank: number;
  label: string;
}

/** Étiquettes écrites dans un texte (forme exacte de ce poste), dans l'ordre. */
function writtenLabels(text: string): WrittenLabel[] {
  const out: WrittenLabel[] = [];
  for (const m of text.matchAll(LABEL_NUMBERED)) {
    const kind = kindOfPrefix(m[1]!);
    const rank = Number(m[2]);
    out.push({ start: m.index, end: m.index + m[0].length, kind, rank, label: labelOf(kind, rank) });
  }
  for (const m of text.matchAll(LABEL_LETTERED)) out.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', rank: lettersIndex(m[1]!), label: `Montant ${m[1]!}` });
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Étiquettes du texte à respecter. Une écriture comme « Téléphone 06 12 34 56 78 », « Adresse 12 rue Victor Hugo » ou
 * « Personne 12 500 € » n'en est **pas** une : dès qu'une donnée reconnue (téléphone, adresse, montant, courriel)
 * déborde de la portée de l'étiquette, l'étiquette est abandonnée et la donnée est masquée en entier.
 */
function keptLabels(text: string, patterns: readonly Hit[]): WrittenLabel[] {
  const straddled = straddles(patterns);
  return writtenLabels(text).filter((l) => !straddled(l.start) && !straddled(l.end));
}

/** Repères de l'appelant (« [A-12] »), qui partent tels quels. */
function protectedLiterals(text: string, protect: readonly string[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const raw of protect) {
    const literal = readSigns(raw.normalize('NFC')).text;
    if (!literal) continue;
    for (let at = text.indexOf(literal); at >= 0; at = text.indexOf(literal, at + literal.length)) spans.push([at, at + literal.length]);
  }
  return spans;
}

function protectedSpans(text: string, protect: readonly string[], labels: readonly WrittenLabel[], said: ReadonlySet<number>): [number, number][] {
  const spans = protectedLiterals(text, protect);
  // Une date reste protégée, sauf une date de naissance (SEC-N14, D-378), masquée comme identifiant.
  for (const m of text.matchAll(DATE)) if (!isBirthDate(text, m.index) && !said.has(m.index)) spans.push([m.index, m.index + m[0].length]);
  for (const l of labels) spans.push([l.start, l.end]);
  return merged(spans);
}

/** Morceau d'une donnée rogné par une zone protégée ou par un masquage voisin : masqué pour lui-même, retraduit par son propre texte. */
function fragment(text: string, h: Hit, start: number, end: number): Hit | null {
  while (start < end && /[\s,;:.'’|-]/u.test(text[start]!)) start += 1;
  while (end > start && /[\s,;:|]/u.test(text[end - 1]!)) end -= 1;
  const piece = text.slice(start, end);
  if (!/[\p{L}\p{N}]/u.test(piece)) return null;
  return { start, end, kind: h.kind, key: `${h.key}~${piece}` };
}

/** Une donnée qui chevauche une zone protégée est **rognée**, jamais abandonnée : ce qui dépasse de la zone est masqué. */
function outsideGuards(text: string, h: Hit, guarded: readonly [number, number][], guardEnds: readonly number[]): Hit[] {
  // Zones réunies et triées : celles qui chevauchent la donnée se suivent à partir de la première qui finit après son début.
  let k = firstAtLeast(guardEnds, h.start + 1);
  if (k >= guarded.length || guarded[k]![0] >= h.end) return [h];
  const out: Hit[] = [];
  let at = h.start;
  for (; k < guarded.length && guarded[k]![0] < h.end; k += 1) {
    const [s, e] = guarded[k]!;
    if (s > at) {
      const piece = fragment(text, h, at, Math.min(s, h.end));
      if (piece) out.push(piece);
    }
    at = Math.max(at, e);
  }
  if (at < h.end) {
    const piece = fragment(text, h, at, h.end);
    if (piece) out.push(piece);
  }
  return out;
}

const lettersCount = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/**
 * Nom de famille d'une écriture connue de plusieurs mots (décision de l'orchestrateur, relance 3) : la partie avant la
 * virgule (« Martin, Jean ») ; sinon les mots tout en capitales (« MARTIN Jean ») ; sinon — aucune autre supposition —
 * ce qui suit le premier mot (« de La Tour ») et le dernier mot (« Tour »). « Martin Jean » écrit sans marque fait donc
 * prendre « Jean » pour le nom de famille (limite écrite au guide). Une écriture d'un seul mot n'a pas de nom de
 * famille distinct.
 */
function surnamesOf(name: string): string[] {
  const trimmed = name.trim();
  const comma = trimmed.indexOf(',');
  if (comma > 0 && trimmed.slice(comma + 1).trim()) return [trimmed.slice(0, comma)];
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length < 2) return [];
  const upper = words.filter((w) => lettersCount(w) >= 2 && w === w.toUpperCase() && w !== w.toLowerCase());
  if (upper.length > 0 && upper.length < words.length) return [upper.join(' ')];
  return [words.slice(1).join(' '), words[words.length - 1]!];
}

/** Particules d'un nom, jamais masquées seules (« de », « van », « della »…). */
const NAME_PARTICLES = new Set(['de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'van', 'von', 'der', 'den', 'ten', 'ter', 'da', 'di', 'do', 'dos', 'das', 'del', 'della', 'dello', 'degli', 'el', 'al', 'ben', 'bin', 'bint', 'ibn', 'mac', 'mc', 'o', 'y', 'e', 'et']);

/**
 * Prénom d'une écriture connue de plusieurs mots (D-344, constat SEC-08 de l'audit) : ce qui n'est pas le nom de
 * famille de `surnamesOf`. Écriture marquée (virgule, capitales) : les autres mots ; sinon le **premier mot** (« Jean »
 * de « Jean Martin », « Marie-Claire » de « Marie-Claire de La Tour », et « Martin » de « Martin Jean » écrit nom avant
 * prénom sans marque : ainsi les deux mots d'un nom connu sont masqués seuls, quel que soit l'ordre). Chaque partie
 * d'un prénom composé compte aussi (« Claire » de « Marie-Claire »).
 */
function givenNamesOf(name: string): string[] {
  const trimmed = name.trim();
  const comma = trimmed.indexOf(',');
  let given: string[];
  if (comma > 0 && trimmed.slice(comma + 1).trim()) given = trimmed.slice(comma + 1).trim().split(/\s+/);
  else {
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length < 2) return [];
    const upper = words.filter((w) => lettersCount(w) >= 2 && w === w.toUpperCase() && w !== w.toLowerCase());
    given = upper.length > 0 && upper.length < words.length ? words.filter((w) => !upper.includes(w)) : [words[0]!];
  }
  const parts = given.flatMap((w) => [w, ...w.split(/[-'’]/)]);
  return [...new Set([given.join(' '), ...parts])];
}

/**
 * Civilités qui annoncent un nom (D-344) : « M. Dupont », « Mme Durand », « madame Sophie Bernard », « MME DURAND »,
 * « M.Dupont », « Mme. Durand », « Dr Petit », « Me Garnier », « M. J. Dupont », « M. le Directeur Jean Dupont »,
 * « MM. Dupont et Durand ». Le nom qui suit (initiales permises, puis un à quatre mots à capitale initiale, particule
 * permise) est tenu pour une personne **même s'il n'est pas dans la liste** ; il est alors cherché partout dans le texte,
 * **écrit avec une capitale** (« Dupont » seul plus loin ; jamais « lundi » ni « claire » en minuscules). Un titre ou une
 * fonction après la civilité est sauté (« M. le Directeur Jean Dupont ») ; seul, il n'est pas un nom (« M. le Directeur a signé »).
 */
const SPACE = String.raw`[   ]`;
/** Abréviations : point facultatif, puis une espace (ou rien après un point : « M.Dupont ») ; en capitales aussi. */
const CIVILITY_ABBR = String.raw`MM|Mr|Mrs|Ms|Mme|Mmes|Mlle|Mlles|Dr|Pr|Me|MR|MRS|MS|MME|MMES|MLLE|MLLES|DR|PR|ME`;
const CIVILITY = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:(M|MM)\.${SPACE}*|(${CIVILITY_ABBR})(?:\.${SPACE}*|${SPACE}+)|((?:[Mm]onsieur|[Mm]adame|[Mm]ademoiselle|[Mm]essieurs|[Mm]esdames|[Dd]octeure?|[Mm]a[iî]tre|[Pp]rofesseure?)|(?:MONSIEUR|MADAME|MADEMOISELLE|MESSIEURS|MESDAMES|DOCTEURE?|MA[IÎ]TRE|PROFESSEURE?))${SPACE}+)`,
  'gu',
);
const PLURAL_CIVILITY = /^(?:mm|mmes|mlles|messieurs|mesdames)$/i;
const CIVILITY_PARTICLE = String.raw`(?:de|du|des|la|le|van|von|der|da|di|del|el|ben|De|Du|Des|La|Le|Van|Von|DE|DU|DES|LA|LE)${SPACE}+`;
const CIVILITY_INITIAL = String.raw`\p{Lu}\.(?:${SPACE}|-)?`;
const CIVILITY_WORD = String.raw`(?:${CIVILITY_PARTICLE})?(?:[dDlL]['’])?\p{Lu}[\p{L}'’-]*`;
/** Initiales (deux au plus) puis un à quatre mots. */
const CIVILITY_NAME = new RegExp(String.raw`^(?:${CIVILITY_INITIAL}){0,2}${CIVILITY_WORD}(?:${SPACE}+${CIVILITY_WORD}){0,3}`, 'u');
/** Article et titre sautés après une civilité (« le Directeur », « la Directrice générale »). */
const CIVILITY_TITLE = new RegExp(String.raw`^(?:(?:le|la|les)${SPACE}+|l['’])?([\p{L}-]+)${SPACE}+`, 'iu');
const CIVILITY_NEXT = new RegExp(String.raw`^(?:${SPACE}*,${SPACE}*|${SPACE}+(?:et|&)${SPACE}+)`, 'u');
/** Titres et fonctions qui suivent une civilité sans être un nom (« M. le Directeur », « Madame la Directrice »). */
const NOT_A_NAME = new Set([
  'maire', 'directeur', 'directrice', 'president', 'presidente', 'adjoint', 'adjointe', 'chef', 'responsable', 'personne', 'prefet', 'prefete', 'ministre',
  'depute', 'deputee', 'senateur', 'senatrice', 'conseiller', 'conseillere', 'delegue', 'deleguee', 'secretaire', 'gerant', 'gerante', 'juge', 'tresorier',
  'tresoriere', 'vice', 'sous', 'general', 'generale', 'rapporteur', 'rapporteure', 'administrateur', 'administratrice', 'commissaire', 'recteur', 'rectrice',
  'professeur', 'professeure', 'docteur', 'docteure', 'maitre', 'ingenieur', 'ingenieure', 'inspecteur', 'inspectrice', 'capitaine', 'commandant', 'colonel',
  'lieutenant', 'abbe', 'pere', 'soeur', 'frere', 'cure', 'chef', 'premier', 'premiere', 'haut', 'grand', 'conservateur', 'conservatrice', 'proviseur', 'principal',
  'principale', 'medecin', 'notaire', 'avocat', 'avocate', 'huissier', 'expert', 'experte', 'architecte', 'agent', 'technicien', 'technicienne', 'charge', 'chargee',
  // Une autre civilité n'est pas un nom (« MM. Faure, Mesdames Blanc… »).
  'monsieur', 'madame', 'mademoiselle', 'messieurs', 'mesdames', 'mme', 'mmes', 'mlle', 'mlles', 'mm', 'mr', 'mrs', 'ms', 'dr', 'pr',
]);
/** Mots à capitale qui terminent un nom pris après une civilité (« M. Dupont Lundi… »). */
const NAME_STOP = new Set(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche', 'janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre', 'et', 'ou']);

/** Nom écrit après une civilité, à partir de `at` ; titres sautés, mots d'arrêt retirés. */
function nameAt(text: string, at: number): { written: string; end: number } | null {
  let pos = at;
  // Article et titres sautés (trois au plus) : « le Directeur », « la Directrice générale », « le Professeur ».
  for (let n = 0; n < 3; n += 1) {
    const t = CIVILITY_TITLE.exec(text.slice(pos));
    if (!t || !NOT_A_NAME.has(normalizeLabel(t[1]!).split(' ')[0] ?? '')) break;
    pos += t[0].length;
  }
  const m = CIVILITY_NAME.exec(text.slice(pos));
  if (!m) return null;
  let written = m[0].replace(/['’-]+$/u, '');
  // Un mot d'arrêt (jour, mois) termine le nom : « M. Dupont Lundi » → « Dupont ».
  const parts = written.split(new RegExp(`(?<=\\S)${SPACE}+`, 'u'));
  const keep = parts.findIndex((w) => NAME_STOP.has(normalizeLabel(w)));
  if (keep === 0) return null;
  if (keep > 0) written = parts.slice(0, keep).join(' ');
  const words = normalizeLabel(written).split(' ').filter((w) => w && !NAME_PARTICLES.has(w));
  if (words.length === 0 || NOT_A_NAME.has(words[0]!)) return null;
  return { written, end: pos + written.length };
}

/** Noms annoncés par une civilité dans un texte, tels qu'écrits (sans la civilité). */
export function civilityNames(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(CIVILITY)) {
    const civility = m[1] ?? m[2] ?? m[3] ?? '';
    let found = nameAt(text, m.index + m[0].length);
    if (found) out.add(found.written);
    // Civilité au pluriel : « MM. Dupont et Durand », « Mesdames Petit, Roux et Blanc ».
    while (found && PLURAL_CIVILITY.test(civility)) {
      const next = CIVILITY_NEXT.exec(text.slice(found.end));
      found = next ? nameAt(text, found.end + next[0].length) : null;
      if (found) out.add(found.written);
    }
  }
  return [...out];
}

/**
 * Noms connus dans un texte. Les groupes à partir de `discoveredFrom` sont des noms pris après une civilité (D-344) :
 * jamais reconnus en minuscules seulement, et chacun de leurs mots (parties d'un mot composé comprises) est cherché seul
 * avec une capitale initiale. `whole` : noms reconnus entiers seulement (`KnownData.wholeNames`) ; le même nom d'une personne
 * connue l'emporte. `nameWords` : mots d'un nom, reconnus seuls avec une capitale (`KnownData.nameWords`).
 */
function personHits(text: string, people: KnownData['people'], discoveredFrom = people.length, whole: readonly string[] = [], nameWords: readonly string[] = []): Hit[] {
  interface Candidate {
    words: string[];
    group: number;
    original: string;
    /** Reconnu seulement si un de ses mots est écrit avec une capitale initiale (nom pris après une civilité). */
    capital: boolean;
  }
  /** Nombre de mots → mots triés (un nom et ses permutations) → noms connus, dans l'ordre de la liste. */
  const bySize = new Map<number, Map<string, Candidate[]>>();
  const addWhole = (words: string[], candidate: Omit<Candidate, 'words'>) => {
    const sized = bySize.get(words.length) ?? new Map<string, Candidate[]>();
    const sorted = [...words].sort().join(' ');
    sized.set(sorted, [...(sized.get(sorted) ?? []), { words, ...candidate }]);
    bySize.set(words.length, sized);
  };
  const wordsOf = (name: string): string[] | null => {
    const key = normalizeLabel(name);
    const words = key ? key.split(' ') : [];
    return key.replace(/ /g, '').length < NAME_MIN_CHARS || words.length > NAME_MAX_WORDS ? null : words;
  };
  /** Nom seul : nombre de mots → mots dans l'ordre écrit. */
  const surnames = new Map<number, Set<string>>();
  /** Mot seul d'un nom pris après une civilité (D-344) : nombre de mots → mots ; reconnu seulement écrit avec une capitale initiale. */
  const givens = new Map<number, Set<string>>();
  const addGivens = (name: string) => {
    for (const word of new Set(name.split(/[\s'’-]+/u))) {
      const folded = normalizeLabel(word);
      if (!folded || folded.includes(' ') || lettersCount(folded) < SURNAME_MIN_LETTERS || NAME_PARTICLES.has(folded)) continue;
      givens.set(1, (givens.get(1) ?? new Set<string>()).add(folded));
    }
  };
  nameWords.forEach(addGivens);
  people.forEach((group, index) => {
    const original = (group[0] ?? '').trim();
    for (const name of group) {
      const words = wordsOf(name);
      if (!words) continue;
      const discovered = index >= discoveredFrom;
      addWhole(words, { group: index, original: original || name.trim(), capital: discovered });
      if (discovered) {
        addGivens(name);
        continue;
      }
      // Nom de famille, et chaque partie d'un nom composé ou élidé (« Lefèvre » de « Dubois-Lefèvre », « Ormesson » de
      // « Anne d’Ormesson », D-344).
      for (const surname of surnamesOf(name).flatMap((x) => [x, ...x.split(/[\s'’-]+/u)])) {
        const folded = normalizeLabel(surname);
        if (!folded || lettersCount(folded) < SURNAME_MIN_LETTERS || NAME_PARTICLES.has(folded)) continue;
        const n = folded.split(' ').length;
        surnames.set(n, (surnames.get(n) ?? new Set<string>()).add(folded));
      }
      // Prénom seul d'un nom de la liste (D-344) : comme le nom de famille, quelle que soit sa casse (« sophie a validé »).
      for (const given of givenNamesOf(name)) {
        const folded = normalizeLabel(given);
        if (!folded || lettersCount(folded) < SURNAME_MIN_LETTERS || NAME_PARTICLES.has(folded)) continue;
        const n = folded.split(' ').length;
        surnames.set(n, (surnames.get(n) ?? new Set<string>()).add(folded));
      }
    }
  });
  whole.forEach((name, i) => {
    const words = wordsOf(name);
    if (words) addWhole(words, { group: people.length + i, original: name.trim(), capital: words.length === 1 });
  });
  if (bySize.size === 0) return [];
  /** Le nom le plus long d'abord ; à longueur égale, le nom entier avant le nom de famille seul. */
  const sizes = [...new Set([...bySize.keys(), ...surnames.keys(), ...givens.keys()])].sort((a, b) => b - a);

  // Mots du texte, chacun découpé comme le fait `normalizeLabel` (« Cœur » → « coeur »).
  const tokens: { start: number; end: number; folded: string }[] = [];
  for (const m of text.matchAll(WORD)) {
    const folded = normalizeLabel(m[0]);
    if (folded && !folded.includes(' ')) tokens.push({ start: m.index, end: m.index + m[0].length, folded });
    else if (folded) tokens.push({ start: m.index, end: m.index + m[0].length, folded: folded.replace(/ /g, '') });
  }
  const hits: Hit[] = [];
  /** Fin du dernier nom entier trouvé : un nom de famille seul n'est pas cherché à l'intérieur (il est déjà masqué). */
  let fullEnd = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    for (const size of sizes) {
      if (i + size > tokens.length) continue;
      const gaps: string[] = [];
      for (let w = 1; w < size; w += 1) gaps.push(text.slice(tokens[i + w - 1]!.end, tokens[i + w]!.start));
      if (!gaps.every((g) => NAME_GAP.test(g))) continue;
      const written = tokens.slice(i, i + size).map((t) => t.folded);
      const end = tokens[i + size - 1]!.end;
      const candidates = bySize.get(size)?.get([...written].sort().join(' '));
      // L'ordre exact l'emporte ; sinon les mots d'un nom connu dans un autre ordre (« MARTIN Jean », « Martin, Jean »).
      const capitalWritten = tokens.slice(i, i + size).some((t) => /^\p{Lu}/u.test(text[t.start]!));
      const usable = candidates?.filter((x) => !x.capital || capitalWritten);
      const c = usable && (usable.find((x) => x.words.join(' ') === written.join(' ')) ?? (gaps.every((g) => PERMUTED_GAP.test(g)) ? usable[0] : undefined));
      if (c) {
        hits.push({ start: tokens[i]!.start, end, kind: 'person', key: `p:${c.group}`, original: c.original });
        fullEnd = Math.max(fullEnd, end);
        break;
      }
      // Nom seul (quatre lettres et plus), dans l'ordre écrit : **sa propre étiquette**, retraduite par le mot tel qu'il
      // était écrit, jamais par le nom entier d'une personne (décision de l'orchestrateur, relance 2) — « Mme Martin
      // (Sophie) » ne revient pas « Mme Jean Martin », et un compte « Service Technique » n'altère pas « étude technique ».
      const surname = written.join(' ');
      if (tokens[i]!.start < fullEnd) continue;
      // Mot seul d'un nom pris après une civilité (D-344) : seulement écrit avec une capitale initiale (« Lundi » non plus : mot d'arrêt).
      const alone = surnames.get(size)?.has(surname) || (givens.get(size)?.has(surname) && /^\p{Lu}/u.test(text[tokens[i]!.start]!));
      if (!alone) continue;
      hits.push({ start: tokens[i]!.start, end, kind: 'person', key: `s:${surname}` });
      break;
    }
  }
  // Noms collés dans un mot (« CR_MiaDurand.docx ») ou écrits lettre à lettre (« D U R A N D ») : liste des personnes seulement (D-847).
  const glued = new Map<string, Omit<Hit, 'start' | 'end'>>();
  for (const word of surnames.get(1) ?? []) glued.set(word, { kind: 'person', key: `s:${word}` });
  people.slice(0, discoveredFrom).forEach((group, index) => {
    for (const name of group) {
      const words = wordsOf(name);
      if (!words || words.length < 2 || words.join('').length < SURNAME_MIN_LETTERS) continue;
      const whole = { kind: 'person' as const, key: `p:${index}`, original: (group[0] ?? '').trim() || name.trim() };
      for (const order of [words, [words.at(-1)!, ...words.slice(0, -1)], [...words.slice(1), words[0]!]]) if (!glued.has(order.join(''))) glued.set(order.join(''), whole);
    }
  });
  hits.push(...gluedNames(text, tokens, glued), ...loginHits(text, tokens, [...people.slice(0, discoveredFrom), whole]));
  return hits;
}

/**
 * Sans « @ » devant lui, un pseudonyme n'est pris que s'il commence par le prénom ou son initiale (« marchande » n'est pas Emma Marchand), que le
 * nom de famille a six lettres (« proche » n'est pas Paul Roche), et qu'il n'est pas l'un de ces mots courants.
 */
const LOGIN_SURNAME_MIN = 6;
const NOT_A_LOGIN = new Set(['branche', 'brochet', 'clavier', 'crochet', 'cruelle', 'pallier', 'planche', 'tranche']);

/**
 * Pseudonymes tirés d'un nom de la liste (D-1265) : « @skerguelen », « @kerguelens », « solenekerguelen ». Chacun garde sa propre étiquette,
 * retraduite telle qu'elle était écrite.
 */
function loginHits(text: string, tokens: readonly { start: number; end: number; folded: string }[], people: KnownData['people']): Hit[] {
  /** Pseudonyme → vrai s'il se reconnaît aussi sans « @ ». */
  const logins = new Map<string, boolean>();
  for (const name of people.flat()) {
    const given = givenNamesOf(name)[0];
    if (!given) continue;
    const firsts = normalizeLabel(given).split(' ').filter(Boolean);
    for (const written of surnamesOf(name)) {
      const surname = normalizeLabel(written).replace(/ /g, '');
      if (firsts.length === 0 || lettersCount(surname) < SURNAME_MIN_LETTERS) continue;
      for (const first of [firsts[0]![0]!, firsts.map((w) => w[0]).join(''), firsts.join('')]) {
        const long = surname.length >= LOGIN_SURNAME_MIN;
        logins.set(first + surname, logins.get(first + surname) || (long && !NOT_A_LOGIN.has(first + surname)));
        logins.set(surname + first, logins.get(surname + first) || (long && first.length > 2));
      }
    }
  }
  return tokens.flatMap((t) => {
    const alone = logins.get(t.folded);
    return alone === undefined || (!alone && text[t.start - 1] !== '@') ? [] : [{ start: t.start, end: t.end, kind: 'person' as const, key: `s:${t.folded}` }];
  });
}

/** Morceaux d'un mot écrit avec des capitales au milieu (« CRMiaDurand » : CR, Mia, Durand). */
const CAMEL_PARTS = /\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})|\p{N}+/gu;
/** Un nom collé compte quatre morceaux au plus. */
const GLUED_PARTS_MAX = 4;

function gluedNames(text: string, tokens: readonly { start: number; end: number; folded: string }[], glued: ReadonlyMap<string, Omit<Hit, 'start' | 'end'>>): Hit[] {
  if (glued.size === 0) return [];
  const hits: Hit[] = [];
  const lengths = [...new Set([...glued.keys()].map((k) => k.length))].sort((a, b) => b - a);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    const written = text.slice(token.start, token.end);
    if (/\p{Ll}\p{Lu}/u.test(written)) {
      const parts = [...written.matchAll(CAMEL_PARTS)];
      for (let k = 0; k < parts.length; k += 1) {
        for (let size = Math.min(GLUED_PARTS_MAX, parts.length - k); size > 0; size -= 1) {
          const last = parts[k + size - 1]!;
          const end = last.index + last[0].length;
          const found = glued.get(normalizeLabel(written.slice(parts[k]!.index, end)));
          if (!found) continue;
          hits.push({ ...found, start: token.start + parts[k]!.index, end: token.start + end });
          k += size - 1;
          break;
        }
      }
      continue;
    }
    if (token.folded.length !== 1) continue;
    // Suite de lettres seules séparées par des espaces.
    let stop = i + 1;
    while (stop < tokens.length && tokens[stop]!.folded.length === 1 && /^ {1,3}$/.test(text.slice(tokens[stop - 1]!.end, tokens[stop]!.start))) stop += 1;
    const spelled = tokens.slice(i, stop).map((t) => t.folded).join('');
    for (let k = 0; k < spelled.length; k += 1) {
      const size = lengths.find((n) => glued.has(spelled.slice(k, k + n)) && k + n <= spelled.length);
      if (size === undefined) continue;
      hits.push({ ...glued.get(spelled.slice(k, k + size))!, start: tokens[i + k]!.start, end: tokens[i + k + size - 1]!.end });
      k += size - 1;
    }
    i = stop - 1;
  }
  return hits;
}

/**
 * Courriels d'un texte, comme une recherche de proche en proche : juste après un courriel, la suite est essayée telle
 * quelle (sans exiger une tête de mot) ; ailleurs, un courriel ne commence qu'en tête de mot (SEC-N19). Dans un même mot,
 * un courriel qui commence plus loin commencerait aussi au début : le résultat est celui d'une recherche à chaque signe.
 */
function emailMatches(text: string): RegExpExecArray[] {
  const out: RegExpExecArray[] = [];
  const any = new RegExp(EMAIL.source, 'gu');
  for (let from = 0; from <= text.length; ) {
    let m: RegExpExecArray | null = null;
    if (from > 0) {
      EMAIL_AT.lastIndex = from;
      m = EMAIL_AT.exec(text);
    }
    if (!m) {
      any.lastIndex = from;
      m = any.exec(text);
    }
    if (!m) break;
    out.push(m);
    from = m.index + m[0].length;
  }
  return out;
}

function birthHits(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const re of [DATE, LONG_DATE, DOTTED_DATE]) {
    for (const m of text.matchAll(re)) if (isBirthDate(text, m.index)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'identifier', key: `naissance:${normalizeLabel(m[0])}` });
  }
  return hits;
}

/** Courriels et téléphones d'un texte ; `key` : la même pour toutes les écritures d'un numéro (aussi cherchés par la demande d'accès, D-1432). */
export function contactHits(text: string): (Hit & { kind: 'email' | 'phone' })[] {
  const hits: (Hit & { kind: 'email' | 'phone' })[] = [];
  for (const m of emailMatches(text)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'email', key: m[0].toLowerCase() });
  for (const m of text.matchAll(PHONE)) {
    if (isWordChar(text[m.index - 1]) || isWordChar(text[m.index + m[0].length])) continue;
    if (m[0].replace(/\D/g, '').length < PHONE_MIN_DIGITS) continue;
    const digits = m[0].replace(/^\(0\)/, '0').replace(/\(0\)/g, '').replace(/[^\d+]/g, '').replace(/^(?:\+|00)33/, '0').replace(/^00/, '0');
    hits.push({ start: m.index, end: m.index + m[0].length, kind: 'phone', key: digits });
  }
  return hits;
}

function patternHits(text: string, known: KnownData): Hit[] {
  const hits: Hit[] = contactHits(text);
  for (const m of text.matchAll(IBAN)) {
    if (isWordChar(text[m.index - 1]) || isWordChar(text[m.index + m[0].length])) continue;
    hits.push({ start: m.index, end: m.index + m[0].length, kind: 'iban', key: m[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase() });
  }
  for (const pattern of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    const re = new RegExp(pattern.source, pattern.flags);
    for (let m = re.exec(text); m; m = re.exec(text)) {
      // Un tiret collé à un mot ou à un nombre (« 2026-11-18 500 € ») n'est pas un signe moins.
      const start = text[m.index] === '-' && isWordChar(text[m.index - 1]) ? m.index + 1 : m.index;
      const end = m.index + m[0].length;
      const before = text[start - 1];
      if (isWordChar(before) || before === '.' || before === ',') {
        // Collé à un mot ou à un autre nombre (« A12 500 € ») : dans le doute, la suite est relue après le premier groupe de chiffres.
        const skip = /^\D*\d+/.exec(text.slice(start, end));
        re.lastIndex = start + (skip ? skip[0].length : 1);
        continue;
      }
      const written = text.slice(start, end);
      const number = new RegExp(NUMBER).exec(written)![0];
      // Même nombre, autre multiple ou autre devise : une autre étiquette (« 500 dollars » ne revient pas « 500 € »).
      hits.push({ start, end, kind: 'amount', key: `${written.startsWith('-') ? '-' : ''}${canonicalNumber(number)}${amountUnit(written, number).mark}` });
    }
  }
  const amounts = new Set(known.amounts.filter((n) => Number.isFinite(n)).map((n) => String(Math.abs(n))));
  if (amounts.size > 0) {
    for (const m of text.matchAll(BARE_NUMBER)) {
      const before = text[m.index - 1];
      const after = text[m.index + m[0].length];
      // Ni au milieu d'un mot, d'un nombre plus long ou d'une référence (« A-50 », « 1.50.2 »).
      if (isWordChar(before) || isWordChar(after) || before === '.' || before === ',' || before === '/' || after === '/') continue;
      if (before === '-' && isWordChar(text[m.index - 2])) continue;
      if (after === '-' && isWordChar(text[m.index + m[0].length + 1])) continue;
      // Dans le doute entre deux lectures (« 12.500 » : 12500 ou 12,5), l'une des deux suffit à masquer.
      const value = numberReadings(m[0]).find((v) => amounts.has(v));
      if (value !== undefined) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'amount', key: value });
    }
  }
  for (const m of text.matchAll(STREET)) {
    if (isWordChar(text[m.index - 1])) continue;
    let end = m.index + m[0].length;
    let named = false;
    /** Un mot du nom porte une capitale : un mot en minuscules après lui n'appartient plus à la voie. */
    let capitalSeen = false;
    let lowerWords = 0;
    /** Le nom de la voie peut porter une date ici : en tête, ou après « du », « de », « des » (jamais après « le » : « …de la Paix le 3 mars »). */
    let dayAllowed = true;
    for (let n = 0; n < 10; n += 1) {
      const rest = text.slice(end);
      // Quantième ou date dans le nom de la voie (« rue du 8 Mai 1945 », « place du 1er Mai »).
      const day = dayAllowed ? STREET_DAY.exec(rest) : null;
      if (day && (n === 0 || day[1] !== '')) {
        end += day[0].length;
        named = true;
        capitalSeen = true;
        dayAllowed = false;
        continue;
      }
      const w = STREET_WORD.exec(rest);
      if (!w || (n > 0 && w[1] === '')) break;
      const word = w[2]!;
      const particle = STREET_PARTICLES.has(word.toLowerCase().replace(/['’].*$/, ''));
      const capital = /^\p{Lu}/u.test(word);
      // Voie écrite sans capitales (« 12 rue victor hugo ») : les mots suivants sont pris, quatre au plus.
      if (named && !particle && !capital && (capitalSeen || lowerWords >= STREET_LOWER_MAX)) break;
      end += w[0].length;
      dayAllowed = STREET_DAY_PARTICLES.has(word.toLowerCase());
      if (!particle || /['’]./.test(word)) {
        named = true;
        if (capital) capitalSeen = true;
        else lowerWords += 1;
      }
    }
    if (!named) continue;
    // Une particule laissée en fin (« rue de la Paix et ») n'appartient pas à l'adresse.
    for (let tail = /[ ]+([\p{L}]+)$/u.exec(text.slice(m.index, end)); tail && STREET_PARTICLES.has(tail[1]!.toLowerCase()); tail = /[ ]+([\p{L}]+)$/u.exec(text.slice(m.index, end))) end -= tail[0].length;
    const city = POSTCODE_CITY.exec(text.slice(end));
    // Sans numéro, une voie n'est une adresse que suivie de son code postal (« rue Victor Hugo, 01234 Exempleville ») :
    // « la rue est barrée », « en cours de validation » ou « place du Marché » restent.
    if (m[1] === undefined && !city) continue;
    if (city) end += city[0].length;
    hits.push({ start: m.index, end, kind: 'address', key: normalizeLabel(text.slice(m.index, end)) });
  }
  for (const m of text.matchAll(NIR)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'identifier', key: `nir:${m[0].replace(/[^0-9AB]/gi, '').toUpperCase()}` });
  for (const m of text.matchAll(PLATE)) hits.push({ start: m.index, end: m.index + m[0].length, kind: 'identifier', key: `plaque:${m[0].replace(/[^A-Z0-9]/g, '')}` });
  for (const m of text.matchAll(EXTENSION_NUMBER)) {
    // Ligne budgétaire, pas un numéro de poste (relecture D-378) : une année (« le poste 2025 ») ou un montant qui suit.
    if (/(?<!\d)(?:19|20)\d{2}$/.test(m[0]) || /^[ \u00A0\u202F]*(?:[.,]\d|k?€|eur|euros?\b|HT\b|TTC\b)/iu.test(text.slice(m.index + m[0].length))) continue;
    hits.push({ start: m.index, end: m.index + m[0].length, kind: 'identifier', key: `poste:${m[0].replace(/\D/g, '')}` });
  }
  hits.push(...birthHits(text));
  hits.push(...healthHits(text), ...secretHits(text), ...shapeHits(text));
  return hits;
}

/** Un mot sans casse ni accents ; une lettre d'un autre alphabet est gardée, à la différence de `normalizeLabel`. */
const wordFold = (word: string): string => foldText(word).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ß/g, 'ss');
/** Un mot de la liste est aussi reconnu collé à un autre à partir de quatre signes, et collé à un nombre à partir de trois. */
const WORD_GLUED_MIN = 4;
const WORD_NUMBERED_MIN = 3;
/** Entre deux mots d'une même expression de la liste : trois signes au plus, ni lettre ni chiffre. */
const LISTED_GAP = /^[^\p{L}\p{N}]{1,3}$/u;

/** Façons d'écrire une expression de la liste : ses mots, ceux que ses capitales séparent (« PlanAlpha »), un nombre par milliers (« 4 512 »). */
function wordSpellings(word: string): string[][] {
  const raw = [...word.matchAll(WORD)].map((m) => m[0]);
  const parts = raw.map(wordFold);
  if (parts.length === 0) return [];
  const camel = raw.flatMap((w) => (/\p{Ll}\p{Lu}/u.test(w) ? [...w.matchAll(CAMEL_PARTS)].map((m) => wordFold(m[0])) : [wordFold(w)]));
  const thousands = /^\d{4,}$/.test(parts.join('')) ? parts.join('').replace(/\B(?=(?:\d{3})+$)/g, ' ').split(' ') : parts;
  return [parts, ...[camel, thousands].filter((x) => x.length > parts.length)];
}

/**
 * Mots toujours masqués (D-1012), sans égard à la casse, aux accents ni à la ponctuation, en mots entiers. À partir de quatre signes, aussi
 * collés (« PlanAlpha.docx », « projetalpha ») ; à partir de trois, collés à un nombre (« Alpha2 », « V2Alpha »). Durée proportionnelle à la
 * taille du texte.
 */
function wordHits(text: string, words: readonly string[]): Hit[] {
  /** Premier mot plié → expressions qui commencent par lui, la plus longue d'abord. */
  const byFirst = new Map<string, { parts: string[]; key: string }[]>();
  const glued = new Map<string, Omit<Hit, 'start' | 'end'>>();
  const numbered = new Set<string>();
  for (const word of new Set(words)) {
    for (const parts of wordSpellings(word)) {
      const key = parts.join('');
      const same = byFirst.get(parts[0]!);
      if (same) same.push({ parts, key });
      else byFirst.set(parts[0]!, [{ parts, key }]);
      if (key.length >= WORD_GLUED_MIN) glued.set(key, { kind: 'word', key });
      if (key.length >= WORD_NUMBERED_MIN && /\p{L}/u.test(key)) numbered.add(key);
    }
  }
  if (byFirst.size === 0) return [];
  for (const list of byFirst.values()) list.sort((a, b) => b.parts.length - a.parts.length);
  const tokens = [...text.matchAll(WORD)].map((m) => ({ start: m.index, end: m.index + m[0].length, folded: wordFold(m[0]) }));
  const hits = gluedNames(text, tokens, glued);
  tokens.forEach((token, i) => {
    const found = byFirst.get(token.folded)?.find(({ parts }) =>
      parts.every((part, k) => tokens[i + k]?.folded === part && (k === 0 || LISTED_GAP.test(text.slice(tokens[i + k - 1]!.end, tokens[i + k]!.start)))));
    if (found) hits.push({ start: token.start, end: tokens[i + found.parts.length - 1]!.end, kind: 'word', key: found.key });
    else if (/\p{N}/u.test(token.folded)) {
      for (const piece of text.slice(token.start, token.end).matchAll(/\p{L}+/gu)) if (numbered.has(wordFold(piece[0]))) hits.push({ start: token.start, end: token.end, kind: 'word', key: token.folded });
    }
  });
  return hits;
}

/** Codes des projets interdits : à la casse près (« SI » n'est pas « si »). */
function codeHits(text: string, codes: readonly string[]): Hit[] {
  const wanted = new Set(codes);
  if (wanted.size === 0) return [];
  return wordHits(text, codes).filter((h) => wanted.has(text.slice(h.start, h.end)));
}

/** Premier mot de la liste encore écrit dans ce texte, tel que la personne l'a écrit ; `null` : aucun. */
export function listedWordIn(text: string, words: readonly string[]): string | null {
  const composed = text.normalize('NFC');
  const readings = [readSigns(composed).text, ...(GAP.test(composed) ? [readSigns(composed, true).text] : [])];
  return words.find((w) => readings.some((t) => wordHits(t, [w]).length > 0)) ?? null;
}

/** Les écritures d'une valeur dans un texte envoyé : telle quelle, et une fois ses signes réservés remplacés (`neutralize`). */
function writtenAs(text: string): string[] {
  const sent = text.replace(/</g, '‹').replace(/>/g, '›').replace(/[[\]]/g, '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  return sent === text ? [text] : [text, sent];
}

/**
 * Ce que ce texte annonce comme à masquer et que rien ne dirait sans l'annonce : mots de passe et clés, dates de naissance (D-845). Une valeur
 * annoncée dans un élément est ainsi masquée dans les autres, et dans une réponse rappelée plus tard.
 */
export function announcedValues(raw: string): SaidValue[] {
  const text = readSigns(raw.normalize('NFC')).text;
  return [...secretHits(text), ...birthHits(text)].map((h) => ({ text: text.slice(h.start, h.end), kind: h.kind }));
}

/** Une réponse coupée peut finir au milieu d'une étiquette (« Personne 1 » pour « Personne 12 ») : elle désignerait une autre donnée. */
const LAST_LABEL = /(?:Personne|Courriel|Téléphone|Adresse|IBAN|Montant|Identifiant|Santé|Secret|Masqué) (?:\d{1,9}|[A-Z]{1,3})$/u;
export const withoutCutLabel = (reply: string): string => reply.replace(LAST_LABEL, '');

export function maskText(raw: string, known: KnownData, options: MaskOptions = {}): TextMask {
  // Forme composée d'abord (I2) : un texte en accents décomposés porterait sinon des noms et des étiquettes non reconnus.
  const composed = raw.normalize('NFC');
  // La recherche se fait sur le texte lu (signes invisibles sautés, D-847) ; ce qui part et ce qui revient garde les signes d'origine.
  const signs = readSigns(composed);
  const text = signs.text;
  const patterns = patternHits(text, known);
  // Signe sans largeur entre deux mots : seconde lecture, qui les sépare ; les portées trouvées sont ramenées au premier texte.
  const apart = GAP.test(composed) ? readSigns(composed, true) : null;
  const here = <H extends { start: number; end: number }>(h: H): H => ({ ...h, start: signs.read(apart!.start(h.start)), end: signs.read(apart!.end(h.end)) });
  if (apart) patterns.push(...patternHits(apart.text, known).map(here).filter((h) => h.start < h.end));
  // Une valeur annoncée ici ou plus tôt est masquée partout où elle est récrite (D-845) ; reconnue dans ce texte, elle garde son identité.
  const keys = new Map<string, string>();
  const values: SaidValue[] = [];
  for (const h of patterns) {
    if (h.kind !== 'secret' && h.kind !== 'identifier') continue;
    const value = text.slice(h.start, h.end);
    if (keys.has(`${h.kind}|${value}`)) continue;
    keys.set(`${h.kind}|${value}`, h.key);
    values.push({ text: value, kind: h.kind });
  }
  for (const v of known.said ?? []) for (const text of writtenAs(readSigns(v.text.normalize('NFC')).text.trim())) values.push({ kind: v.kind, text });
  const recalled = options.recalled ? ([signs.read(options.recalled[0]), signs.read(options.recalled[1])] as const) : null;
  const keyOf = (v: SaidValue) => keys.get(`${v.kind}|${v.text}`) ?? (v.kind === 'person' ? `s:${normalizeLabel(v.text)}` : `dit:${v.text}`);
  const said: Hit[] = saidHits(text, values, recalled, keyOf);
  if (apart) {
    const span = options.recalled ? ([apart.read(options.recalled[0]), apart.read(options.recalled[1])] as const) : null;
    said.push(...saidHits(apart.text, values, span, keyOf).map(here));
  }
  const listed = wordHits(text, known.words ?? []);
  if (apart && known.words?.length) listed.push(...wordHits(apart.text, known.words).map(here));
  const covered = straddles(listed);
  // Un mot de la liste qui ressemble à une étiquette ou la touche (« Santé 2030 ») n'en est pas une.
  const labelsKept = keptLabels(text, patterns).filter((l) => !covered(l.start) && !covered(l.end) && !listed.some((h) => h.start < l.end && l.start < h.end));
  const literals = new Set(labelsKept.map((l) => l.label));
  const highest = zeroCounts();
  for (const l of labelsKept) if (Number.isSafeInteger(l.rank)) highest[l.kind] = Math.max(highest[l.kind], l.rank);
  const guarded = protectedSpans(text, options.protect ?? [], labelsKept, new Set(said.filter((h) => h.kind === 'identifier').map((h) => h.start)));
  const guardEnds = guarded.map(([, e]) => e);
  // Le plus tôt d'abord ; au même départ, le plus long (un courriel l'emporte sur le nom qu'il contient).
  const from = signs.read(options.from ?? 0);
  // Noms annoncés par une civilité (D-344) : après la liste, pour qu'un nom de la liste garde l'étiquette de sa personne.
  const people = [...known.people, ...new Set([...civilityNames(text), ...(apart ? civilityNames(apart.text) : [])])].map((p) => (typeof p === 'string' ? [p] : p));
  const named = personHits(text, people, known.people.length, known.wholeNames, known.nameWords);
  if (apart) named.push(...personHits(apart.text, people, known.people.length, known.wholeNames, known.nameWords).map(here));
  const hidden = [...wordHits(text, known.hidden?.names ?? []), ...codeHits(text, known.hidden?.codes ?? [])];
  if (apart) hidden.push(...[...wordHits(apart.text, known.hidden?.names ?? []), ...codeHits(apart.text, known.hidden?.codes ?? [])].map(here));
  // Un mot de la liste l'emporte à égalité ; il vaut aussi dans la structure envoyée telle quelle (avant `from`) et dans une date écrite.
  const refs = merged(protectedLiterals(text, options.protect ?? []));
  const refEnds = refs.map(([, e]) => e);
  const hits = [
    ...listed.filter((h) => h.start < h.end).flatMap((h) => outsideGuards(text, h, refs, refEnds)),
    ...[...hidden, ...patterns, ...named, ...said].filter((h) => h.start >= from && h.start < h.end).flatMap((h) => outsideGuards(text, h, guarded, guardEnds)),
  ]
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const table = new Map<string, string>();
  const labels = new Map<string, string>();
  const counts = zeroCounts();
  const rank: Record<MaskKind, number> = { ...highest };
  const spans: MaskSpan[] = [];
  let out = '';
  let at = 0;
  /** Fin, dans le texte composé, de ce qui est déjà écrit dans `out`. */
  let sent = 0;
  for (let n = 0; n < hits.length; n += 1) {
    const found = hits[n]!;
    // Deux données qui se chevauchent (« Marie Paul » puis « Paul Durand ») : ce qui dépasse de la première est masqué aussi,
    // sauf si une donnée entière qui commence plus loin le couvre déjà (« Jean Martin, Jean Martin »).
    let h: Hit | null = found;
    if (found.start < at) {
      h = found.end > at ? fragment(text, found, at, found.end) : null;
      for (let k = n + 1; h && k < hits.length && hits[k]!.start <= h.start; k += 1) if (hits[k]!.start >= at && hits[k]!.end >= h.end) h = null;
    }
    if (!h) continue;
    const id = `${h.kind}|${h.key}`;
    let label = labels.get(id);
    if (!label) {
      counts[h.kind] += 1;
      rank[h.kind] = nextRank(h.kind, rank[h.kind]);
      label = labelOf(h.kind, rank[h.kind]);
      labels.set(id, label);
      table.set(label, h.original ?? composed.slice(signs.start(h.start), signs.end(h.end)));
    }
    const start = signs.start(h.start);
    const end = signs.end(h.end);
    spans.push({ label, original: composed.slice(start, end), start, end });
    out += composed.slice(sent, start) + label;
    sent = end;
    at = h.end;
  }
  return { text: out + composed.slice(sent), table, literals, nearLiterals: new Set(nearLabels(text, straddles(patterns)).map((n) => n.key)), spans, counts };
}

/**
 * Forme voisine d'une étiquette (relance 2, resserrée à la relance 3) : le mot d'une étiquette **au singulier**, sans
 * égard à la casse ni aux accents, suivi d'un rang sur la **même ligne** après des espaces, « : », « - », « # », « n° »,
 * « no » ou « numéro » — « personne 1 », « PERSONNE 1 », « Personne n°1 », « Montant a », « Montant : A ». Jamais après
 * un point ni un saut de ligne (« …3 personnes.\n2. Relancer… »), jamais au pluriel (« personnes : 12 ») ; le rang d'un
 * montant est en lettres seulement (« Montant : 1 200 », « le montant 2025 » sont du français), celui des autres en
 * chiffres ; un rang suivi de « . » ou « , » et d'un chiffre est un nombre (« à l'adresse 192.168.1.10 », « 1,5 »).
 * Une telle écriture dans une réponse n'est **jamais retraduite** et **jamais laissée passer** : elle est rendue comme
 * inconnue, à l'appelant de refuser.
 */
const NEAR_LABEL = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(personne|courriel|t[ée]l[ée]phone|adresse|iban|montant|masqu[ée])((?:[${SP}:#-]|n[°º])*(?:(?:no|num[ée]ro)[${SP}]*(?=\d))?)(?:([1-9]\d{0,8})(?![.,]\d)|([A-Za-z]{1,3}))(?![\p{L}\p{N}])`,
  'giu',
);
const EXACT_NUMBERED = new RegExp(`^(?:${LABEL_NUMBERED.source})$`, 'u');
const EXACT_LETTERED = new RegExp(`^(?:${LABEL_LETTERED.source})$`, 'u');

interface NearLabel {
  start: number;
  end: number;
  written: string;
  /** Identité de la forme : mot plié et rang (« personne|1 », « montant|A »). */
  key: string;
}

/** Une donnée reconnue (téléphone, adresse, montant…) déborde de cette portée : ce n'est pas une étiquette (« Adresse : 12 rue… »). */
const overflown = (start: number, end: number, straddled: (at: number) => boolean): boolean => straddled(start) || straddled(end);

function nearLabels(text: string, straddled: (at: number) => boolean): NearLabel[] {
  const out: NearLabel[] = [];
  for (const m of text.matchAll(NEAR_LABEL)) {
    const written = m[0];
    if (EXACT_NUMBERED.test(written) || EXACT_LETTERED.test(written)) continue;
    const word = normalizeLabel(m[1]!);
    // « Le bouton est masqué 3 fois » est du français.
    if (word === 'masque' && !written.startsWith('M')) continue;
    const lettersRank = m[4];
    // Le rang d'un montant est en lettres seulement : « Montant : 1 200 », « le montant 2025 » sont du français.
    if (lettersRank === undefined && word === 'montant') continue;
    if (lettersRank !== undefined) {
      // Un rang en lettres n'existe que pour les montants ; « Personne ne », « Adresse IP » sont du français.
      if (word !== 'montant') continue;
      const upper = lettersRank.toUpperCase();
      if ((AMOUNT_WORDS as readonly string[]).includes(upper)) continue;
      const after = text.slice(m.index + written.length);
      if (lettersRank === upper) {
        // « MONTANT A PAYER » : titre en capitales, pas une étiquette.
        if ((upper === 'A' || upper === 'Y') && m[1] === m[1]!.toUpperCase() && /^\s+\p{Lu}{2}/u.test(after)) continue;
      } else {
        // En minuscules : une seule lettre, hors élision ; « le montant a été validé », « le montant y figure » restent.
        if (lettersRank.length > 1 || /^['’]/.test(after)) continue;
        if ((lettersRank === 'a' || lettersRank === 'y') && /^\s+\p{Ll}/u.test(after)) continue;
      }
    }
    if (overflown(m.index, m.index + written.length, straddled)) continue;
    out.push({ start: m.index, end: m.index + written.length, written, key: `${word}|${(m[3] ?? lettersRank!).toUpperCase()}` });
  }
  return out;
}

/** Partie du texte envoyé, ramenée sur le poste : son texte d'origine exact, son texte retraduit, et le passage de l'un à l'autre. */
export interface SourcePart {
  /** Texte d'origine exact de la partie (chaque étiquette remplacée par l'écriture qu'elle masquait). */
  original: string;
  /** Texte retraduit par la table (une personne y porte son nom, quelle que soit l'écriture d'origine). */
  restored: string;
  /** Positions d'un passage du texte retraduit, ramenées sur le texte d'origine ; une donnée entamée est prise en entier. */
  toOriginal(start: number, end: number): [number, number];
}

/** Au-delà de ce nombre d'étiquettes d'écart, une étiquette coupée par le découpage n'est plus cherchée plus loin. */
const SPAN_WINDOW = 3;

/**
 * Texte d'origine des parties d'un texte masqué (« Réunion — actions », relance 2) : les positions et l'empreinte d'une
 * citation se calculent sur le texte d'origine, pas sur le texte retraduit (où un alias devient le nom de la personne).
 * Les parties sont celles du texte masqué, dans l'ordre ; chaque étiquette posée y retrouve son écriture, dans l'ordre
 * du texte. Une étiquette coupée par le découpage n'est pas reconnue : la suivante se recale dans une courte fenêtre.
 */
export function sourcePartsOf(mask: Pick<TextMask, 'table' | 'spans'>, parts: readonly string[]): SourcePart[] {
  let cursor = 0;
  const any = new RegExp(`${LABEL_NUMBERED.source}|${LABEL_LETTERED.source}`, 'gu');
  return parts.map((raw) => {
    const part = raw.normalize('NFC');
    const segments: { r0: number; r1: number; o0: number; o1: number }[] = [];
    let original = '';
    let restored = '';
    let at = 0;
    for (const m of part.matchAll(any)) {
      const label = m[1] !== undefined ? `${m[1]} ${Number(m[2])}` : `Montant ${m[3]!}`;
      const value = mask.table.get(label);
      if (value === undefined) continue;
      let k = cursor;
      while (k < mask.spans.length && k < cursor + SPAN_WINDOW && mask.spans[k]!.label !== label) k += 1;
      const found = k < mask.spans.length && mask.spans[k]!.label === label;
      const written = found ? mask.spans[k]!.original : value;
      if (found) cursor = k + 1;
      const between = part.slice(at, m.index);
      original += between;
      restored += between;
      segments.push({ r0: restored.length, r1: restored.length + value.length, o0: original.length, o1: original.length + written.length });
      original += written;
      restored += value;
      at = m.index + m[0].length;
    }
    original += part.slice(at);
    restored += part.slice(at);
    const map = (x: number, edge: 'start' | 'end'): number => {
      let delta = 0;
      for (const seg of segments) {
        if (x <= seg.r0) break;
        if (x < seg.r1) return edge === 'start' ? seg.o0 : seg.o1;
        delta = seg.o1 - seg.r1;
      }
      return x + delta;
    };
    return { original, restored, toOriginal: (start, end) => [map(start, 'start'), map(end, 'end')] };
  });
}

/**
 * Valeur d'un montant écrit avec sa devise (« 12 500 euros » → 12500, « 12 k€ » → 12000, « 1,2 million d'euros » →
 * 1200000), pour qu'un montant retraduit convienne à un champ de nombre. `null` si le texte n'est pas un montant seul,
 * ou si son écriture a deux lectures (« 12.500 € ») : dans le doute, rien n'est deviné.
 */
export function amountValue(written: string): number | null {
  const readings = amountReadings(written);
  return readings && readings.length === 1 ? readings[0]! : null;
}

/** Lectures d'un texte qui est un montant seul, avec sa devise (une, ou deux pour « 12.500 € ») ; `null` si ce n'en est pas un. */
export function amountReadings(written: string): number[] | null {
  const text = written.normalize('NFC').trim();
  for (const pattern of [AMOUNT_AFTER, AMOUNT_BEFORE]) {
    if (!new RegExp(`^(?:${pattern.source})$`, 'i').test(text)) continue;
    const number = new RegExp(NUMBER).exec(text)![0];
    // Produit arrondi à quinze chiffres significatifs : « 8,2 Md€ » vaut 8 200 000 000, pas 8 199 999 999,999999 (relance 3).
    const values = numberReadings(number).map((r) => Number((Number(r) * amountUnit(text, number).factor * (text.startsWith('-') ? -1 : 1)).toPrecision(15)));
    return values.every((v) => Number.isFinite(v)) ? values : null;
  }
  return null;
}

/** Montants écrits avec leur devise : place, valeurs possibles et marge de l'arrondi (« 45 k€ » vaut 45 000 à 500 près). */
export function amountsIn(text: string): { start: number; end: number; written: string; values: number[]; margin: number }[] {
  return [...text.matchAll(AMOUNT_AFTER)].flatMap((m) => {
    const written = m[0].replace(/ (?:HT|TTC)$/i, '');
    const values = amountReadings(written);
    if (!values || isWordChar(text[m.index - 1])) return [];
    const number = new RegExp(NUMBER).exec(written)![0];
    const { factor } = amountUnit(written, number);
    const decimals = /[.,](\d{1,2})$/.exec(number)?.[1]!.length ?? 0;
    return [{ start: m.index, end: m.index + m[0].length, written, values, margin: factor === 1 ? (decimals ? 0.005 : 0.5) : (factor / 10 ** decimals) / 2 }];
  });
}

/** Ce qu'il faut d'un masquage pour retraduire : la table, les étiquettes et les formes voisines déjà écrites dans le texte envoyé. */
export type MaskBack = Pick<TextMask, 'table' | 'literals'> & { nearLiterals?: ReadonlySet<string> };

/**
 * Retraduit les étiquettes d'un texte. Une étiquette que ce poste n'a pas posée reste telle quelle et est rendue dans
 * `unknown` ; une **forme voisine** d'une étiquette (« personne 1 », « Personne n°1 », « Montant a ») aussi, sans jamais
 * être retraduite (relance 2). Une écriture dont une donnée reconnue déborde (« Adresse 12 rue Victor Hugo ») n'est pas
 * une étiquette — même règle que pour le texte qui part.
 */
export function unmaskText(raw: string, mask: MaskBack): { text: string; unknown: string[] } {
  const text = raw.normalize('NFC');
  const straddled = straddles(patternHits(text, NO_KNOWN_DATA));
  // Un seul passage, dans l'ordre du texte, pour que les étiquettes inconnues soient citées dans leur ordre d'apparition.
  const found: { start: number; end: number; written: string; label: string | null; key?: string }[] = writtenLabels(text).map((l) => ({ start: l.start, end: l.end, written: text.slice(l.start, l.end), label: l.label }));
  // Étiquettes exactes : triées et disjointes ; une forme voisine qui en chevauche une est laissée (recherche dichotomique, SEC-N19).
  const labelEnds = found.map((f) => f.end);
  const exact = found.length;
  for (const near of nearLabels(text, straddled)) {
    const k = firstAtLeast(labelEnds, near.start + 1);
    if (k < exact && found[k]!.start < near.end) continue;
    found.push({ ...near, label: null });
  }
  found.sort((a, b) => a.start - b.start);
  const unknown = new Set<string>();
  let out = '';
  let at = 0;
  for (const f of found) {
    const original = f.label !== null ? mask.table.get(f.label) : undefined;
    out += text.slice(at, f.start) + (original ?? f.written);
    at = f.end;
    if (original !== undefined) continue;
    const literal = f.label !== null ? mask.literals.has(f.label) : mask.nearLiterals?.has(f.key!) === true;
    const cited = f.label ?? f.written;
    if (!literal && !overflown(f.start, f.end, straddled)) unknown.add(cited);
  }
  return { text: out + text.slice(at), unknown: [...unknown] };
}

/** Mention ajoutée à une réponse qui cite une étiquette que le poste n'a pas posée. */
export const UNKNOWN_LABEL_NOTE = (labels: readonly string[]): string =>
  `Étiquette${labels.length > 1 ? 's' : ''} que ce poste n’a pas posée${labels.length > 1 ? 's' : ''}, laissée${labels.length > 1 ? 's' : ''} telle${labels.length > 1 ? 's' : ''} quelle${labels.length > 1 ? 's' : ''} : ${labels.map((l) => `« ${l} »`).join(', ')}.`;

function deepUnmask(value: unknown, mask: MaskBack, unknown: Set<string>): unknown {
  if (typeof value === 'string') {
    const r = unmaskText(value, mask);
    for (const u of r.unknown) unknown.add(u);
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v) => deepUnmask(v, mask, unknown));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deepUnmask(v, mask, unknown)]));
  return value;
}

/**
 * Retraduit une réponse brute (JSON dans ses valeurs, sinon texte simple) et rend **à part** les étiquettes que ce poste
 * n'a pas posées, sans rien ajouter au texte : à l'appelant de refuser ou de dire (relance 1, M6 : une étiquette
 * inconnue n'est jamais écrite dans un champ ni dans une proposition).
 */
export function unmaskReplyChecked(raw: string, mask: MaskBack): { text: string; unknown: string[] } {
  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const unknown = new Set<string>();
    const text = JSON.stringify(deepUnmask(json, mask, unknown));
    return { text, unknown: [...unknown] };
  }
  return unmaskText(raw, mask);
}

/** Étiquettes déjà écrites dans un texte (forme exacte de ce poste) : elles ne sont pas « inconnues » dans une réponse. */
export function labelsWrittenIn(text: string): ReadonlySet<string> {
  return maskText(text, NO_KNOWN_DATA).literals;
}

/** Masquage vide d'un texte envoyé **sans** étiquettes (connexion de ce poste) : ce qu'il portait déjà n'est pas « inconnu » dans la réponse. */
export function writtenIn(text: string): MaskBack {
  const mask = maskText(text, NO_KNOWN_DATA);
  return { table: new Map(), literals: mask.literals, nearLiterals: mask.nearLiterals };
}

/**
 * Retraduit la réponse brute d'un assistant. Une réponse JSON est retraduite **dans ses valeurs** puis réécrite (un nom
 * qui porte un guillemet ne casse pas le JSON) ; la mention d'une étiquette inconnue rejoint son champ `answer` s'il
 * existe. Une réponse en texte simple est retraduite telle quelle, la mention en dernière ligne.
 */
export function unmaskReply(raw: string, mask: MaskBack): string {
  const json = extractJsonObject(raw);
  if (json && typeof json === 'object' && !Array.isArray(json)) {
    const unknown = new Set<string>();
    const out = deepUnmask(json, mask, unknown) as Record<string, unknown>;
    if (unknown.size > 0 && typeof out.answer === 'string') out.answer = `${out.answer}\n\n${UNKNOWN_LABEL_NOTE([...unknown])}`;
    return JSON.stringify(out);
  }
  const r = unmaskText(raw, mask);
  return r.unknown.length ? `${r.text}\n\n${UNKNOWN_LABEL_NOTE(r.unknown)}` : r.text;
}

const NOUNS: Readonly<Record<MaskKind, [string, string]>> = {
  person: ['personne', 'personnes'],
  email: ['adresse de courriel', 'adresses de courriel'],
  phone: ['téléphone', 'téléphones'],
  amount: ['montant', 'montants'],
  address: ['adresse postale', 'adresses postales'],
  iban: ['IBAN', 'IBAN'],
  identifier: ['identifiant (date de naissance, numéro de sécurité sociale, plaque, poste)', 'identifiants (dates de naissance, numéros de sécurité sociale, plaques, postes)'],
  health: ['mention de santé', 'mentions de santé'],
  secret: ['mot de passe ou clé', 'mots de passe ou clés'],
  word: ['mot de votre liste', 'mots de votre liste'],
};

/** Ce qui a été remplacé, par genre : le mot du genre accordé et le nombre, jamais une valeur. */
export const maskCounts = (mask: Pick<TextMask, 'counts'>): { label: string; count: number }[] =>
  MASK_KINDS.filter((k) => mask.counts[k] > 0).map((k) => ({ label: NOUNS[k][mask.counts[k] > 1 ? 1 : 0].replace(/ \(.*\)$/, ''), count: mask.counts[k] }));

export const MASK_NOTICE_KEPT_HERE = 'La correspondance entre les étiquettes et les vraies valeurs reste dans la mémoire de ce poste le temps de la demande : elle n’est ni envoyée ni enregistrée. La réponse est retraduite sur ce poste.';
export const MASK_NOTICE_LIMIT =
  'Sont reconnus les noms que ce poste connaît : liste des personnes, votre nom, contacts des fournisseurs, champs « personne » du projet. Les noms annoncés par une civilité (« M. Dupont ») le sont aussi. ' +
  'Ils sont remplacés, écrits en entier ou par un seul de leurs mots de quatre lettres et plus, prénom ou nom. Un mot courant égal à un nom peut donc être remplacé. ' +
  'Les participants et les intervenants des réunions sont remplacés par leur nom entier seulement. ' +
  'Sont aussi reconnus : adresses de courriel, téléphones, montants, IBAN et adresses postales de forme courante. ' +
  'S’y ajoutent les numéros de sécurité sociale, les plaques d’immatriculation, les numéros de poste et les dates de naissance annoncées (« né le … »). ' +
  'Les mentions de santé courantes (« arrêt maladie », « handicap »…) et les mots de passe ou clés annoncés (« mot de passe : … ») sont remplacés aussi. ' +
  'Les mots que vous avez demandé de toujours masquer, dans la fiche d’un projet, le sont dans toutes les demandes. ' +
  'Un nom inconnu sans civilité, ou mal orthographié, part tel quel : relisez le texte exact ci-dessous avant de confirmer.';

/** Mentions de l'aperçu : ce qui a été remplacé (nombres seulement, jamais une valeur). */
export function maskNotices(mask: Pick<TextMask, 'counts'>): string[] {
  const parts = MASK_KINDS.filter((k) => mask.counts[k] > 0).map((k) => `${mask.counts[k]} ${NOUNS[k][mask.counts[k] > 1 ? 1 : 0]}`);
  return [
    parts.length
      ? `Avant l’envoi, ce poste a remplacé par des étiquettes (« Personne 1 », « Montant A »…) : ${parts.join(', ')}.`
      : 'Masquage avant l’envoi : aucun nom connu, courriel, téléphone, montant, IBAN, adresse postale, identifiant, mention de santé ni mot de passe reconnu dans le texte qui part.',
    ...(parts.length ? [MASK_NOTICE_KEPT_HERE] : []),
    MASK_NOTICE_LIMIT,
  ];
}
