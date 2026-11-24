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

/**
 * Accord d'un nombre pour les textes rendus par le noyau (U-8, LIV-20261005-1430-R) : « 1 projet », « 3 projets » ;
 * `zero` (facultatif) pour 0. Même règle que `plural()` de l'interface (`src/renderer/components/text.ts`, que le
 * noyau n'importe pas) ; jamais de pluriel entre parenthèses.
 */
export function plural(n: number, one: string, many: string, zero?: string): string {
  if (n === 0 && zero !== undefined) return zero;
  return `${n} ${n > 1 ? many : one}`;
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
 * 3 à 6 étiquettes (U+E0061 à U+E007A, U+E0030 à U+E0039), U+E007F ; paires d'indicateurs régionaux et modificateurs de
 * teinte, visibles, admis d'office. Toute autre étiquette (seule, après un autre caractère, moins de 3 ou plus de 6, sans U+E007F)
 * reste refusée. U+200C et les autres sélecteurs de variante restent refusés partout. Copies encore locales, à migrer une par une : fiche BAO-16,
 * relance D-267, D12.
 */
export function hasInvisibleChar(value: string, options: { tab?: boolean; lineBreaks?: boolean } = {}): boolean {
  const chars = Array.from(value);
  const at = (k: number): string => chars[k] ?? '';
  for (let i = 0; i < chars.length; i++) {
    const c = at(i);
    if (c === '\t') {
      if (options.tab === true) continue;
      return true;
    }
    if (c === '\n' || c === '\r') {
      if (options.lineBreaks === true) continue;
      return true;
    }
    if (c === '\u200d') {
      let before = i - 1;
      if (EMOJI_MARK.test(at(before))) before--;
      if (PICTOGRAPH.test(at(before)) && PICTOGRAPH.test(at(i + 1))) continue;
      return true;
    }
    if (c === '\ufe0e' || c === '\ufe0f') {
      if (PICTOGRAPH.test(at(i - 1))) continue;
      if (c === '\ufe0f' && KEYCAP_BASE.test(at(i - 1)) && at(i + 1) === '\u20e3') continue;
      return true;
    }
    if (c === '\u{1f3f4}') {
      let end = i + 1;
      while (FLAG_TAG.test(at(end))) end++;
      const tags = end - i - 1;
      if (tags >= 3 && tags <= MAX_FLAG_TAGS && at(end) === '\u{e007f}') i = end;
      continue;
    }
    if (INVISIBLE_CHAR.test(c)) return true;
  }
  return false;
}

/** Familles refusées de `hasInvisibleChar`, testées sur un seul point de code (une moitié isolée en est un pour `Array.from`). */
const INVISIBLE_CHAR = /^(?:[\p{Cc}\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}]|[\ud800-\udfff])$/u;
const PICTOGRAPH = /^\p{Extended_Pictographic}$/u;
/** Ce qui peut séparer un pictogramme du ZWJ qui le suit : sélecteur de variante U+FE0E, U+FE0F, modificateur de teinte. */
const EMOJI_MARK = /^[\ufe0e\ufe0f\u{1f3fb}-\u{1f3ff}]$/u;
/** Base d'une touche (`1️⃣`) : U+FE0F n'y est admis que suivi de U+20E3. */
const KEYCAP_BASE = /^[0-9#*]$/;
/** Étiquettes d'un drapeau de subdivision (UTS #51) : lettres minuscules U+E0061 à U+E007A, chiffres U+E0030 à U+E0039. */
const FLAG_TAG = /^[\u{e0030}-\u{e0039}\u{e0061}-\u{e007a}]$/u;
/** Borne des étiquettes d'un drapeau (`gbsct` en a 5) : limite le texte qu'on peut y cacher. */
const MAX_FLAG_TAGS = 6;
