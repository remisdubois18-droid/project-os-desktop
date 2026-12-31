/**
 * Normalisation de texte commune (TECH.normalisation-texte, CH-12) : une seule règle « sans accents » pour tout le
 * noyau. `stripAccents` retire les diacritiques combinants U+0300 à U+036F après décomposition NFD ; `foldText`
 * ajoute la casse. Les règles plus larges (`slugify`, `normalizeLabel`) sont construites dessus, sans changer de sens
 * (tests d'équivalence : `tests/unit/text-normalisation.test.ts`).
 */

/** Texte sans accents (`Élément` → `Element`) ; casse, ponctuation et espaces conservés. */
export function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Forme de comparaison minimale : sans accents ni casse (`Élément` → `element`) ; le reste est conservé. */
export function foldText(value: string): string {
  return stripAccents(value).toLowerCase();
}

/** Transforme un libellé en clé technique (`Ma méthode` → `ma_methode`). */
export function slugify(label: string, maxLength = 40): string {
  let s = foldText(label)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!/^[a-z]/.test(s)) s = `m_${s}`;
  return s.slice(0, maxLength).replace(/_+$/g, '') || 'm';
}

/** Forme de comparaison d'un libellé : sans accents, sans casse, ponctuation et espaces réduits. */
export function normalizeLabel(value: string): string {
  return stripAccents(value)
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Raisons réunies en une phrase (« a ; b. ») : celle qui finit par un point ne le garde qu'à la fin. */
export function joinReasons(reasons: readonly string[]): string {
  return reasons.map((r, i) => (i < reasons.length - 1 ? r.trim().replace(/(?<!\.)\.$/, '') : r.trim())).join(' ; ');
}

/** Nombre avec sa virgule : « 0,5 ». */
export const decimalText = (n: number): string => String(n).replace('.', ',');

/**
 * Accord d'un nombre pour les textes rendus par le noyau (U-8, LIV-20261005-1430-R) : « 1 projet », « 3 projets » ;
 * `zero` (facultatif) pour 0. Même règle que `plural()` de l'interface (`src/renderer/components/text.ts`, que le
 * noyau n'importe pas) ; jamais de pluriel entre parenthèses.
 */
export function plural(n: number, one: string, many: string, zero?: string): string {
  if (n === 0 && zero !== undefined) return zero;
  return `${decimalText(n)} ${Math.abs(n) >= 2 ? many : one}`;
}

/**
 * « de » devant un nom de personne : « d’Inès », « de Paul ». Le h, muet ou non, garde « de » ; le y ne s'élide que devant une consonne
 * (« d’Yves », « de Yasmine »).
 */
export function ofName(name: string): string {
  return /^(?:[aeiouœæ]|y[b-df-hj-np-tv-xz])/.test(foldText(name.trimStart())) ? `d’${name}` : `de ${name}`;
}

/** Taille d'un fichier en mots : « 512 o », « 1,5 Ko », « 20 Mo » ; seule règle du logiciel (RCI-09). */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${(Math.round(v * 10) / 10).toString().replace('.', ',')} ${units[i]}`;
}

/**
 * Vrai si le texte n'a rien de visible : vide, espaces de toute sorte, caractères de format (espace sans chasse, liant, BOM, trait d'union
 * conditionnel) et remplisseurs. Un nom ainsi fait ne se distingue pas d'un nom vide (AUD-2) ; un nom visible entouré de tels signes n'est pas touché.
 */
export function isBlankText(value: string): boolean {
  return /^[\s\p{Cf}\u034f\u115f\u1160\u2800\u3164\uffa0]*$/u.test(value);
}

/**
 * Caractères invisibles ou trompeurs d'un libellé (`TECH.normalisation-texte`, CH-12 ; Demande BAO-16-D12, D-267) : seule
 * aide du noyau qui réunit ces familles. Vrai si `value` contient l'un de ces caractères :
 * - contrôles C0 et C1 (et U+007F), sauf la tabulation (`tab`) et les sauts de ligne U+000A et U+000D (`lineBreaks`) quand
 *   l'appelant les permet ; séparateurs U+2028 et U+2029 ;
 * - marques et isolats de direction (U+061C, U+200E, U+200F, U+202A à U+202E, U+2066 à U+2069) ;
 * - points de code ignorables (`\p{Default_Ignorable_Code_Point}` : largeur nulle, BOM, trait d'union conditionnel,
 *   remplisseurs, étiquettes, sélecteurs de variante…) ; non-caractères (U+FDD0 à U+FDEF, deux derniers points de chaque
 *   plan) ; moitiés isolées de paire UTF-16.
 * Règle des emoji composés (D-267, réponse 1 du propriétaire, lecture 1 d'ORCH) : U+200D (ZWJ) n'est admis qu'entre deux
 * pictogrammes (`\p{Extended_Pictographic}`), avec au plus un sélecteur de variante ou un modificateur de teinte (U+1F3FB à
 * U+1F3FF) entre le premier pictogramme et lui ; U+FE0E et U+FE0F ne sont admis que juste après un pictogramme.
 * Suites d'emoji bien formées (UTS #51 ; D-267, réponse 5 : « touches et tous les drapeaux ou autres emoji », lecture 5
 * d'ORCH) : touche `[0-9#*]` U+FE0F U+20E3 (U+FE0F n'y est admis que suivi de U+20E3) ; drapeau de subdivision U+1F3F4,
 * 3 à 6 étiquettes, U+E007F : une région de deux lettres (deux premières étiquettes, U+E0061 à U+E007A), puis une à quatre
 * étiquettes de lettres ou de chiffres (U+E0030 à U+E0039) (réserve m2, D-274) ; paires d'indicateurs régionaux et
 * modificateurs de teinte, visibles, admis d'office. Toute autre étiquette (seule, après un autre caractère, moins de 3 ou
 * plus de 6, région qui n'est pas de deux lettres, sans U+E007F) reste refusée comme ignorable. U+200C et les autres
 * sélecteurs de variante restent refusés partout. Copies encore locales, à migrer une par une : fiche BAO-16, section
 * « Migration des copies de la liste des caractères invisibles » (D-274).
 */
export function hasInvisibleChar(value: string, options: InvisibleCharOptions = {}): boolean {
  let found = false;
  scanInvisibleChars(value, options, () => {
    found = true;
    return true;
  });
  return found;
}

/** Options communes des aides des caractères invisibles : tabulation, sauts de ligne U+000A et U+000D permis. */
export interface InvisibleCharOptions {
  tab?: boolean;
  lineBreaks?: boolean;
}

/**
 * Premier point de code que `hasInvisibleChar` refuse (jugé dans son contexte), ou `null` s'il n'y en a aucun. Pour un
 * message qui nomme le caractère (`U+XXXX`) : une étiquette ou un emoji hors du plan de base est rendu entier.
 */
export function firstInvisibleChar(value: string, options: InvisibleCharOptions = {}): string | null {
  let first: string | null = null;
  scanInvisibleChars(value, options, (start, end) => {
    first = value.slice(start, end);
    return true;
  });
  return first;
}

/**
 * Texte sans les caractères que `hasInvisibleChar` refuse : chaque point de code refusé, **jugé dans le texte d'origine**,
 * est remplacé par `replacement` (vide par défaut ; `'?'` pour montrer la place d'un signe retiré). Les suites d'emoji
 * bien formées sont gardées entières. Rend `value` tel quel s'il n'y a rien à retirer. Avec un `replacement` visible :
 * `hasInvisibleChar(stripInvisibleChars(x)) === false` et l'aide est idempotente. Le nom `withoutInvisibleChars` est déjà
 * pris par la règle des noms de fichiers (`src/core/contracts/capture.ts`), qui n'est pas celle-ci.
 */
export function stripInvisibleChars(value: string, options: InvisibleCharOptions & { replacement?: string } = {}): string {
  const replacement = options.replacement ?? '';
  const parts: string[] = [];
  let kept = 0;
  scanInvisibleChars(value, options, (start, end) => {
    parts.push(value.slice(kept, start), replacement);
    kept = end;
    return false;
  });
  if (parts.length === 0) return value;
  parts.push(value.slice(kept));
  return parts.join('');
}

/**
 * Titre venu d'ailleurs (fichier, outil relié, agenda, courriel ; D-851) : une seule ligne, sans signe invisible ni marque qui
 * renverse la lecture. Les espaces écrites, insécables comprises, restent.
 */
export function receivedTitle(value: string): string {
  return stripInvisibleChars(value.replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, ' ')).trim();
}

/**
 * Contrôles C0, DEL, C1, U+2028 et U+2029 (sauts de ligne compris), sans drapeau : la famille « contrôles » de
 * `hasInvisibleChar`, seule. Reprise telle quelle de `board-print.ts` (même `source`, mêmes drapeaux), qui la réexporte.
 */
export const CONTROL_CHARS = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]');

/**
 * Marques et isolats de direction (U+200E, U+200F, U+202A à U+202E, U+2066 à U+2069), sans drapeau : refusés par toutes les
 * anciennes listes locales, donc **aussi au rejeu** d'une opération (B2, B3 ; correction 1 du moment A de D-274), avec
 * `CONTROL_CHARS` : aucune opération légitime d'un poste ancien ne les porte, et un nom déguisé reçu d'un autre poste reste
 * refusé. Seule source de cette famille : `scanInvisibleChars` la réemploie. U+061C n'y est pas (refusé à l'origine seulement).
 */
export const DIRECTION_CHARS = new RegExp('[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]');

/**
 * Refus d'un texte saisi ou reçu (BAO-16-D14, CH-12), composition unique des noms de règles, responsables de case, titres de
 * listes et textes de modèles de carte. Rend `true` si le texte est refusé :
 * - **à l'origine** (saisie au poste) : `hasInvisibleChar`, sans option (la liste unique ; emoji composés admis) ;
 * - à la **lecture d'une valeur gardée** (`stored`, modèle ou copie déjà écrits) : `CONTROL_CHARS` et `DIRECTION_CHARS` seuls
 *   (B2, B3 de D-274), pour qu'une valeur ancienne ne devienne pas illisible par la règle nouvelle ;
 * - la **valeur déjà gardée** (`kept`, comparée à `value` après `trim()`) n'est jamais jugée de nouveau.
 * Aucune option `tab` ni `lineBreaks` : aucun appelant n'en a besoin (un besoin futur est une demande).
 */
export function rejectsText(value: string, { stored = false, kept = null }: { stored?: boolean; kept?: string | null } = {}): boolean {
  return value.trim() !== kept && (stored ? CONTROL_CHARS.test(value) || DIRECTION_CHARS.test(value) : hasInvisibleChar(value));
}

/**
 * Parcours unique des trois aides (CH-12) : appelle `reject(start, end)` pour chaque point de code refusé (indices UTF-16
 * dans `value`), dans l'ordre ; s'arrête si `reject` rend vrai. Seuls les points de code « suspects » (`SUSPECT`) sont
 * jugés, d'un saut d'expression à l'autre : un texte sans suspect est parcouru une fois, sans `Array.from` (coût linéaire).
 * Un suspect est jugé d'après ses voisins **dans `value`**, jamais dans un texte déjà nettoyé.
 */
function scanInvisibleChars(value: string, options: InvisibleCharOptions, reject: (start: number, end: number) => boolean): void {
  const suspect = new RegExp(SUSPECT.source, 'gu');
  let m: RegExpExecArray | null;
  while ((m = suspect.exec(value)) !== null) {
    const c = m[0];
    const start = m.index;
    const end = start + c.length;
    if (c === '\u{1f3f4}') {
      const flagEnd = subdivisionFlagEnd(value, end);
      if (flagEnd !== null) suspect.lastIndex = flagEnd;
      continue;
    }
    if (!isRejectedAt(value, c, start, end, options)) continue;
    if (reject(start, end)) return;
  }
}

/** Jugement d'un point de code suspect `c`, placé en `[start, end)` dans `value`. */
function isRejectedAt(value: string, c: string, start: number, end: number, options: InvisibleCharOptions): boolean {
  if (c === '\t') return options.tab !== true;
  if (c === '\n' || c === '\r') return options.lineBreaks !== true;
  if (c === '\u200d') {
    let before = codePointBefore(value, start);
    if (EMOJI_MARK.test(before)) before = codePointBefore(value, start - before.length);
    return !(PICTOGRAPH.test(before) && PICTOGRAPH.test(codePointAt(value, end)));
  }
  if (c === '\ufe0e' || c === '\ufe0f') {
    const before = codePointBefore(value, start);
    if (PICTOGRAPH.test(before)) return false;
    return !(c === '\ufe0f' && KEYCAP_BASE.test(before) && codePointAt(value, end) === '\u20e3');
  }
  return INVISIBLE_CHAR.test(c);
}

/**
 * Fin (indice UTF-16 après U+E007F) du drapeau de subdivision dont U+1F3F4 finit en `from`, ou `null` si les étiquettes qui
 * suivent n'en font pas un : 3 à 6 étiquettes, les deux premières des lettres (`FLAG_REGION`), les autres des lettres ou
 * des chiffres (`FLAG_TAG`), puis U+E007F. Un faux drapeau n'est pas sauté : ses étiquettes sont jugées une à une (refusées).
 */
function subdivisionFlagEnd(value: string, from: number): number | null {
  let i = from;
  let tags = 0;
  for (let tag = codePointAt(value, i); FLAG_TAG.test(tag); tag = codePointAt(value, i)) {
    if (tags < 2 && !FLAG_REGION.test(tag)) return null;
    tags++;
    i += tag.length;
  }
  if (tags < 3 || tags > MAX_FLAG_TAGS || codePointAt(value, i) !== '\u{e007f}') return null;
  return i + 2;
}

/** Point de code qui commence en `i` dans `value` (`''` hors du texte) ; une moitié isolée en est un. */
function codePointAt(value: string, i: number): string {
  const cp = value.codePointAt(i);
  return cp === undefined ? '' : String.fromCodePoint(cp);
}

/** Point de code qui finit juste avant `i` dans `value` (`''` au début) ; une moitié isolée en est un. */
function codePointBefore(value: string, i: number): string {
  if (i <= 0) return '';
  const low = value.charCodeAt(i - 1);
  if (low >= 0xdc00 && low <= 0xdfff && i >= 2) {
    const high = value.charCodeAt(i - 2);
    if (high >= 0xd800 && high <= 0xdbff) return value.slice(i - 2, i);
  }
  return value.slice(i - 1, i);
}

/** Familles refusées de `hasInvisibleChar`, testées sur un seul point de code (une moitié isolée en est un). */
/** Famille « direction » de `DIRECTION_CHARS`, réemployée dans les deux expressions qui suivent (aucune seconde liste). */
const DIRECTION = DIRECTION_CHARS.source.slice(1, -1);
const INVISIBLE_CHAR = new RegExp(`^(?:[\\p{Cc}\\u2028\\u2029\\u061c${DIRECTION}\\p{Default_Ignorable_Code_Point}\\p{Noncharacter_Code_Point}]|[\\ud800-\\udfff])$`, 'u');
/**
 * Sortie rapide (R4) : une seule expression réunit tout ce qui peut être refusé (familles d'`INVISIBLE_CHAR`, dont U+200D,
 * U+FE0E, U+FE0F et les étiquettes, ignorables) et ce qui ouvre une suite d'emoji à juger (U+20E3, U+1F3F4).
 */
const SUSPECT = new RegExp(`[\\p{Cc}\\u2028\\u2029\\u061c${DIRECTION}\\p{Default_Ignorable_Code_Point}\\p{Noncharacter_Code_Point}\\u200d\\ufe0e\\ufe0f\\u20e3\\u{1f3f4}\\u{e0000}-\\u{e007f}]|[\\ud800-\\udfff]`, 'u');
const PICTOGRAPH = /^\p{Extended_Pictographic}$/u;
/** Ce qui peut séparer un pictogramme du ZWJ qui le suit : sélecteur de variante U+FE0E, U+FE0F, modificateur de teinte. */
const EMOJI_MARK = /^(?:\ufe0e|\ufe0f|[\u{1f3fb}-\u{1f3ff}])$/u;
/** Base d'une touche (`1` U+FE0F U+20E3) : U+FE0F n'y est admis que suivi de U+20E3. */
const KEYCAP_BASE = /^[0-9#*]$/;
/** Étiquettes d'un drapeau de subdivision (UTS #51) : lettres minuscules U+E0061 à U+E007A, chiffres U+E0030 à U+E0039. */
const FLAG_TAG = /^[\u{e0030}-\u{e0039}\u{e0061}-\u{e007a}]$/u;
/**
 * Région d'un drapeau de subdivision (deux premières étiquettes) : lettres seulement (réserve m2, D-274). Hypothèse : aucune
 * subdivision valide du CLDR n'a une région chiffrée ; à revoir si le CLDR en publie une.
 */
const FLAG_REGION = /^[\u{e0061}-\u{e007a}]$/u;
/** Borne des étiquettes d'un drapeau (`gbsct` en a 5) : limite le texte qu'on peut y cacher. */
const MAX_FLAG_TAGS = 6;

/** Coupé sans séparer un caractère écrit sur deux unités. */
export const cutText = (text: string, max: number): string => (text.length <= max ? text : [...text].slice(0, max).join('').slice(0, max));
