/**
 * Anonymisation de l'export — repérage d'un nom ou d'une adresse dans un texte libre ou un JSON rangé en texte (voir `anonymize.ts`, US-053).
 */
import { UUID_PATTERN } from '../../../core/domain/ids';

/** Une valeur entière a la forme d'une adresse (un seul mot avec « @ ») : elle devient une adresse fictive, pas « Personne N ». */
export const addressShaped = (v: string): boolean => {
  const t = v.trim();
  const at = t.indexOf('@', 1);
  return at > 0 && at < t.length - 1 && !/\s/.test(t);
};
/** Clé d'une adresse dans la table de correspondance : forme composée, sans la casse. */
export const addressKey = (v: string): string => v.trim().normalize('NFC').toLowerCase();
export const escapeRegExp = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mot qu'on ne remplace jamais partout quand il sert de libellé ou d'identifiant de connexion : un seul signe, un nombre
 * d'un à trois chiffres (au-delà, c'est un matricule ou un téléphone : remplacé partout),
 * un mot réservé JSON (« true », « null ») ou un mot vide de la langue (« de », « le »). Le remplacer dans tout le document
 * casserait les JSON rangés en texte et les phrases ; il n'est remplacé que dans sa colonne.
 */
export const JSON_RESERVED = new Set(['true', 'false', 'null']);
export const EMPTY_WORDS = new Set(
  'a à au aux avec ce ces cet cette d dans de des du elle elles en est et il ils je l la le les ma mes mon ne nous on ou où par pas pour que qui sa sans se ses si son sont sous sur tu un une vous y and in of or the to'.split(' '),
);
export const columnOnlyWord = (v: string): boolean => {
  const w = v.trim().toLocaleLowerCase('fr');
  const shortNumber = /^[\p{N}\s.,+\-]+$/u.test(w) && (w.match(/\p{N}/gu)?.length ?? 0) <= 3;
  return [...w].length <= 1 || shortNumber || JSON_RESERVED.has(w) || EMPTY_WORDS.has(w);
};

/** Valeur faite de chiffres (et de signes de nombre) : matricule, téléphone, année servant de libellé. */
export const NUMERIC = /^(?=\P{N}*\p{N})[\p{N}\s.,+\-]+$/u;
/** Borne de début de mot : ni lettre, ni chiffre, ni « _ », apostrophe ou trait d'union juste avant. */
export const WORD_BEFORE = String.raw`(?<![\p{L}\p{N}_'’\-])`;
/** Borne de fin de mot. */
export const WORD_AFTER = String.raw`(?![\p{L}\p{M}\p{N}_'’\-])`;
/**
 * Apostrophe derrière un nom (« ' », « ’ », « ʼ » U+02BC) : elle ne ferme le nom que suivie d'un non-mot (« 'Nom' », « d’Nom’ »)
 * ou de « s » en fin de mot (« Nom's », « Nom’s ») ; suivie d'un autre mot (« Nom’il »), le nom reste.
 */
export const APOSTROPHE_AFTER = String.raw`(?!['’ʼ](?![sS](?![\p{L}\p{M}\p{N}_]))[\p{L}\p{M}\p{N}_])`;
/**
 * Fin d'un nom relevé dans un texte : ni lettre ni chiffre juste après (U+02BC, qui est une lettre, compte pour une
 * apostrophe). Suivi de « _ » (« Nom_CR.docx ») ou d'un trait d'union (« Nom-v2.docx », « Nom-Dupuis » : cinquième passage),
 * le nom est remplacé ; suivi d'une apostrophe, selon `APOSTROPHE_AFTER`.
 */
export const NAME_AFTER = String.raw`(?!(?!ʼ)[\p{L}\p{M}\p{N}])${APOSTROPHE_AFTER}`;
/** Fin du nom de l'exportateur à protéger : comme un nom relevé, sauf devant « - » (« Noémie Durand-Petit » est un autre nom). */
export const PROTECTED_AFTER = String.raw`(?!(?!ʼ)[\p{L}\p{M}\p{N}\-])${APOSTROPHE_AFTER}`;
/**
 * Élisions admises juste devant un nom relevé (« l’Association », « d’Octave », « qu'Octave », « jusqu’Octave ») : le mot élidé
 * entier, toutes casses, suivi de « ' », de « ’ » ou de « ʼ » (U+02BC). Une autre apostrophe (« prud’… », « O’… ») n'ouvre pas
 * le mot.
 */
export const ELISIONS: readonly string[] = ['l', 'd', 'j', 'm', 'n', 's', 't', 'c', 'qu', 'jusqu', 'lorsqu', 'puisqu', 'quoiqu', 'presqu', 'quelqu'];
/** Le motif général est sensible à la casse des noms : l'élision est écrite dans les deux casses, lettre par lettre. */
export const anyCase = (word: string): string => [...word].map((c) => `[${c}${c.toUpperCase()}]`).join('');
export const ELISION = `(?:${ELISIONS.map(anyCase).join('|')})['’ʼ]`;
export const AFTER_ELISION = `(?<=${WORD_BEFORE}${ELISION})`;
/**
 * Apostrophe ouvrante (« 'Nom' », « ‘Nom’ ») : une apostrophe (« ' », « ’ », « ‘ », « ʼ ») elle-même précédée d'un non-mot
 * (ni lettre, ni chiffre, ni « _ ») ou placée au début du texte.
 */
export const OPENING_QUOTE = String.raw`['’‘ʼ]`;
export const AFTER_OPENING_QUOTE = String.raw`(?<=(?<![\p{L}\p{N}_])${OPENING_QUOTE})`;
/** Début d'un nom relevé dans un texte : borne de mot, élision, apostrophe ouvrante, ou nom collé derrière « _ » ou « - » (« CR_Nom.docx »). */
export const NAME_BEFORE = `(?:${WORD_BEFORE}|${AFTER_ELISION}|${AFTER_OPENING_QUOTE}|(?<=[_\\-]))`;
/** Début du nom de l'exportateur à protéger : comme un nom relevé, sauf derrière « - » (« Anne-Noémie » est un autre prénom). */
export const PROTECTED_BEFORE = `(?:${WORD_BEFORE}|${AFTER_ELISION}|${AFTER_OPENING_QUOTE}|(?<=_))`;
/**
 * Début d'un nom placé juste après un échappement d'un JSON rangé en texte (« \nJean Dupont ») : la lettre de l'échappement
 * n'est pas une lettre du mot. Entre l'échappement et le nom, une élision ou une apostrophe ouvrante sont admises
 * (« \nl’Association », « \n'Nom' » : cinquième passage). Motif appliqué aux seuls textes qui sont un JSON.
 */
export const AFTER_ESCAPE = String.raw`(?<=(?<!\\)(?:\\\\)*\\[nrtbf](?:${ELISION}|${OPENING_QUOTE})?)`;
/**
 * Nom de plusieurs mots (cinquième passage) : cherché sans égard à la casse, et quel que soit le blanc entre ses mots — espace,
 * espace insécable (U+00A0, U+202F), tabulation, retour à la ligne réel, ou échappé (« \n », « \r », « \t » : écriture d'un
 * JSON rangé en texte), un à quarante de suite (borne de coût). Un nombre, un identifiant technique et un nom d'un seul mot
 * gardent leur écriture exacte.
 */
export const NAME_GAP = String.raw`(?:[ \t\r\n\u00A0\u202F]|\\[nrt]){1,40}`;
export const GAP_RUN = /(?:\s|\\[nrt])+/gu;
export const multiWord = (v: string): boolean => /\S\s+\S/u.test(v) && !NUMERIC.test(v) && !UUID_PATTERN.test(v.trim());
/** Motif d'un nom de plusieurs mots : ses mots, séparés par `NAME_GAP`. */
export const gapped = (v: string): string => v.trim().split(/\s+/u).map(escapeRegExp).join(NAME_GAP);
/** Clé d'un nom de plusieurs mots : forme composée, un seul espace entre les mots, sans la casse. */
export const foldKey = (v: string): string => v.trim().replace(GAP_RUN, ' ').normalize('NFC').toLowerCase();
/**
 * Signe **hors des signes sûrs** de la lecture rapide sans la casse (sixième passage). Pour un signe sûr, la mise en
 * minuscules (`toLowerCase`) garde la longueur, la nature du signe (lettre, accent, chiffre) et vaut exactement la casse d'un
 * motif sans la casse (drapeaux `iu`). Signes sûrs : latin de base, Latin-1 et latin étendu A (U+0000 à U+017E, sauf U+00B5
 * et U+0130), et les signes sans casse — autres écritures (`Lo`), lettres modificatives (`Lm`), accents combinants (sauf
 * U+0345), chiffres, ponctuation, espaces, symboles et pictogrammes (sauf les lettres cerclées), commandes.
 * Un **nom** qui porte un autre signe (grec, cyrillique, latin étendu B) renvoie tous les noms à la lecture d'avant. Vérifié signe par signe
 * par `sav-anon-relecture5.test.ts`.
 */
export const CASE_UNSAFE = /[\u0345\u24B6-\u24E9]|[^\u0000-\u00B4\u00B6-\u012F\u0131-\u017E\p{Lo}\p{Lm}\p{M}\p{Nd}\p{No}\p{P}\p{Z}\p{S}\p{Cc}\p{Cf}]/u;
/**
 * Copie d'un texte en minuscules pour y chercher des noms faits de signes sûrs, écrits en minuscules : même longueur, mêmes
 * places qu'un motif sans la casse sur le texte d'origine. Un signe hors des signes sûrs ne peut valoir un signe sûr que
 * dans quatre cas, ramenés à ce signe : s long U+017F (« s »), signe kelvin U+212A (« k »), signe ångström U+212B (« å »),
 * eszett majuscule U+1E9E (« ß ») — les trois derniers par `toLowerCase`. U+0130, dont les minuscules prennent deux signes,
 * est remplacé par une lettre hors des signes sûrs (il ne vaut que lui-même). Rend `null` si la longueur change malgré tout.
 */
export const loweredForNames = (value: string): string | null => {
  const lowered = CASE_UNSAFE.test(value) ? value.replace(/\u0130/g, '\u03A9').toLowerCase().replace(/\u017F/g, 's') : value.toLowerCase();
  return lowered.length === value.length ? lowered : null;
};
/**
 * Un seul nom entre bornes de mot ; `open` : les bornes du motif général (pour un nom cité dans un titre), et la règle des
 * noms de plusieurs mots (toutes casses, tous blancs).
 */
export const wordIn = (word: string, open = false): RegExp =>
  open && multiWord(word) ? new RegExp(`${NAME_BEFORE}${gapped(word)}${NAME_AFTER}`, 'giu') : new RegExp(`${open ? NAME_BEFORE : WORD_BEFORE}${escapeRegExp(word)}${open ? NAME_AFTER : WORD_AFTER}`, 'gu');
/**
 * Le nombre placé là est le port d'une adresse : après « ://hôte: » (« https://hôte:443/… »), ou après un hôte écrit sans
 * « :// » — « localhost », un nom à point (« smtp.exemple-sa.fr:1430 ») ou une adresse IPv4 —, s'il vaut au plus 65535 et n'est
 * pas suivi de « @ » (ce serait un mot de passe ou un identifiant devant un hôte). Jamais remplacé.
 */
export const BARE_HOST_BEFORE = /(?<![\p{L}\p{N}._\-@])(?:localhost|[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)+):$/iu;
export const portAt = (value: string, start: number, end: number): boolean => {
  if (value[end] === '@') return false;
  const before = value.slice(Math.max(0, start - 300), start);
  if (/:\/\/[^\s/?#@]*:$/.test(before)) return true;
  return /^\d{1,5}$/.test(value.slice(start, end)) && Number(value.slice(start, end)) <= 65535 && BARE_HOST_BEFORE.test(before);
};
/** Espaces d'une date ou d'un montant : espace, espace insécable, espace fine insécable. */
export const SP = '[ \\u00A0\\u202F]';
/**
 * Mois devant l'année, en toutes lettres ou abrégé, avec ou sans point (« novembre », « nov. », « sept », « févr. », « déc »),
 * sans la casse, suivi d'une à trois espaces.
 */
export const MONTH_BEFORE = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:janvier|janv\.?|jan\.?|f[ée]vrier|f[ée]vr\.?|f[ée]v\.?|mars|avril|avr\.?|mai|juin|juillet|juil\.?|ao[ûu]t|septembre|sept\.?|octobre|oct\.?|novembre|nov\.?|d[ée]cembre|d[ée]c\.?)${SP}{1,3}$`,
  'iu',
);
/** Trimestre devant l'année : « T1 » à « T4 », suivi d'une à trois espaces. */
export const QUARTER_BEFORE = new RegExp(String.raw`(?<![\p{L}\p{N}])T[1-4]${SP}{1,3}$`, 'u');
/** Unité d'un montant derrière le nombre (au plus une espace) : €, k€, M€, EUR, euro ou euros, $, £, CHF, USD, GBP, HT, TTC, %. */
export const AMOUNT_AFTER = new RegExp(String.raw`^${SP}?(?:[kM]?€|k?(?:eur|EUR)(?![\p{L}\p{N}])|(?:[eE]uros?|EUROS?)(?![\p{L}\p{N}])|\$|£|%|(?:CHF|USD|GBP|HT|TTC)(?![\p{L}\p{N}]))`, 'u');
/** Monnaie devant le nombre (au plus une espace) : €, $, £, CHF, USD, GBP, EUR. */
export const AMOUNT_BEFORE = new RegExp(String.raw`(?:[€$£]|(?<![\p{L}\p{N}])(?:CHF|USD|GBP|EUR))${SP}?$`, 'u');
/**
 * Dans un texte libre, le nombre placé là fait partie d'une date, d'un montant ou d'une adresse (port) : il n'est pas
 * l'identifiant relevé, et reste. Formes protégées, exactement :
 * - date, pour un nombre de **quatre chiffres** : jj/mm/aaaa et aaaa/mm/jj (aussi avec des points) ; mois en toutes lettres
 *   ou abrégé, avec ou sans point, devant l'année (« 19 novembre 2026 », « 19 nov. 2026 », « Sept. 2026 ») ; mm/aaaa
 *   (« 11/2026 », mois de 1 à 12) ; aaaa/aaaa (« 2025/2026 », années 19xx ou 20xx) ; trimestre « T1 » à « T4 » devant l'année
 *   (« T4 2026 ») ; une à trois espaces (insécables comprises) entre le mois ou le trimestre et l'année. mm/aaaa et aaaa/aaaa
 *   ne sont pas reconnus dans un chemin (précédés ou suivis d'une barre oblique : « /dav/11/2026/ ») ; aaaa/mm (« 2026/11 »,
 *   année 19xx ou 20xx, mois de 1 à 12) et aaaa–aaaa avec un tiret demi-cadratin sans espace (« 2026–2027 », deux années
 *   19xx ou 20xx), hors d'un chemin eux aussi ; aaaa_mm_jj et jj_mm_aaaa (« export_2026_11_19.json », année 19xx ou 20xx, mois
 *   de 1 à 12, jour de 1 à 31) — aaaa_mm seul (« export_2026_11.json ») n'est pas une date reconnue ;
 * - montant : partie décimale d'un ou deux chiffres (« 104233,12 ») ; unité derrière (`AMOUNT_AFTER`) ou monnaie devant
 *   (`AMOUNT_BEFORE`). Trois décimales ne sont pas un montant reconnu (ce peut être une liste : dans le doute, remplacé).
 *   Limite : dans une liste de matricules, « 104233,12 » est pris pour un montant (le matricule reste) ;
 * - port (`portAt`).
 */
export function partOfDateOrAmount(value: string, start: number, end: number): boolean {
  const before = value.slice(Math.max(0, start - 24), start);
  const after = value.slice(end, end + 12);
  if (/^\d{4}$/.test(value.slice(start, end))) {
    if (/(?<!\d)\d{1,2}[/.]\d{1,2}[/.]$/.test(before) || /^[/.]\d{1,2}[/.]\d{1,2}(?!\d)/.test(after) || MONTH_BEFORE.test(before) || QUARTER_BEFORE.test(before)) return true;
    // mm/aaaa et aaaa/aaaa, hors d'un chemin.
    if (!/^[/\d]/.test(after) && /(?<![\p{L}\p{N}/.\\_\-])(?:0?[1-9]|1[0-2]|(?:19|20)\d{2})\/$/u.test(before)) return true;
    if (!/[\p{L}\p{N}/.\\_\-]$/u.test(before) && /^(?:19|20)\d{2}$/.test(value.slice(start, end)) && /^\/(?:19|20)\d{2}(?![\d/\p{L}_\-])/u.test(after)) return true;
    if (/^(?:19|20)\d{2}$/.test(value.slice(start, end))) {
      // aaaa_mm_jj et jj_mm_aaaa (nom de fichier « export_2026_11_19.json ») : mois de 1 à 12, jour de 1 à 31.
      if (/^_(?:0?[1-9]|1[0-2])_(?:0?[1-9]|[12]\d|3[01])(?!\d)/.test(after) || /(?<!\d)(?:0?[1-9]|[12]\d|3[01])_(?:0?[1-9]|1[0-2])_$/.test(before)) return true;
      // aaaa/mm, et aaaa–aaaa (tiret demi-cadratin) pour l'une ou l'autre année, hors d'un chemin.
      if (!/[\p{L}\p{N}/.\\_\-–]$/u.test(before) && /^(?:\/(?:0?[1-9]|1[0-2])|–(?:19|20)\d{2})(?![\d/\p{L}_\-–])/u.test(after)) return true;
      if (!/^[/\d\p{L}_\-–]/u.test(after) && /(?<![\p{L}\p{N}/.\\_\-–])(?:19|20)\d{2}–$/u.test(before)) return true;
    }
  }
  if (/^[.,]\d{1,2}(?!\d)/.test(after)) return true;
  if (AMOUNT_AFTER.test(after) || AMOUNT_BEFORE.test(before)) return true;
  return portAt(value, start, end);
}
/** Chaînes d'un JSON rangé en texte : place du guillemet ouvrant et du guillemet fermant de chacune. */
export function jsonStrings(value: string): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < value.length; i++) {
    if (value[i] !== '"') continue;
    let j = i + 1;
    while (j < value.length && value[j] !== '"') j += value[j] === '\\' ? 2 : 1;
    out.push([i, j]);
    i = j;
  }
  return out;
}
/**
 * Objets JSON écrits dans un texte qui n'est pas lui-même un JSON (« Réponse : {"size":104233} », une ligne par objet) :
 * place de chacun (début, fin exclue). Seul un objet, ou une liste qui commence par un objet, est reconnu — une liste de
 * nombres entre crochets dans une phrase reste du texte libre. Au plus 200 essais de lecture par texte, lectures qui
 * n'aboutissent pas comprises (accolade ouverte jamais refermée) : au-delà, la suite est du texte libre.
 */
export function jsonSegments(value: string): [number, number][] {
  const out: [number, number][] = [];
  let tries = 0;
  for (let i = 0; i < value.length && tries < 200; i++) {
    if (value[i] !== '{' && !(value[i] === '[' && /^\[\s*\{/.test(value.slice(i, i + 40)))) continue;
    let depth = 0;
    let j = i;
    for (; j < value.length; j++) {
      const c = value[j];
      if (c === '"') {
        j++;
        while (j < value.length && value[j] !== '"') j += value[j] === '\\' ? 2 : 1;
      } else if (c === '{' || c === '[') depth++;
      else if ((c === '}' || c === ']') && --depth === 0) break;
    }
    tries++;
    if (j >= value.length) continue;
    if (parseStored(value.slice(i, j + 1)) === undefined) continue;
    out.push([i, j + 1]);
    i = j;
  }
  return out;
}

/** Extrait d'une proposition venue d'un message (`connectors/mail-service.ts`) : « Message de <expéditeur>[ du <date>], objet « … ». */
export const SENDER_EXCERPT = /^Message de (.+?)(?: du \d{4}-\d{2}-\d{2})?, objet «/s;
/** Expéditeur « Nom <adresse> » entier (nom vide admis), `null` s'il n'a pas cette forme. */
export function namedAddress(sender: string): { name: string; address: string } | null {
  const open = sender.endsWith('>') ? sender.lastIndexOf('<') : -1;
  const address = open < 0 ? '' : sender.slice(open + 1, -1);
  return address.includes('>') || address !== address.trim() || !addressShaped(address) ? null : { name: sender.slice(0, open).trimEnd(), address };
}
/**
 * Forme « Nom <adresse> » dans un texte : un nom entre guillemets, ou deux à quatre mots à majuscule initiale, juste
 * devant une adresse entre chevrons. Dans un JSON rangé en texte le guillemet est écrit `\"` : la barre oblique n'entre
 * jamais dans le nom (sinon le remplacement emporterait l'échappement et le JSON ne se relirait plus).
 */
export const NAME_WORD = String.raw`\p{Lu}[\p{L}\p{M}'’.\-]{0,80}`;
/** Ce qui est entre chevrons reste à vérifier par `addressShaped`. */
export const NAME_BEFORE_ADDRESS = new RegExp(String.raw`(?:\\?"([^"<>\n\\]{1,80})\\?"|(?<![\p{L}\p{N}_'’\-])(${NAME_WORD}(?:[ \u00A0]${NAME_WORD}){1,3}))[ \u00A0]?<([^<>\s"]+)>`, 'gu');
/** Signes d'une adresse autour d'une adresse enregistrée (jamais l'apostrophe : « d'alice@… » est une élision). */
export const LOCAL_CHAR = /[\p{L}\p{N}._+&\-]/u;
export const HOST_CHAR = /[\p{L}\p{N}\-]/u;

/** Lecture tolérante d'un JSON rangé en texte (une valeur illisible ne fait jamais échouer l'export). */
export function parseStored(v: unknown): unknown {
  if (typeof v !== 'string') return undefined;
  try {
    return JSON.parse(v);
  } catch {
    return undefined;
  }
}

/** Tous les textes d'une valeur (objets, listes), sauf un contenu binaire en base64. */
export function eachText(value: unknown, visit: (text: string) => void, key?: string): void {
  if (typeof value === 'string') {
    if (key !== 'base64') visit(value);
  } else if (Array.isArray(value)) {
    for (const v of value) eachText(v, visit);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) eachText(v, visit, k);
  }
}

export interface Span {
  start: number;
  end: number;
  /** Texte remplaçant (nom) ; une adresse porte sa clé, et reçoit son adresse fictive une fois la portée retenue. */
  to?: string;
  key?: string;
  /** Portée du nom de l'exportateur, rendue telle quelle. */
  kept?: boolean;
}
