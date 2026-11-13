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
